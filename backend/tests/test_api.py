"""API and business-rule tests for Accountable backend."""

from __future__ import annotations

from datetime import date, datetime, timedelta

from sqlalchemy import func, select

from backend.db import activities, contacts, create_db_engine, deals, init_db, organizations


def test_health_and_seeded_dashboard(client):
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}

    all_deals = client.get("/api/deals").json()
    open_deals = [d for d in all_deals if d["stage"] not in ("Won", "Lost")]
    won_deals = [d for d in all_deals if d["stage"] == "Won"]
    lost_deals = [d for d in all_deals if d["stage"] == "Lost"]
    assert len(lost_deals) >= 1

    dash = client.get("/api/dashboard").json()
    assert dash["kpis"]["open_pipeline_value"] == sum(d["value"] for d in open_deals)
    assert dash["kpis"]["expected_revenue"] == sum(
        d["value"] * (d["probability"] / 100.0) for d in open_deals
    )
    assert dash["kpis"]["won_deals_count"] == len(won_deals)
    assert dash["kpis"]["won_deals_value"] == sum(d["value"] for d in won_deals)

    # 6-month trend includes Won deals only (not Lost)
    assert len(dash["monthly_won"]) == 6
    monthly_count = sum(m["deals_won"] for m in dash["monthly_won"])
    assert monthly_count == len(won_deals)

    # 5-stage funnel excludes Lost
    assert [s["stage"] for s in dash["funnel"]] == [
        "New",
        "Qualified",
        "Proposal",
        "Negotiation",
        "Won",
    ]
    assert all(s["stage"] != "Lost" for s in dash["funnel"])
    assert sum(s["count"] for s in dash["funnel"]) == len(all_deals) - len(lost_deals)

    # Follow-ups strictly split by local today and exclude done items
    today_iso = date.today().isoformat()
    assert len(dash["follow_ups"]["overdue"]) >= 1
    assert len(dash["follow_ups"]["upcoming"]) >= 1
    assert dash["kpis"]["overdue_follow_ups_count"] == len(dash["follow_ups"]["overdue"])
    assert all(a["follow_up_date"] < today_iso and not a["follow_up_done"] for a in dash["follow_ups"]["overdue"])
    assert all(a["follow_up_date"] >= today_iso and not a["follow_up_done"] for a in dash["follow_ups"]["upcoming"])


def test_seed_invariants_and_idempotent_init_db(tmp_path):
    db_file = tmp_path / "seed_check.db"
    engine = create_db_engine(db_file)
    init_db(engine, auto_seed=True)

    today = date.today()
    with engine.connect() as conn:
        org_count = conn.execute(select(func.count()).select_from(organizations)).scalar_one()
        contact_rows = list(conn.execute(select(contacts)))
        deal_rows = list(conn.execute(select(deals)))
        act_rows = list(conn.execute(select(activities)))

    assert 6 <= org_count <= 8
    assert 14 <= len(contact_rows) <= 16
    assert {c.status for c in contact_rows} == {"lead", "qualified", "customer"}
    assert 15 <= len(deal_rows) <= 18
    assert {d.stage for d in deal_rows} == {"New", "Qualified", "Proposal", "Negotiation", "Won", "Lost"}
    late_open = [
        d for d in deal_rows if d.stage not in ("Won", "Lost") and d.close_date and d.close_date < today
    ]
    assert len(late_open) >= 2
    assert len(act_rows) >= 20
    assert {a.type for a in act_rows} == {"note", "call", "email", "stage_change"}
    assert any(a.follow_up_date and not a.follow_up_done and a.follow_up_date < today for a in act_rows)
    assert any(a.follow_up_date and not a.follow_up_done and a.follow_up_date >= today for a in act_rows)

    # Non-empty DB must not re-seed on restart
    with engine.begin() as conn:
        conn.execute(organizations.insert().values(
            name="Persisted Restart Org",
            website=None,
            industry="Test",
            notes=None,
            created_at=datetime.now(),
            updated_at=datetime.now(),
        ))
    init_db(engine, auto_seed=True)
    with engine.connect() as conn:
        names = [r.name for r in conn.execute(select(organizations.c.name))]
    assert "Persisted Restart Org" in names


