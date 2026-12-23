"""FastAPI application and REST routes for Accountable."""

from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI, Query, Response
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import Engine

from backend import services
from backend.db import create_db_engine, init_db
from backend.schemas import (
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


def create_app(engine: Engine | None = None, auto_seed: bool = True) -> FastAPI:
    """Create and configure the FastAPI application."""
    db_engine = engine or create_db_engine()

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        init_db(db_engine, auto_seed=auto_seed)
        yield

    app = FastAPI(title="Accountable CRM API", version="0.1.0", lifespan=lifespan)
    app.state.engine = db_engine

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/api/health")
    def health():
        return {"status": "ok"}

    @app.get("/api/dashboard")
    def dashboard():
        return services.get_dashboard(app.state.engine)

    # Organizations
    @app.get("/api/organizations")
    def list_organizations(
        search: str | None = Query(default=None),
        sort: str = Query(default="name"),
        dir: str = Query(default="asc"),
    ):
        return services.list_organizations(app.state.engine, search=search, sort=sort, dir=dir)

    @app.post("/api/organizations", status_code=201)
    def create_organization(payload: OrganizationCreate):
        return services.create_organization(app.state.engine, payload)

    @app.get("/api/organizations/{org_id}")
    def get_organization(org_id: int):
        return services.get_organization(app.state.engine, org_id)

    @app.patch("/api/organizations/{org_id}")
    def update_organization(org_id: int, payload: OrganizationUpdate):
        return services.update_organization(app.state.engine, org_id, payload)

    @app.get("/api/organizations/{org_id}/delete-impact")
    def organization_delete_impact(org_id: int):
        return services.get_organization_delete_impact(app.state.engine, org_id)

    @app.delete("/api/organizations/{org_id}", status_code=204)
    def delete_organization(org_id: int):
        services.delete_organization(app.state.engine, org_id)
        return Response(status_code=204)

    # Contacts
    @app.get("/api/contacts")
    def list_contacts(
        search: str | None = Query(default=None),
        status: str | None = Query(default=None),
        sort: str = Query(default="name"),
        dir: str = Query(default="asc"),
    ):
        return services.list_contacts(
            app.state.engine, search=search, status=status, sort=sort, dir=dir
        )

    @app.post("/api/contacts", status_code=201)
    def create_contact(payload: ContactCreate):
        return services.create_contact(app.state.engine, payload)

    @app.get("/api/contacts/{contact_id}")
    def get_contact(contact_id: int):
        return services.get_contact(app.state.engine, contact_id)

    @app.patch("/api/contacts/{contact_id}")
    def update_contact(contact_id: int, payload: ContactUpdate):
        return services.update_contact(app.state.engine, contact_id, payload)

    @app.get("/api/contacts/{contact_id}/delete-impact")
    def contact_delete_impact(contact_id: int):
        return services.get_contact_delete_impact(app.state.engine, contact_id)

    @app.delete("/api/contacts/{contact_id}", status_code=204)
    def delete_contact(contact_id: int):
        services.delete_contact(app.state.engine, contact_id)
        return Response(status_code=204)

    # Deals
    @app.get("/api/deals")
    def list_deals(
        search: str | None = Query(default=None),
        stage: str | None = Query(default=None),
        sort: str = Query(default="close_date"),
        dir: str = Query(default="asc"),
    ):
        return services.list_deals(
            app.state.engine, search=search, stage=stage, sort=sort, dir=dir
        )

    @app.post("/api/deals", status_code=201)
    def create_deal(payload: DealCreate):
        return services.create_deal(app.state.engine, payload)

    @app.get("/api/deals/{deal_id}")
    def get_deal(deal_id: int):
        return services.get_deal(app.state.engine, deal_id)

    @app.patch("/api/deals/{deal_id}")
    def update_deal(deal_id: int, payload: DealUpdate):
        return services.update_deal(app.state.engine, deal_id, payload)

    @app.post("/api/deals/{deal_id}/move")
    def move_deal(deal_id: int, payload: DealMove):
        return services.move_deal(app.state.engine, deal_id, payload)

    @app.get("/api/deals/{deal_id}/delete-impact")
    def deal_delete_impact(deal_id: int):
        return services.get_deal_delete_impact(app.state.engine, deal_id)

    @app.delete("/api/deals/{deal_id}", status_code=204)
    def delete_deal(deal_id: int):
        services.delete_deal(app.state.engine, deal_id)
        return Response(status_code=204)

    # Activities
    @app.post("/api/activities", status_code=201)
    def create_activity(payload: ActivityCreate):
        return services.create_activity(app.state.engine, payload)

    @app.patch("/api/activities/{activity_id}")
    def update_activity(activity_id: int, payload: ActivityUpdate):
        return services.update_activity(app.state.engine, activity_id, payload)

    @app.delete("/api/activities/{activity_id}", status_code=204)
    def delete_activity(activity_id: int):
        services.delete_activity(app.state.engine, activity_id)
        return Response(status_code=204)

    return app


app = create_app()
