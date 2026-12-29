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
    soup = BeautifulSoup(resp.text, "html.parser")
    for tag in soup(["script", "style", "nav", "footer"]):
        tag.decompose()
    return soup.get_text(separator="\n", strip=True)[:20000]


def extract_text_from_pdf(file_stream) -> str:
    reader = PdfReader(file_stream)
    pages = [page.extract_text() or "" for page in reader.pages]
    return "\n".join(pages)[:20000]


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
    # raw_text = ""
    start = time.time()
    raw_text = ""

    if "pdf_file" in request.files and request.files["pdf_file"].filename != "":
        raw_text = extract_text_from_pdf(request.files["pdf_file"].stream)
    elif request.form.get("url_input", "").strip():
        try:
            raw_text = extract_text_from_url(request.form.get("url_input").strip())
        except Exception as e:
            return jsonify({"error": f"Failed to load URL: {str(e)}"}), 400
    elif request.form.get("text_input", "").strip():
        raw_text = request.form.get("text_input").strip()[:20000]
    else:
        return jsonify({"error": "Please upload a PDF file, enter a URL, or paste text."}), 400

        print(f"Reading input: {time.time() - start:.1f}s, {len(raw_text)} characters", flush=True)

    try:
        start = time.time()
        parsed = analyze_guidelines(raw_text)
        print(f"AI: {time.time() - start:.1f}s", flush=True)
        return jsonify(parsed)
    except Exception as e:
        print(e, flush=True)
        return jsonify({"error": "The AI is busy right now. Your text is still here, so try again in a few minutes."}), 500

if __name__ == "__main__":
    app.run(debug=True, port=5000)