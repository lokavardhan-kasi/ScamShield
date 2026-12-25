from fastapi import FastAPI

from app.config import settings
from app.schemas import (
    AnalysisResponse,
    ImageAnalysisRequest,
    TextAnalysisRequest,
    TextModelAnalysisResponse,
    URLAnalysisRequest,
)
from app.services.analysis_service import (
    analyze_image,
    analyze_text,
    analyze_url,
)

app = FastAPI(title=settings.app_name)


@app.get("/health")
async def health_check() -> dict[str, str]:
    return {"status": "ok"}


@app.post(
    f"{settings.api_v1_prefix}/analyze/text",
    response_model=TextModelAnalysisResponse,
)
async def analyze_text_endpoint(
    request: TextAnalysisRequest,
) -> TextModelAnalysisResponse:
    return await analyze_text(request)


@app.post(
    f"{settings.api_v1_prefix}/analyze/url",
    response_model=AnalysisResponse,
)
async def analyze_url_endpoint(
    request: URLAnalysisRequest,
) -> AnalysisResponse:
    return await analyze_url(request)


@app.post(
    f"{settings.api_v1_prefix}/analyze/image",
    response_model=AnalysisResponse,
)
async def analyze_image_endpoint(
    request: ImageAnalysisRequest,
) -> AnalysisResponse:
    return await analyze_image(request)
