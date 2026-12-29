let analysisData = null;
let currentQIndex = 0;
let userAnswers = {};

const DEADLINE_COLORS = ["#EA580C", "#2563EB", "#9333EA", "#DC2626", "#0D9488"];

const stepInput = document.getElementById("step-input");
const stepQuestion = document.getElementById("step-question");
const stepResult = document.getElementById("step-result");

const tabFlow = document.getElementById("tab-flow");
const tabChecklist = document.getElementById("tab-checklist");
const panelFlow = document.getElementById("panel-flow");
const panelChecklist = document.getElementById("panel-checklist");

const smokeOverlay = document.getElementById("smoke-overlay");
const poofOverlay = document.getElementById("poof-overlay");
const potSmokeContainer = document.getElementById("pot-smoke-container");
const fileNameDisplay = document.getElementById("file-name-display");

// =========================================
// Potion Animations
// =========================================
function triggerPotSmoke(puffCount = 6) {
    if (!potSmokeContainer) return;
    for (let i = 0; i < puffCount; i++) {
        setTimeout(() => {
            const puff = document.createElement("div");
            puff.className = "smoke-puff";
            const size = 24 + Math.random() * 28;
            puff.style.width = `${size}px`;
            puff.style.height = `${size}px`;
            puff.style.left = `${30 + Math.random() * 50}%`;
            puff.style.setProperty("--dx", `${(Math.random() - 0.5) * 70}px`);
            potSmokeContainer.appendChild(puff);
            setTimeout(() => puff.remove(), 1600);
        }, i * 110);
    }
}

function playSmokeTransition(callback) {
    if (!smokeOverlay) {
        callback();
        return;
    }
    smokeOverlay.classList.remove("hidden");
    setTimeout(() => {
        callback();
    }, 650);
    setTimeout(() => {
        smokeOverlay.classList.add("hidden");
    }, 1400);
}

function playPoofTransition(callback) {
    if (!poofOverlay) {
        callback();
        return;
    }
    poofOverlay.classList.remove("hidden");
    setTimeout(() => {
        callback();
    }, 420);
    setTimeout(() => {
        poofOverlay.classList.add("hidden");
    }, 920);
}

// Input listeners -> make the cauldron smoke!
document.getElementById("pdf_file").addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (file) {
        fileNameDisplay.textContent = file.name;
        triggerPotSmoke(8);
    } else {
        fileNameDisplay.textContent = "Click to upload PDF";
    }
});

let urlSmokeTimer = null;
document.getElementById("url_input").addEventListener("input", (e) => {
    if (e.target.value.trim().length > 3) {
        clearTimeout(urlSmokeTimer);
        urlSmokeTimer = setTimeout(() => triggerPotSmoke(4), 350);
    }
});

let textSmokeTimer = null;
document.getElementById("text_input").addEventListener("input", (e) => {
    if (e.target.value.trim().length > 5) {
        clearTimeout(textSmokeTimer);
        textSmokeTimer = setTimeout(() => triggerPotSmoke(4), 450);
    }
});

// =========================================
// Tabs & Navigation
// =========================================
function showTab(tabName) {
    const isFlow = tabName === "flow";
    tabFlow.classList.toggle("active", isFlow);
    tabChecklist.classList.toggle("active", !isFlow);
    panelFlow.classList.toggle("hidden", !isFlow);
    panelChecklist.classList.toggle("hidden", isFlow);
}

tabFlow.addEventListener("click", () => showTab("flow"));
tabChecklist.addEventListener("click", () => showTab("checklist"));
document.getElementById("goto-checklist-btn").addEventListener("click", () => showTab("checklist"));
document.getElementById("goto-flow-btn").addEventListener("click", () => showTab("flow"));

// Back button handler
document.getElementById("q-back-btn").addEventListener("click", () => {
    if (currentQIndex > 0) {
        currentQIndex--;
        renderQuestion();
    }
});

// Load sample data (for testing without an API key)
document.getElementById("sample-btn").addEventListener("click", async () => {
    const loadingMsg = document.getElementById("loading-msg");
    const errorMsg = document.getElementById("error-msg");
    errorMsg.classList.add("hidden");
    loadingMsg.classList.remove("hidden");
    triggerPotSmoke(8);

    try {
        const res = await fetch("/api/sample");
        const data = await res.json();
        playSmokeTransition(() => startSession(data));
    } catch (err) {
        errorMsg.textContent = "Failed to load sample data.";
        errorMsg.classList.remove("hidden");
    } finally {
        loadingMsg.classList.add("hidden");
    }
});

