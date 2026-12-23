"""Business logic and SQLAlchemy Core data access for Accountable."""

from __future__ import annotations

from datetime import date, datetime
from typing import Any

from fastapi import HTTPException
from sqlalchemy import (
    Connection,
    Engine,
    and_,
    asc,
    delete,
    desc,
    distinct,
    func,
    nulls_last,
    or_,
    select,
)

from backend.db import activities, contacts, deals, organizations
from backend.schemas import (
    FUNNEL_STAGES,
    OPEN_STAGES,
    STAGE_DEFAULT_PROBABILITY,
    ActivityCreate,
    ActivityUpdate,
    ContactCreate,
    ContactUpdate,
    DealCreate,
    DealMove,
    DealUpdate,
    OrganizationCreate,
    OrganizationUpdate,
)


def _now() -> datetime:
    return datetime.now().replace(microsecond=0)


def _row_to_dict(row: Any) -> dict[str, Any]:
    return dict(row._mapping)


def _format_activity(row: Any, contact_map: dict[int, str], deal_map: dict[int, str]) -> dict[str, Any]:
    data = _row_to_dict(row)
    data["contact_name"] = contact_map.get(data["contact_id"]) if data["contact_id"] else None
    data["deal_name"] = deal_map.get(data["deal_id"]) if data["deal_id"] else None
    return data


def _load_lookup_maps(conn: Connection) -> tuple[dict[int, str], dict[int, str], dict[int, str]]:
    org_map = {
        r.id: r.name for r in conn.execute(select(organizations.c.id, organizations.c.name))
    }
    contact_map = {
        r.id: r.name for r in conn.execute(select(contacts.c.id, contacts.c.name))
    }
    deal_map = {
        r.id: r.name for r in conn.execute(select(deals.c.id, deals.c.name))
    }
    return org_map, contact_map, deal_map


def _next_stage_position(conn: Connection, stage: str) -> int:
    max_pos = conn.execute(
        select(func.max(deals.c.position)).where(deals.c.stage == stage)
    ).scalar_one()
    return 0 if max_pos is None else int(max_pos) + 1


def _reindex_stage_positions(conn: Connection, stage: str, ordered_ids: list[int]) -> None:
    for idx, deal_id in enumerate(ordered_ids):
        conn.execute(
            deals.update().where(deals.c.id == deal_id).values(position=idx)
        )


def _ensure_org_exists(conn: Connection, org_id: int) -> None:
    exists = conn.execute(
        select(organizations.c.id).where(organizations.c.id == org_id)
    ).scalar_one_or_none()
    if exists is None:
        raise HTTPException(status_code=404, detail=f"Organization {org_id} not found")


def _ensure_contact_exists(conn: Connection, contact_id: int) -> None:
    exists = conn.execute(
        select(contacts.c.id).where(contacts.c.id == contact_id)
    ).scalar_one_or_none()
    if exists is None:
        raise HTTPException(status_code=404, detail=f"Contact {contact_id} not found")


def _ensure_deal_exists(conn: Connection, deal_id: int) -> None:
    exists = conn.execute(
        select(deals.c.id).where(deals.c.id == deal_id)
    ).scalar_one_or_none()
    if exists is None:
        raise HTTPException(status_code=404, detail=f"Deal {deal_id} not found")


# --- Organizations ---


def list_organizations(
    engine: Engine, search: str | None = None, sort: str = "name", dir: str = "asc"
) -> list[dict[str, Any]]:
    with engine.connect() as conn:
        contact_counts = (
            select(contacts.c.organization_id, func.count(contacts.c.id).label("contact_count"))
            .group_by(contacts.c.organization_id)
            .subquery()
        )
        deal_counts = (
            select(deals.c.organization_id, func.count(deals.c.id).label("deal_count"))
            .group_by(deals.c.organization_id)
            .subquery()
        )
        stmt = (
            select(
                organizations,
                func.coalesce(contact_counts.c.contact_count, 0).label("contact_count"),
                func.coalesce(deal_counts.c.deal_count, 0).label("deal_count"),
            )
            .outerjoin(contact_counts, organizations.c.id == contact_counts.c.organization_id)
            .outerjoin(deal_counts, organizations.c.id == deal_counts.c.organization_id)
        )
        if search and search.strip():
            term = f"%{search.strip()}%"
            stmt = stmt.where(
                or_(
                    organizations.c.name.ilike(term),
                    organizations.c.industry.ilike(term),
                    organizations.c.website.ilike(term),
                )
            )
        sort_map = {
            "name": organizations.c.name,
            "industry": organizations.c.industry,
            "website": organizations.c.website,
            "contact_count": func.coalesce(contact_counts.c.contact_count, 0),
            "deal_count": func.coalesce(deal_counts.c.deal_count, 0),
        }
        sort_col = sort_map.get(sort, organizations.c.name)
        stmt = stmt.order_by(desc(sort_col) if dir.lower() == "desc" else asc(sort_col))
        return [_row_to_dict(r) for r in conn.execute(stmt)]


