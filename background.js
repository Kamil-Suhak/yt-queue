const STORAGE_KEY = "ytQueue";

function updateBadge(queue) {
  const count = Array.isArray(queue) ? queue.length : 0;
  const text = count > 0 ? String(count) : "";
  chrome.action.setBadgeText({ text });
  chrome.action.setBadgeBackgroundColor({ color: "#e62117" });
  chrome.action.setBadgeTextColor({ color: "#ffffff" });
}

async function syncBadgeFromStorage() {
  const data = await chrome.storage.local.get({ [STORAGE_KEY]: [] });
  updateBadge(data[STORAGE_KEY]);
}

chrome.runtime.onInstalled.addListener(syncBadgeFromStorage);
chrome.runtime.onStartup.addListener(syncBadgeFromStorage);

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes[STORAGE_KEY]) {
    updateBadge(changes[STORAGE_KEY].newValue);
  }
});
