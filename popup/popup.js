let isProcessing = false;
let downloadData = null;
let cloneCompleted = false;
let previewSessions = [];
let activeTab = "clone-page";
let currentPrompt = "";
let isCloneOnly = false;

// DOM Elements
const cloneBtn = document.getElementById("cloneBtn");
const cloningBtn = document.getElementById("cloningBtn");
const cancelCloneBtn = document.getElementById("cancelCloneBtn");
const downloadBtn = document.getElementById("downloadBtn");
const editHereBtn = document.getElementById("editHereBtn");
const editBtn = document.getElementById("editBtn");
const outputDiv = document.getElementById("output");
const consoleDiv = document.getElementById("console");

// Console logging
function addLog(message, type = "info") {
    const logDiv = document.createElement("div");
    logDiv.className = `log ${type}`;

    const prefix = document.createElement("span");
    prefix.className = "prefix";

    if (type === "process") {
        const spinner = document.createElement("span");
        spinner.className = "spinner-small";
        prefix.appendChild(spinner);
    } else {
        prefix.textContent = type === "error" ? "✗" : type === "success" ? "✓" : "$";
    }

    const text = document.createElement("span");
    text.textContent = message;

    logDiv.appendChild(prefix);
    logDiv.appendChild(text);
    outputDiv.appendChild(logDiv);
    outputDiv.scrollTop = outputDiv.scrollHeight;
}

function clearConsole() {
    outputDiv.innerHTML = "";
}

// Theme toggle
function initThemeToggle() {
    const themeToggle = document.getElementById("themeToggle");
    if (themeToggle) {
        themeToggle.addEventListener("click", () => {
            const theme = document.documentElement.classList.contains("dark") ? "light" : "dark";
            localStorage.setItem("theme", theme);
            if (theme === "dark") {
                document.documentElement.classList.add("dark");
            } else {
                document.documentElement.classList.remove("dark");
            }
        });

        // System theme detection
        window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (e) => {
            if (!localStorage.getItem("theme")) {
                if (e.matches) {
                    document.documentElement.classList.add("dark");
                } else {
                    document.documentElement.classList.remove("dark");
                }
            }
        });
    }
}

// Script filter UI
function setupScriptFilterUI() {
    const enableScriptFilter = document.getElementById("enableScriptFilter");
    const scriptFilterConfig = document.getElementById("scriptFilterConfig");
    const filterHelpBtn = document.getElementById("filterHelpBtn");
    const filterHelpModal = document.getElementById("filterHelpModal");
    const filterHelpCloseBtn = document.getElementById("filterHelpCloseBtn");

    if (enableScriptFilter && scriptFilterConfig) {
        scriptFilterConfig.style.display = enableScriptFilter.checked ? "block" : "none";
        enableScriptFilter.addEventListener("change", () => {
            scriptFilterConfig.style.display = enableScriptFilter.checked ? "block" : "none";
        });
    }

    if (filterHelpBtn && filterHelpModal) {
        filterHelpBtn.addEventListener("click", () => {
            filterHelpModal.classList.add("show");
        });
    }

    if (filterHelpCloseBtn && filterHelpModal) {
        filterHelpCloseBtn.addEventListener("click", () => {
            filterHelpModal.classList.remove("show");
        });
        filterHelpModal.addEventListener("click", (e) => {
            if (e.target === filterHelpModal) {
                filterHelpModal.classList.remove("show");
            }
        });
    }
}

// Clone button states
function setCloneButtonState(state) {
    if (state === "processing") {
        cloneBtn.classList.add("hidden");
        cloningBtn.classList.remove("hidden");
        cancelCloneBtn.classList.remove("hidden");
    } else {
        cloneBtn.classList.remove("hidden");
        cloningBtn.classList.add("hidden");
        cancelCloneBtn.classList.add("hidden");
    }
}

// Asset strategy
function getAssetStrategy() {
    const strategyInput = document.querySelector('input[name="assetStrategy"]:checked');
    return strategyInput ? strategyInput.value : "linked";
}

