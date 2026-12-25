import logging
import re
from functools import lru_cache
from pathlib import Path

import torch
from peft import PeftModel
from starlette.concurrency import run_in_threadpool
from transformers import AutoTokenizer, Qwen3_5ForConditionalGeneration

from app.schemas import TextAnalysisRequest, TextModelAnalysisResponse

logger = logging.getLogger(__name__)

BASE_MODEL = "unsloth/Qwen3.5-0.8B"
ADAPTER_PATH = Path(__file__).resolve().parents[1] / "models" / "text_adapters"
DEVICE = "cuda" if torch.cuda.is_available() else "cpu"
MAX_SEQ_LENGTH = 256
MAX_NEW_TOKENS = 5

SYSTEM_PROMPT = (
    "You are ScamShield, a multilingual SMS scam classifier. Understand "
    "English, Telugu, Tenglish, and mixed-language messages. Classify the "
    "message into exactly one category. Return only the numeric label: "
    "0=Legitimate; 1=Impersonation or threats; 2=Financial scams; "
    "3=Banking or KYC phishing; 4=Romance or extortion."
)
URL_PATTERN = r"(?:https?://|www\.)[^\s<>\"']+"


class TextModelLoadError(RuntimeError):
    pass


class TextInputTooLongError(ValueError):
    pass


class TextInferenceError(RuntimeError):
    pass


@lru_cache(maxsize=1)
def load_model():
    try:
        if not ADAPTER_PATH.is_dir():
            raise FileNotFoundError(f"Text adapters not found: {ADAPTER_PATH}")

        if DEVICE == "cuda":
            dtype = torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float16
        else:
            dtype = torch.float32

        tokenizer = AutoTokenizer.from_pretrained(str(ADAPTER_PATH))
        model = Qwen3_5ForConditionalGeneration.from_pretrained(
            BASE_MODEL,
            dtype=dtype,
        )
        model = PeftModel.from_pretrained(model, str(ADAPTER_PATH), is_trainable=False)
        model = model.to(DEVICE)
        model.eval()

        if tokenizer.pad_token is None:
            tokenizer.pad_token = tokenizer.eos_token

        logger.info("Text Engine loaded on %s", DEVICE)
        return model, tokenizer
    except Exception as error:
        logger.exception("Could not load the Text Engine model.")
        raise TextModelLoadError("The Text Engine model could not be loaded.") from error


def extract_urls(message: str) -> list[str]:
    urls = re.findall(URL_PATTERN, message, flags=re.IGNORECASE)
    return list(dict.fromkeys(url.rstrip(".,!?;:)") for url in urls))


@torch.inference_mode()
def predict(text: str) -> int:
    if not text.strip():
        raise ValueError("Input message cannot be blank.")

    model, tokenizer = load_model()
    messages = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": "Classify this SMS/message:\n" + text},
    ]
    inputs = tokenizer.apply_chat_template(
        messages,
        tokenize=True,
        add_generation_prompt=True,
        enable_thinking=False,
        return_tensors="pt",
        return_dict=True,
    )
    inputs = {key: value.to(DEVICE) for key, value in inputs.items()}
    prompt_length = inputs["input_ids"].shape[1]

    if prompt_length + MAX_NEW_TOKENS > MAX_SEQ_LENGTH:
        raise TextInputTooLongError("Input exceeds the model's maximum sequence length.")

    generated = model.generate(
        **inputs,
        max_new_tokens=MAX_NEW_TOKENS,
        do_sample=False,
        pad_token_id=tokenizer.pad_token_id,
    )
    answer = tokenizer.decode(
        generated[0][prompt_length:],
        skip_special_tokens=True,
    ).strip()

    if answer not in {"0", "1", "2", "3", "4"}:
        raise TextInferenceError("The text model returned an invalid class label.")

    return int(answer)


async def analyze(request: TextAnalysisRequest) -> TextModelAnalysisResponse:
    message = request.text
    if not message.strip():
        raise ValueError("Input message cannot be blank.")

    model_label = await run_in_threadpool(predict, message)
    return TextModelAnalysisResponse(
        model_label=model_label,
        contains_urls=bool(extract_urls(message)),
        url_analysis="not_executed",
    )