def get_organization(engine: Engine, org_id: int) -> dict[str, Any]:
    with engine.connect() as conn:
        row = conn.execute(
            select(organizations).where(organizations.c.id == org_id)
        ).first()
        if row is None:
            raise HTTPException(status_code=404, detail="Organization not found")
        org = _row_to_dict(row)
        org["contacts"] = [
            _row_to_dict(c)
            for c in conn.execute(
                select(contacts)
                .where(contacts.c.organization_id == org_id)
                .order_by(asc(contacts.c.name))
            )
        ]
        contact_map = {c["id"]: c["name"] for c in org["contacts"]}
        org_deals = []
        for d in conn.execute(
            select(deals)
            .where(deals.c.organization_id == org_id)
            .order_by(desc(deals.c.created_at))
        ):
            item = _row_to_dict(d)
            item["organization_name"] = org["name"]
            item["main_contact_name"] = (
                contact_map.get(item["main_contact_id"]) if item["main_contact_id"] else None
            )
            org_deals.append(item)
        org["deals"] = org_deals
        return org


def create_organization(engine: Engine, payload: OrganizationCreate) -> dict[str, Any]:
    now = _now()
    with engine.begin() as conn:
        res = conn.execute(
            organizations.insert().values(
                name=payload.name,
                website=payload.website,
                industry=payload.industry,
                notes=payload.notes,
                created_at=now,
                updated_at=now,
            )
        )
        org_id = int(res.inserted_primary_key[0])
    return get_organization(engine, org_id)


def update_organization(engine: Engine, org_id: int, payload: OrganizationUpdate) -> dict[str, Any]:
    updates = payload.model_dump(exclude_unset=True)
    with engine.begin() as conn:
        _ensure_org_exists(conn, org_id)
        if updates:
            updates["updated_at"] = _now()
            conn.execute(
                organizations.update().where(organizations.c.id == org_id).values(**updates)
            )
    return get_organization(engine, org_id)


def get_organization_delete_impact(engine: Engine, org_id: int) -> dict[str, int]:
    with engine.connect() as conn:
        _ensure_org_exists(conn, org_id)
        contact_ids = [
            r.id
            for r in conn.execute(
                select(contacts.c.id).where(contacts.c.organization_id == org_id)
            )
        ]
        deal_ids = [
            r.id
            for r in conn.execute(
                select(deals.c.id).where(deals.c.organization_id == org_id)
            )
        ]
        activity_count = 0
        if contact_ids or deal_ids:
            conditions = []
            if contact_ids:
                conditions.append(activities.c.contact_id.in_(contact_ids))
            if deal_ids:
                conditions.append(activities.c.deal_id.in_(deal_ids))
            activity_count = conn.execute(
                select(func.count(distinct(activities.c.id))).where(or_(*conditions))
            ).scalar_one()
        return {
            "contacts": len(contact_ids),
            "deals": len(deal_ids),
            "activities": int(activity_count),
        }


def delete_organization(engine: Engine, org_id: int) -> None:
    with engine.begin() as conn:
        _ensure_org_exists(conn, org_id)
        conn.execute(delete(organizations).where(organizations.c.id == org_id))


# --- Contacts ---


def list_contacts(
    engine: Engine,
    search: str | None = None,
    status: str | None = None,
    sort: str = "name",
    dir: str = "asc",
) -> list[dict[str, Any]]:
    with engine.connect() as conn:
        stmt = select(
            contacts,
            organizations.c.name.label("organization_name"),
        ).outerjoin(organizations, contacts.c.organization_id == organizations.c.id)

        if status and status != "all":
            stmt = stmt.where(contacts.c.status == status)
        if search and search.strip():
            term = f"%{search.strip()}%"
            stmt = stmt.where(
                or_(
                    contacts.c.name.ilike(term),
                    contacts.c.email.ilike(term),
                    contacts.c.phone.ilike(term),
                    contacts.c.job_title.ilike(term),
                    organizations.c.name.ilike(term),
                )
            )
        sort_map = {
            "name": contacts.c.name,
            "status": contacts.c.status,
            "email": contacts.c.email,
            "phone": contacts.c.phone,
            "job_title": contacts.c.job_title,
            "organization_name": organizations.c.name,
        }
        sort_col = sort_map.get(sort, contacts.c.name)
        stmt = stmt.order_by(desc(sort_col) if dir.lower() == "desc" else asc(sort_col))
        return [_row_to_dict(r) for r in conn.execute(stmt)]