// Tab management
function setupTabs() {
    const tabBtns = document.querySelectorAll(".tab-btn");
    const tabPanels = document.querySelectorAll(".tab-panel");

    const switchTab = (tabName) => {
        activeTab = tabName;

        tabBtns.forEach(btn => {
            btn.classList.toggle("active", btn.dataset.tab === tabName);
        });

        tabPanels.forEach(panel => {
            panel.classList.toggle("active", panel.id === `tab-${tabName}`);
        });

        if (tabName === "sessions") {
            loadSessions();
        }

        if (tabName === "prototype") {
            const promptInput = document.getElementById("prototypePrompt");
            if (promptInput) {
                setTimeout(() => promptInput.focus(), 100);
            }
            updateCurrentPageUrl();
        }
    };

    tabBtns.forEach(btn => {
        btn.addEventListener("click", () => {
            const tabName = btn.dataset.tab;
            if (tabName && tabName !== activeTab) {
                switchTab(tabName);
            }
        });
    });

    switchTab(activeTab);
}

// Current page URL display
async function updateCurrentPageUrl() {
    const urlElement = document.getElementById("currentPageUrl");
    if (urlElement) {
        try {
            const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
            if (tab && tab.url) {
                let displayUrl = tab.url.replace(/^https?:\/\//, "").replace(/^www\./, "");
                if (displayUrl.length > 50) {
                    displayUrl = displayUrl.substring(0, 47) + "...";
                }
                urlElement.textContent = displayUrl;
                urlElement.title = tab.url;
            } else {
                urlElement.textContent = "No active page";
            }
        } catch (error) {
            urlElement.textContent = "Unable to detect page";
        }
    }
}

// Prototype prompt input
function setupPromptInput() {
    const promptInput = document.getElementById("prototypePrompt");
    if (!promptInput) return;

    function adjustHeight() {
        promptInput.style.height = "auto";
        const maxHeight = Math.min(promptInput.scrollHeight, 240);
        promptInput.style.height = maxHeight + "px";
    }

    promptInput.addEventListener("input", () => {
        currentPrompt = promptInput.value.trim();
        adjustHeight();
    });

    promptInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            handleStartPrototype();
        }
    });

    if (activeTab === "prototype") {
        setTimeout(() => promptInput.focus(), 100);
    }

    adjustHeight();
}

function showPromptStatus(message, type = "info") {
    const statusElement = document.getElementById("promptStatus");
    if (!statusElement) return;

    const statusText = statusElement.querySelector(".status-text");
    if (statusText) {
        statusText.textContent = message;
        statusElement.classList.remove("hidden");
        statusElement.className = `prompt-status status-${type}`;

        if (type !== "success" && type !== "error") {
            setTimeout(() => {
                statusElement.classList.add("hidden");
            }, 3000);
        }
    }
}

// Start prototype cloning
async function handleStartPrototype() {
    if (!currentPrompt) {
        showPromptStatus("Please enter a prompt", "error");
        return;
    }

    isCloneOnly = false;
    await startCloneProcess();
}

// Main clone process
async function startCloneProcess() {
    if (isProcessing) return;

    isProcessing = true;

    const [tab] = await chrome.tabs.query({active: true, currentWindow: true});

    if (!tab.url || tab.url.startsWith("chrome://") || tab.url.startsWith("chrome-extension://")) {
        if (!isCloneOnly) {
            showPromptStatus("Cannot clone browser internal pages", "error");
        }
        isProcessing = false;
        return;
    }

    if (isCloneOnly) {
        setCloneButtonState("processing");
        if (consoleDiv) consoleDiv.classList.add("processing");
        downloadBtn.disabled = true;
        editHereBtn.disabled = true;
        editBtn.disabled = true;
        cloneCompleted = false;
        clearConsole();
        addLog("Initializing clone process...", "info");
        addLog(`Target: ${tab.url}`, "dim");
    } else {
        const submitBtn = document.getElementById("submitPromptBtn");
        if (submitBtn) {
            submitBtn.classList.add("processing");
            submitBtn.disabled = true;
        }
        showPromptStatus("Cloning page...", "process");
    }

    try {
        const enableScriptFilter = document.getElementById("enableScriptFilter")?.checked ?? true;
        const scriptFilterInput = document.getElementById("scriptFilterInput");
        const scriptFilters = enableScriptFilter ? scriptFilterInput?.value || "sameorigin|external|inline-tracking|large-inline|small-init" : "";

        const options = {
            format: isCloneOnly ? document.querySelector('input[name="format"]:checked')?.value || "html" : "html",
            strategy: "flat",
            assetInjection: isCloneOnly ? getAssetStrategy() : "absolute",
            scrollBeforeFreeze: document.getElementById("scrollBeforeFreeze")?.checked ?? false,
            strictJsFiltering: document.getElementById("strictJsFiltering")?.checked ?? true,
            leanMode: document.getElementById("leanMode")?.checked ?? true,
            scriptFilters: scriptFilters,
            prompt: isCloneOnly ? null : currentPrompt,
            sourceUrl: tab.url,
            isPrototype: !isCloneOnly
        };

        chrome.runtime.sendMessage({
            action: "startClone",
            tabId: tab.id,
            url: tab.url,
            options: options
        });

    } catch (error) {
        if (isCloneOnly) {
            addLog(`Error: ${error.message}`, "error");
            setCloneButtonState("idle");
            if (consoleDiv) consoleDiv.classList.remove("processing");
        } else {
            showPromptStatus(`Error: ${error.message}`, "error");
            const submitBtn = document.getElementById("submitPromptBtn");
            if (submitBtn) {
                submitBtn.classList.remove("processing");
                submitBtn.disabled = false;
            }
        }
        isProcessing = false;
    }
}

