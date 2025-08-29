# Gentle Focus Timer (ADHD-friendly)

A tiny full‑stack timer designed for neurodivergent folks: big friendly controls, minimal distractions, soft audio ticks, and automatic session logging to JSON.

## Project layout
```
adhd_friendly_timer/
├─ backend/
│  ├─ app.py
│  ├─ requirements.txt
│  └─ data/
│     ├─ settings.json
│     └─ sessions.json
└─ frontend/
   ├─ index.html
   ├─ style.css
   └─ app.js
```

## Run the backend
```bash
cd backend
python -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
python app.py
```
It will run on http://127.0.0.1:5001

## Open the frontend
Just open `frontend/index.html` in your browser (double‑click).  
If your browser blocks requests from a file:// page, you can serve it locally:
```bash
# from the project root
python -m http.server 8080
# then visit: http://127.0.0.1:8080/frontend/
```

## Notes
- Sessions and settings are stored as plain JSON in `backend/data/`.
- Keyboard shortcuts: Space = start/pause, R = reset.
- Preferences sync to backend and persist locally.