def test_organization_crud_search_sort_and_cascade_delete_impact(client):
    created = client.post(
        "/api/organizations",
        json={"name": "Acme Robotics", "industry": "Robotics", "website": "https://acme.example.com"},
    )
    assert created.status_code == 201
    org_id = created.json()["id"]

    # Edit & search & sort
    patched = client.patch(f"/api/organizations/{org_id}", json={"industry": "Automation"})
    assert patched.status_code == 200
    assert patched.json()["industry"] == "Automation"

    searched = client.get("/api/organizations", params={"search": "Acme"}).json()
    assert [o["name"] for o in searched] == ["Acme Robotics"]
    sorted_desc = client.get("/api/organizations", params={"sort": "name", "dir": "desc"}).json()
    names = [o["name"] for o in sorted_desc]
    assert names == sorted(names, reverse=True)

    c_res = client.post(
        "/api/contacts",
        json={"name": "Ada Lovelace", "organization_id": org_id, "status": "qualified"},
    )
    assert c_res.status_code == 201
    contact_id = c_res.json()["id"]

    d_res = client.post(
        "/api/deals",
        json={
            "name": "Arm Assembly Pilot",
            "organization_id": org_id,
            "main_contact_id": contact_id,
            "value": 50000,
        },
    )
    assert d_res.status_code == 201
    deal_id = d_res.json()["id"]
    assert d_res.json()["stage"] == "New"
    assert d_res.json()["probability"] == 10

    # Dual-linked activity must only be counted once in delete-impact
    a_res = client.post(
        "/api/activities",
        json={"type": "call", "contact_id": contact_id, "deal_id": deal_id, "description": "Intro call"},
    )
    assert a_res.status_code == 201

    detail = client.get(f"/api/organizations/{org_id}").json()
    assert [c["id"] for c in detail["contacts"]] == [contact_id]
    assert [d["id"] for d in detail["deals"]] == [deal_id]

    impact = client.get(f"/api/organizations/{org_id}/delete-impact").json()
    assert impact == {"contacts": 1, "deals": 1, "activities": 1}

    del_res = client.delete(f"/api/organizations/{org_id}")
    assert del_res.status_code == 204
    assert client.get(f"/api/organizations/{org_id}").status_code == 404
    assert client.get(f"/api/contacts/{contact_id}").status_code == 404
    assert client.get(f"/api/deals/{deal_id}").status_code == 404


def test_contact_crud_filter_and_delete_unlinks_deals_and_deletes_dual_activity(client):
    org_id = client.post("/api/organizations", json={"name": "Beta Corp"}).json()["id"]
    contact = client.post(
        "/api/contacts", json={"name": "Samira Khan", "organization_id": org_id}
    ).json()
    assert contact["status"] == "lead"
    contact_id = contact["id"]

    # Status filter + search
    leads = client.get("/api/contacts", params={"status": "lead", "search": "Samira"}).json()
    assert [c["id"] for c in leads] == [contact_id]
    customers = client.get("/api/contacts", params={"status": "customer", "search": "Samira"}).json()
    assert customers == []

    deal_id = client.post(
        "/api/deals",
        json={
            "name": "Annual License",
            "organization_id": org_id,
            "main_contact_id": contact_id,
            "value": 12000,
        },
    ).json()["id"]
    # Dual-linked activity (contact + deal) should still be deleted when contact is deleted
    client.post(
        "/api/activities",
        json={
            "type": "note",
            "contact_id": contact_id,
            "deal_id": deal_id,
            "description": "Dual-linked follow-up note",
        },
    )

    impact = client.get(f"/api/contacts/{contact_id}/delete-impact").json()
    assert impact == {"deals_unlinked": 1, "activities": 1}

    assert client.delete(f"/api/contacts/{contact_id}").status_code == 204
    deal = client.get(f"/api/deals/{deal_id}").json()
    assert deal["main_contact_id"] is None
    assert deal["activities"] == []


def test_deal_probability_override_patch_and_move_stage_side_effects(client):
    org_id = client.post("/api/organizations", json={"name": "Gamma Labs"}).json()["id"]
    contact_id = client.post(
        "/api/contacts", json={"name": "Chris Park", "organization_id": org_id}
    ).json()["id"]
    deal = client.post(
        "/api/deals",
        json={
            "name": "Lab Automation",
            "organization_id": org_id,
            "main_contact_id": contact_id,
            "value": 40000,
        },
    ).json()
    deal_id = deal["id"]
    assert deal["probability"] == 10

    # Manual probability override is kept while stage stays New
    updated = client.patch(f"/api/deals/{deal_id}", json={"probability": 35}).json()
    assert updated["probability"] == 35

    # PATCH stage change resets probability to 25 and logs stage_change on deal & contact
    patched_stage = client.patch(f"/api/deals/{deal_id}", json={"stage": "Qualified"}).json()
    assert patched_stage["stage"] == "Qualified"
    assert patched_stage["probability"] == 25
    assert any(
        a["type"] == "stage_change"
        and a["contact_id"] == contact_id
        and a["description"] == "Moved from New to Qualified"
        for a in patched_stage["activities"]
    )

    # Moving via /move to Proposal resets probability to 50 and logs stage change activity
    moved = client.post(f"/api/deals/{deal_id}/move", json={"stage": "Proposal", "position": 0}).json()
    assert moved["stage"] == "Proposal"
    assert moved["probability"] == 50
    assert any(
        a["type"] == "stage_change" and a["description"] == "Moved from Qualified to Proposal"
        for a in moved["activities"]
    )

    # Moving to Won sets probability to 100 and close_date to today
    won = client.post(f"/api/deals/{deal_id}/move", json={"stage": "Won"}).json()
    assert won["stage"] == "Won"
    assert won["probability"] == 100
    assert won["close_date"] == date.today().isoformat()

    # Close date remains editable afterward
    custom_date = (date.today() - timedelta(days=5)).isoformat()
    edited_close = client.patch(f"/api/deals/{deal_id}", json={"close_date": custom_date}).json()
    assert edited_close["close_date"] == custom_date

    # Moving to Lost resets probability to 0, sets close_date to today, and remains in GET /api/deals
    lost = client.post(f"/api/deals/{deal_id}/move", json={"stage": "Lost"}).json()
    assert lost["stage"] == "Lost"
    assert lost["probability"] == 0
    assert lost["close_date"] == date.today().isoformat()
    listed_ids = [d["id"] for d in client.get("/api/deals").json()]
    assert deal_id in listed_ids


