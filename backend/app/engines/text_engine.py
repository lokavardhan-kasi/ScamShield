import re
from pathlib import Path
from functools import lru_cache

import torch
from transformers import AutoTokenizer, Qwen3_5ForConditionalGeneration
from peft import PeftModel
from starlette.concurrency import run_in_threadpool

from app.schemas import (
    EngineResult,
    TextAnalysisRequest,
    URLAnalysisRequest
)

from app.engines import url_engine


BASE_MODEL = "unsloth/Qwen3.5-0.8B"

ADAPTER_PATH = (
    Path(__file__).resolve().parents[1]
    / "models"
    / "text_adapters"
)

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


@lru_cache(maxsize=1)
def load_model():

    if not ADAPTER_PATH.is_dir():
        raise FileNotFoundError(
            f"Text adapters not found: {ADAPTER_PATH}"
        )

    print("Loading Text Engine...")

    if DEVICE == "cuda":
        dtype = (
            torch.bfloat16
            if torch.cuda.is_bf16_supported()
            else torch.float16
        )
    else:
        dtype = torch.float32

    tokenizer = AutoTokenizer.from_pretrained(
        str(ADAPTER_PATH)
    )

    model = Qwen3_5ForConditionalGeneration.from_pretrained(
        BASE_MODEL,
        dtype=dtype
    )

    model = PeftModel.from_pretrained(
        model,
        str(ADAPTER_PATH),
        is_trainable=False
    )

    model = model.to(DEVICE)
    model.eval()

    if tokenizer.pad_token is None:
        tokenizer.pad_token = tokenizer.eos_token

    print(f"Text Engine loaded successfully on {DEVICE}")

    return model, tokenizer


def extract_urls(message):

    urls = re.findall(
        URL_PATTERN,
        message,
        flags=re.IGNORECASE
    )

    urls = [url.rstrip(".,!?;:)") for url in urls]

    return list(dict.fromkeys(urls))


def remove_urls(message):

    return re.sub(
        URL_PATTERN,
        "",
        message,
        flags=re.IGNORECASE
    ).strip()


@torch.inference_mode()
def predict(text):

    if not text.strip():
        return 0

    model, tokenizer = load_model()

    messages = [
        {
            "role": "system",
            "content": SYSTEM_PROMPT
        },
        {
            "role": "user",
            "content": "Classify this SMS/message:\n" + text
        }
    ]

    inputs = tokenizer.apply_chat_template(
        messages,
        tokenize=True,
        add_generation_prompt=True,
        enable_thinking=False,
        return_tensors="pt",
        return_dict=True
    )

    inputs = {
        key: value.to(DEVICE)
        for key, value in inputs.items()
    }

    prompt_length = inputs["input_ids"].shape[1]

    if prompt_length + MAX_NEW_TOKENS > MAX_SEQ_LENGTH:
        raise ValueError("Input exceeds maximum sequence length")

    generated = model.generate(
        **inputs,
        max_new_tokens=MAX_NEW_TOKENS,
        do_sample=False,
        pad_token_id=tokenizer.pad_token_id
    )

    answer = tokenizer.decode(
        generated[0][prompt_length:],
        skip_special_tokens=True
    ).strip()

    if answer not in {"0", "1", "2", "3", "4"}:
        raise RuntimeError("Invalid text model prediction")

    label = int(answer)

    return 0 if label == 0 else 1


async def analyze(request: TextAnalysisRequest) -> EngineResult:

    message = request.text

    if not isinstance(message, str) or not message.strip():
        raise ValueError("Input message cannot be empty")

    urls = extract_urls(message)

    remaining_text = remove_urls(message)

    text_flag = 0
    url_flag = 0

    if urls:

        for url in urls:

            url_result = await url_engine.analyze(
                URLAnalysisRequest(url=url)
            )

            if url_result.flag not in (0, 1):
                raise RuntimeError("Invalid URL engine prediction")

            url_flag = url_flag | int(url_result.flag)

    if remaining_text:

        text_flag = await run_in_threadpool(
            predict,
            remaining_text
        )

    final_flag = text_flag | url_flag

    return EngineResult(
        flag=final_flag
    )