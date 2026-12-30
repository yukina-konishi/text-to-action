import io
import time
import os
import json
import requests
from bs4 import BeautifulSoup
from pypdf import PdfReader
from flask import Flask, render_template, request, jsonify
from ai import analyze_guidelines

app = Flask(__name__)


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

    try:
        if pdf and pdf.filename:
            raw_text = extract_text_from_pdf(pdf.stream)
        elif url:
            raw_text = extract_text_from_url(url)
        elif text:
            raw_text = text[:20000]
        else:
            return fail("Please upload a PDF, enter a link, or paste text.")
    except Exception as e:
        print(e, flush=True)
        return fail("We couldn't read that file or link. Try pasting the text instead.")

    print(f"Reading input: {time.time() - start:.1f}s, {len(raw_text)} characters", flush=True)

    if len(raw_text.strip()) < 40:
        if pdf and pdf.filename:
            return fail("We found very little text in this PDF. It may be scanned, so try pasting the text.")
        if url:
            return fail("We found very little text on this page. Try copying the text and pasting it.")
        return fail("This text is too short. Add the requirements, steps or deadlines.")

    try:
        start = time.time()
        parsed = analyze_guidelines(raw_text)
        print(f"AI: {time.time() - start:.1f}s", flush=True)
    except Exception as e:
        print(e, flush=True)
        return fail("The AI couldn't answer just now. Please try again in a few minutes.", 500)

    status = parsed.get("status")
    if status == "not_application":
        return fail("This doesn't look like an application guide. Try a page about applying or registering.", 422)
    if status == "not_enough_info" or not parsed.get("checklist_items"):
        return fail("There isn't enough information here. Add the page with the requirements, steps or deadlines.", 422)

    return jsonify(parsed)


if __name__ == "__main__":
    app.run(debug=True, port=5000)