# Cold Call Co-Pilot 📞

An intelligent real-time cold call coaching screen that keeps sales representatives grounded in a structured 5-stage call workflow with live AI objection handling powered by Google Gemini.

---

## 🚀 Key Features

* **Structured 5-Stage Playbook**: Guides callers step-by-step through *Opener / Hook*, *Problem Hook*, *Value Proposition*, *Objection Handling*, and *Closing / Next Step* with clear goals and traps to avoid.
* **Live AI Coach (Gemini)**: Analyzes what the prospect just said and returns concise, actionable guidance (*Trap*, *What to Say*, *Next Step*).
* **Call & Stage Logging**: Persists call sessions, prospect reactions, stage transitions, and AI guidance in SQLite.
* **Live Timeline & Quick Notes**: Tracks timestamped call events and caller notes in real time.

---

## 🛠️ Tech Stack

* **Backend**: Python, Flask, Flask-CORS, SQLite, Google GenAI SDK (`google-genai`), Gunicorn
* **Frontend**: HTML5, Tailwind CSS (CDN), Vanilla JavaScript

---

## 📂 Project Structure

```text
cold-call-copilot/
├── backend/
│   ├── app.py              # Flask REST API & Gemini coaching endpoint
│   ├── requirements.txt    # Python dependencies
│   └── .env.example        # Sample environment variables
├── frontend/
│   ├── index.html          # Live call screen UI
│   └── app.js              # Stage workflow, API integration & timeline logic
├── schema.sql              # SQLite database schema
├── .gitignore              # Git ignore rules
└── README.md               # Project documentation
```

---

## ⚙️ Local Setup

### 1. Backend
```bash
cd backend
pip install -r requirements.txt
cp .env.example .env
# Add your GEMINI_API_KEY in .env
python app.py
```
The API runs at `http://127.0.0.1:5000`.

### 2. Frontend
Serve `frontend/` with any static server (or open `frontend/index.html` in your browser):
```bash
cd frontend
python -m http.server 5500
```
When opened locally (`localhost`, `127.0.0.1`, or `file://`), the frontend automatically connects to `http://127.0.0.1:5000`. When deployed, it routes to the hosted Render API.

---

## 🔌 API Endpoints

* `GET /health` — Service health check
* `POST /api/calls` — Start a new call session
* `GET /api/calls` — List recent calls
* `GET /api/calls/<id>` — Retrieve a call and its stage logs
* `POST /api/calls/<id>/stage` — Log stage progress and AI guidance
* `POST /api/ai-assist` — Generate live Gemini coaching advice
* `POST /api/calls/<id>/end` — Close a call with its outcome

---

## 🌐 Deployment Links

* **Frontend**: `https://cold-call-copilot-frontend.vercel.app`
* **Backend Health Endpoint**:
  ```bash
  curl -X GET https://cold-call-copilot-api.onrender.com/health
  ```
