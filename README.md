# ApplyBrew

**University applications, step by step.**

ApplyBrew turns long university application pages into a short, simple plan.
It is made for students with dyslexia who apply to Bachelor's, Master's or PhD programmes.

Built for the Code for Humanity hackathon.

## The problem

Application rules are often long, dense, and spread over several pages.
For a student with dyslexia, just finding out what to do can be exhausting.

## What it does

1. **Add your programme page** as a PDF, a link, or pasted text.
2. **Add more pages** if you need to (deadlines, how to apply).
3. **Click the magic wand.**
4. **Answer a few short questions** (at most 5), one per screen.
5. **Get your plan:** steps, deadline calendar, and checklist.

More features:

- Tells you what was **not found** in your pages
- Saves your plans, so you can **open them again**
- **Compares** requirements and deadlines of saved programmes
- A **How to use** guide inside the app

## Designed for easier reading

- Lexend font
- Short sentences in plain English, even if the page is in another language
- One question per screen
- Steps shown as separate cards

## Built with

- Python and Flask
- HTML, CSS and JavaScript
- Google Gemini API
- SQLite
- BeautifulSoup and pypdf

## Run it on your computer

You need Python 3 and a [Gemini API key](https://aistudio.google.com/apikey).

```bash
git clone https://github.com/yukina-konishi/text-to-action.git
cd text-to-action
python -m venv .venv
```

Install the packages.

Windows:

```powershell
.venv\Scripts\python -m pip install -r requirements.txt
```

macOS or Linux:

```bash
.venv/bin/python -m pip install -r requirements.txt
```

Create a file named `.env` in the project folder:

```
GEMINI_API_KEY=your_key_here
```

Start the app.

Windows:

```powershell
.venv\Scripts\python -m flask --app app run
```

macOS or Linux:

```bash
.venv/bin/python -m flask --app app run
```

Open <http://127.0.0.1:5000>.

## Good to know

- AI can make mistakes. **Always check the official university page.**
- The pages you add are sent to Google's Gemini API. Do not add private information.
- Saved plans are stored in a local file (`history.db`). There are no user accounts.
- Some websites and scanned PDFs cannot be read. Paste the text instead.

## AI tools

We used AI tools to help write and debug the code.