// Form submission handler (Magic Wand click)
document.getElementById("analyze-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const loadingMsg = document.getElementById("loading-msg");
    const errorMsg = document.getElementById("error-msg");
    const convertBtn = document.getElementById("convert-btn");

    errorMsg.classList.add("hidden");
    loadingMsg.classList.remove("hidden");
    convertBtn.disabled = true;
    triggerPotSmoke(10);

    try {
        const res = await fetch("/api/analyze", { method: "POST", body: formData });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to analyze document.");
        playSmokeTransition(() => startSession(data));
    } catch (err) {
        errorMsg.textContent = err.message;
        errorMsg.classList.remove("hidden");
    } finally {
        loadingMsg.classList.add("hidden");
        convertBtn.disabled = false;
    }
});

function startSession(data) {
    analysisData = data;
    currentQIndex = 0;
    userAnswers = {};
    stepInput.classList.add("hidden");

    if (analysisData.questions && analysisData.questions.length > 0) {
        stepQuestion.classList.remove("hidden");
        renderQuestion();
    } else {
        renderResult();
    }
}

function renderQuestion() {
    const q = analysisData.questions[currentQIndex];
    const total = analysisData.questions.length;
    const currentNum = currentQIndex + 1;
    const remaining = total - currentNum;

    document.getElementById("q-text").textContent = q.text;
    const optionsDiv = document.getElementById("q-options");
    optionsDiv.innerHTML = "";

    q.options.forEach(opt => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "option-btn";
        btn.textContent = opt.label;
        btn.addEventListener("click", () => selectAnswer(q.id, opt.value));
        optionsDiv.appendChild(btn);
    });

    const notSureBtn = document.createElement("button");
    notSureBtn.type = "button";
    notSureBtn.className = "option-btn not-sure";
    notSureBtn.textContent = "Not sure";
    notSureBtn.addEventListener("click", () => selectAnswer(q.id, "not_sure"));
    optionsDiv.appendChild(notSureBtn);

    document.getElementById("q-back-btn").classList.toggle("hidden", currentQIndex === 0);

    document.getElementById("q-progress-count").textContent = `${currentNum} / ${total}`;
    document.getElementById("q-progress-fill").style.width = `${(currentNum / total) * 100}%`;
    document.getElementById("q-remaining").textContent =
        remaining > 0 ? `${remaining} question${remaining > 1 ? "s" : ""} remaining after this.` : "Last question!";
}

function selectAnswer(qId, value) {
    userAnswers[qId] = value;
    currentQIndex++;
    if (currentQIndex < analysisData.questions.length) {
        renderQuestion();
    } else {
        playPoofTransition(() => {
            stepQuestion.classList.add("hidden");
            renderResult();
        });
    }
}

function renderResult() {
    stepResult.classList.remove("hidden");
    showTab("flow");
    document.getElementById("res-title").textContent = analysisData.title || "Your Personal Action Plan";

    // 1. Overall Flow
    const flowSteps = analysisData.overall_flow || [];
    document.getElementById("res-flow-heading").textContent = `Overall Flow (${flowSteps.length} Steps)`;
    const flowDiv = document.getElementById("res-flow");
    flowDiv.innerHTML = "";

    flowSteps.forEach((item, idx) => {
        const card = document.createElement("div");
        card.className = "flow-card";
        const title = typeof item === "string" ? item : item.step;
        const detail = typeof item === "string" ? "" : (item.detail || "");

        for (const [cls, text] of [["flow-card-title", `${idx + 1}. ${title}`], ["flow-card-detail", detail]]) {
            const line = document.createElement("div");
            line.className = cls;
            line.textContent = text;
            card.appendChild(line);
        }

        flowDiv.appendChild(card);

        if (idx < flowSteps.length - 1) {
            const arrow = document.createElement("div");
            arrow.className = "flow-arrow";
            arrow.textContent = "→";
            flowDiv.appendChild(arrow);
        }
    });

    // 2. Multi-month calendar timeline
    renderMultiCalendars(analysisData.deadlines || []);

    // 3. Numbered action checklist with reasons
    const checklistDiv = document.getElementById("res-checklist");
    checklistDiv.innerHTML = "";

    const filteredItems = (analysisData.checklist_items || []).filter(item => {
        if (item.is_always_required) return true;
        const ans = userAnswers[item.condition_q];
        return ans === item.condition_val || ans === "not_sure";
    });

    filteredItems.forEach((item, idx) => {
        const label = document.createElement("label");
        label.className = "check-item";

        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.addEventListener("change", () => {
            label.classList.toggle("done", checkbox.checked);
        });

        const content = document.createElement("div");
        content.className = "check-item-content";

        const title = document.createElement("span");
        title.textContent = `${idx + 1}. ${item.title}`;
        content.appendChild(title);

        if (item.reason) {
            const reasonText =
                userAnswers[item.condition_q] === "not_sure"
                    ? "Included just in case (you answered 'Not sure')"
                    : item.reason;
            const reasonEl = document.createElement("span");
            reasonEl.className = "check-reason";
            reasonEl.textContent = reasonText;
            content.appendChild(reasonEl);
        }

        label.appendChild(checkbox);
        label.appendChild(content);
        checklistDiv.appendChild(label);
    });
}

