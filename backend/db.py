"""SQLAlchemy Core database schema and engine management for Accountable."""

from __future__ import annotations

import os
from pathlib import Path

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    Engine,
    Float,
    ForeignKey,
    Integer,
    MetaData,
    String,
    Table,
    Text,
    create_engine,
    event,
    select,
    func,
)

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DB_PATH = REPO_ROOT / "accountable.db"

metadata = MetaData()

organizations = Table(
    "organizations",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("name", String(255), nullable=False),
    Column("website", String(500), nullable=True),
    Column("industry", String(255), nullable=True),
    Column("notes", Text, nullable=True),
    Column("created_at", DateTime, nullable=False),
    Column("updated_at", DateTime, nullable=False),
)

contacts = Table(
    "contacts",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("name", String(255), nullable=False),
    Column("email", String(255), nullable=True),
    Column("phone", String(100), nullable=True),
    Column("job_title", String(255), nullable=True),
    Column(
        "organization_id",
        Integer,
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=True,
    ),
    Column("status", String(32), nullable=False, server_default="lead"),
    Column("created_at", DateTime, nullable=False),
    Column("updated_at", DateTime, nullable=False),
    CheckConstraint(
        "status IN ('lead', 'qualified', 'customer')",
        name="ck_contacts_status",
    ),
)

deals = Table(
    "deals",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("name", String(255), nullable=False),
    Column(
        "organization_id",
        Integer,
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
    ),
    Column(
        "main_contact_id",
        Integer,
        ForeignKey("contacts.id", ondelete="SET NULL"),
        nullable=True,
    ),
    Column("stage", String(32), nullable=False, server_default="New"),
    Column("value", Float, nullable=False),
    Column("probability", Integer, nullable=False),
    Column("close_date", Date, nullable=True),
    Column("position", Integer, nullable=False, server_default="0"),
    Column("created_at", DateTime, nullable=False),
    Column("updated_at", DateTime, nullable=False),
    CheckConstraint(
        "stage IN ('New', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost')",
        name="ck_deals_stage",
    ),
    CheckConstraint("value >= 0", name="ck_deals_value_non_negative"),
    CheckConstraint(
        "probability >= 0 AND probability <= 100",
        name="ck_deals_probability_range",
    ),
)

activities = Table(
    "activities",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("type", String(32), nullable=False),
    Column(
        "contact_id",
        Integer,
        ForeignKey("contacts.id", ondelete="CASCADE"),
        nullable=True,
    ),
    Column(
        "deal_id",
        Integer,
        ForeignKey("deals.id", ondelete="CASCADE"),
        nullable=True,
    ),
    Column("description", Text, nullable=False),
    Column("occurred_at", DateTime, nullable=False),
    Column("follow_up_date", Date, nullable=True),
    Column("follow_up_done", Boolean, nullable=False, server_default="0"),
    Column("created_at", DateTime, nullable=False),
    Column("updated_at", DateTime, nullable=False),
    CheckConstraint(
        "type IN ('note', 'call', 'email', 'stage_change')",
        name="ck_activities_type",
    ),
    CheckConstraint(
        "contact_id IS NOT NULL OR deal_id IS NOT NULL",
        name="ck_activities_target",
    ),
)


def get_db_path() -> Path:
    """Return the configured SQLite database file path."""
    override = os.environ.get("ACCOUNTABLE_DB_PATH")
    if override:
        return Path(override)
    return DEFAULT_DB_PATH


def create_db_engine(db_path: Path | None = None) -> Engine:
    """Create a SQLAlchemy Core engine configured for SQLite with foreign keys."""
    path = db_path or get_db_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    engine = create_engine(
        f"sqlite:///{path}",
        connect_args={"check_same_thread": False},
        future=True,
    )

    @event.listens_for(engine, "connect")
    def _enable_sqlite_foreign_keys(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    return engine


def init_db(engine: Engine, auto_seed: bool = True) -> None:
    """Create tables if needed and seed sample data on an empty database."""
    metadata.create_all(engine)
    if not auto_seed:
        return
    with engine.connect() as conn:
        org_count = conn.execute(select(func.count()).select_from(organizations)).scalar_one()
        contact_count = conn.execute(select(func.count()).select_from(contacts)).scalar_one()
        deal_count = conn.execute(select(func.count()).select_from(deals)).scalar_one()
    if org_count == 0 and contact_count == 0 and deal_count == 0:
        from backend.seed import seed_database

        seed_database(engine)
