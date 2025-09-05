(() => {
  const API_BASE = "http://127.0.0.1:5005";
  const els = {
    time: document.getElementById("time-remaining"),
    progress: document.getElementById("progress"),
    start: document.getElementById("startBtn"),
    pause: document.getElementById("pauseBtn"),
    reset: document.getElementById("resetBtn"),
    presets: document.querySelectorAll(".chip[data-min]"),
    customMin: document.getElementById("customMin"),
    labelInput: document.getElementById("labelInput"),
  historyList: document.getElementById("historyList"),
  showNotesTab: document.getElementById("showNotesTab"),
  notesTab: document.getElementById("notesTab"),
  notesInput: document.getElementById("notesInput"),
  closeNotesTab: document.getElementById("closeNotesTab"),
    tickSound: document.getElementById("tickSound"),
    endBell: document.getElementById("endBell"),
    autoBreakPrompt: document.getElementById("autoBreakPrompt"),
    affirmation: document.getElementById("affirmation"),
  };

  // Gemini API integrations
  const distractionInput = document.getElementById("distractionInput");
  const distractionMonsterBtn = document.getElementById("distractionMonsterBtn");
  const distractionMonsterResult = document.getElementById("distractionMonsterResult");
  const weatherReportBtn = document.getElementById("weatherReportBtn");
  const weatherReportResult = document.getElementById("weatherReportResult");
  const habitLoopBtn = document.getElementById("habitLoopBtn");
  const habitLoopResult = document.getElementById("habitLoopResult");

  if (distractionMonsterBtn) {
    distractionMonsterBtn.onclick = async () => {
      const distraction = distractionInput.value.trim();
      if (!distraction) {
        distractionMonsterResult.textContent = "Please enter a distraction.";
        return;
      }
      distractionMonsterResult.textContent = "Thinking...";
      try {
        const res = await fetch(`${API_BASE}/api/gemini/distraction`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ distraction })
        });
        const data = await res.json();
        distractionMonsterResult.textContent = data.monster || "No result.";
      } catch (error) {
        console.error("Gemini API error:", error);
        distractionMonsterResult.textContent = "Error contacting Gemini API.";
      }
    };
  }

  if (weatherReportBtn) {
    weatherReportBtn.onclick = async () => {
      weatherReportResult.textContent = "Thinking...";
      try {
        // Get recent sessions
        const resSessions = await fetch(`${API_BASE}/api/sessions`);
        const sessions = await resSessions.json();
        const res = await fetch(`${API_BASE}/api/gemini/weather`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessions: sessions.slice(-10) })
        });
        const data = await res.json();
        weatherReportResult.textContent = data.weather || "No result.";
      } catch (error) {
        console.error("Gemini API error:", error);
        weatherReportResult.textContent = "Error contacting Gemini API.";
      }
    };
  }

  if (habitLoopBtn) {
    habitLoopBtn.onclick = async () => {
      habitLoopResult.textContent = "Thinking...";
      try {
        // Get recent sessions and notes
        const resSessions = await fetch(`${API_BASE}/api/sessions`);
        const sessions = await resSessions.json();
        // Use all notes from last 10 sessions
        const notes = sessions.slice(-10).map(s => s.notes).filter(Boolean).join("\n");
        const res = await fetch(`${API_BASE}/api/gemini/habitloop`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ notes, sessions: sessions.slice(-10) })
        });
        const data = await res.json();
        habitLoopResult.textContent = data.habit_loop || "No result.";
      } catch (error) {
        console.error("Gemini API error:", error);
        habitLoopResult.textContent = "Error contacting Gemini API.";
      }
    };
  }

  let durationSec = 25 * 60;
  let remainingSec = durationSec;
  let timer = null;
  let running = false;
  let startedSessionId = null;
  let tickOsc = null;
  let lastTick = 0;

  const affirmations = [
    "You’ve got this. One small step is enough.",
    "Progress, not perfection.",
    "Tiny focus = real momentum.",
    "Your brain is creative and capable.",
    "We’re just doing the next minute.",
  ];

  function setAffirmation() {
    const msg = affirmations[Math.floor(Math.random() * affirmations.length)];
    els.affirmation.textContent = msg;
  }

  function fmt(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function render() {
    els.time.textContent = fmt(remainingSec);
    const pct = 100 * (1 - (remainingSec / durationSec));
    els.progress.style.width = `${pct}%`;
  }

  function applyState() {
    els.start.disabled = running;
    els.pause.disabled = !running;
    els.reset.disabled = running || remainingSec === durationSec;
  }

  async function loadSettings() {
    try {
      const res = await fetch(`${API_BASE}/api/settings`);
      const s = await res.json();
      if (Array.isArray(s.presetMinutes)) {
        document.querySelectorAll(".chip[data-min]").forEach((btn, i) => {
          if (s.presetMinutes[i]) {
            btn.textContent = `${s.presetMinutes[i]}m`;
            btn.dataset.min = s.presetMinutes[i];
          }
        });
      }
      els.tickSound.checked = !!s.tickSound;
      els.endBell.checked = !!s.endBell;
      els.autoBreakPrompt.checked = !!s.autoBreakPrompt;
    } catch (e) {
      console.warn("Failed to load settings", e);
    }
  }

  async function saveSettingsDebounced() {
    clearTimeout(saveSettingsDebounced.t);
    saveSettingsDebounced.t = setTimeout(async () => {
      const body = {
        tickSound: els.tickSound.checked,
        endBell: els.endBell.checked,
        autoBreakPrompt: els.autoBreakPrompt.checked,
      };
      try {
        await fetch(`${API_BASE}/api/settings`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
      } catch {}
    }, 400);
  }

  async function loadHistory() {
    try {
      console.log("Loading history from:", `${API_BASE}/api/sessions`);
      const res = await fetch(`${API_BASE}/api/sessions`);
      console.log("Fetch response status:", res.status);
      const list = await res.json();
      console.log("Loaded sessions:", list.length);
      console.log("historyList element:", els.historyList);
      console.log("notesHistoryList element:", document.getElementById("notesHistoryList"));
      els.historyList.innerHTML = "";
      els.notesHistoryList = document.getElementById("notesHistoryList");
      if (els.notesHistoryList) els.notesHistoryList.innerHTML = "";
      // Main history: show label, tag, date (no notes)
      list.slice(-10).reverse().forEach(s => {
        const li = document.createElement("li");
        const label = document.createElement("div");
        label.className = "label";
        label.textContent = s.label || "Focus";
        li.appendChild(label);
        const tag = document.createElement("span");
        tag.className = "tag";
        const mins = Math.round((s.elapsed_sec || 0) / 60);
        tag.textContent = s.completed ? `Completed • ${mins}m` : `Stopped • ${mins}m`;
        li.appendChild(tag);
        if (s.started_at) {
          const date = document.createElement("div");
          date.className = "date";
          const d = new Date(s.started_at);
          date.textContent = d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
          li.appendChild(date);
        }
        els.historyList.appendChild(li);
      });
      console.log("Appended to historyList, children count:", els.historyList.children.length);
      // Notes history: show only sessions with notes
      if (els.notesHistoryList) {
        list.slice(-20).reverse().forEach(s => {
          if (s.notes && s.notes.trim()) {
            const li = document.createElement("li");
            const label = document.createElement("div");
            label.className = "label";
            label.textContent = s.label || "Focus";
            li.appendChild(label);
            if (s.started_at) {
              const date = document.createElement("div");
              date.className = "date";
              const d = new Date(s.started_at);
              date.textContent = d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
              li.appendChild(date);
            }
            const notes = document.createElement("div");
            notes.className = "notes";
            notes.textContent = s.notes;
            li.appendChild(notes);
            els.notesHistoryList.appendChild(li);
          }
        });
        console.log("Appended to notesHistoryList, children count:", els.notesHistoryList.children.length);
      }
      console.log("History loaded successfully");
    } catch (e) {
      console.error("Failed to load history:", e);
      console.warn("Failed to load history", e);
    }
  }

  function beepEnd() {
    if (!els.endBell.checked) return;
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.value = 740;
    o.connect(g);
    g.connect(ctx.destination);
    o.start();
    g.gain.setValueAtTime(0.001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    o.stop(ctx.currentTime + 0.45);
  }

  function tick() {
    if (!els.tickSound.checked) return;
    const now = performance.now();
    if (now - lastTick < 950) return; // ~1s
    lastTick = now;
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "triangle";
    o.frequency.value = 420;
    o.connect(g);
    g.connect(ctx.destination);
    o.start();
    g.gain.setValueAtTime(0.001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.05, ctx.currentTime + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
    o.stop(ctx.currentTime + 0.06);
  }

  async function startTimer() {
    if (running) return;
    running = true;
    applyState();
    setAffirmation();

    // Start session on backend
    const label = els.labelInput.value.trim();
    const notes = els.notesInput.value.trim();
    try {
      const res = await fetch(`${API_BASE}/api/session/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ duration_sec: durationSec, label, notes }),
      });
      const data = await res.json();
      startedSessionId = data?.session?.id || null;
    } catch {}

    timer = setInterval(async () => {
      if (remainingSec > 0) {
        remainingSec -= 1;
        tick();
        render();
      } else {
        clearInterval(timer);
        running = false;
        beepEnd();
        applyState();
        if (els.autoBreakPrompt.checked) {
          setTimeout(() => alert("Nice work! Micro-break? Stretch, sip water, look away for 20s."), 300);
        }
        // mark as completed
        if (startedSessionId) {
          try {
            await fetch(`${API_BASE}/api/session/stop`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ id: startedSessionId, elapsed_sec: durationSec, completed: true }),
            });
          } catch {}
          loadHistory();
        }
      }
    }, 1000);
  }
  // Notes tab logic
  els.showNotesTab.addEventListener("click", () => {
    els.notesTab.style.display = "flex";
    els.showNotesTab.style.display = "none";
    els.notesInput.focus();
  });
  els.closeNotesTab.addEventListener("click", () => {
    els.notesTab.style.display = "none";
    els.showNotesTab.style.display = "inline-block";
  });


  async function pauseTimer() {
    if (!running) return;
    running = false;
    clearInterval(timer);
    applyState();
    // update backend partial progress
    if (startedSessionId) {
      const elapsed = durationSec - remainingSec;
      try {
        await fetch(`${API_BASE}/api/session/stop`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: startedSessionId, elapsed_sec: elapsed, completed: false }),
        });
      } catch {}
      loadHistory();
      startedSessionId = null;
    }
  }

  function resetTimer() {
    remainingSec = durationSec;
    render();
    applyState();
  }

  function setMinutes(min) {
    durationSec = Math.max(1, Math.floor(min)) * 60;
    remainingSec = durationSec;
    render();
    applyState();
  }

  // Event listeners
  els.presets.forEach(btn => {
    btn.addEventListener("click", () => setMinutes(parseInt(btn.dataset.min, 10)));
  });

  els.customMin.addEventListener("change", () => {
    const v = parseInt(els.customMin.value, 10);
    if (!Number.isNaN(v) && v > 0) setMinutes(v);
  });

  els.start.addEventListener("click", startTimer);
  els.pause.addEventListener("click", pauseTimer);
  els.reset.addEventListener("click", resetTimer);

  els.tickSound.addEventListener("change", saveSettingsDebounced);
  els.endBell.addEventListener("change", saveSettingsDebounced);
  els.autoBreakPrompt.addEventListener("change", saveSettingsDebounced);

  document.addEventListener("keydown", (e) => {
    // Remove Space Bar shortcut for pause/resume
    if (e.key.toLowerCase() === "r") {
      resetTimer();
    }
  });

  // Init
  setAffirmation();
  render();
  applyState();
  loadSettings();
  loadHistory();
  els.notesTab.style.display = "none";
  els.showNotesTab.style.display = "inline-block";
})();