from flask import Flask, request, jsonify
from flask_cors import CORS
import json
import os
import uuid
from datetime import datetime, timezone

APP_ROOT = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(APP_ROOT, "data")
SESSIONS_PATH = os.path.join(DATA_DIR, "sessions.json")
SETTINGS_PATH = os.path.join(DATA_DIR, "settings.json")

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

if __name__ == "__main__":
    port = int(os.environ.get("PORT", "5001"))
    app.run(host="0.0.0.0", port=port, debug=True)
