import io
import re
import time
import os
import json
import sqlite3
import requests
from bs4 import BeautifulSoup
from pypdf import PdfReader
from flask import Flask, render_template, request, jsonify
from ai import analyze_guidelines

app = Flask(__name__)
DB_PATH = os.path.join(app.root_path, "history.db")


def init_db():
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                data_json TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """
        )
        conn.commit()


def plan_key(data: dict):
    """Same university + programme + degree means it is the same application."""
    parts = [
        re.sub(r"[\W_]+", "", str(data.get(name) or "").casefold())
        for name in ("university", "programme", "degree")
    ]
    return tuple(parts) if all(parts) else None


def save_to_history(title: str, data: dict) -> int:
    key = plan_key(data)
    with sqlite3.connect(DB_PATH) as conn:
        # remove older copies of the same application, then save the newest one
        if key:
            for row_id, data_json in conn.execute("SELECT id, data_json FROM history").fetchall():
                if plan_key(json.loads(data_json)) == key:
                    conn.execute("DELETE FROM history WHERE id = ?", (row_id,))
        cur = conn.execute(
            "INSERT INTO history (title, data_json) VALUES (?, ?)",
            (title, json.dumps(data, ensure_ascii=False)),
        )
        conn.commit()
        return cur.lastrowid


def extract_text_from_url(url: str) -> str:
    resp = requests.get(url, timeout=10)
    resp.raise_for_status()
    if "pdf" in resp.headers.get("Content-Type", ""):
        return extract_text_from_pdf(io.BytesIO(resp.content))
    soup = BeautifulSoup(resp.text, "html.parser")
    for tag in soup(["script", "style", "nav", "footer"]):
        tag.decompose()
    return soup.get_text(separator="\n", strip=True)[:20000]


def extract_text_from_pdf(file_stream) -> str:
    reader = PdfReader(file_stream)
    pages = [page.extract_text() or "" for page in reader.pages]
    return "\n".join(pages)[:20000]


def fail(message, code=400):
    return jsonify({"error": message}), code


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/sample", methods=["GET"])
def get_sample():
    sample_path = os.path.join(app.root_path, "static", "sample.json")
    with open(sample_path, "r", encoding="utf-8") as f:
        return jsonify(json.load(f))


@app.route("/api/analyze", methods=["POST"])
def analyze():
    start = time.time()
    pdf = request.files.get("pdf_file")
    url = request.form.get("url_input", "").strip()
    text = request.form.get("text_input", "").strip()

    has_pdf = bool(pdf and pdf.filename)
    has_url = bool(url)
    has_text = bool(text)

    # 단일 입력만 허용
    filled_count = sum([has_pdf, has_url, has_text])
    if filled_count == 0:
        return fail("Please upload a PDF, enter a link, or paste text.")
    if filled_count > 1:
        return fail("Please provide only ONE input at a time (PDF, URL, or Text).")

    try:
        if has_pdf:
            main_text = extract_text_from_pdf(pdf.stream)
        elif has_url:
            main_text = extract_text_from_url(url)
        else:
            main_text = text
    except Exception as e:
        print(e, flush=True)
        return fail("We couldn't read that file or link. Try pasting the text instead.")

    sources = [("PROGRAMME PAGE", main_text)]
    for field, label in [("extra_deadlines", "DEADLINES PAGE"), ("extra_admission", "ADMISSION PAGE")]:
        value = request.form.get(field, "").strip()
        if not value:
            continue
        try:
            if re.fullmatch(r"https?://\S+", value):
                value = extract_text_from_url(value)
        except Exception as e:
            print(e, flush=True)
            return fail(f"We couldn't read the {label.lower()} link. Try pasting its text instead.")
        sources.append((label, value))

    # each page gets a fair share of the text limit
    limit = 30000 // len(sources)
    raw_text = "\n\n".join(f"=== {label} ===\n{body[:limit]}" for label, body in sources)

    print(f"Reading input: {time.time() - start:.1f}s, {len(raw_text)} characters", flush=True)

    if sum(len(body.strip()) for _, body in sources) < 40:
        if has_pdf:
            return fail("We found very little text in this PDF. It may be scanned, so try pasting the text.")
        if has_url:
            return fail("We found very little text on this page. Try copying the text and pasting it.")
        return fail("This text is too short or doesn't have enough information.")

    try:
        start = time.time()
        parsed = analyze_guidelines(raw_text)
        print(f"AI: {time.time() - start:.1f}s", flush=True)
    except Exception as e:
        print(e, flush=True)
        return fail("The AI couldn't answer just now. Please try again in a few minutes.", 500)

    status = parsed.get("status")
    if status == "not_application":
        return fail("This doesn't look like a university application. Try a Bachelor's, Master's or PhD admission page.", 422)
    if status == "mismatch":
        return fail("These pages seem to be about different universities or degree levels. Use pages for one programme.", 422)
    if status == "not_specific":
        return fail(
            "This input doesn't specify a particular program or major. "
            "Please provide the admissions page or document for the specific major you want to apply to.",
            422,
        )
    if status == "not_enough_info" or not parsed.get("checklist_items"):
        return fail("There isn't enough information to make a plan.", 422)

    # AI가 생성한 간략한 제목으로 DB에 자동 저장
    names = [str(parsed.get(n) or "").strip() for n in ("programme", "degree", "university")]
    auto_title = " · ".join(n for n in names if n) or (parsed.get("title") or "Untitled Application Plan").strip()
    # keep what the user typed, so a saved plan can be opened and completed later
    parsed["_sources"] = {
        "url_input": url if has_url else "",
        # a file box can't be refilled, so keep the text from the PDF instead
        "text_input": main_text[:20000] if has_pdf else text,
        "extra_deadlines": request.form.get("extra_deadlines", "").strip(),
        "extra_admission": request.form.get("extra_admission", "").strip(),
    }
    history_id = save_to_history(auto_title, parsed)
    parsed["_history_id"] = history_id

    return jsonify(parsed)


@app.route("/api/history/<int:item_id>/answers", methods=["POST"])
def save_answers(item_id):
    answers = request.get_json(silent=True)
    if not isinstance(answers, dict):
        return jsonify({"error": "Invalid answers."}), 400
    with sqlite3.connect(DB_PATH) as conn:
        row = conn.execute("SELECT data_json FROM history WHERE id = ?", (item_id,)).fetchone()
        if not row:
            return jsonify({"error": "Not found."}), 404
        data = json.loads(row[0])
        data["_answers"] = answers
        conn.execute(
            "UPDATE history SET data_json = ? WHERE id = ?",
            (json.dumps(data, ensure_ascii=False), item_id),
        )
        conn.commit()
    return jsonify({"ok": True})


@app.route("/api/history", methods=["GET"])
def get_history():
    with sqlite3.connect(DB_PATH) as conn:
        conn.row_factory = sqlite3.Row
        rows = conn.execute(
            "SELECT id, title, data_json, created_at FROM history ORDER BY id DESC"
        ).fetchall()

    items = []
    for row in rows:
        items.append(
            {
                "id": row["id"],
                "title": row["title"],
                "created_at": row["created_at"],
                "data": json.loads(row["data_json"]),
            }
        )
    return jsonify(items)


@app.route("/api/history/<int:item_id>", methods=["DELETE"])
def delete_history(item_id: int):
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute("DELETE FROM history WHERE id = ?", (item_id,))
        conn.commit()
    return jsonify({"deleted": True, "id": item_id})


init_db()

if __name__ == "__main__":
    app.run(debug=True, port=5000)