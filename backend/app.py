from flask import Flask, request, jsonify
from flask_cors import CORS
import json
import os
import uuid
from datetime import datetime, timezone
import google.generativeai as genai

GEMINI_API_KEY = "GEMINI_API_KEY" # Replace with your actual Gemini API key or set as environment variable
genai.configure(api_key=GEMINI_API_KEY)
GEMINI_MODEL = genai.GenerativeModel('gemini-2.5-pro')
APP_ROOT = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(APP_ROOT, "data")
SESSIONS_PATH = os.path.join(DATA_DIR, "sessions.json")
SETTINGS_PATH = os.path.join(DATA_DIR, "settings.json")


# ...existing code...

def gemini_distraction_monster(distraction):
    prompt = (
        f"Turn this distraction into a fun monster and give a strategy or power-up to defeat it: {distraction}. "
        "Respond with a short description of the monster and a power-up tip."
    )
    try:
        response = GEMINI_MODEL.generate_content(prompt)
        return response.text.strip() if hasattr(response, 'text') else response.candidates[0].content.parts[0].text.strip()
    except Exception as e:
        return f"Gemini API error: {str(e)}"

def gemini_habit_loop(notes, sessions):
    prompt = (
        "Based on these session notes and history, suggest a habit loop for better focus. "
        "Describe a cue, routine, and reward, and give a tip for refining the loop.\n"
        f"Notes: {notes}\nSessions: {sessions}"
    )
    try:
        response = GEMINI_MODEL.generate_content(prompt)
        return response.text.strip() if hasattr(response, 'text') else response.candidates[0].content.parts[0].text.strip()
    except Exception as e:
        return f"Gemini API error: {str(e)}"

# Place Gemini endpoints after app = Flask(__name__) and all function definitions

def _load_json(path, default):
    if not os.path.exists(path):
        return default
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return default

def _save_json(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)

def _now_iso():
    return datetime.now(timezone.utc).isoformat()


app = Flask(__name__)
CORS(app)

# Test Gemini API key endpoint
@app.route("/api/gemini/test", methods=["GET"])
def gemini_test():
    try:
        prompt = "Say hello from Gemini 2.5 Pro."
        response = GEMINI_MODEL.generate_content(prompt)
        text = response.text.strip() if hasattr(response, 'text') else response.candidates[0].content.parts[0].text.strip()
        return jsonify({"ok": True, "response": text})
    except Exception as e:
        return jsonify({"ok": False, "error": str(e)}), 500

@app.route("/api/health", methods=["GET"])
def health():
    return jsonify({"status": "ok", "time": _now_iso()})

@app.route("/api/settings", methods=["GET", "POST"])
def settings():
    if request.method == "GET":
        settings = _load_json(SETTINGS_PATH, {
            "presetMinutes": [5, 10, 15, 25],
            "tickSound": True,
            "endBell": True,
            "autoBreakPrompt": True,
            "theme": "calm"
        })
        return jsonify(settings)
    else:
        incoming = request.get_json(silent=True) or {}
        current = _load_json(SETTINGS_PATH, {})
        current.update(incoming)
        _save_json(SETTINGS_PATH, current)
        return jsonify({"ok": True, "settings": current})

@app.route("/api/sessions", methods=["GET"])
def list_sessions():
    sessions = _load_json(SESSIONS_PATH, [])
    return jsonify(sessions)

@app.route("/api/session/start", methods=["POST"])
def start_session():
    payload = request.get_json(silent=True) or {}
    duration_sec = max(1, int(payload.get("duration_sec", 1500)))
    label = (payload.get("label") or "Focus").strip()[:80]
    notes = (payload.get("notes") or "").strip()[:500]

    sessions = _load_json(SESSIONS_PATH, [])
    sid = str(uuid.uuid4())
    record = {
        "id": sid,
        "label": label,
        "duration_sec": duration_sec,
        "started_at": _now_iso(),
        "stopped_at": None,
        "elapsed_sec": 0,
        "completed": False,
        "notes": notes,
    }
    sessions.append(record)
    _save_json(SESSIONS_PATH, sessions)
    return jsonify({"ok": True, "session": record})

