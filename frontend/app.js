const isLocalHost =
  !window.location.hostname ||
  window.location.hostname === "localhost" ||
  window.location.hostname === "127.0.0.1";

const API_BASE = isLocalHost
  ? "http://127.0.0.1:5000"
  : "https://cold-call-copilot-api.onrender.com";

let currentCallId = null;
let currentStageIndex = 0;
let lastAiGuidance = "";

const STAGES = [
  {
    name: "Opener / Hook",
    goal: "Earn 30 seconds of attention",
    script: "Hey Alex, I know I caught you out of the blue. Do you have 30 seconds for me to tell you why I called?",
    trap: "Avoid asking 'How are you today?'—it immediately flags you as an unsolicited telemarketer.",
  },
  {
    name: "Problem Hook",
    goal: "Confirm a specific operational friction",
    script: "Most founders we talk to say their reps get overwhelmed on live calls and lose deals during objections. Does that sound familiar?",
    trap: "Don't lecture them. Keep the prompt short so they are forced to confirm or clarify their pain.",
  },
  {
    name: "Value Proposition",
    goal: "Connect the problem to one clear outcome",
    script: "We give live objection prompts directly on screen, which lifted connect-to-meeting conversions by 28% for sales teams.",
    trap: "Do not explain every technical feature. Stick strictly to the business outcome.",
  },
  {
    name: "Objection Handling",
    goal: "Neutralize pushback without debating",
    script: "Totally understand you're busy right now. I don't want to take your time today—would Tuesday at 10 AM be better for a 5-minute glance?",
    trap: "Never argue. Validate their concern first, then pivot smoothly.",
  },
  {
    name: "Closing / Next Step",
    goal: "Lock down calendar invite",
    script: "Let me send a calendar placeholder for 10 minutes next week. What's the best email address to send that to?",
    trap: "Never say 'Let me follow up with an email whenever you're free'. Get a concrete day and time.",
  }
];

function renderStages() {
  const container = document.getElementById("stages-container");
  container.innerHTML = "";

  STAGES.forEach((stage, idx) => {
    const isActive = idx === currentStageIndex;
    const isPast = idx < currentStageIndex;

    const el = document.createElement("button");
    el.type = "button";
    el.onclick = () => {
      currentStageIndex = idx;
      renderStages();
    };
    el.className = `w-full text-left p-3 rounded-lg border transition ${
      isActive 
        ? "bg-indigo-950/60 border-indigo-500/80 text-white shadow-sm"
        : isPast 
          ? "bg-slate-900/40 border-slate-800 text-slate-500 line-through" 
          : "bg-slate-900/20 border-slate-800/40 text-slate-400 hover:border-slate-700"
    }`;
    el.innerHTML = `
      <div class="flex items-center justify-between text-xs font-medium">
        <span>${idx + 1}. ${stage.name}</span>
        ${isActive ? '<span class="text-indigo-400 font-bold uppercase text-[10px]">Active</span>' : ''}
        ${isPast ? '<span class="text-emerald-500 text-[10px]">✓</span>' : ''}
      </div>
    `;
    container.appendChild(el);
  });

  const active = STAGES[currentStageIndex];
  document.getElementById("active-stage-title").innerText = `${currentStageIndex + 1}. ${active.name}`;
  document.getElementById("stage-exit-gate").innerText = `Goal: ${active.goal}`;
  document.getElementById("script-opener").innerText = `"${active.script}"`;
  document.getElementById("stage-trap").innerText = active.trap;
}

async function startCall() {
  const name = document.getElementById("prospect-name").value || "Alex Morgan";
  const company = document.getElementById("company-name").value || "FinScale Corp";

  try {
    const res = await fetch(`${API_BASE}/api/calls`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prospect_name: name, company_name: company })
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    currentCallId = data.call_id;
    currentStageIndex = 0;
    lastAiGuidance = "";

    document.getElementById("call-status-badge").innerText = "Active Call";
    document.getElementById("call-status-badge").className = "text-xs font-semibold px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30";
    document.getElementById("btn-start-call").innerText = "Call in Progress...";
    document.getElementById("btn-start-call").disabled = true;

    addTimelineNote(`Started call with ${name} (${company})`);
    renderStages();
  } catch (err) {
    alert(`Could not connect to backend server (${API_BASE}). Make sure the backend is running.`);
  }
}