def get_contact(engine: Engine, contact_id: int) -> dict[str, Any]:
    with engine.connect() as conn:
        row = conn.execute(
            select(contacts, organizations.c.name.label("organization_name"))
            .outerjoin(organizations, contacts.c.organization_id == organizations.c.id)
            .where(contacts.c.id == contact_id)
        ).first()
        if row is None:
            raise HTTPException(status_code=404, detail="Contact not found")
        contact = _row_to_dict(row)
        _, contact_map, deal_map = _load_lookup_maps(conn)
        contact["activities"] = [
            _format_activity(a, contact_map, deal_map)
            for a in conn.execute(
                select(activities)
                .where(activities.c.contact_id == contact_id)
                .order_by(desc(activities.c.occurred_at), desc(activities.c.id))
            )
        ]
        contact["deals"] = [
            _row_to_dict(d)
            for d in conn.execute(
                select(deals)
                .where(deals.c.main_contact_id == contact_id)
                .order_by(desc(deals.c.created_at))
            )
        ]
        return contact


def create_contact(engine: Engine, payload: ContactCreate) -> dict[str, Any]:
    now = _now()
    with engine.begin() as conn:
        if payload.organization_id is not None:
            _ensure_org_exists(conn, payload.organization_id)
        res = conn.execute(
            contacts.insert().values(
                name=payload.name,
                email=payload.email,
                phone=payload.phone,
                job_title=payload.job_title,
                organization_id=payload.organization_id,
                status=payload.status,
                created_at=now,
                updated_at=now,
            )
        )
        contact_id = int(res.inserted_primary_key[0])
    return get_contact(engine, contact_id)


def update_contact(engine: Engine, contact_id: int, payload: ContactUpdate) -> dict[str, Any]:
    updates = payload.model_dump(exclude_unset=True)
    with engine.begin() as conn:
        _ensure_contact_exists(conn, contact_id)
        if "organization_id" in updates and updates["organization_id"] is not None:
            _ensure_org_exists(conn, updates["organization_id"])
        if updates:
            updates["updated_at"] = _now()
            conn.execute(
                contacts.update().where(contacts.c.id == contact_id).values(**updates)
            )
    return get_contact(engine, contact_id)


def get_contact_delete_impact(engine: Engine, contact_id: int) -> dict[str, int]:
    with engine.connect() as conn:
        _ensure_contact_exists(conn, contact_id)
        deals_unlinked = conn.execute(
            select(func.count()).select_from(deals).where(deals.c.main_contact_id == contact_id)
        ).scalar_one()
        activity_count = conn.execute(
            select(func.count()).select_from(activities).where(activities.c.contact_id == contact_id)
        ).scalar_one()
        return {
            "deals_unlinked": int(deals_unlinked),
            "activities": int(activity_count),
        }


def delete_contact(engine: Engine, contact_id: int) -> None:
    with engine.begin() as conn:
        _ensure_contact_exists(conn, contact_id)
        conn.execute(delete(contacts).where(contacts.c.id == contact_id))


# --- Deals ---


def list_deals(
    engine: Engine,
    search: str | None = None,
    stage: str | None = None,
    sort: str = "close_date",
    dir: str = "asc",
) -> list[dict[str, Any]]:
    with engine.connect() as conn:
        stmt = (
            select(
                deals,
                organizations.c.name.label("organization_name"),
                contacts.c.name.label("main_contact_name"),
            )
            .join(organizations, deals.c.organization_id == organizations.c.id)
            .outerjoin(contacts, deals.c.main_contact_id == contacts.c.id)
        )
        if stage and stage != "all":
            stmt = stmt.where(deals.c.stage == stage)
        if search and search.strip():
            term = f"%{search.strip()}%"
            stmt = stmt.where(
                or_(
                    deals.c.name.ilike(term),
                    organizations.c.name.ilike(term),
                    contacts.c.name.ilike(term),
                )
            )
        sort_map = {
            "name": deals.c.name,
            "organization_name": organizations.c.name,
            "stage": deals.c.stage,
            "value": deals.c.value,
            "probability": deals.c.probability,
            "close_date": deals.c.close_date,
            "position": deals.c.position,
        }
        sort_col = sort_map.get(sort, deals.c.close_date)
        order_expr = desc(sort_col) if dir.lower() == "desc" else asc(sort_col)
        if sort_col is deals.c.close_date:
            order_expr = nulls_last(order_expr)
        stmt = stmt.order_by(order_expr, asc(deals.c.id))
        return [_row_to_dict(r) for r in conn.execute(stmt)]


