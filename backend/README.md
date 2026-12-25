# Text Engine

The `POST /api/v1/analyze/text` endpoint accepts a non-blank `text` string and
returns the trained model's numeric class label without deriving a risk score
or combining it with URL analysis:

| Label | Model prompt class |
| --- | --- |
| 0 | Legitimate |
| 1 | Impersonation or threats |
| 2 | Financial scams |
| 3 | Banking or KYC phishing |
| 4 | Romance or extortion |

The response also reports whether the message matched the engine's URL pattern
and sets `url_analysis` to `not_executed`. The text model classifies the
submitted text, including any embedded URL; URL analysis is a separate,
unavailable engine and is not invoked by this endpoint.

## Dependencies and hardware

Use Python 3.11 or newer. `requirements.txt` pins the validated model stack:
PyTorch 2.6.0, Transformers 5.3.0, and PEFT 0.22.0. CPU inference is supported
using FP32 and does not require CUDA. The model has approximately 0.8 billion
parameters; plan for several GiB of RAM in addition to the cached model files.

For an NVIDIA CUDA 12.4 environment, install the matching PyTorch wheel, then
install the remaining backend dependencies:

```powershell
python -m pip install torch==2.6.0 --index-url https://download.pytorch.org/whl/cu124
python -m pip install fastapi uvicorn transformers==5.3.0 peft==0.22.0
```

The exact deployment's CUDA driver, device memory, and inference performance
must be validated on that host. CUDA is optional; the engine selects it when
`torch.cuda.is_available()` is true and otherwise uses CPU.

## Model files and cache

The trained LoRA adapter and tokenizer are stored in
`app/models/text_adapters/`. The base model, `unsloth/Qwen3.5-0.8B`, is not
stored in this repository. Transformers downloads it from the Hugging Face Hub
on first inference and caches it in the standard Hugging Face cache directory
(typically `~/.cache/huggingface/hub`, configurable with `HF_HOME`). Ensure the
runtime has network access on first use or pre-populate that cache. Do not
commit base-model weights.

The first request loads and caches the model in the process. Model load errors
return HTTP 503; inputs exceeding the model sequence limit return HTTP 422;
inference failures return HTTP 500. Invalid/blank request bodies are rejected
by FastAPI/Pydantic with HTTP 422.

Run backend tests from this directory after installing
`requirements-test.txt`:

```powershell
python -m pytest
```
