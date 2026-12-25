import asyncio

import pytest
import torch
from fastapi.testclient import TestClient

from app import main
from app.engines import text_engine, url_engine
from app.schemas import TextAnalysisRequest, TextModelAnalysisResponse

client = TestClient(main.app)


@pytest.fixture(autouse=True)
def clear_model_cache():
    text_engine.load_model.cache_clear()
    yield
    text_engine.load_model.cache_clear()


@pytest.mark.parametrize(
    ("message", "label"),
    [
        ("Your appointment is confirmed for Tuesday.", 0),
        ("Police say you are under digital arrest; stay on this call.", 1),
        ("Transfer ₹5000 immediately to receive your prize.", 2),
        ("Update your bank KYC today or your account will be blocked.", 3),
        ("Send the private photos or I will share them publicly.", 4),
    ],
)
def test_prediction_preserves_each_model_class(monkeypatch, message, label):
    class FakeTokenizer:
        pad_token_id = 0

        def apply_chat_template(self, messages, **kwargs):
            assert messages[0]["role"] == "system"
            assert message in messages[1]["content"]
            return {"input_ids": torch.tensor([[10, 11]])}

        def decode(self, tokens, skip_special_tokens):
            assert skip_special_tokens
            return str(label)

    class FakeModel:
        def generate(self, input_ids, **kwargs):
            return torch.cat((input_ids, torch.tensor([[label]])), dim=1)

    monkeypatch.setattr(
        text_engine,
        "load_model",
        lambda: (FakeModel(), FakeTokenizer()),
    )

    assert text_engine.predict(message) == label


def test_model_loader_loads_local_adapter_and_caches(monkeypatch, tmp_path):
    calls = []

    class FakeTokenizer:
        pad_token = None
        eos_token = "eos"

    class FakeModel:
        def to(self, device):
            calls.append(("device", device))
            return self

        def eval(self):
            calls.append(("eval",))
            return self

    model = FakeModel()
    tokenizer = FakeTokenizer()
    monkeypatch.setattr(text_engine, "ADAPTER_PATH", tmp_path)
    monkeypatch.setattr(
        text_engine.AutoTokenizer,
        "from_pretrained",
        lambda path: calls.append(("tokenizer", path)) or tokenizer,
    )
    monkeypatch.setattr(
        text_engine.Qwen3_5ForConditionalGeneration,
        "from_pretrained",
        classmethod(
            lambda cls, model_name, **kwargs: calls.append(
                ("base", model_name, kwargs["dtype"])
            )
            or model
        ),
    )
    monkeypatch.setattr(
        text_engine.PeftModel,
        "from_pretrained",
        staticmethod(lambda base_model, path, **kwargs: calls.append(("adapter", path)) or base_model),
    )

    assert text_engine.load_model() == (model, tokenizer)
    assert text_engine.load_model() == (model, tokenizer)
    assert tokenizer.pad_token == "eos"
    assert [call[0] for call in calls].count("base") == 1
    assert ("adapter", str(tmp_path)) in calls


def test_model_loading_failure_is_classified_and_retried(monkeypatch, tmp_path):
    monkeypatch.setattr(text_engine, "ADAPTER_PATH", tmp_path)
    monkeypatch.setattr(
        text_engine.AutoTokenizer,
        "from_pretrained",
        lambda path: (_ for _ in ()).throw(OSError("hub unavailable")),
    )

    with pytest.raises(text_engine.TextModelLoadError):
        text_engine.load_model()

    assert text_engine.load_model.cache_info().currsize == 0


def test_async_text_inference_reports_model_label_and_does_not_call_url_engine(
    monkeypatch,
):
    calls = []

    def fake_predict(message):
        calls.append(message)
        return 3

    async def fail_if_called(request):
        raise AssertionError("URL engine must not be invoked by text analysis.")

    monkeypatch.setattr(text_engine, "predict", fake_predict)
    monkeypatch.setattr(url_engine, "analyze", fail_if_called)

    result = asyncio.run(
        text_engine.analyze(
            TextAnalysisRequest(text="Your bank KYC is overdue: https://example.invalid")
        )
    )

    assert result == TextModelAnalysisResponse(
        model_label=3,
        contains_urls=True,
        url_analysis="not_executed",
    )
    assert calls == ["Your bank KYC is overdue: https://example.invalid"]


def test_text_endpoint_returns_model_level_response(monkeypatch):
    monkeypatch.setattr(text_engine, "predict", lambda message: 4)

    response = client.post(
        "/api/v1/analyze/text",
        json={"text": "Threatening to publish private photos."},
    )

    assert response.status_code == 200
    assert response.json() == {
        "model_label": 4,
        "contains_urls": False,
        "url_analysis": "not_executed",
    }


@pytest.mark.parametrize(
    ("body", "expected_status"),
    [
        ({"text": ""}, 422),
        ({"text": "   "}, 422),
        ({}, 422),
    ],
)
def test_text_endpoint_rejects_invalid_requests(body, expected_status):
    response = client.post("/api/v1/analyze/text", json=body)
    assert response.status_code == expected_status


def test_text_endpoint_reports_model_load_failure(monkeypatch):
    def fail_to_predict(message):
        raise text_engine.TextModelLoadError("load failed")

    monkeypatch.setattr(text_engine, "predict", fail_to_predict)
    response = client.post("/api/v1/analyze/text", json={"text": "A message to classify"})

    assert response.status_code == 503


def test_text_endpoint_reports_overlength_input(monkeypatch):
    def fail_to_predict(message):
        raise text_engine.TextInputTooLongError("too long")

    monkeypatch.setattr(text_engine, "predict", fail_to_predict)
    response = client.post("/api/v1/analyze/text", json={"text": "A message to classify"})

    assert response.status_code == 422


def test_text_endpoint_reports_inference_failure(monkeypatch):
    def fail_to_predict(message):
        raise RuntimeError("model failed")

    monkeypatch.setattr(text_engine, "predict", fail_to_predict)
    response = client.post("/api/v1/analyze/text", json={"text": "A message to classify"})

    assert response.status_code == 500