// Session management
async function loadSessions() {
    return new Promise((resolve) => {
        chrome.storage.local.get("previewSessions", (result) => {
            previewSessions = Array.isArray(result.previewSessions) ? result.previewSessions : [];
            renderSessionList();
            resolve();
        });
    });
}

function renderSessionList() {
    const sessionList = document.getElementById("sessionList");
    if (!sessionList) return;

    sessionList.innerHTML = "";

    if (!previewSessions.length) {
        const emptyDiv = document.createElement("div");
        emptyDiv.className = "session-empty";
        emptyDiv.textContent = "No sessions yet. Clone a page to see it here.";
        sessionList.appendChild(emptyDiv);
        return;
    }

    previewSessions
        .slice()
        .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
        .forEach(session => {
            const sessionCard = document.createElement("div");
            sessionCard.className = "session-card";

            const sessionMeta = document.createElement("div");
            sessionMeta.className = "session-meta";

            const sessionId = document.createElement("div");
            sessionId.className = "session-id-text";
            sessionId.textContent = session.id || "unknown-session";

            const sessionDate = document.createElement("div");
            sessionDate.className = "session-date";
            const date = session.createdAt ? new Date(session.createdAt) : null;
            sessionDate.textContent = date && !isNaN(date.valueOf()) ? date.toLocaleString() : "Unknown date";

            sessionMeta.appendChild(sessionId);
            sessionMeta.appendChild(sessionDate);

            const sessionActions = document.createElement("div");
            sessionActions.className = "session-actions";

            const openBtn = document.createElement("button");
            openBtn.className = "btn btn-secondary";
            openBtn.innerHTML = '<span class="icon">🚀</span><span>OPEN</span>';
            openBtn.addEventListener("click", () => openEditorSession(session.id));

            sessionActions.appendChild(openBtn);
            sessionCard.appendChild(sessionMeta);
            sessionCard.appendChild(sessionActions);
            sessionList.appendChild(sessionCard);
        });
}

function openEditorSession(sessionId) {
    if (!sessionId) return;
    const editorUrl = chrome.runtime.getURL(`editor/editor.html?session=${encodeURIComponent(sessionId)}`);
    chrome.tabs.create({url: editorUrl});
}

// Edit handlers
function handleEditHere() {
    if (cloneCompleted) {
        addLog("✏️ Opening local editor...", "info");
        chrome.tabs.create({url: chrome.runtime.getURL("editor/editor.html")});
    } else {
        addLog("⚠️ Please clone a page first", "error");
    }
}

function handleEdit() {
    if (cloneCompleted) {
        addLog("🚀 AI editing features coming soon...", "info");
    } else {
        addLog("⚠️ Please clone a page first", "error");
    }
}

