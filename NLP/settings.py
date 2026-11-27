"""Runtime configuration for the NLP pipeline and API.

Every value can be overridden with an environment variable (or a line in NLP/.env).
The defaults reproduce the setup the lab has been running.
"""
from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")


def _env(name: str, default: str) -> str:
    value = os.environ.get(name, "").strip()
    return value or default


# LLM endpoints and model IDs
# The lab Mac Studio's Ollama listens only on the Mac itself; it is reached through an SSH tunnel on this port
# (CourseEvalApp/start_local.ps1 opens it), so nobody else on the network can use the model.
OLLAMA_URL = _env("OLLAMA_URL", "http://127.0.0.1:11435/api/generate")
OLLAMA_MODEL = _env("OLLAMA_MODEL", "qwen3.6:35b-a3b")  # chosen 2026-11-11 by eval: best score accuracy and fastest locally
# Reasoning ("thinking") for local models: off by default, because it multiplies the time per comment.
# "off", "on", or a level "low" / "medium" / "high" (gpt-oss cannot turn it off, so "off" means "low" there).
OLLAMA_THINK = _env("OLLAMA_THINK", "off").lower()
# Seconds to wait for one local answer (large local models are slower than hosted APIs)
OLLAMA_TIMEOUT = int(_env("OLLAMA_TIMEOUT", "300"))
OPENAI_URL = _env("OPENAI_URL", "https://api.openai.com/v1/chat/completions")
OPENAI_MODEL = _env("OPENAI_MODEL", "gpt-5.6-terra")
# OpenAI list prices in USD per 1M tokens, used to estimate what each run cost.
# Check https://openai.com/api/pricing and update these when prices change.
OPENAI_PRICE_INPUT_PER_M = float(_env("OPENAI_PRICE_INPUT_PER_M", "2.00"))
OPENAI_PRICE_CACHED_INPUT_PER_M = float(_env("OPENAI_PRICE_CACHED_INPUT_PER_M", "0.20"))
OPENAI_PRICE_OUTPUT_PER_M = float(_env("OPENAI_PRICE_OUTPUT_PER_M", "12.00"))

# OCR / text-extraction server used by api.py
OCR_URL = _env("OCR_URL", "http://127.0.0.1:8000/api/extract-text")

# "single": one schema-enforced LLM call per comment (topics + scores together).
# "two_step": the older flow, one classification call then one scoring call per topic.
PIPELINE_MODE = _env("PIPELINE_MODE", "single")

# Drop topic scores whose model confidence is under CONFIDENCE_THRESHOLDS in main.py ("on"/"off")
CONFIDENCE_GATE = _env("CONFIDENCE_GATE", "on").lower() != "off"

# How many LLM calls run at the same time. Hosted APIs handle more; the local Mac Studio fewer.
MAX_PARALLEL_API_CALLS = int(_env("MAX_PARALLEL_API_CALLS", "8"))
MAX_PARALLEL_LOCAL_CALLS = int(_env("MAX_PARALLEL_LOCAL_CALLS", "4"))  # match OLLAMA_NUM_PARALLEL on the Mac

# Reuse earlier LLM answers for identical prompts (same model, same prompt text). "on"/"off"
LLM_CACHE = _env("LLM_CACHE", "on").lower() != "off"
LLM_CACHE_PATH = Path(_env("LLM_CACHE_PATH", str(BASE_DIR / "cache" / "llm_cache.sqlite")))

# API server
API_HOST = _env("API_HOST", "127.0.0.1")
API_PORT = int(_env("API_PORT", "8001"))
ALLOWED_ORIGINS = [o.strip() for o in _env("ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",") if o.strip()]
# Optional shared secret; when set, every request must send it in the X-API-Key header
API_KEY = _env("NLP_API_KEY", "")

# Bump whenever prompts or scoring rules change, so reports can be compared fairly
PROMPT_VERSION = "2026-11-27.1"  # prompt-injection guard rails

MODEL_IDS = {
    "local": OLLAMA_MODEL,
    "openai": OPENAI_MODEL,
}


def model_id_for(model_choice: str) -> str:
    return MODEL_IDS.get(model_choice, OLLAMA_MODEL)


def ollama_think(model: str | None = None) -> bool | str:
    """The value Ollama's "think" field gets for this model."""
    model = (model or OLLAMA_MODEL).lower()
    if OLLAMA_THINK in ("low", "medium", "high"):
        return OLLAMA_THINK
    if model.startswith("gpt-oss"):
        return "high" if OLLAMA_THINK == "on" else "low"
    return OLLAMA_THINK == "on"


def max_parallel_calls(model_choice: str) -> int:
    limit = MAX_PARALLEL_LOCAL_CALLS if model_choice == "local" else MAX_PARALLEL_API_CALLS
    return max(1, limit)
