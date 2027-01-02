import json
import os

from dotenv import load_dotenv
from google import genai
from google.genai import errors, types

load_dotenv()

TEMPLATE_PATH = os.path.join(os.path.dirname(__file__), "template.json")
MODELS = ["gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-3.1-flash-lite"]


def load_template() -> dict:
    with open(TEMPLATE_PATH, "r", encoding="utf-8") as f:
        return json.load(f)


def _normalize_workflow(data: dict) -> dict:
    if not isinstance(data, dict):
        data = {}
    questions = data.get("questions")
    data["questions"] = questions[:5] if isinstance(questions, list) else []
    data.setdefault("status", "ok")
    data.setdefault("title", "Application Action Plan")
    data.setdefault("overall_flow", [])
    data.setdefault("deadlines", [])
    data.setdefault("checklist_items", [])
    return data


def analyze_guidelines(raw_text: str) -> dict:
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        raise ValueError("GEMINI_API_KEY is not set in the .env file.")

    template = load_template()
    system_instruction = (
        f"{template['system_prompt']}\n\n"
        f"JSON Schema Example:\n{json.dumps(template['schema'], indent=2)}"
    )

    client = genai.Client(
        api_key=api_key,
        http_options=types.HttpOptions(timeout=60000),  # 60 seconds
    )
    
    for model in MODELS:
        try:
            response = client.models.generate_content(
                model=model,
                contents=[f"Here are the application guidelines:\n\n{raw_text}"],
                config=types.GenerateContentConfig(
                    system_instruction=system_instruction,
                    response_mime_type="application/json",
                    temperature=0.2,
                ),
            )
            print(f"Used model: {model}", flush=True)
            return _normalize_workflow(json.loads(response.text))
        except errors.APIError as e:
            print(f"{model} failed: {e.code}", flush=True)
            if e.code not in (429, 503) or model == MODELS[-1]:
                raise
        except json.JSONDecodeError as e:
            print(f"{model} returned invalid JSON: {e}", flush=True)
            if model == MODELS[-1]:
                raise