def get_deal(engine: Engine, deal_id: int) -> dict[str, Any]:
    with engine.connect() as conn:
        row = conn.execute(
            select(
                deals,
                organizations.c.name.label("organization_name"),
                contacts.c.name.label("main_contact_name"),
            )
            .join(organizations, deals.c.organization_id == organizations.c.id)
            .outerjoin(contacts, deals.c.main_contact_id == contacts.c.id)
            .where(deals.c.id == deal_id)
        ).first()
        if row is None:
            raise HTTPException(status_code=404, detail="Deal not found")
        deal = _row_to_dict(row)
        _, contact_map, deal_map = _load_lookup_maps(conn)
        deal["activities"] = [
            _format_activity(a, contact_map, deal_map)
            for a in conn.execute(
                select(activities)
                .where(activities.c.deal_id == deal_id)
                .order_by(desc(activities.c.occurred_at), desc(activities.c.id))
            )
        ]
        return deal


def create_deal(engine: Engine, payload: DealCreate) -> dict[str, Any]:
    now = _now()
    probability = (
        payload.probability
        if payload.probability is not None
        else STAGE_DEFAULT_PROBABILITY[payload.stage]
    )
    close_date = payload.close_date
    if payload.stage in ("Won", "Lost") and close_date is None:
        close_date = date.today()

    with engine.begin() as conn:
        _ensure_org_exists(conn, payload.organization_id)
        if payload.main_contact_id is not None:
            _ensure_contact_exists(conn, payload.main_contact_id)
        position = _next_stage_position(conn, payload.stage)
        res = conn.execute(
            deals.insert().values(
                name=payload.name,
                organization_id=payload.organization_id,
                main_contact_id=payload.main_contact_id,
                stage=payload.stage,
                value=payload.value,
                probability=probability,
                close_date=close_date,
                position=position,
                created_at=now,
                updated_at=now,
            )
        )
        deal_id = int(res.inserted_primary_key[0])
    return get_deal(engine, deal_id)


def _record_stage_change(
    conn: Connection,
    deal_id: int,
    main_contact_id: int | None,
    old_stage: str,
    new_stage: str,
    now: datetime,
) -> None:
    conn.execute(
        activities.insert().values(
            type="stage_change",
            contact_id=main_contact_id,
            deal_id=deal_id,
            description=f"Moved from {old_stage} to {new_stage}",
            occurred_at=now,
            follow_up_date=None,
            follow_up_done=False,
            created_at=now,
            updated_at=now,
        )
    )


def update_deal(engine: Engine, deal_id: int, payload: DealUpdate) -> dict[str, Any]:
    updates = payload.model_dump(exclude_unset=True)
    now = _now()
    with engine.begin() as conn:
        existing = conn.execute(select(deals).where(deals.c.id == deal_id)).first()
        if existing is None:
            raise HTTPException(status_code=404, detail="Deal not found")
        if "organization_id" in updates and updates["organization_id"] is not None:
            _ensure_org_exists(conn, updates["organization_id"])
        if "main_contact_id" in updates and updates["main_contact_id"] is not None:
            _ensure_contact_exists(conn, updates["main_contact_id"])

        old_stage = existing.stage
        new_stage = updates.get("stage", old_stage)
        if new_stage != old_stage:
            # Stage change resets probability to new stage's default
            updates["probability"] = STAGE_DEFAULT_PROBABILITY[new_stage]
            # Moving to Won or Lost sets close_date to today unless explicitly provided in same edit
            if new_stage in ("Won", "Lost") and "close_date" not in updates:
                updates["close_date"] = date.today()
            updates["position"] = _next_stage_position(conn, new_stage)

        if updates:
            updates["updated_at"] = now
            conn.execute(deals.update().where(deals.c.id == deal_id).values(**updates))

        if new_stage != old_stage:
            contact_id = updates.get("main_contact_id", existing.main_contact_id)
            _record_stage_change(conn, deal_id, contact_id, old_stage, new_stage, now)

            old_ids = [
                r.id
                for r in conn.execute(
                    select(deals.c.id)
                    .where(deals.c.stage == old_stage)
                    .order_by(asc(deals.c.position), asc(deals.c.id))
                )
            ]
            _reindex_stage_positions(conn, old_stage, old_ids)

    return get_deal(engine, deal_id)


