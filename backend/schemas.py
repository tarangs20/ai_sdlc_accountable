"""Pydantic schemas and domain constants for Accountable."""

from __future__ import annotations

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

ContactStatus = Literal["lead", "qualified", "customer"]
DealStage = Literal["New", "Qualified", "Proposal", "Negotiation", "Won", "Lost"]
OpenDealStage = Literal["New", "Qualified", "Proposal", "Negotiation"]
ActivityType = Literal["note", "call", "email", "stage_change"]
ManualActivityType = Literal["note", "call", "email"]

OPEN_STAGES: tuple[str, ...] = ("New", "Qualified", "Proposal", "Negotiation")
FUNNEL_STAGES: tuple[str, ...] = ("New", "Qualified", "Proposal", "Negotiation", "Won")
ALL_STAGES: tuple[str, ...] = ("New", "Qualified", "Proposal", "Negotiation", "Won", "Lost")

STAGE_DEFAULT_PROBABILITY: dict[str, int] = {
    "New": 10,
    "Qualified": 25,
    "Proposal": 50,
    "Negotiation": 75,
    "Won": 100,
    "Lost": 0,
}


def _strip_required(value: str) -> str:
    cleaned = value.strip()
    if not cleaned:
        raise ValueError("Must not be empty")
    return cleaned


def _strip_optional(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    return cleaned or None


class OrganizationCreate(BaseModel):
    name: str
    website: str | None = None
    industry: str | None = None
    notes: str | None = None

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        return _strip_required(v)

    @field_validator("website", "industry", "notes")
    @classmethod
    def clean_optional(cls, v: str | None) -> str | None:
        return _strip_optional(v)


class OrganizationUpdate(BaseModel):
    name: str | None = None
    website: str | None = None
    industry: str | None = None
    notes: str | None = None

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str | None) -> str | None:
        if v is None:
            return None
        return _strip_required(v)

    @field_validator("website", "industry", "notes")
    @classmethod
    def clean_optional(cls, v: str | None) -> str | None:
        return _strip_optional(v)


class ContactCreate(BaseModel):
    name: str
    email: str | None = None
    phone: str | None = None
    job_title: str | None = None
    organization_id: int | None = None
    status: ContactStatus = "lead"

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        return _strip_required(v)

    @field_validator("email", "phone", "job_title")
    @classmethod
    def clean_optional(cls, v: str | None) -> str | None:
        return _strip_optional(v)


class ContactUpdate(BaseModel):
    name: str | None = None
    email: str | None = None
    phone: str | None = None
    job_title: str | None = None
    organization_id: int | None = None
    status: ContactStatus | None = None

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str | None) -> str | None:
        if v is None:
            return None
        return _strip_required(v)

    @field_validator("email", "phone", "job_title")
    @classmethod
    def clean_optional(cls, v: str | None) -> str | None:
        return _strip_optional(v)


class DealCreate(BaseModel):
    name: str
    organization_id: int
    main_contact_id: int | None = None
    stage: DealStage = "New"
    value: float = Field(ge=0)
    probability: int | None = Field(default=None, ge=0, le=100)
    close_date: date | None = None

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        return _strip_required(v)


class DealUpdate(BaseModel):
    name: str | None = None
    organization_id: int | None = None
    main_contact_id: int | None = None
    stage: DealStage | None = None
    value: float | None = Field(default=None, ge=0)
    probability: int | None = Field(default=None, ge=0, le=100)
    close_date: date | None = None

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str | None) -> str | None:
        if v is None:
            return None
        return _strip_required(v)


class DealMove(BaseModel):
    stage: DealStage
    position: int | None = Field(default=None, ge=0)


class ActivityCreate(BaseModel):
    type: ManualActivityType
    contact_id: int | None = None
    deal_id: int | None = None
    description: str
    occurred_at: datetime | None = None
    follow_up_date: date | None = None
    follow_up_done: bool = False

    @field_validator("description")
    @classmethod
    def validate_description(cls, v: str) -> str:
        return _strip_required(v)

    @model_validator(mode="after")
    def validate_target(self) -> "ActivityCreate":
        if self.contact_id is None and self.deal_id is None:
            raise ValueError("An activity must link to at least a contact or a deal")
        return self


class ActivityUpdate(BaseModel):
    type: ManualActivityType | None = None
    contact_id: int | None = None
    deal_id: int | None = None
    description: str | None = None
    occurred_at: datetime | None = None
    follow_up_date: date | None = None
    follow_up_done: bool | None = None

    @field_validator("description")
    @classmethod
    def validate_description(cls, v: str | None) -> str | None:
        if v is None:
            return None
        return _strip_required(v)
