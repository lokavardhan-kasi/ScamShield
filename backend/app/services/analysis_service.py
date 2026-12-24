from fastapi import HTTPException

from app.engines import text_engine, url_engine, vision_engine
from app.schemas import (
    AnalysisResponse,
    AnalysisType,
    ImageAnalysisRequest,
    TextAnalysisRequest,
    URLAnalysisRequest,
)


async def analyze_text(request: TextAnalysisRequest) -> AnalysisResponse:
    try:
        result = await text_engine.analyze(request)
    except NotImplementedError as exc:
        raise HTTPException(status_code=501, detail=str(exc)) from exc
    return AnalysisResponse(analysis_type=AnalysisType.TEXT, result=result)


async def analyze_url(request: URLAnalysisRequest) -> AnalysisResponse:
    try:
        result = await url_engine.analyze(request)
    except NotImplementedError as exc:
        raise HTTPException(status_code=501, detail=str(exc)) from exc
    return AnalysisResponse(analysis_type=AnalysisType.URL, result=result)


async def analyze_image(request: ImageAnalysisRequest) -> AnalysisResponse:
    try:
        result = await vision_engine.analyze(request)
    except NotImplementedError as exc:
        raise HTTPException(status_code=501, detail=str(exc)) from exc
    return AnalysisResponse(analysis_type=AnalysisType.IMAGE, result=result)