// Cancel clone
async function handleCancelClone() {
    await chrome.storage.local.set({
        cloningState: {
            inProgress: false,
            cancelled: true,
            cancelledAt: Date.now()
        }
    });

    isProcessing = false;
    setCloneButtonState("idle");
    if (consoleDiv) consoleDiv.classList.remove("processing");
    downloadBtn.disabled = true;
    editHereBtn.disabled = true;
    editBtn.disabled = true;

    const submitBtn = document.getElementById("submitPromptBtn");
    if (submitBtn) {
        submitBtn.classList.remove("processing");
        submitBtn.disabled = false;
    }

    const promptStatus = document.getElementById("promptStatus");
    if (promptStatus) promptStatus.classList.add("hidden");

    addLog("🚫 Clone operation cancelled by user", "dim");
}

// Initialize everything
document.addEventListener("DOMContentLoaded", async () => {
    // Apply simple UI mode if enabled
    if (ENV.SIMPLE_UI) {
        applySimpleMode();
    }

    // Check for existing clone state
    chrome.storage.local.get("cloningState", (result) => {
        if (result.cloningState) {
            const state = result.cloningState;
            if (state.inProgress) {
                addLog("🔄 Clone in progress (started in background)...", "process");
                addLog(`Target: ${state.url}`, "dim");
                setCloneButtonState("processing");
                isProcessing = true;
                if (consoleDiv) consoleDiv.classList.add("processing");
            } else if (state.error) {
                addLog(`❌ Clone failed: ${state.error}`, "error");
            }
        }
    });

    setupTabs();

    // Setup event listeners
    editHereBtn?.addEventListener("click", handleEditHere);
    editBtn?.addEventListener("click", handleEdit);

    const submitBtn = document.getElementById("submitPromptBtn");
    submitBtn?.addEventListener("click", handleStartPrototype);

    document.querySelectorAll('input[name="format"]').forEach(input => {
        input.addEventListener("change", handleFormatChange);
    });

    const openEmptyEditorBtn = document.getElementById("openEmptyEditor");
    openEmptyEditorBtn?.addEventListener("click", () => {
        addLog("🧪 Opening manual editor...", "info");
        chrome.tabs.create({url: chrome.runtime.getURL("editor/editor.html?mode=manual")});
    });

    setupScriptFilterUI();
    initThemeToggle();
    setupPromptInput();
    updateCurrentPageUrl();

    // Listen for messages from background script
    chrome.runtime.onMessage.addListener((message) => {
        if (message.action === "cloneComplete" && message.success) {
            loadSessions();
        }
    });
});

// Clone button click handler
cloneBtn.addEventListener("click", async () => {
    isCloneOnly = true;
    currentPrompt = "";
    await startCloneProcess();
});

// Download button click handler
downloadBtn.addEventListener("click", () => {
    if (!downloadData || !downloadData.ready) return;

    downloadBtn.disabled = true;
    downloadBtn.classList.add("processing");

    const statusElement = document.getElementById("downloadStatus");
    if (statusElement) {
        statusElement.textContent = "BUILDING";
    }
    downloadBtn.classList.remove("btn-success", "btn-warning");
    downloadBtn.classList.add("btn-primary");

    addLog("Preparing download...", "process");

    const formatInputs = document.querySelectorAll('input[name="format"]');
    let exportFormat = "html";
    for (const input of formatInputs) {
        if (input.checked) {
            exportFormat = input.value;
            break;
        }
    }

    addLog(`Starting ${exportFormat.toUpperCase()} export...`, "info");

    chrome.runtime.sendMessage({
        action: "downloadClone",
        exportFormat: exportFormat
    });
});

// Format change handler
function handleFormatChange() {
    // Update UI based on format selection if needed
}

// Simple mode application
function applySimpleMode() {
    document.body.classList.add("simple-mode");

    const absoluteInput = document.querySelector('input[name="assetStrategy"][value="absolute"]');
    const scrollCheckbox = document.getElementById("scrollBeforeFreeze");
    const strictCheckbox = document.getElementById("strictJsFiltering");
    const leanCheckbox = document.getElementById("leanMode");
    const scriptFilterCheckbox = document.getElementById("enableScriptFilter");
    const scriptFilterInput = document.getElementById("scriptFilterInput");

    if (absoluteInput) absoluteInput.checked = true;
    if (scrollCheckbox) scrollCheckbox.checked = false;
    if (strictCheckbox) strictCheckbox.checked = true;
    if (leanCheckbox) leanCheckbox.checked = true;
    if (scriptFilterCheckbox) scriptFilterCheckbox.checked = true;
    if (scriptFilterInput) scriptFilterInput.value = "sameorigin|external|inline-tracking|large-inline|small-init";
}

