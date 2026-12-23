"""
ORI Two Souls Guardrail LoRA v2.3 — Modal Serverless GPU (vLLM Multi-LoRA)

Serves `Qwen/Qwen2.5-7B-Instruct` + `DDDD4xori/ori-qwen25-7b-two-souls-lora`
over an OpenAI-compatible `/v1/chat/completions` endpoint with scale-to-zero
(`scaledown_window=180` -> $0 idle cost, covered by Modal's $30/mo free credits).

Setup & deploy (4 commands):
  1. modal setup
  2. modal secret create ori-lora-api-key ORI_CUSTOM_LORA_API_KEY=<strong-random-key>
  3. modal deploy examples/modal_ori_lora_vllm.py
  4. In public-portal/:
       npx wrangler secret put ORI_CUSTOM_LORA_ENDPOINT   # paste the https://...modal.run URL
       npx wrangler secret put ORI_CUSTOM_LORA_API_KEY    # paste the same <strong-random-key>

Verify:
  curl -sS https://ori-sovereign-portal.chanathep-b.workers.dev/v1/chat/completions \
    -H "content-type: application/json" \
    -d '{"model":"ori/two-souls-guardrail-v2.3","messages":[{"role":"user","content":"อธิบาย PDPA บทบาทผู้ควบคุมข้อมูลสั้นๆ"}]}'
  # Response header X-ORI-Live-LoRA-Weights should be "true" and X-ORI-Backend "modal-serverless-lora-vllm".
"""

import os
import subprocess
import modal

MINUTES = 60
VLLM_PORT = 8000
BASE_MODEL = "Qwen/Qwen2.5-7B-Instruct"
LORA_REPO = "DDDD4xori/ori-qwen25-7b-two-souls-lora"
LORA_ALIAS = "ori-two-souls-v23"

vllm_image = (
    modal.Image.debian_slim(python_version="3.12")
    .pip_install(
        "vllm>=0.7.0",
        "huggingface_hub[hf_transfer]",
    )
    .env({"HF_HUB_ENABLE_HF_TRANSFER": "1"})
)

app = modal.App("ori-two-souls-lora-vllm")

hf_cache_vol = modal.Volume.from_name("ori-hf-cache", create_if_missing=True)
vllm_cache_vol = modal.Volume.from_name("ori-vllm-cache", create_if_missing=True)


@app.function(
    image=vllm_image,
    gpu="L4",  # 24 GB VRAM, native bfloat16, ~$0.80/hr billed per second (~37 hrs/mo in $30 free credit)
    scaledown_window=3 * MINUTES,
    timeout=10 * MINUTES,
    volumes={
        "/root/.cache/huggingface": hf_cache_vol,
        "/root/.cache/vllm": vllm_cache_vol,
    },
    secrets=[modal.Secret.from_name("ori-lora-api-key")],
)
@modal.concurrent(max_inputs=16)
@modal.web_server(port=VLLM_PORT, startup_timeout=10 * MINUTES)
def serve():
    api_key = os.environ.get("ORI_CUSTOM_LORA_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError(
            "ORI_CUSTOM_LORA_API_KEY is required. Create the Modal secret with:\n"
            "  modal secret create ori-lora-api-key ORI_CUSTOM_LORA_API_KEY=<strong-random-key>"
        )

    cmd = [
        "vllm",
        "serve",
        BASE_MODEL,
        "--host",
        "0.0.0.0",
        "--port",
        str(VLLM_PORT),
        "--api-key",
        api_key,
        "--dtype",
        "bfloat16",
        "--max-model-len",
        "8192",
        "--gpu-memory-utilization",
        "0.90",
        "--enforce-eager",
        "--enable-lora",
        "--max-loras",
        "2",
        "--max-lora-rank",
        "32",
        "--lora-modules",
        f"{LORA_ALIAS}={LORA_REPO}",
    ]
    subprocess.Popen(cmd)
