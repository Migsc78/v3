from __future__ import annotations

from datetime import date
from decimal import Decimal
from enum import Enum
from typing import Generic, Literal, TypeVar

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

T = TypeVar("T")


class EvidenceSource(str, Enum):
    OCR = "ocr"
    MRZ = "mrz"
    DIGITAL_PDF = "digital_pdf"
    MANUAL = "manual"
    HEURISTIC = "heuristic"


class BoundingBox(BaseModel):
    model_config = ConfigDict(extra="forbid")

    x1: float
    y1: float
    x2: float
    y2: float

    @model_validator(mode="after")
    def validate_coordinates(self) -> "BoundingBox":
        if self.x2 <= self.x1 or self.y2 <= self.y1:
            raise ValueError("bounding box coordinates must increase")
        return self


class EvidenceSpan(BaseModel):
    model_config = ConfigDict(extra="forbid")

    source: EvidenceSource
    text: str = Field(min_length=1)
    page: int | None = Field(default=None, ge=1)
    bbox: BoundingBox | None = None

    @field_validator("text")
    @classmethod
    def normalize_text(cls, value: str) -> str:
        return " ".join(value.split())


class ExtractedField(BaseModel, Generic[T]):
    model_config = ConfigDict(extra="forbid")

    value: T | None = None
    confidence: float = Field(ge=0.0, le=1.0)
    evidence: list[EvidenceSpan] = Field(default_factory=list)

    @property
    def is_present(self) -> bool:
        return self.value is not None


class BaseExtractionSchema(BaseModel):
    model_config = ConfigDict(extra="forbid")

    schema_version: Literal["1.0"] = "1.0"


class PassportExtractionSchema(BaseExtractionSchema):
    doc_type: Literal["passport"] = "passport"

    full_name: ExtractedField[str]
    document_number: ExtractedField[str]
    nationality: ExtractedField[str]
    date_of_birth: ExtractedField[date]
    issue_date: ExtractedField[date]
    expiry_date: ExtractedField[date]
    issuing_authority: ExtractedField[str]

    sex: ExtractedField[str] | None = None
    place_of_birth: ExtractedField[str] | None = None

    @field_validator("document_number")
    @classmethod
    def normalize_document_number(cls, field: ExtractedField[str]) -> ExtractedField[str]:
        if field.value is not None:
            cleaned = field.value.replace(" ", "").upper()
            if len(cleaned) < 5:
                raise ValueError("document number too short")
            field.value = cleaned
        return field

    @model_validator(mode="after")
    def validate_dates(self) -> "PassportExtractionSchema":
        dob = self.date_of_birth.value
        issue = self.issue_date.value
        expiry = self.expiry_date.value

        if dob and issue and dob >= issue:
            raise ValueError("date_of_birth must be before issue_date")
        if issue and expiry and expiry <= issue:
            raise ValueError("expiry_date must be after issue_date")
        return self


class WillExtractionSchema(BaseExtractionSchema):
    doc_type: Literal["will"] = "will"

    testator: ExtractedField[str]
    execution_date: ExtractedField[date]
    executors: ExtractedField[list[str]]
    substitute_executors: ExtractedField[list[str]] | None = None
    guardians: ExtractedField[list[str]] | None = None
    beneficiaries: ExtractedField[list[str]]
    specific_gifts: ExtractedField[list[str]] | None = None
    residue_clause: ExtractedField[str]
    witness_names: ExtractedField[list[str]] | None = None

    @field_validator(
        "executors",
        "substitute_executors",
        "guardians",
        "beneficiaries",
        "specific_gifts",
        "witness_names",
    )
    @classmethod
    def normalize_string_lists(
        cls, field: ExtractedField[list[str]] | None
    ) -> ExtractedField[list[str]] | None:
        if field is None or field.value is None:
            return field
        cleaned = [item.strip() for item in field.value if item and item.strip()]
        if field.value and not cleaned:
            raise ValueError("list field cannot be empty when provided")
        field.value = cleaned
        return field

    @model_validator(mode="after")
    def validate_required_lists(self) -> "WillExtractionSchema":
        if self.executors.value is not None and len(self.executors.value) == 0:
            raise ValueError("executors must include at least one name")
        if self.beneficiaries.value is not None and len(self.beneficiaries.value) == 0:
            raise ValueError("beneficiaries must include at least one name")
        return self


class PolicyStatus(str, Enum):
    ACTIVE = "active"
    LAPSED = "lapsed"
    PENDING = "pending"
    PAID_UP = "paid_up"
    CANCELLED = "cancelled"
    UNKNOWN = "unknown"


class LifeInsuranceExtractionSchema(BaseExtractionSchema):
    doc_type: Literal["life_insurance"] = "life_insurance"

    insurer: ExtractedField[str]
    policy_number: ExtractedField[str]
    policy_type: ExtractedField[str]
    policy_owner: ExtractedField[str]
    lives_assured: ExtractedField[list[str]]
    beneficiaries: ExtractedField[list[str]]
    premium_amount: ExtractedField[Decimal]
    premium_frequency: ExtractedField[str]
    sum_assured: ExtractedField[Decimal]
    effective_date: ExtractedField[date]
    renewal_date: ExtractedField[date] | None = None
    status: ExtractedField[PolicyStatus]

    riders: ExtractedField[list[str]] | None = None
    term_end_date: ExtractedField[date] | None = None

    @field_validator("policy_number")
    @classmethod
    def normalize_policy_number(cls, field: ExtractedField[str]) -> ExtractedField[str]:
        if field.value is not None:
            field.value = field.value.replace(" ", "").upper()
        return field

    @field_validator("premium_frequency")
    @classmethod
    def validate_frequency(cls, field: ExtractedField[str]) -> ExtractedField[str]:
        if field.value is not None:
            normalized = field.value.strip().lower()
            allowed = {"monthly", "quarterly", "semi-annual", "annual", "single"}
            if normalized not in allowed:
                raise ValueError("unsupported premium frequency")
            field.value = normalized
        return field

    @field_validator("lives_assured", "beneficiaries", "riders")
    @classmethod
    def normalize_people_lists(
        cls, field: ExtractedField[list[str]] | None
    ) -> ExtractedField[list[str]] | None:
        if field is None or field.value is None:
            return field
        field.value = [item.strip() for item in field.value if item and item.strip()]
        return field

    @model_validator(mode="after")
    def validate_policy_dates(self) -> "LifeInsuranceExtractionSchema":
        effective = self.effective_date.value
        renewal = self.renewal_date.value if self.renewal_date else None
        term_end = self.term_end_date.value if self.term_end_date else None

        if renewal and effective and renewal <= effective:
            raise ValueError("renewal_date must be after effective_date")
        if term_end and effective and term_end <= effective:
            raise ValueError("term_end_date must be after effective_date")
        return self
