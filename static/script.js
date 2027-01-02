let analysisData = null;
let currentQIndex = 0;
let userAnswers = {};
let historyItems = [];

const DEADLINE_COLORS = ["#EA580C", "#2563EB", "#9333EA", "#DC2626", "#0D9488", "#CA8A04", "#DB2777"];

const stepInput = document.getElementById("step-input");
const stepQuestion = document.getElementById("step-question");
const stepResult = document.getElementById("step-result");
const stepHistory = document.getElementById("step-history");
const historyBtnBar = document.getElementById("history-btn-bar");
const openHistoryBtn = document.getElementById("open-history-btn");

const tabFlow = document.getElementById("tab-flow");
const tabChecklist = document.getElementById("tab-checklist");
const panelFlow = document.getElementById("panel-flow");
const panelChecklist = document.getElementById("panel-checklist");

const smokeOverlay = document.getElementById("smoke-overlay");
const poofOverlay = document.getElementById("poof-overlay");
const potSmokeContainer = document.getElementById("pot-smoke-container");
const fileNameDisplay = document.getElementById("file-name-display");

const pdfInput = document.getElementById("pdf_file");
const urlInput = document.getElementById("url_input");
const textInput = document.getElementById("text_input");

// =========================================
// Helper: Toggle History Button Bar
// =========================================
function updateHistoryButtonVisibility(activeStep) {
    // Only show on Step 1 (input) and Step 3 (result)
    const shouldShow = activeStep === "input" || activeStep === "result";
    historyBtnBar.classList.toggle("hidden", !shouldShow);
}

function goHome() {
    stepResult.classList.add("hidden");
    stepHistory.classList.add("hidden");
    stepQuestion.classList.add("hidden");
    stepInput.classList.remove("hidden");
    updateHistoryButtonVisibility("input");
    document.getElementById("analyze-form").reset();
    if (fileNameDisplay) {
        fileNameDisplay.textContent = "Click to upload PDF";
    }
}

// =========================================
// Potion Animations
// =========================================
function triggerPotSmoke(puffCount = 6) {
    if (!potSmokeContainer) return;
    for (let i = 0; i < puffCount; i++) {
        setTimeout(() => {
            const puff = document.createElement("div");
            puff.className = "smoke-puff";
            const size = 28 + Math.random() * 32;
            puff.style.width = `${size}px`;
            puff.style.height = `${size}px`;
            puff.style.left = `${28 + Math.random() * 44}%`;
            puff.style.setProperty("--dx", `${(Math.random() - 0.5) * 75}px`);
            potSmokeContainer.appendChild(puff);
            setTimeout(() => puff.remove(), 2500);
        }, i * 120);
    }
}

function playSmokeTransition(callback) {
    if (!smokeOverlay) {
        callback();
        return;
    }
    smokeOverlay.classList.remove("hidden");
    setTimeout(() => callback(), 650);
    setTimeout(() => smokeOverlay.classList.add("hidden"), 1400);
}

function playPoofTransition(callback) {
    if (!poofOverlay) {
        callback();
        return;
    }
    poofOverlay.classList.remove("hidden");
    setTimeout(() => callback(), 420);
    setTimeout(() => poofOverlay.classList.add("hidden"), 920);
}

// =========================================
// Single-input enforcement + smoke effect
// =========================================
function clearOtherInputs(keep) {
    if (keep !== "pdf") {
        pdfInput.value = "";
        fileNameDisplay.textContent = "Click to upload PDF";
    }
    if (keep !== "url") urlInput.value = "";
    if (keep !== "text") textInput.value = "";
}

pdfInput.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (file) {
        clearOtherInputs("pdf");
        fileNameDisplay.textContent = file.name;
        triggerPotSmoke(8);
    } else {
        fileNameDisplay.textContent = "Click to upload PDF";
    }
});