@app.route("/api/session/stop", methods=["POST"])
def stop_session():
    payload = request.get_json(silent=True) or {}
    sid = payload.get("id")
    elapsed_sec = int(payload.get("elapsed_sec", 0))
    completed = bool(payload.get("completed", False))

    if not sid:
        return jsonify({"ok": False, "error": "Missing session id"}), 400

    sessions = _load_json(SESSIONS_PATH, [])
    found = None
    for s in sessions:
        if s.get("id") == sid:
            found = s
            break
    if not found:
        return jsonify({"ok": False, "error": "Session not found"}), 404

    found["stopped_at"] = _now_iso()
    found["elapsed_sec"] = elapsed_sec
    found["completed"] = completed

    _save_json(SESSIONS_PATH, sessions)
    return jsonify({"ok": True, "session": found})

@app.route("/api/gemini/distraction", methods=["POST"])
def gemini_distraction():
    distraction = request.json.get("distraction", "")
    result = gemini_distraction_monster(distraction)
    if result.startswith("Gemini API error:"):
        return jsonify({"error": result}), 500
    return jsonify({"monster": result})

@app.route("/api/gemini/habitloop", methods=["POST"])
def gemini_habitloop():
    notes = request.json.get("notes", "")
    sessions = request.json.get("sessions", [])
    result = gemini_habit_loop(notes, sessions)
    if result.startswith("Gemini API error:"):
        return jsonify({"error": result}), 500
    return jsonify({"habit_loop": result})


def gemini_analyze_notes(notes):
    prompt = f"Analyze the mood and sentiment of these notes: {notes}. Respond with a single word (e.g., 'happy', 'stressed', 'calm')."
    try:
        response = GEMINI_MODEL.generate_content(prompt)
        return response.text.strip() if hasattr(response, 'text') else response.candidates[0].content.parts[0].text.strip()
    except Exception as e:
        return f"Gemini API error: {str(e)}"

def gemini_focus_weather(sessions):
    prompt = (
        "Given these focus session summaries, generate a playful weather report for my focus habits. "
        "Example: 'Sunny with a chance of deep work.'\n"
        f"Sessions: {sessions}"
    )
    try:
        response = GEMINI_MODEL.generate_content(prompt)
        return response.text.strip() if hasattr(response, 'text') else response.candidates[0].content.parts[0].text.strip()
    except Exception as e:
        return f"Gemini API error: {str(e)}"

def gemini_affirmation(mood):
    prompt = f"Give me a short, friendly affirmation for someone feeling {mood}."
    try:
        response = GEMINI_MODEL.generate_content(prompt)
        return response.text.strip() if hasattr(response, 'text') else response.candidates[0].content.parts[0].text.strip()
    except Exception as e:
        return f"Gemini API error: {str(e)}"

@app.route("/api/gemini/mood", methods=["POST"])
def gemini_mood():
    notes = request.json.get("notes", "")
    mood = gemini_analyze_notes(notes)
    affirmation = gemini_affirmation(mood)
    if mood.startswith("Gemini API error:"):
        return jsonify({"error": mood}), 500
    if affirmation.startswith("Gemini API error:"):
        return jsonify({"error": affirmation}), 500
    return jsonify({"mood": mood, "affirmation": affirmation})

@app.route("/api/gemini/weather", methods=["POST"])
def gemini_weather():
    sessions = request.json.get("sessions", [])
    weather = gemini_focus_weather(sessions)
    if weather.startswith("Gemini API error:"):
        return jsonify({"error": weather}), 500
    return jsonify({"weather": weather})


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "5005"))
    app.run(host="0.0.0.0", port=port, debug=True)