def move_deal(engine: Engine, deal_id: int, payload: DealMove) -> dict[str, Any]:
    now = _now()
    with engine.begin() as conn:
        existing = conn.execute(select(deals).where(deals.c.id == deal_id)).first()
        if existing is None:
            raise HTTPException(status_code=404, detail="Deal not found")

        old_stage = existing.stage
        new_stage = payload.stage

        target_ids = [
            r.id
            for r in conn.execute(
                select(deals.c.id)
                .where(and_(deals.c.stage == new_stage, deals.c.id != deal_id))
                .order_by(asc(deals.c.position), asc(deals.c.id))
            )
        ]
        insert_at = len(target_ids) if payload.position is None else max(0, min(payload.position, len(target_ids)))
        target_ids.insert(insert_at, deal_id)

        update_values: dict[str, Any] = {
            "stage": new_stage,
            "updated_at": now,
        }
        if new_stage != old_stage:
            update_values["probability"] = STAGE_DEFAULT_PROBABILITY[new_stage]
            if new_stage in ("Won", "Lost"):
                update_values["close_date"] = date.today()

        conn.execute(deals.update().where(deals.c.id == deal_id).values(**update_values))
        _reindex_stage_positions(conn, new_stage, target_ids)

        if new_stage != old_stage:
            old_ids = [
                r.id
                for r in conn.execute(
                    select(deals.c.id)
                    .where(deals.c.stage == old_stage)
                    .order_by(asc(deals.c.position), asc(deals.c.id))
                )
            ]
            _reindex_stage_positions(conn, old_stage, old_ids)
            _record_stage_change(conn, deal_id, existing.main_contact_id, old_stage, new_stage, now)

    return get_deal(engine, deal_id)


def get_deal_delete_impact(engine: Engine, deal_id: int) -> dict[str, int]:
    with engine.connect() as conn:
        _ensure_deal_exists(conn, deal_id)
        activity_count = conn.execute(
            select(func.count()).select_from(activities).where(activities.c.deal_id == deal_id)
        ).scalar_one()
        return {"activities": int(activity_count)}


def delete_deal(engine: Engine, deal_id: int) -> None:
    with engine.begin() as conn:
        _ensure_deal_exists(conn, deal_id)
        conn.execute(delete(deals).where(deals.c.id == deal_id))


# --- Activities ---


def create_activity(engine: Engine, payload: ActivityCreate) -> dict[str, Any]:
    now = _now()
    with engine.begin() as conn:
        if payload.contact_id is not None:
            _ensure_contact_exists(conn, payload.contact_id)
        if payload.deal_id is not None:
            _ensure_deal_exists(conn, payload.deal_id)
        occurred_at = payload.occurred_at or now
        res = conn.execute(
            activities.insert().values(
                type=payload.type,
                contact_id=payload.contact_id,
                deal_id=payload.deal_id,
                description=payload.description,
                occurred_at=occurred_at,
                follow_up_date=payload.follow_up_date,
                follow_up_done=payload.follow_up_done,
                created_at=now,
                updated_at=now,
            )
        )
        activity_id = int(res.inserted_primary_key[0])
        row = conn.execute(select(activities).where(activities.c.id == activity_id)).first()
        _, contact_map, deal_map = _load_lookup_maps(conn)
        return _format_activity(row, contact_map, deal_map)


def update_activity(engine: Engine, activity_id: int, payload: ActivityUpdate) -> dict[str, Any]:
    updates = payload.model_dump(exclude_unset=True)
    with engine.begin() as conn:
        existing = conn.execute(select(activities).where(activities.c.id == activity_id)).first()
        if existing is None:
            raise HTTPException(status_code=404, detail="Activity not found")
        next_contact = updates.get("contact_id", existing.contact_id)
        next_deal = updates.get("deal_id", existing.deal_id)
        if next_contact is None and next_deal is None:
            raise HTTPException(status_code=422, detail="An activity must link to at least a contact or a deal")
        if "contact_id" in updates and updates["contact_id"] is not None:
            _ensure_contact_exists(conn, updates["contact_id"])
        if "deal_id" in updates and updates["deal_id"] is not None:
            _ensure_deal_exists(conn, updates["deal_id"])
        if updates:
            updates["updated_at"] = _now()
            conn.execute(activities.update().where(activities.c.id == activity_id).values(**updates))
        row = conn.execute(select(activities).where(activities.c.id == activity_id)).first()
        _, contact_map, deal_map = _load_lookup_maps(conn)
        return _format_activity(row, contact_map, deal_map)