def test_deals_sort_close_date_puts_nulls_last(client):
    org_id = client.post("/api/organizations", json={"name": "Sort Co"}).json()["id"]
    undated = client.post(
        "/api/deals",
        json={"name": "ZZ Undated Deal", "organization_id": org_id, "value": 5000, "close_date": None},
    ).json()["id"]
    late = client.post(
        "/api/deals",
        json={
            "name": "AA Late Deal",
            "organization_id": org_id,
            "value": 6000,
            "close_date": "2019-01-01",
        },
    ).json()["id"]

    asc_rows = client.get("/api/deals", params={"sort": "close_date", "dir": "asc"}).json()
    asc_ids = [d["id"] for d in asc_rows]
    assert asc_ids[0] == late
    assert asc_rows[-1]["close_date"] is None
    assert asc_ids[-1] == undated

    desc_rows = client.get("/api/deals", params={"sort": "close_date", "dir": "desc"}).json()
    desc_ids = [d["id"] for d in desc_rows]
    assert desc_rows[-1]["close_date"] is None
    assert desc_ids[-1] == undated


def test_pipeline_reorder_persists_within_column_without_stage_change(client):
    org_id = client.post("/api/organizations", json={"name": "Order Co"}).json()["id"]
    d1 = client.post("/api/deals", json={"name": "First", "organization_id": org_id, "stage": "New", "value": 1000, "probability": 42}).json()["id"]
    d2 = client.post("/api/deals", json={"name": "Second", "organization_id": org_id, "stage": "New", "value": 2000}).json()["id"]
    d3 = client.post("/api/deals", json={"name": "Third", "organization_id": org_id, "stage": "New", "value": 3000}).json()["id"]

    # Move Third to position 0 in New; First keeps probability override and no stage_change is logged
    moved = client.post(f"/api/deals/{d3}/move", json={"stage": "New", "position": 0}).json()
    assert not any(a["type"] == "stage_change" for a in moved["activities"])
    new_deals = client.get("/api/deals", params={"stage": "New", "sort": "position", "dir": "asc"}).json()
    ids = [d["id"] for d in new_deals]
    assert ids.index(d3) == 0
    assert ids.index(d1) < ids.index(d2)
    assert client.get(f"/api/deals/{d1}").json()["probability"] == 42


def test_activities_crud_occurred_at_validation_and_404s(client):
    # Validation failures
    assert client.post("/api/activities", json={"type": "note", "description": "Orphan"}).status_code == 422
    assert client.post("/api/organizations", json={"name": "   "}).status_code == 422
    org_id = client.post("/api/organizations", json={"name": "Val Co"}).json()["id"]
    assert client.post("/api/deals", json={"name": "Neg", "organization_id": org_id, "value": -10}).status_code == 422
    assert client.post("/api/deals", json={"name": "BadProb", "organization_id": org_id, "value": 100, "probability": 101}).status_code == 422

    # 404s on unknown IDs including delete-impact endpoints
    assert client.get("/api/organizations/999999/delete-impact").status_code == 404
    assert client.get("/api/contacts/999999/delete-impact").status_code == 404
    assert client.get("/api/deals/999999/delete-impact").status_code == 404

    contact_id = client.post("/api/contacts", json={"name": "Follow Up Person"}).json()["id"]
    initial_time = "2026-12-20T09:30:00"
    act = client.post(
        "/api/activities",
        json={
            "type": "email",
            "contact_id": contact_id,
            "description": "Send proposal",
            "occurred_at": initial_time,
            "follow_up_date": date.today().isoformat(),
        },
    ).json()
    assert act["follow_up_done"] is False
    assert act["occurred_at"].startswith("2026-12-20T09:30")

    # Cannot unlink both contact_id and deal_id
    orphan_patch = client.patch(f"/api/activities/{act['id']}", json={"contact_id": None})
    assert orphan_patch.status_code == 422

    # Edit type, description, occurred_at, follow_up_done
    edited_time = "2026-12-21T14:15:00"
    edited = client.patch(
        f"/api/activities/{act['id']}",
        json={
            "type": "call",
            "description": "Called to confirm proposal",
            "occurred_at": edited_time,
            "follow_up_done": True,
        },
    ).json()
    assert edited["type"] == "call"
    assert edited["description"] == "Called to confirm proposal"
    assert edited["occurred_at"].startswith("2026-12-21T14:15")
    assert edited["follow_up_done"] is True

    # Delete activity
    assert client.delete(f"/api/activities/{act['id']}").status_code == 204
    contact_detail = client.get(f"/api/contacts/{contact_id}").json()
    assert contact_detail["activities"] == []
