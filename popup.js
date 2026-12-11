const toggleEnabled = document.getElementById("toggleEnabled");
const statusText = document.getElementById("statusText");
const lastCheckText = document.getElementById("lastCheckText");
const groupsInput = document.getElementById("groupsInput");
const excludeInput = document.getElementById("excludeInput");
const includeInput = document.getElementById("includeInput");
const intervalSecInput = document.getElementById("intervalSecInput");
const tgTokenInput = document.getElementById("tgTokenInput");
const tgChatIdInput = document.getElementById("tgChatIdInput");
const saveBtn = document.getElementById("saveBtn");
const testTgBtn = document.getElementById("testTgBtn");
const clearSeenBtn = document.getElementById("clearSeenBtn");
const feedback = document.getElementById("feedback");

function updateStatusUI(enabled, intervalSec = 45) {
  statusText.textContent = enabled
    ? `Monitoraggio attivo (ogni ~${intervalSec}s)`
    : "Monitoraggio disattivato";
  statusText.classList.toggle("active", enabled);
}

function showFeedback(msg) {
  feedback.textContent = msg;
  setTimeout(() => {
    feedback.textContent = "";
  }, 2500);
}

async function loadSettings() {
  const { settings, lastCheck } = await chrome.storage.local.get(["settings", "lastCheck"]);
  if (lastCheck?.time) {
    lastCheckText.textContent = `Ultimo controllo: ${lastCheck.time} (${lastCheck.foundCount} post letti)`;
  }
  if (!settings) return;
  const intervalSec = Math.max(10, Number(settings.intervalSec) || 45);
  toggleEnabled.checked = Boolean(settings.enabled);
  updateStatusUI(Boolean(settings.enabled), intervalSec);
  groupsInput.value = (settings.groups || []).join("\n");
  excludeInput.value = (settings.excludeKeywords || []).join(", ");
  includeInput.value = (settings.includeKeywords || []).join(", ");
  intervalSecInput.value = String(intervalSec);
  tgTokenInput.value = settings.telegramBotToken || "";
  tgChatIdInput.value = settings.telegramChatId || "";
}

async function saveSettings(triggerPoll = false) {
  const { settings: existing } = await chrome.storage.local.get("settings");
  const groups = groupsInput.value
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  const excludeKeywords = excludeInput.value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const includeKeywords = includeInput.value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const intervalSec = Math.max(10, Number(intervalSecInput.value) || 45);
  intervalSecInput.value = String(intervalSec);

  const updated = {
    ...(existing || {}),
    enabled: toggleEnabled.checked,
    groups,
    excludeKeywords,
    includeKeywords,
    intervalSec,
    telegramBotToken: tgTokenInput.value.trim(),
    telegramChatId: tgChatIdInput.value.trim()
  };

  await chrome.storage.local.set({ settings: updated });
  updateStatusUI(updated.enabled, updated.intervalSec);

  if (triggerPoll) {
    chrome.runtime.sendMessage({
      type: updated.enabled ? "START_MONITORING" : "STOP_MONITORING"
    });
  }
}

toggleEnabled.addEventListener("change", () => saveSettings(true));
saveBtn.addEventListener("click", async () => {
  await saveSettings(toggleEnabled.checked);
  showFeedback("Impostazioni salvate!");
});

clearSeenBtn.addEventListener("click", async () => {
  await chrome.storage.local.set({ seenPostIds: [] });
  showFeedback("Cronologia post visti azzerata.");
});

testTgBtn.addEventListener("click", async () => {
  await saveSettings(false);
  chrome.runtime.sendMessage({ type: "TEST_TELEGRAM" }, (res) => {
    if (res?.ok) {
      showFeedback("Messaggio Telegram inviato!");
    } else {
      showFeedback(`Errore Telegram: ${res?.error || res?.reason || "verifica token/chat ID"}`);
    }
  });
});

loadSettings();