def delete_activity(engine: Engine, activity_id: int) -> None:
    with engine.begin() as conn:
        existing = conn.execute(select(activities.c.id).where(activities.c.id == activity_id)).scalar_one_or_none()
        if existing is None:
            raise HTTPException(status_code=404, detail="Activity not found")
        conn.execute(delete(activities).where(activities.c.id == activity_id))


# --- Dashboard ---


def _recent_six_months(today: date) -> list[tuple[int, int, str, str]]:
    """Return last 6 calendar months up to `today` as (year, month, YYYY-MM, label)."""
    months: list[tuple[int, int, str, str]] = []
    base = today.year * 12 + (today.month - 1)
    for offset in range(-5, 1):
        m_index = base + offset
        year = m_index // 12
        month = (m_index % 12) + 1
        dt = date(year, month, 1)
        months.append((year, month, dt.strftime("%Y-%m"), dt.strftime("%b %Y")))
    return months


def get_dashboard(engine: Engine) -> dict[str, Any]:
    today = date.today()
    with engine.connect() as conn:
        all_deals = [_row_to_dict(r) for r in conn.execute(select(deals))]
        _, contact_map, deal_map = _load_lookup_maps(conn)

        open_deals = [d for d in all_deals if d["stage"] in OPEN_STAGES]
        won_deals = [d for d in all_deals if d["stage"] == "Won"]

        open_pipeline_value = sum(float(d["value"]) for d in open_deals)
        expected_revenue = sum(float(d["value"]) * (int(d["probability"]) / 100.0) for d in open_deals)
        won_deals_value = sum(float(d["value"]) for d in won_deals)

        # Monthly won series (6-month window)
        month_buckets = {
            ym: {"month": ym, "label": label, "deals_won": 0, "revenue_won": 0.0}
            for _, _, ym, label in _recent_six_months(today)
        }
        for d in won_deals:
            ref_date: date | None = d["close_date"] or (
                d["updated_at"].date() if isinstance(d["updated_at"], datetime) else None
            )
            if ref_date is not None:
                ym = ref_date.strftime("%Y-%m")
                if ym in month_buckets:
                    month_buckets[ym]["deals_won"] += 1
                    month_buckets[ym]["revenue_won"] += float(d["value"])

        # 5-stage funnel snapshot (excludes Lost; Lost remains viewable in Deals table)
        funnel = []
        for stage in FUNNEL_STAGES:
            stage_deals = [d for d in all_deals if d["stage"] == stage]
            funnel.append(
                {
                    "stage": stage,
                    "count": len(stage_deals),
                    "value": sum(float(d["value"]) for d in stage_deals),
                    "expected_revenue": sum(
                        float(d["value"]) * (int(d["probability"]) / 100.0) for d in stage_deals
                    ),
                }
            )

        # Follow-ups
        follow_up_rows = conn.execute(
            select(activities)
            .where(
                and_(
                    activities.c.follow_up_date.is_not(None),
                    activities.c.follow_up_done.is_(False),
                )
            )
            .order_by(asc(activities.c.follow_up_date), desc(activities.c.occurred_at))
        )
        overdue: list[dict[str, Any]] = []
        upcoming: list[dict[str, Any]] = []
        for row in follow_up_rows:
            item = _format_activity(row, contact_map, deal_map)
            if item["follow_up_date"] < today:
                overdue.append(item)
            else:
                upcoming.append(item)

        recent_rows = conn.execute(
            select(activities)
            .order_by(desc(activities.c.occurred_at), desc(activities.c.id))
            .limit(12)
        )
        recent_activity = [_format_activity(r, contact_map, deal_map) for r in recent_rows]

        return {
            "kpis": {
                "open_pipeline_value": open_pipeline_value,
                "expected_revenue": expected_revenue,
                "won_deals_count": len(won_deals),
                "won_deals_value": won_deals_value,
                "overdue_follow_ups_count": len(overdue),
            },
            "monthly_won": list(month_buckets.values()),
            "funnel": funnel,
            "follow_ups": {
                "overdue": overdue,
                "upcoming": upcoming,
            },
            "recent_activity": recent_activity,
        }
