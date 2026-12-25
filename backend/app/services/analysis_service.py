import logging

from fastapi import HTTPException

from app.engines import text_engine, url_engine, vision_engine
from app.schemas import (
    AnalysisResponse,
    AnalysisType,
    ImageAnalysisRequest,
    TextAnalysisRequest,
    TextModelAnalysisResponse,
    URLAnalysisRequest,
)

logger = logging.getLogger(__name__)


async def analyze_text(request: TextAnalysisRequest) -> TextModelAnalysisResponse:
    try:
        return await text_engine.analyze(request)
    except text_engine.TextModelLoadError as exc:
        raise HTTPException(
            status_code=503,
            detail="The Text Engine model is unavailable.",
        ) from exc
    except text_engine.TextInputTooLongError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Text Engine inference failed.")
        raise HTTPException(
            status_code=500,
            detail="Text analysis failed.",
        ) from exc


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
