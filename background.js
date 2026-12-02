const STORAGE_KEY = "ytQueue";

function drawToolbarIcon(size, count) {
  const canvas = new OffscreenCanvas(size, size);
  const ctx = canvas.getContext("2d");

  const pad = size * 0.04;
  const box = size - pad * 2;
  const r = size * 0.22;

  // Rounded square background + subtle border
  ctx.beginPath();
  ctx.roundRect(pad, pad, box, box, r);
  ctx.fillStyle = "#181818";
  ctx.fill();
  ctx.lineWidth = Math.max(1, size * 0.045);
  ctx.strokeStyle = "#424242";
  ctx.stroke();

  // Red play triangle on the left
  ctx.beginPath();
  ctx.moveTo(size * 0.17, size * 0.25);
  ctx.lineTo(size * 0.45, size * 0.5);
  ctx.lineTo(size * 0.17, size * 0.75);
  ctx.closePath();
  ctx.fillStyle = "#eb2117";
  ctx.fill();

  // Queue bars on the right (3 bars when empty, 2 top bars when showing count)
  ctx.fillStyle = "#f5f5f5";
  const barX = size * 0.52;
  const barW = size * 0.31;
  const barH = Math.max(1.5, size * 0.1);
  const barYs = count > 0 ? [0.24, 0.42] : [0.25, 0.45, 0.65];
  for (const ry of barYs) {
    ctx.fillRect(barX, size * ry, barW, barH);
  }

  // Compact count in the bottom-right corner without covering the play icon
  if (count > 0) {
    const label = count > 99 ? "99+" : String(count);
    const fontSize =
      label.length >= 3
        ? size * 0.34
        : label.length === 2
        ? size * 0.4
        : size * 0.46;
    ctx.font = `700 ${fontSize}px sans-serif`;
    ctx.textAlign = "right";
    ctx.textBaseline = "bottom";
    ctx.fillStyle = "#3ea6ff";
    ctx.fillText(label, size * 0.89, size * 0.92);
  }

  return ctx.getImageData(0, 0, size, size);
}

async function updateBadge(queue) {
  const count = Array.isArray(queue) ? queue.length : 0;

  await chrome.action.setBadgeText({ text: "" });
  await chrome.action.setTitle({
    title: count > 0 ? `YouTube Queue (${count})` : "YouTube Queue",
  });

  if (typeof OffscreenCanvas !== "undefined") {
    try {
      await chrome.action.setIcon({
        imageData: {
          16: drawToolbarIcon(16, count),
          32: drawToolbarIcon(32, count),
        },
      });
    } catch {
      // Keep static manifest icon if OffscreenCanvas rendering fails.
    }
  }
}

async function syncBadgeFromStorage() {
  const data = await chrome.storage.local.get({ [STORAGE_KEY]: [] });
  await updateBadge(data[STORAGE_KEY]);
}

chrome.runtime.onInstalled.addListener(syncBadgeFromStorage);
chrome.runtime.onStartup.addListener(syncBadgeFromStorage);

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes[STORAGE_KEY]) {
    updateBadge(changes[STORAGE_KEY].newValue);
  }
});
