"""Realistic sample data seeder for Accountable."""

from __future__ import annotations

from datetime import date, datetime, timedelta

from sqlalchemy import Engine, delete

from backend.db import activities, contacts, create_db_engine, deals, init_db, organizations


def _month_shift(today: date, months_delta: int, day: int = 15) -> date:
    """Return a date shifted by `months_delta` months from `today`."""
    total_months = (today.year * 12 + (today.month - 1)) + months_delta
    year = total_months // 12
    month = (total_months % 12) + 1
    safe_day = min(day, 28)
    return date(year, month, safe_day)


def seed_database(engine: Engine) -> None:
    """Clear existing records and insert deterministic, realistic CRM sample data."""
    today = date.today()
    now = datetime.now().replace(microsecond=0)

    with engine.begin() as conn:
        conn.execute(delete(activities))
        conn.execute(delete(deals))
        conn.execute(delete(contacts))
        conn.execute(delete(organizations))

        org_rows = [
            {
                "name": "Northstar Freight",
                "website": "https://northstarfreight.example.com",
                "industry": "Logistics",
                "notes": "Regional cold-chain carrier expanding warehouse automation.",
                "created_at": now - timedelta(days=140),
                "updated_at": now - timedelta(days=10),
            },
            {
                "name": "Harborview Health",
                "website": "https://harborviewhealth.example.com",
                "industry": "Healthcare",
                "notes": "Outpatient clinic network with 14 locations.",
                "created_at": now - timedelta(days=120),
                "updated_at": now - timedelta(days=6),
            },
            {
                "name": "Redwood Precision",
                "website": "https://redwoodprecision.example.com",
                "industry": "Manufacturing",
                "notes": "CNC parts supplier for aerospace and medical devices.",
                "created_at": now - timedelta(days=110),
                "updated_at": now - timedelta(days=4),
            },
            {
                "name": "Brightleaf Grocers",
                "website": "https://brightleafgrocers.example.com",
                "industry": "Retail",
                "notes": "Specialty grocery group upgrading point-of-sale analytics.",
                "created_at": now - timedelta(days=95),
                "updated_at": now - timedelta(days=3),
            },
            {
                "name": "Clearwater Systems",
                "website": "https://clearwatersystems.example.com",
                "industry": "Software",
                "notes": "B2B compliance software vendor scaling customer onboarding.",
                "created_at": now - timedelta(days=75),
                "updated_at": now - timedelta(days=2),
            },
            {
                "name": "Summit Solar Co",
                "website": "https://summitsolar.example.com",
                "industry": "Energy",
                "notes": "Commercial rooftop solar installer.",
                "created_at": now - timedelta(days=50),
                "updated_at": now - timedelta(days=1),
            },
            {
                "name": "Meridian Packaging",
                "website": "https://meridianpack.example.com",
                "industry": "Manufacturing",
                "notes": "Sustainable corrugated packaging supplier.",
                "created_at": now - timedelta(days=30),
                "updated_at": now - timedelta(days=1),
            },
        ]

        org_ids: list[int] = []
        for row in org_rows:
            res = conn.execute(organizations.insert().values(**row))
            org_ids.append(int(res.inserted_primary_key[0]))

        contact_rows = [
            ("Elena Vance", "elena.vance@northstarfreight.example.com", "(415) 555-0112", "VP of Operations", org_ids[0], "customer"),
            ("Marcus Cole", "marcus.cole@northstarfreight.example.com", "(415) 555-0119", "Fleet Director", org_ids[0], "qualified"),
            ("Priya Nair", "priya.nair@harborviewhealth.example.com", "(206) 555-0141", "Chief Information Officer", org_ids[1], "customer"),
            ("David Kim", "david.kim@harborviewhealth.example.com", "(206) 555-0148", "Clinic Operations Lead", org_ids[1], "qualified"),
            ("Hannah Brooks", "hannah.brooks@redwoodprecision.example.com", "(503) 555-0163", "Plant Manager", org_ids[2], "customer"),
            ("Owen Mercer", "owen.mercer@redwoodprecision.example.com", "(503) 555-0168", "Procurement Specialist", org_ids[2], "lead"),
            ("Sofia Alvarez", "sofia.alvarez@brightleafgrocers.example.com", "(312) 555-0174", "Head of Merchandising", org_ids[3], "qualified"),
            ("Liam O'Connor", "liam.oconnor@brightleafgrocers.example.com", "(312) 555-0179", "IT Director", org_ids[3], "customer"),
            ("Nadia Patel", "nadia.patel@clearwatersystems.example.com", "(617) 555-0182", "VP of Customer Success", org_ids[4], "qualified"),
            ("Caleb Wright", "caleb.wright@clearwatersystems.example.com", "(617) 555-0188", "Finance Controller", org_ids[4], "lead"),
            ("Tessa Morgan", "tessa.morgan@summitsolar.example.com", "(303) 555-0191", "Commercial Sales Lead", org_ids[5], "lead"),
            ("Isaac Chen", "isaac.chen@summitsolar.example.com", "(303) 555-0195", "Operations Manager", org_ids[5], "qualified"),
            ("Rachel Foster", "rachel.foster@meridianpack.example.com", "(404) 555-0133", "Supply Chain Director", org_ids[6], "lead"),
            ("Jordan Bell", "jordan.bell@independent.example.com", "(646) 555-0155", "Independent Consultant", None, "lead"),
        ]

        contact_ids: list[int] = []
        for idx, (name, email, phone, job_title, org_id, status) in enumerate(contact_rows):
            res = conn.execute(
                contacts.insert().values(
                    name=name,
                    email=email,
                    phone=phone,
                    job_title=job_title,
                    organization_id=org_id,
                    status=status,
                    created_at=now - timedelta(days=90 - idx * 4),
                    updated_at=now - timedelta(days=idx % 7),
                )
            )
            contact_ids.append(int(res.inserted_primary_key[0]))

        deal_rows = [
            # Historical Won deals across past months (drives monthly revenue & deals won charts)
            ("Dispatch Analytics Rollout", org_ids[0], contact_ids[0], "Won", 42000, 100, _month_shift(today, -4, 18), 0),
            ("Clinic Intake Portal", org_ids[1], contact_ids[2], "Won", 36000, 100, _month_shift(today, -3, 12), 1),
            ("Shop Floor Inventory Sync", org_ids[2], contact_ids[4], "Won", 28500, 100, _month_shift(today, -3, 24), 2),
            ("POS Margin Tracker", org_ids[3], contact_ids[7], "Won", 31000, 100, _month_shift(today, -2, 14), 3),
            ("Warehouse Telemetry Phase 1", org_ids[0], contact_ids[0], "Won", 54000, 100, _month_shift(today, -1, 10), 4),
            ("Patient Scheduling Upgrade", org_ids[1], contact_ids[2], "Won", 48000, 100, _month_shift(today, 0, max(1, min(today.day, 28))), 5),
            # Historical Lost deals
            ("Legacy ERP Migration", org_ids[2], contact_ids[5], "Lost", 22000, 0, _month_shift(today, -2, 20), 0),
            ("Regional Fleet Tablets", org_ids[5], contact_ids[10], "Lost", 19500, 0, _month_shift(today, -1, 19), 1),
            # Open deals - Negotiation
            ("Cold-Chain Expansion", org_ids[0], contact_ids[1], "Negotiation", 65000, 75, today + timedelta(days=12), 0),
            ("Multi-Site Billing Suite", org_ids[1], contact_ids[3], "Negotiation", 44000, 80, today - timedelta(days=4), 1),  # Late
            # Open deals - Proposal
            ("Storefront Demand Forecast", org_ids[3], contact_ids[6], "Proposal", 38000, 50, today + timedelta(days=21), 0),
            ("Onboarding Playbook Platform", org_ids[4], contact_ids[8], "Proposal", 29000, 50, today - timedelta(days=7), 1),  # Late
            ("Quality Audit Automation", org_ids[2], contact_ids[4], "Proposal", 24000, 60, today + timedelta(days=30), 2),
            # Open deals - Qualified
            ("Commercial Solar Estimator", org_ids[5], contact_ids[11], "Qualified", 32000, 25, today + timedelta(days=38), 0),
            ("Compliance Renewal Module", org_ids[4], contact_ids[9], "Qualified", 21500, 25, today + timedelta(days=45), 1),
            # Open deals - New
            ("Corrugated Box Portal", org_ids[6], contact_ids[12], "New", 27000, 10, today + timedelta(days=52), 0),
            ("Solar Fleet Monitoring", org_ids[5], contact_ids[10], "New", 18000, 10, today - timedelta(days=2), 1),  # Late
        ]

        deal_ids: list[int] = []
        for idx, (name, org_id, contact_id, stage, value, prob, close_dt, pos) in enumerate(deal_rows):
            res = conn.execute(
                deals.insert().values(
                    name=name,
                    organization_id=org_id,
                    main_contact_id=contact_id,
                    stage=stage,
                    value=value,
                    probability=prob,
                    close_date=close_dt,
                    position=pos,
                    created_at=now - timedelta(days=70 - idx * 3),
                    updated_at=now - timedelta(days=idx % 5),
                )
            )
            deal_ids.append(int(res.inserted_primary_key[0]))

        activity_rows = [
            ("call", contact_ids[1], deal_ids[8], "Reviewed cold-chain SLA requirements with fleet team.", now - timedelta(hours=5), today - timedelta(days=2), False),
            ("email", contact_ids[3], deal_ids[9], "Sent revised multi-site pricing schedule for final sign-off.", now - timedelta(days=1), today - timedelta(days=1), False),
            ("note", contact_ids[8], deal_ids[11], "Security questionnaire approved; waiting on legal redlines.", now - timedelta(days=2), today, False),
            ("call", contact_ids[6], deal_ids[10], "Walked through weekly store demand forecast mockup.", now - timedelta(days=3), today + timedelta(days=2), False),
            ("email", contact_ids[11], deal_ids[13], "Shared ROI worksheet for commercial rooftop pipeline.", now - timedelta(days=4), today + timedelta(days=4), False),
            ("note", contact_ids[12], deal_ids[15], "Initial discovery call scheduled after trade show intro.", now - timedelta(days=5), today + timedelta(days=6), False),
            ("call", contact_ids[0], deal_ids[4], "Completed Phase 1 telemetry handoff with operations.", now - timedelta(days=8), today - timedelta(days=5), True),
            ("email", contact_ids[2], deal_ids[5], "Confirmed go-live checklist for all 14 clinics.", now - timedelta(days=6), None, False),
            ("stage_change", contact_ids[1], deal_ids[8], "Moved from Proposal to Negotiation", now - timedelta(days=4), None, False),
            ("stage_change", contact_ids[2], deal_ids[5], "Moved from Negotiation to Won", now - timedelta(days=2), None, False),
            ("note", contact_ids[13], None, "Met Jordan at regional SaaS meetup; potential referral partner.", now - timedelta(days=7), today + timedelta(days=10), False),
            ("call", contact_ids[10], deal_ids[16], "Left voicemail regarding fleet monitoring pilot.", now - timedelta(days=3), today - timedelta(days=3), False),
            ("email", contact_ids[4], deal_ids[12], "Sent quality audit workflow diagram and sample compliance PDF.", now - timedelta(days=9), today + timedelta(days=3), False),
            ("stage_change", contact_ids[6], deal_ids[10], "Moved from Qualified to Proposal", now - timedelta(days=10), None, False),
            ("call", contact_ids[9], deal_ids[14], "Confirmed annual compliance renewal scope with finance.", now - timedelta(days=11), today + timedelta(days=8), False),
            ("note", contact_ids[5], deal_ids[6], "Prospect paused ERP migration until next fiscal year.", now - timedelta(days=14), None, False),
            ("stage_change", contact_ids[5], deal_ids[6], "Moved from Proposal to Lost", now - timedelta(days=13), None, False),
            ("email", contact_ids[0], deal_ids[0], "Delivered executive adoption metrics from rollout.", now - timedelta(days=16), today - timedelta(days=12), True),
            ("call", contact_ids[7], deal_ids[3], "Verified POS margin dashboard export with store managers.", now - timedelta(days=18), None, False),
            ("note", contact_ids[1], deal_ids[8], "Drafted warehouse hardware rollout schedule for review.", now - timedelta(days=12), today + timedelta(days=1), False),
            ("stage_change", contact_ids[10], deal_ids[7], "Moved from Qualified to Lost", now - timedelta(days=20), None, False),
            ("email", contact_ids[12], deal_ids[15], "Followed up with packaging portal demo recording.", now - timedelta(days=2), today + timedelta(days=5), False),
        ]

        for act_type, contact_id, deal_id, desc, occurred_at, follow_up_dt, done in activity_rows:
            conn.execute(
                activities.insert().values(
                    type=act_type,
                    contact_id=contact_id,
                    deal_id=deal_id,
                    description=desc,
                    occurred_at=occurred_at,
                    follow_up_date=follow_up_dt,
                    follow_up_done=done,
                    created_at=occurred_at,
                    updated_at=occurred_at,
                )
            )


if __name__ == "__main__":
    engine = create_db_engine()
    init_db(engine, auto_seed=False)
    seed_database(engine)
    print("Database seeded with sample data.")