// Listen for background script messages
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === "progress") {
        addLog(message.message, message.type || "process");

        if (!isCloneOnly) {
            const msgLower = message.message.toLowerCase();
            if (msgLower.includes("cloning") || msgLower.includes("freezing") || msgLower.includes("capturing")) {
                showPromptStatus("Cloning page...", "process");
            } else if (msgLower.includes("packaging") || msgLower.includes("creating zip")) {
                showPromptStatus("Packaging...", "process");
            }
        }

        return;
    }

    if (message.action === "cloneComplete") {
        if (message.success) {
            downloadData = {ready: true};
            cloneCompleted = true;

            addLog("Clone completed successfully!", "success");
            addLog(`Total size: ${(message.size / 1024).toFixed(1)} KB`, "dim");
            addLog(`Assets: ${message.assetCount} files`, "dim");

            downloadBtn.disabled = false;
            editHereBtn.disabled = false;

            if (ENV.SIMPLE_UI) {
                setTimeout(() => {
                    setCloneButtonState("idle");
                    isProcessing = false;
                }, 1000);
            }
        } else {
            addLog(`Error: ${message.error}`, "error");
            setCloneButtonState("idle");
            if (consoleDiv) consoleDiv.classList.remove("processing");
            isProcessing = false;
        }
        return;
    }

    if (message.action === "downloadComplete") {
        downloadBtn.disabled = false;
        downloadBtn.classList.remove("processing");

        const statusElement = document.getElementById("downloadStatus");
        if (statusElement) {
            statusElement.textContent = "BUILDING";
        }

        if (message.success) {
            addLog("✅ Download completed!", "success");
            downloadBtn.classList.remove("btn-primary", "btn-warning");
            downloadBtn.classList.add("btn-success");

            if (ENV.SIMPLE_UI) {
                setTimeout(() => {
                    setCloneButtonState("idle");
                    if (consoleDiv) consoleDiv.classList.remove("processing");
                    isProcessing = false;
                }, 1500);
            } else {
                if (consoleDiv) consoleDiv.classList.remove("processing");
            }
        } else {
            addLog(`Download error: ${message.error}`, "error");
            downloadBtn.classList.remove("btn-primary", "btn-warning");
            downloadBtn.classList.add("btn-success");

            if (ENV.SIMPLE_UI) {
                setCloneButtonState("idle");
                if (consoleDiv) consoleDiv.classList.remove("processing");
                isProcessing = false;
            } else {
                if (consoleDiv) consoleDiv.classList.remove("processing");
            }
        }
        return;
    }

    if (message.action === "uploadComplete") {
        if (message.success) {
            addLog("✅ Upload complete!", "success");

            if (isCloneOnly) {
                setTimeout(() => {
                    setCloneButtonState("idle");
                    if (consoleDiv) consoleDiv.classList.remove("processing");
                    isProcessing = false;
                }, 1500);
            } else {
                showPromptStatus("Complete!", "success");
                const submitBtn = document.getElementById("submitPromptBtn");
                setTimeout(() => {
                    if (submitBtn) {
                        submitBtn.classList.remove("processing");
                        submitBtn.disabled = false;
                    }
                    const promptInput = document.getElementById("prototypePrompt");
                    if (promptInput) {
                        promptInput.value = "";
                        currentPrompt = "";
                        promptInput.style.height = "auto";
                    }
                    isProcessing = false;
                    if (cancelCloneBtn) cancelCloneBtn.classList.add("hidden");
                }, 1500);
            }
        } else {
            addLog(`❌ Upload error: ${message.error}`, "error");

            if (isCloneOnly) {
                setCloneButtonState("idle");
                if (consoleDiv) consoleDiv.classList.remove("processing");
            } else {
                showPromptStatus(`Upload error: ${message.error}`, "error");
                const submitBtn = document.getElementById("submitPromptBtn");
                if (submitBtn) {
                    submitBtn.classList.remove("processing");
                    submitBtn.disabled = false;
                }
            }

            isProcessing = false;
            if (cancelCloneBtn) cancelCloneBtn.classList.add("hidden");
        }
        return;
    }
});

// Cancel clone button
if (cancelCloneBtn) {
    cancelCloneBtn.addEventListener("click", handleCancelClone);
}