const ALARM_NAME = "fb_group_poll";
const DEFAULT_SETTINGS = {
  enabled: false,
  groups: [],
  excludeKeywords: ["cerco", "scambio"],
  includeKeywords: [],
  minIntervalSec: 35,
  maxIntervalSec: 55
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
      await chrome.tabs.update(existingTab.id, { url: targetUrl });
    } else {
      await chrome.tabs.create({ url: targetUrl, active: false });
    }
  }

  scheduleNextPoll(settings.minIntervalSec, settings.maxIntervalSec);
}

function matchesFilters(text, settings) {
  const lower = (text || "").toLowerCase();
  const excludes = (settings.excludeKeywords || []).map((k) => k.trim().toLowerCase()).filter(Boolean);
  if (excludes.some((kw) => lower.includes(kw))) {
    return false;
  }
  const includes = (settings.includeKeywords || []).map((k) => k.trim().toLowerCase()).filter(Boolean);
  if (includes.length > 0 && !includes.some((kw) => lower.includes(kw))) {
    return false;
  }
  return true;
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

  if (message.type === "POSTS_DETECTED") {
    (async () => {
      await initState();
      const { settings } = await chrome.storage.local.get("settings");
      if (!settings?.enabled) return;

      let newFound = null;
      for (const post of message.posts || []) {
        if (!post.id || seenPostIds.has(post.id)) continue;
        seenPostIds.add(post.id);

        if (matchesFilters(post.text, settings)) {
          newFound = post;
          break;
        }
      }

      // Keep last 500 seen IDs to avoid unbounded storage growth
      const trimmed = Array.from(seenPostIds).slice(-500);
      seenPostIds = new Set(trimmed);
      await chrome.storage.local.set({ seenPostIds: trimmed });

      if (newFound) {
        await playNotificationSound();
        const notifId = `post_${Date.now()}`;
        chrome.notifications.create(notifId, {
          type: "basic",
          iconUrl: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' rx='12' fill='%231877F2'/><text x='50%' y='55%' font-size='36' text-anchor='middle' fill='white' font-family='Arial' font-weight='bold'>FB</text></svg>",
          title: "Nuovo post nel gruppo!",
          message: (newFound.text || "Nuovo oggetto disponibile").slice(0, 140),
          priority: 2
        });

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
