import json
import os
import re
from urllib.parse import urlparse
from urllib.request import Request, urlopen
from dotenv import load_dotenv
from google import genai
from google.genai import errors, types

load_dotenv()

TEMPLATE_PATH = os.path.join(os.path.dirname(__file__), "template.json")
URL_RE = re.compile(r"^https?://\S+$", re.IGNORECASE)


def load_template() -> dict:
    with open(TEMPLATE_PATH, "r", encoding="utf-8") as f:
        return json.load(f)


def fetch_url_text(url: str, max_chars: int = 12000) -> str:
    parsed = urlparse(url.strip())
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        return ""
    req = Request(
        url.strip(),
        headers={"User-Agent": "Mozilla/5.0 (compatible; HackathonBot/1.0)"},
    )
    with urlopen(req, timeout=8) as resp:
        raw = resp.read().decode("utf-8", errors="ignore")
    text = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", raw, flags=re.S | re.I)
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text[:max_chars]


def _normalize_workflow(data: dict, source_label: str) -> dict:
    if not isinstance(data, dict):
        data = {}
    questions = data.get("questions")
    if not isinstance(questions, list):
        questions = []
    data["questions"] = questions[:5]
    data.setdefault("status", "ok")
    data.setdefault("title", source_label or "Application Action Plan")
    data.setdefault("overall_flow", [])
    data.setdefault("deadlines", [])
    data.setdefault("checklist_items", [])
    data["_question_count"] = len(data["questions"])
    return data


def analyze_guidelines(raw_text: str) -> dict:
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        raise ValueError("GEMINI_API_KEY is not set in the .env file.")

    cleaned = (raw_text or "").strip()
    source_note = ""
    if URL_RE.match(cleaned):
        fetched = fetch_url_text(cleaned)
        if fetched:
            source_note = f"Source URL: {cleaned}\n\nExtracted page text:\n{fetched}"
        else:
            source_note = (
                f"Source URL: {cleaned}\n"
                "(Could not fetch page contents automatically. Use only general "
                "application-process questions if needed and clearly mark them as unverified.)"
            )
    else:
        source_note = cleaned

    template = load_template()
    system_instruction = (
        f"{template['system_prompt']}\n\n"
        "IMPORTANT LANGUAGE RULE: Regardless of the language of the input text, "
        "you MUST respond strictly in English. Translate all titles, questions, "
        "option labels, overall flow steps, checklist items, reasons, and deadline labels "
        "into plain English.\n\n"
        "IMPORTANT SPECIFICITY RULE: If the input is only a general university admissions "
        "overview or lists multiple majors without specifying one program/major, set "
        "status to 'not_specific'.\n\n"
        "IMPORTANT: When status is 'ok', always return at least 3 (and at most 5) screening "
        "questions in 'questions' whenever any eligibility, deadline, document, or residency "
        "condition could vary.\n\n"
        f"JSON Schema Example:\n{json.dumps(template['schema'], indent=2)}"
    )

    client = genai.Client(api_key=api_key)
    models = ["gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-3.1-flash-lite"]

    last_error = None
    for model in models:
        try:
            response = client.models.generate_content(
                model=model,
                contents=[f"Here are the application guidelines:\n\n{source_note}"],
                config=types.GenerateContentConfig(
                    system_instruction=system_instruction,
                    response_mime_type="application/json",
                    temperature=0.2,
                ),
            )
            print(f"Used model: {model}", flush=True)
            parsed = json.loads(response.text)
            workflow = _normalize_workflow(parsed, "Application Action Plan")

            # status가 ok인데 질문이 비어있을 때만 1회 재시도
            if workflow.get("status") == "ok" and not workflow["questions"]:
                retry = client.models.generate_content(
                    model=model,
                    contents=[
                        "Convert these guidelines into a workflow AND generate 3-5 "
                        "multiple-choice screening questions in `questions` so users can "
                        "filter their checklist. Remember to write ALL text strictly in English:\n\n"
                        f"{source_note}"
                    ],
                    config=types.GenerateContentConfig(
                        system_instruction=system_instruction,
                        response_mime_type="application/json",
                        temperature=0.3,
                    ),
                )
                workflow = _normalize_workflow(json.loads(retry.text), "Application Action Plan")

            return workflow
        except errors.APIError as e:
            last_error = e
            print(f"{model} failed: {e.code}", flush=True)
            if e.code not in (429, 503) or model == models[-1]:
                raise
        except json.JSONDecodeError as e:
            last_error = e
            print(f"{model} returned invalid JSON: {e}", flush=True)
            if model == models[-1]:
                raise

    raise RuntimeError(f"All models failed: {last_error}")