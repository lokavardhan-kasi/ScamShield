from enum import Enum

from pydantic import BaseModel, Field, HttpUrl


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