async function advanceStage() {
  if (!currentCallId) {
    alert("Please click 'Start Active Call' first!");
    return;
  }

  const currentStage = STAGES[currentStageIndex];
  const prospectReaction = document.getElementById("prospect-reaction-input").value;

  try {
    const res = await fetch(`${API_BASE}/api/calls/${currentCallId}/stage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        stage_name: currentStage.name,
        prospect_reaction: prospectReaction,
        caller_notes: `Completed stage ${currentStage.name}`,
        ai_guidance: lastAiGuidance
      })
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    addTimelineNote(`Completed: ${currentStage.name}${prospectReaction ? ` — "${prospectReaction}"` : ''}`);
    document.getElementById("prospect-reaction-input").value = "";
    document.getElementById("ai-response-box").classList.add("hidden");
    lastAiGuidance = "";

    if (currentStageIndex < STAGES.length - 1) {
      currentStageIndex++;
      renderStages();
    } else {
      endCurrentCall();
    }
  } catch (err) {
    console.error(err);
    alert("Failed to save stage progress. Check backend connection.");
  }
}

async function requestAiCoach() {
  const prospectWords = document.getElementById("prospect-reaction-input").value;
  if (!prospectWords.trim()) {
    alert("Please enter what the prospect said first!");
    return;
  }

  const aiBox = document.getElementById("ai-response-box");
  aiBox.classList.remove("hidden");
  aiBox.innerText = "Coaching you live with Gemini...";

  try {
    const res = await fetch(`${API_BASE}/api/ai-assist`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        current_stage: STAGES[currentStageIndex].name,
        prospect_words: prospectWords
      })
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    lastAiGuidance = data.advice || "";
    aiBox.innerText = lastAiGuidance;
  } catch (err) {
    aiBox.innerText = "Could not fetch AI advice. Check backend console.";
  }
}

async function endCurrentCall() {
  if (!currentCallId) return;

  const outcomeSelect = document.getElementById("call-outcome");
  const outcome = outcomeSelect ? outcomeSelect.value : "Completed";

  try {
    const res = await fetch(`${API_BASE}/api/calls/${currentCallId}/end`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ outcome: outcome || "Completed", notes: "Call wrapped up." })
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    addTimelineNote(`Call Ended — Outcome: ${outcome || 'Completed'}`);
    document.getElementById("call-status-badge").innerText = "Call Completed";
    document.getElementById("call-status-badge").className = "text-xs font-semibold px-3 py-1 rounded-full bg-slate-500/10 text-slate-400 border border-slate-500/30";
    document.getElementById("btn-start-call").disabled = false;
    document.getElementById("btn-start-call").innerText = "📞 Start New Call";
    currentCallId = null;
    loadRecentCalls();
  } catch (err) {
    console.error(err);
    alert("Could not wrap up call. Check backend connection.");
  }
}

function useQuickObjection(text) {
  const input = document.getElementById("prospect-reaction-input");
  if (!input) return;
  input.value = text;
  requestAiCoach();
}

async function loadRecentCalls() {
  const listEl = document.getElementById("recent-calls-list");
  if (!listEl) return;

  try {
    const res = await fetch(`${API_BASE}/api/calls`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const calls = data.calls || [];

    if (!calls.length) {
      listEl.innerHTML = '<p class="text-slate-500">No calls logged yet.</p>';
      return;
    }

    listEl.innerHTML = "";
    calls.slice(0, 5).forEach((call) => {
      const row = document.createElement("div");
      row.className = "flex items-center justify-between bg-slate-900/70 border border-slate-800/80 rounded-md px-2.5 py-1.5";

      const left = document.createElement("span");
      left.className = "truncate text-slate-200 font-medium";
      left.textContent = `${call.prospect_name}${call.company_name ? ` (${call.company_name})` : ""}`;

      const badge = document.createElement("span");
      badge.className = "ml-2 shrink-0 text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300";
      badge.textContent = call.outcome || call.current_stage;

      row.appendChild(left);
      row.appendChild(badge);
      listEl.appendChild(row);
    });
  } catch (err) {
    listEl.innerHTML = '<p class="text-slate-500">Start backend to load call history.</p>';
  }
}

function addTimelineNote(text) {
  const timeline = document.getElementById("notes-timeline");
  if (timeline.children.length === 1 && timeline.innerText.includes("No logs yet")) {
    timeline.innerHTML = "";
  }
  const note = document.createElement("div");
  note.className = "p-2 bg-slate-900 border border-slate-800 rounded-lg text-slate-300";

  const timeEl = document.createElement("span");
  timeEl.className = "text-slate-500 font-mono text-[10px] block";
  timeEl.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  const bodyEl = document.createElement("span");
  bodyEl.textContent = text;

  note.appendChild(timeEl);
  note.appendChild(bodyEl);
  timeline.prepend(note);
}

function saveQuickNote() {
  const box = document.getElementById("quick-note");
  if (!box.value.trim()) return;
  addTimelineNote(`Note: ${box.value}`);
  box.value = "";
}

document.getElementById("prospect-reaction-input")?.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    requestAiCoach();
  }
});

// Initial render
renderStages();
loadRecentCalls();