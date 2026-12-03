import os
import sqlite3
from flask import Flask, request, jsonify
from flask_cors import CORS
from dotenv import load_dotenv

load_dotenv()

app = Flask(__name__)
# Enable CORS for all routes and origins
CORS(app, resources={r"/*": {"origins": "*"}})

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.getenv('DB_PATH', os.path.join(BASE_DIR, 'database.db'))


def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


# Automatically create tables if they do not exist
def setup_database():
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS calls (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            prospect_name TEXT NOT NULL,
            company_name TEXT,
            phone TEXT,
            current_stage TEXT DEFAULT 'Opener',
            outcome TEXT DEFAULT 'In Progress',
            follow_up_notes TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS stage_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            call_id INTEGER NOT NULL,
            stage_name TEXT NOT NULL,
            caller_notes TEXT,
            prospect_reaction TEXT,
            ai_guidance TEXT,
            logged_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (call_id) REFERENCES calls (id)
        )
    ''')
    conn.commit()
    conn.close()
    print("Database tables verified and ready.")


setup_database()


# Health Check Endpoint
@app.route('/health', methods=['GET'])
def health():
    return jsonify({"status": "healthy", "service": "Cold Call Co-pilot API"}), 200


# 1. Start Call
@app.route('/api/calls', methods=['POST'])
def start_call():
    try:
        data = request.get_json(force=True, silent=True) or {}
        prospect_name = (data.get('prospect_name') or 'Prospect').strip() or 'Prospect'
        company_name = (data.get('company_name') or 'Company').strip()
        phone = (data.get('phone') or '').strip()

        conn = get_db()
        cursor = conn.cursor()
        cursor.execute(
            "INSERT INTO calls (prospect_name, company_name, phone, current_stage) VALUES (?, ?, ?, 'Opener')",
            (prospect_name, company_name, phone)
        )
        conn.commit()
        call_id = cursor.lastrowid
        conn.close()
        return jsonify({"call_id": call_id, "stage": "Opener"}), 201
    except Exception as e:
        print(f"Error in start_call: {e}")
        return jsonify({"error": str(e)}), 500


# List Recent Calls
@app.route('/api/calls', methods=['GET'])
def list_calls():
    try:
        conn = get_db()
        rows = conn.execute(
            "SELECT id, prospect_name, company_name, phone, current_stage, outcome, follow_up_notes, created_at "
            "FROM calls ORDER BY id DESC LIMIT 50"
        ).fetchall()
        conn.close()
        return jsonify({"calls": [dict(r) for r in rows]}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


# Get Call Details & Stage Logs
@app.route('/api/calls/<int:call_id>', methods=['GET'])
def get_call(call_id):
    try:
        conn = get_db()
        call_row = conn.execute("SELECT * FROM calls WHERE id = ?", (call_id,)).fetchone()
        if not call_row:
            conn.close()
            return jsonify({"error": "Call not found"}), 404
        logs = conn.execute(
            "SELECT * FROM stage_logs WHERE call_id = ? ORDER BY id ASC",
            (call_id,)
        ).fetchall()
        conn.close()
        return jsonify({"call": dict(call_row), "stage_logs": [dict(l) for l in logs]}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


# 2. Log Stage Notes
@app.route('/api/calls/<int:call_id>/stage', methods=['POST'])
def log_stage(call_id):
    try:
        data = request.get_json(force=True, silent=True) or {}
        stage_name = data.get('stage_name', 'Opener')
        caller_notes = data.get('caller_notes', '')
        prospect_reaction = data.get('prospect_reaction', '')
        ai_guidance = data.get('ai_guidance', '')

        conn = get_db()
        cursor = conn.cursor()
        exists = cursor.execute("SELECT id FROM calls WHERE id = ?", (call_id,)).fetchone()
        if not exists:
            conn.close()
            return jsonify({"error": "Call not found"}), 404

        cursor.execute(
            "INSERT INTO stage_logs (call_id, stage_name, caller_notes, prospect_reaction, ai_guidance) VALUES (?, ?, ?, ?, ?)",
            (call_id, stage_name, caller_notes, prospect_reaction, ai_guidance)
        )
        cursor.execute("UPDATE calls SET current_stage = ? WHERE id = ?", (stage_name, call_id))
        conn.commit()
        conn.close()
        return jsonify({"success": True, "stage": stage_name})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


# 3. LLM Live Advice
@app.route('/api/ai-assist', methods=['POST'])
def ai_assist():
    data = request.get_json(force=True, silent=True) or {}
    current_stage = data.get('current_stage', 'Opener')
    prospect_words = data.get('prospect_words', '')

    gemini_key = os.getenv("GEMINI_API_KEY")
    if not gemini_key:
        return jsonify({"advice": "Add GEMINI_API_KEY to your environment variables."})

    prompt = f"""
    You are a real-time cold call sales coach assisting a live call representative.
    Current Stage: {current_stage}
    Prospect Statement: "{prospect_words}"

    Deliver concise, actionable advice under 50 words formatted strictly as:
    • Trap: (Critical mistake to avoid right now)
    • What to Say: (Exact 1-2 sentence verbatim script)
    • Next Step: (Whether to hold this stage or transition)
    """

    candidate_models = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash']
    last_error = None

    try:
        from google import genai
        client = genai.Client(api_key=gemini_key)

        for model_name in candidate_models:
            try:
                response = client.models.generate_content(
                    model=model_name,
                    contents=prompt,
                )
                if response and response.text:
                    return jsonify({"advice": response.text, "model": model_name})
            except Exception as model_err:
                last_error = model_err
                continue

        raise last_error if last_error else Exception("Model generation failed")

    except Exception as e:
        print(f"AI assist fallback triggered: {e}")
        fallback_script = (
            "• Trap: Arguing or getting defensive with the prospect.\n"
            "• What to Say: 'Totally fair — most teams we help felt the exact same way before seeing how much time our live workflow saves. Open to a quick 2-minute look?'\n"
            "• Next Step: Validate their point and transition to the Problem Hook."
        )
        return jsonify({"advice": fallback_script, "fallback": True})


# 4. End Call
@app.route('/api/calls/<int:call_id>/end', methods=['POST'])
def end_call(call_id):
    try:
        data = request.get_json(force=True, silent=True) or {}
        outcome = data.get('outcome', 'Completed')
        notes = data.get('notes', '')

        conn = get_db()
        cursor = conn.cursor()
        exists = cursor.execute("SELECT id FROM calls WHERE id = ?", (call_id,)).fetchone()
        if not exists:
            conn.close()
            return jsonify({"error": "Call not found"}), 404

        cursor.execute("UPDATE calls SET outcome = ?, follow_up_notes = ? WHERE id = ?", (outcome, notes, call_id))
        conn.commit()
        conn.close()
        return jsonify({"status": "Call closed", "outcome": outcome})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


if __name__ == '__main__':
    port = int(os.getenv('PORT', 5000))
    debug = os.getenv('FLASK_DEBUG', 'false').lower() == 'true'
    app.run(host='127.0.0.1', port=port, debug=debug)