function renderMultiCalendars(deadlines) {
    const legendDiv = document.getElementById("res-deadlines-legend");
    const stripDiv = document.getElementById("res-calendars");
    legendDiv.innerHTML = "";
    stripDiv.innerHTML = "";

    const today = new Date();
    const todayKey = formatDateKey(today.getFullYear(), today.getMonth(), today.getDate());

    const todayItem = document.createElement("div");
    todayItem.className = "legend-item";
    todayItem.innerHTML = `<span class="legend-dot" style="background:#1E293B"></span> Today (${todayKey})`;
    legendDiv.appendChild(todayItem);

    const deadlineMap = {};
    let maxDate = new Date(today.getFullYear(), today.getMonth(), 1);

    deadlines.forEach((dl, idx) => {
        const color = DEADLINE_COLORS[idx % DEADLINE_COLORS.length];
        const parsed = new Date(dl.date + "T00:00:00");
        if (isNaN(parsed)) return;

        const key = formatDateKey(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
        deadlineMap[key] = { label: dl.label, date: key, color };
        if (parsed > maxDate) maxDate = parsed;

        const item = document.createElement("div");
        item.className = "legend-item";
        item.innerHTML = `<span class="legend-dot" style="background:${color}"></span> ${dl.date} — ${dl.label}`;
        legendDiv.appendChild(item);
    });

    let cursor = new Date(today.getFullYear(), today.getMonth(), 1);
    const endMonth = new Date(maxDate.getFullYear(), maxDate.getMonth(), 1);
    let count = 0;

    while (cursor <= endMonth && count < 12) {
        stripDiv.appendChild(createMonthCard(cursor.getFullYear(), cursor.getMonth(), todayKey, deadlineMap));
        cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
        count++;
    }
}

function createMonthCard(year, month, todayKey, deadlineMap) {
    const card = document.createElement("div");
    card.className = "cal-month";

    const monthName = new Date(year, month, 1).toLocaleString("en-US", { month: "long", year: "numeric" });
    card.innerHTML = `
        <div class="cal-month-title">${monthName}</div>
        <div class="cal-weekdays">
            <div>Su</div><div>Mo</div><div>Tu</div><div>We</div><div>Th</div><div>Fr</div><div>Sa</div>
        </div>
    `;

    const daysGrid = document.createElement("div");
    daysGrid.className = "cal-days";

    const firstDayOfWeek = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    for (let i = 0; i < firstDayOfWeek; i++) {
        const empty = document.createElement("div");
        empty.className = "cal-day empty";
        daysGrid.appendChild(empty);
    }

    for (let d = 1; d <= daysInMonth; d++) {
        const key = formatDateKey(year, month, d);
        const cell = document.createElement("div");
        cell.className = "cal-day";
        cell.textContent = d;

        if (key === todayKey) {
            cell.classList.add("today");
            cell.title = "Today";
        } else if (deadlineMap[key]) {
            const info = deadlineMap[key];
            cell.classList.add("deadline");
            cell.style.backgroundColor = info.color;

            const tooltip = document.createElement("span");
            tooltip.className = "cal-tooltip";
            tooltip.textContent = info.label;
            cell.appendChild(tooltip);
        }

        daysGrid.appendChild(cell);
    }

    card.appendChild(daysGrid);
    return card;
}

function formatDateKey(year, month, day) {
    const mm = String(month + 1).padStart(2, "0");
    const dd = String(day).padStart(2, "0");
    return `${year}-${mm}-${dd}`;
}

document.getElementById("restart-btn").addEventListener("click", () => {
    stepResult.classList.add("hidden");
    stepInput.classList.remove("hidden");
    document.getElementById("analyze-form").reset();
    if (fileNameDisplay) {
        fileNameDisplay.textContent = "Click to upload PDF";
    }
});