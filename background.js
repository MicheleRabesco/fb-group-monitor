const ALARM_NAME = "fb_group_poll";
const DEFAULT_SETTINGS = {
  enabled: false,
  groups: [],
  excludeKeywords: ["cerco", "scambio"],
  includeKeywords: [],
  telegramBotToken: "",
  telegramChatId: "",
  intervalSec: 45
};

let seenPostIds = new Set();
let isInitialized = false;

async function initState() {
  if (isInitialized) return;
  const data = await chrome.storage.local.get(["settings", "seenPostIds"]);
  if (!data.settings) {
    await chrome.storage.local.set({ settings: DEFAULT_SETTINGS });
  }
  if (Array.isArray(data.seenPostIds)) {
    seenPostIds = new Set(data.seenPostIds);
  }
  isInitialized = true;
}

function normalizeGroupUrl(url) {
  try {
    const parsed = new URL(url.trim());
    if (!parsed.hostname.includes("facebook.com")) return null;
    parsed.searchParams.set("sorting_setting", "CHRONOLOGICAL");
    return parsed.toString();
  } catch {
    return null;
  }
}

function scheduleNextPoll(minSec = 35, maxSec = 55) {
  const delaySec = minSec + Math.random() * Math.max(1, maxSec - minSec);
  chrome.alarms.create(ALARM_NAME, { delayInMinutes: delaySec / 60 });
}

async function ensureOffscreenDocument() {
  const existing = await chrome.offscreen.hasDocument();
  if (!existing) {
    await chrome.offscreen.createDocument({
      url: "offscreen.html",
      reasons: ["AUDIO_PLAYBACK"],
      justification: "Play notification sound when a new Facebook group post is detected."
    });
  }
}

async function playNotificationSound() {
  try {
    await ensureOffscreenDocument();
    chrome.runtime.sendMessage({ type: "PLAY_SOUND" });
  } catch (err) {
    console.warn("Audio playback failed:", err);
  }
}

async function pollGroups() {
  await initState();
  const { settings } = await chrome.storage.local.get("settings");
  if (!settings?.enabled || !settings.groups?.length) {
    chrome.alarms.clear(ALARM_NAME);
    return;
  }

  for (const rawUrl of settings.groups) {
    const targetUrl = normalizeGroupUrl(rawUrl);
    if (!targetUrl) continue;

    const baseGroupPath = new URL(targetUrl).pathname.replace(/\/$/, "");
    const tabs = await chrome.tabs.query({ url: "https://www.facebook.com/groups/*" });
    const existingTab = tabs.find((t) => t.url && t.url.includes(baseGroupPath));

    if (existingTab) {
      if (existingTab.url === targetUrl) {
        await chrome.tabs.reload(existingTab.id);
      } else {
        await chrome.tabs.update(existingTab.id, { url: targetUrl });
      }
    } else {
      await chrome.tabs.create({ url: targetUrl, active: false });
    }
  }

  const baseSec = Math.max(10, Number(settings.intervalSec) || 45);
  const minSec = Math.max(10, Math.round(baseSec * 0.9));
  const maxSec = Math.max(minSec + 2, Math.round(baseSec * 1.1));
  scheduleNextPoll(minSec, maxSec);
}

function isExcluded(text, settings) {
  const lower = (text || "").toLowerCase();
  const excludes = (settings.excludeKeywords || []).map((k) => k.trim().toLowerCase()).filter(Boolean);
  return excludes.some((kw) => lower.includes(kw));
}

function isPriorityPost(text, settings) {
  const lower = (text || "").toLowerCase();
  const priorities = (settings.includeKeywords || []).map((k) => k.trim().toLowerCase()).filter(Boolean);
  return priorities.length > 0 && priorities.some((kw) => lower.includes(kw));
}

async function sendTelegramMessage(text, settings) {
  const token = (settings.telegramBotToken || "").trim();
  const chatId = (settings.telegramChatId || "").trim();
  if (!token || !chatId) return { ok: false, reason: "missing_config" };

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        disable_web_page_preview: false
      })
    });
    const data = await res.json();
    return { ok: Boolean(data.ok), error: data.description };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  await initState();
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === ALARM_NAME) {
    await pollGroups();
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "START_MONITORING") {
    pollGroups().then(() => sendResponse({ ok: true }));
    return true;
  }

  if (message.type === "STOP_MONITORING") {
    chrome.alarms.clear(ALARM_NAME);
    sendResponse({ ok: true });
    return false;
  }

  if (message.type === "TEST_TELEGRAM") {
    (async () => {
      await initState();
      const { settings } = await chrome.storage.local.get("settings");
      const result = await sendTelegramMessage("✅ FB Group Monitor: notifica Telegram configurata correttamente!", settings || {});
      sendResponse(result);
    })();
    return true;
  }

  if (message.type === "POSTS_DETECTED") {
    (async () => {
      await initState();
      const { settings } = await chrome.storage.local.get("settings");
      if (!settings?.enabled) return;

      let newFound = null;
      for (const post of message.posts || []) {
        if (!post.id || seenPostIds.has(post.id)) continue;
        seenPostIds.add(post.id);

        if (!isExcluded(post.text, settings)) {
          newFound = post;
          break;
        }
      }

      // Keep last 500 seen IDs to avoid unbounded storage growth
      const trimmed = Array.from(seenPostIds).slice(-500);
      seenPostIds = new Set(trimmed);
      await chrome.storage.local.set({
        seenPostIds: trimmed,
        lastCheck: {
          time: new Date().toLocaleTimeString("it-IT"),
          foundCount: (message.posts || []).length
        }
      });

      if (newFound) {
        const priority = isPriorityPost(newFound.text, settings);
        await playNotificationSound();

        const title = priority ? "🔥 PRIORITÀ: Nuovo post nel gruppo!" : "Nuovo post nel gruppo!";
        const snippet = (newFound.text || "Nuovo oggetto disponibile (solo immagine/senza testo)").slice(0, 140);
        const notifId = `post_${Date.now()}`;

        chrome.notifications.create(notifId, {
          type: "basic",
          iconUrl: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' rx='12' fill='%231877F2'/><text x='50%' y='55%' font-size='36' text-anchor='middle' fill='white' font-family='Arial' font-weight='bold'>FB</text></svg>",
          title,
          message: snippet,
          priority: 2
        });

        const tabUrl = sender.tab?.url || "";
        const tgText = `${title}\n\n${snippet}${tabUrl ? `\n\n🔗 ${tabUrl}` : ""}`;
        await sendTelegramMessage(tgText, settings);

        if (sender.tab?.id) {
          await chrome.tabs.update(sender.tab.id, { active: true });
          if (sender.tab.windowId) {
            await chrome.windows.update(sender.tab.windowId, { focused: true });
          }
        }
      }
    })();
  }
});
