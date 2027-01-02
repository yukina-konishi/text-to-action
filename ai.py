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

    data.setdefault("status", "ok")
    data.setdefault("title", "Application Action Plan")
    data.setdefault("overall_flow", [])
    data.setdefault("deadlines", [])
    data.setdefault("checklist_items", [])

    raw_questions = data.get("questions") if isinstance(data.get("questions"), list) else []
    checklist_items = data["checklist_items"] if isinstance(data["checklist_items"], list) else []

    # 1) Keep only well-formed questions with at least 2 valid options
    valid_questions = []
    valid_options_map = {}
    for q in raw_questions:
        if not isinstance(q, dict):
            continue
        q_id = str(q.get("id") or "").strip()
        q_text = str(q.get("text") or "").strip()
        options = q.get("options") if isinstance(q.get("options"), list) else []
        clean_options = [
            {"label": str(o.get("label") or "").strip(), "value": str(o.get("value") or "").strip()}
            for o in options
            if isinstance(o, dict) and str(o.get("label") or "").strip() and str(o.get("value") or "").strip()
        ]
        # Skip "Not sure" if the model accidentally added it
        clean_options = [o for o in clean_options if o["value"].lower() != "not_sure"]
        if q_id and q_text and len(clean_options) >= 2:
            valid_questions.append({"id": q_id, "text": q_text, "options": clean_options})
            valid_options_map[q_id] = {o["value"] for o in clean_options}

    # 2) Clean checklist conditions and track which question IDs are actually used
    used_q_ids = set()
    for item in checklist_items:
        if not isinstance(item, dict):
            continue
        if item.get("is_always_required"):
            continue
        cond_q = str(item.get("condition_q") or "").strip()
        cond_val = str(item.get("condition_val") or "").strip()
        if cond_q in valid_options_map and cond_val in valid_options_map[cond_q]:
            used_q_ids.add(cond_q)
        else:
            # If the condition doesn't match a real question/option, make it always required
            item["is_always_required"] = True
            item["condition_q"] = ""
            item["condition_val"] = ""

    # 3) Drop any unused/unnecessary questions and cap at 5
    filtered_questions = [q for q in valid_questions if q["id"] in used_q_ids][:5]

    data["questions"] = filtered_questions
    data["checklist_items"] = checklist_items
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
                    temperature=0.1,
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