let urlSmokeTimer = null;
urlInput.addEventListener("input", (e) => {
    if (e.target.value.trim().length > 0) {
        clearOtherInputs("url");
    }
    if (e.target.value.trim().length > 3) {
        clearTimeout(urlSmokeTimer);
        urlSmokeTimer = setTimeout(() => triggerPotSmoke(4), 350);
    }
});

let textSmokeTimer = null;
textInput.addEventListener("input", (e) => {
    if (e.target.value.trim().length > 0) {
        clearOtherInputs("text");
    }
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

document.getElementById("q-back-btn").addEventListener("click", () => {
    if (currentQIndex > 0) {
        currentQIndex--;
        renderQuestion();
    }
});

document.getElementById("restart-btn").addEventListener("click", goHome);
document.getElementById("history-home-btn").addEventListener("click", goHome);

// =========================================
// Form submission handler (Magic Wand click)
// =========================================
document.getElementById("analyze-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const loadingMsg = document.getElementById("loading-msg");
    const errorMsg = document.getElementById("error-msg");
    const convertBtn = document.getElementById("convert-btn");

    const hasPdf = pdfInput.files && pdfInput.files.length > 0;
    const hasUrl = urlInput.value.trim().length > 0;
    const hasText = textInput.value.trim().length > 0;

    if (!hasPdf && !hasUrl && !hasText) {
        errorMsg.textContent = "Please provide one input (PDF, URL, or Text) first.";
        errorMsg.classList.remove("hidden");
        return;
    }

    const formData = new FormData(e.target);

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
    stepHistory.classList.add("hidden");

    if (analysisData.questions && analysisData.questions.length > 0) {
        stepQuestion.classList.remove("hidden");
        updateHistoryButtonVisibility("question");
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

    q.options.forEach((opt) => {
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
        saveAnswers();
        playPoofTransition(() => {
            stepQuestion.classList.add("hidden");
            renderResult();
        });
    }
}

const MISSING_HINTS = {
    requirements: "Entry requirements: check your programme page or How to apply",
    documents: "Required documents: add a page under How to apply",
    deadlines: "Deadline: add a page under Deadlines",
    steps: "How to apply: add a page under How to apply",
};

function showMissing(missing) {
    const box = document.getElementById("res-missing");
    const list = document.getElementById("res-missing-list");
    list.innerHTML = "";
    (missing || []).filter((key) => MISSING_HINTS[key]).forEach((key) => {
        const li = document.createElement("li");
        li.textContent = `⚠️ ${MISSING_HINTS[key]}`;
        list.appendChild(li);
    });
    box.classList.toggle("hidden", list.children.length === 0);
}

// Go back to the input page and keep what the user already added
document.getElementById("add-page-btn").addEventListener("click", () => {
    stepResult.classList.add("hidden");
    stepInput.classList.remove("hidden");
    updateHistoryButtonVisibility("input");
});

function renderResult() {
    stepResult.classList.remove("hidden");
    updateHistoryButtonVisibility("result");
    showTab("flow");
    showMissing(analysisData.missing);
    document.getElementById("res-title").textContent = analysisData.title || "Your Personal Action Plan";

    // 1. Overall Flow
    const flowSteps = analysisData.overall_flow || [];
    document.getElementById("res-flow-heading").textContent = `Overall Flow (${flowSteps.length} Step(s))`;
    const flowDiv = document.getElementById("res-flow");
    flowDiv.innerHTML = "";

    flowSteps.forEach((item, idx) => {
        const card = document.createElement("div");
        card.className = "flow-card";
        const title = typeof item === "string" ? item : item.step;
        const detail = typeof item === "string" ? "" : item.detail || "";

        for (const [cls, text] of [
            ["flow-card-title", `${idx + 1}. ${title}`],
            ["flow-card-detail", detail],
        ]) {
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
    const deadlines = analysisData.deadlines || [];
    const block = document.getElementById("res-calendars").closest(".result-block");
    block.classList.toggle("hidden", deadlines.length === 0);
    if (deadlines.length > 0) {
        renderMultiCalendars(
            deadlines,
            document.getElementById("res-deadlines-legend"),
            document.getElementById("res-calendars")
        );
    }

    // 3. Numbered action checklist with reasons
    const checklistDiv = document.getElementById("res-checklist");
    checklistDiv.innerHTML = "";

    const filteredItems = (analysisData.checklist_items || []).filter((item) => {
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

// Adds text safely: it is shown as text and never run as HTML
function addDotAndText(parent, color, text) {
    const dot = document.createElement("span");
    dot.className = "legend-dot";
    dot.style.background = color;
    parent.append(dot, ` ${text}`);
}

// Reusable multi-month calendar renderer (supports multiple colors on the same date)
function renderMultiCalendars(deadlines, legendDiv, stripDiv) {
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
        const color = dl.color || DEADLINE_COLORS[idx % DEADLINE_COLORS.length];
        const parsed = new Date(dl.date + "T00:00:00");
        if (isNaN(parsed)) return;

        const key = formatDateKey(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
        const displayLabel = dl.sourceTitle ? `[${dl.sourceTitle}] ${dl.label}` : dl.label;

        if (!deadlineMap[key]) {
            deadlineMap[key] = { items: [{ label: displayLabel, color }] };
        } else {
            deadlineMap[key].items.push({ label: displayLabel, color });
        }

        if (parsed > maxDate) maxDate = parsed;

        const item = document.createElement("div");
        item.className = "legend-item";
        addDotAndText(item, color, `${dl.date} — ${displayLabel}`);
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
            const entries = deadlineMap[key].items;
            const uniqueColors = [...new Set(entries.map((e) => e.color))];

            cell.classList.add("deadline");
            if (uniqueColors.length === 1) {
                cell.style.backgroundColor = uniqueColors[0];
            } else {
                // 여러 지원서의 마감일이 같은 날에 겹치면 색을 균등 분할해서 표시
                const step = 100 / uniqueColors.length;
                const stops = uniqueColors.map((c, i) => `${c} ${i * step}% ${(i + 1) * step}%`);
                cell.style.background = `linear-gradient(135deg, ${stops.join(", ")})`;
            }

            const tooltip = document.createElement("span");
            tooltip.className = "cal-tooltip";
            tooltip.textContent = entries.map((e) => e.label).join(" | ");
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

// =========================================
// History & Compare Feature
// =========================================
openHistoryBtn.addEventListener("click", openHistoryPage);

async function openHistoryPage() {
    stepInput.classList.add("hidden");
    stepResult.classList.add("hidden");
    stepHistory.classList.remove("hidden");
    updateHistoryButtonVisibility("history");

    document.getElementById("compare-results").classList.add("hidden");
    document.getElementById("history-error-msg").classList.add("hidden");

    await loadHistoryList();
}

async function loadHistoryList() {
    const listDiv = document.getElementById("history-list");
    const emptyMsg = document.getElementById("history-empty-msg");
    listDiv.innerHTML = "";

    try {
        const res = await fetch("/api/history");
        historyItems = await res.json();

        if (!historyItems.length) {
            emptyMsg.classList.remove("hidden");
            return;
        }
        emptyMsg.classList.add("hidden");

        historyItems.forEach((item) => {
            const row = document.createElement("div");
            row.className = "history-row";

            const label = document.createElement("label");
            label.className = "history-check-label";

            const checkbox = document.createElement("input");
            checkbox.type = "checkbox";
            checkbox.className = "history-checkbox";
            checkbox.value = item.id;

            const textWrap = document.createElement("div");
            textWrap.className = "history-text-wrap";

            const data = item.data || {};
            const addLine = (tag, className, text) => {
                const el = document.createElement(tag);
                el.className = className;
                el.textContent = text;
                textWrap.appendChild(el);
            };

            // database time is UTC, so convert it to the user's local time
            const saved = new Date(item.created_at.replace(" ", "T") + "Z");

            const degree = data.degree || "Other";
            addLine("span", `degree-badge degree-${degree.toLowerCase()}`, degree);
            addLine("span", "history-item-title", data.programme || item.title);
            addLine("span", "history-item-uni", data.university || "University not saved");
            addLine("span", "history-item-date", `Saved ${saved.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}`);

            label.appendChild(checkbox);
            label.appendChild(textWrap);

            const delBtn = document.createElement("button");
            delBtn.type = "button";
            delBtn.className = "history-delete-btn";
            delBtn.title = "Delete this saved plan";
            delBtn.textContent = "Delete";
            delBtn.addEventListener("click", () => deleteHistoryItem(item.id));

            const viewBtn = document.createElement("button");
            viewBtn.type = "button";
            viewBtn.className = "history-view-btn";
            viewBtn.title = "Open this saved plan";
            viewBtn.textContent = "View";
            viewBtn.addEventListener("click", () => openSavedPlan(item));

            const buttons = document.createElement("div");
            buttons.className = "history-row-buttons";
            buttons.append(viewBtn, delBtn);

            row.appendChild(label);
            row.appendChild(buttons);
            listDiv.appendChild(row);
        });
    } catch (err) {
        const errMsg = document.getElementById("history-error-msg");
        errMsg.textContent = "Failed to load saved history.";
        errMsg.classList.remove("hidden");
    }
}

// Remember the answers, so View can go straight to the result
function saveAnswers() {
    if (!analysisData._history_id) return;
    fetch(`/api/history/${analysisData._history_id}/answers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(userAnswers),
    }).catch((err) => console.error(err));
}

function openSavedPlan(item) {
    // put this plan's inputs back, so "Add another page" keeps them
    analyzeForm.reset();
    fileNameDisplay.textContent = "Click to upload PDF";
    document.getElementById("error-msg").classList.add("hidden");
    for (const [name, value] of Object.entries(item.data._sources || {})) {
        analyzeForm.elements[name].value = value;
    }

    const data = { ...item.data, _history_id: item.id };
    const hasQuestions = data.questions && data.questions.length > 0;
    if (hasQuestions && !data._answers) {
        startSession(data); // never answered, so ask the questions first
        return;
    }
    analysisData = data;
    userAnswers = { ...(data._answers || {}) };
    stepHistory.classList.add("hidden");
    renderResult();
}

async function deleteHistoryItem(id) {
    if (!confirm("Delete this saved application plan?")) return;
    try {
        await fetch(`/api/history/${id}`, { method: "DELETE" });
        document.getElementById("compare-results").classList.add("hidden");
        await loadHistoryList();
    } catch (err) {
        const errMsg = document.getElementById("history-error-msg");
        errMsg.textContent = "Failed to delete item.";
        errMsg.classList.remove("hidden");
    }
}

document.getElementById("compare-btn").addEventListener("click", () => {
    const errMsg = document.getElementById("history-error-msg");
    const compareResults = document.getElementById("compare-results");
    errMsg.classList.add("hidden");

    const checkedIds = Array.from(document.querySelectorAll(".history-checkbox:checked")).map((cb) =>
        Number(cb.value)
    );

    if (checkedIds.length === 0) {
        errMsg.textContent = "Please select at least one saved plan to compare.";
        errMsg.classList.remove("hidden");
        compareResults.classList.add("hidden");
        return;
    }

    const selected = historyItems.filter((item) => checkedIds.includes(item.id));
    renderComparison(selected);
    compareResults.classList.remove("hidden");
});

function renderComparison(selectedItems) {
    const reqGrid = document.getElementById("compare-requirements-grid");
    reqGrid.innerHTML = "";

    const combinedDeadlines = [];

    selectedItems.forEach((entry, idx) => {
        const color = DEADLINE_COLORS[idx % DEADLINE_COLORS.length];
        const data = entry.data || {};

        // 1. Requirements Comparison Card (Required 먼저, Conditional 나중에 정렬)
        const card = document.createElement("div");
        card.className = "compare-card";
        card.style.borderTop = `5px solid ${color}`;

        const heading = document.createElement("h4");
        heading.className = "compare-card-title";
        addDotAndText(heading, color, entry.title);
        card.appendChild(heading);

        const reqItems = [...(data.checklist_items || [])].sort((a, b) => {
            const aReq = a.is_always_required ? 0 : 1;
            const bReq = b.is_always_required ? 0 : 1;
            return aReq - bReq;
        });

        if (reqItems.length === 0) {
            const p = document.createElement("p");
            p.className = "helper";
            p.textContent = "No requirements listed.";
            card.appendChild(p);
        } else {
            const ul = document.createElement("ul");
            ul.className = "compare-req-list";
            reqItems.forEach((req) => {
                const li = document.createElement("li");
                li.className = req.is_always_required ? "req-always" : "req-cond";
                const badge = req.is_always_required ? "Required" : "Conditional";
                const badgeEl = document.createElement("span");
                badgeEl.className = `req-badge ${req.is_always_required ? "always" : "cond"}`;
                badgeEl.textContent = badge;
                li.append(badgeEl, ` ${req.title}`);
                ul.appendChild(li);
            });
            card.appendChild(ul);
        }

        reqGrid.appendChild(card);

        // 2. Collect Deadlines using the EXACT same color as the requirement card
        (data.deadlines || []).forEach((dl) => {
            combinedDeadlines.push({
                date: dl.date,
                label: dl.label,
                sourceTitle: entry.title,
                color,
            });
        });
    });

    const legendDiv = document.getElementById("compare-deadlines-legend");
    const stripDiv = document.getElementById("compare-calendars");
    if (combinedDeadlines.length === 0) {
        legendDiv.innerHTML = `<p class="helper">No exact deadlines found in the selected plans.</p>`;
        stripDiv.innerHTML = "";
    } else {
        renderMultiCalendars(combinedDeadlines, legendDiv, stripDiv);
    }
}

// =========================================
// Highlight the input boxes that have something in them
// =========================================
const analyzeForm = document.getElementById("analyze-form");

function markFilledInputs() {
    pdfInput.closest(".input-box-dropzone").classList.toggle("filled", pdfInput.files.length > 0);
    urlInput.closest(".input-box-inner").classList.toggle("filled", urlInput.value.trim() !== "");
    textInput.closest(".input-box-inner").classList.toggle("filled", textInput.value.trim() !== "");
    for (const box of analyzeForm.querySelectorAll(".extra-pages textarea")) {
        box.classList.toggle("filled", box.value.trim() !== "");
    }
}

analyzeForm.addEventListener("input", markFilledInputs);
analyzeForm.addEventListener("change", markFilledInputs);
// reset clears the values just after this event, so wait a moment
analyzeForm.addEventListener("reset", () => setTimeout(markFilledInputs));

// =========================================
// How to Use Popup Modal
// =========================================
const howToUseBtn = document.getElementById("how-to-use-btn");
const helpModal = document.getElementById("help-modal");
const closeHelpBtn = document.getElementById("close-help-btn");

function closeHelpModal() {
    if (helpModal) helpModal.classList.add("hidden");
}

if (howToUseBtn && helpModal && closeHelpBtn) {
    howToUseBtn.addEventListener("click", () => {
        helpModal.classList.remove("hidden");
    });

    closeHelpBtn.addEventListener("click", closeHelpModal);

    // 바깥 어두운 배경 클릭 시 닫기
    helpModal.addEventListener("click", (e) => {
        if (e.target === helpModal) closeHelpModal();
    });

    // ESC 키로 닫기
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && !helpModal.classList.contains("hidden")) {
            closeHelpModal();
        }
    });
}