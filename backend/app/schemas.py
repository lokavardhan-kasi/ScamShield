from enum import Enum
from typing import Literal

from pydantic import BaseModel, Field, HttpUrl, field_validator


class AnalysisType(str, Enum):
    TEXT = "text"
    URL = "url"
    IMAGE = "image"


class RiskLevel(str, Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class TextAnalysisRequest(BaseModel):
    text: str = Field(min_length=1, description="Text content to analyze.")

    @field_validator("text")
    @classmethod
    def reject_blank_text(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Text content must not be blank.")
        return value


TextModelLabel = Literal[0, 1, 2, 3, 4]


class TextModelAnalysisResponse(BaseModel):
    model_label: TextModelLabel = Field(
        description=(
            "Classifier output: 0=Legitimate; 1=Impersonation or threats; "
            "2=Financial scams; 3=Banking or KYC phishing; "
            "4=Romance or extortion."
        )
    )
    contains_urls: bool = Field(
        description="Whether the submitted text contains a URL matching the engine URL pattern."
    )
    url_analysis: Literal["not_executed"] = Field(
        description="URL analysis is not performed by this endpoint."
    )


class URLAnalysisRequest(BaseModel):
    url: HttpUrl


class ImageAnalysisRequest(BaseModel):
    image_url: HttpUrl


class EngineResult(BaseModel):
    risk_score: float = Field(ge=0, le=100)
    risk_level: RiskLevel
    category: str
    findings: list[str]
    recommendations: list[str]


class AnalysisResponse(BaseModel):
    analysis_type: AnalysisType
    result: EngineResult
