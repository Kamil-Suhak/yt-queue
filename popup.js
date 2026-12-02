const STORAGE_KEY = "ytQueue";
const AUTOPLAY_KEY = "ytAutoPlay";

const queueListEl = document.getElementById("queue-list");
const emptyStateEl = document.getElementById("empty-state");
const countBadgeEl = document.getElementById("count-badge");
const autoplayToggle = document.getElementById("autoplay-toggle");
const copyMdBtn = document.getElementById("copy-md-btn");
const importTabsBtn = document.getElementById("import-tabs-btn");
const clearBtn = document.getElementById("clear-btn");

let currentQueue = [];
let dragSourceIndex = null;

function escapeMdLinkText(text) {
  return (text || "").replace(/\[/g, "\\[").replace(/\]/g, "\\]");
}

function formatQueueAsMarkdown(queue) {
  return queue
    .map((item) => {
      const label = item.creator
        ? `${item.title} — ${item.creator}`
        : item.title;
      return `- [${escapeMdLinkText(label)}](${item.url})`;
    })
    .join("\n");
}

function parseYouTubeUrl(rawUrl) {
  if (!rawUrl) return null;
  try {
    const url = new URL(rawUrl);
    if (url.hostname !== "www.youtube.com" && url.hostname !== "youtube.com") {
      return null;
    }
    if (url.pathname === "/watch") {
      const id = url.searchParams.get("v");
      if (!id) return null;
      return { id, url: `https://www.youtube.com/watch?v=${id}` };
    }
    if (url.pathname.startsWith("/shorts/")) {
      const id = url.pathname.split("/")[2];
      if (!id) return null;
      return { id, url: `https://www.youtube.com/shorts/${id}` };
    }
  } catch {
    return null;
  }
  return null;
}

async function saveQueue(nextQueue) {
  currentQueue = nextQueue;
  await chrome.storage.local.set({ [STORAGE_KEY]: nextQueue });
  render(nextQueue);
}

async function moveItem(fromIndex, toIndex) {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= currentQueue.length ||
    toIndex >= currentQueue.length ||
    fromIndex === toIndex
  ) {
    return;
  }
  const next = [...currentQueue];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  await saveQueue(next);
}

function clearDropIndicators() {
  queueListEl
    .querySelectorAll(".drag-over-top, .drag-over-bottom")
    .forEach((el) => {
      el.classList.remove("drag-over-top", "drag-over-bottom");
    });
}

function render(queue) {
  currentQueue = Array.isArray(queue) ? queue : [];
  countBadgeEl.textContent = String(currentQueue.length);

  const isEmpty = currentQueue.length === 0;
  emptyStateEl.hidden = !isEmpty;
  copyMdBtn.disabled = isEmpty;
  clearBtn.disabled = isEmpty;

  queueListEl.textContent = "";

  currentQueue.forEach((item, index) => {
    const li = document.createElement("li");
    li.className = "queue-item";
    li.draggable = true;

    li.addEventListener("dragstart", (e) => {
      dragSourceIndex = index;
      li.classList.add("dragging");
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", item.id);
    });

    li.addEventListener("dragend", () => {
      dragSourceIndex = null;
      li.classList.remove("dragging");
      clearDropIndicators();
    });

    li.addEventListener("dragover", (e) => {
      if (dragSourceIndex === null || dragSourceIndex === index) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      const rect = li.getBoundingClientRect();
      const after = e.clientY > rect.top + rect.height / 2;
      clearDropIndicators();
      li.classList.add(after ? "drag-over-bottom" : "drag-over-top");
    });

    li.addEventListener("drop", async (e) => {
      e.preventDefault();
      if (dragSourceIndex === null || dragSourceIndex === index) return;
      const rect = li.getBoundingClientRect();
      const after = e.clientY > rect.top + rect.height / 2;
      let targetIndex = after ? index + 1 : index;
      if (dragSourceIndex < targetIndex) {
        targetIndex -= 1;
      }
      const from = dragSourceIndex;
      dragSourceIndex = null;
      clearDropIndicators();
      await moveItem(from, targetIndex);
    });

    const handle = document.createElement("span");
    handle.className = "drag-handle";
    handle.title = "Drag to reorder";
    handle.textContent = "⋮⋮";

    const info = document.createElement("div");
    info.className = "item-info";

    const link = document.createElement("a");
    link.className = "item-title";
    link.href = item.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = item.title || "Untitled Video";
    info.appendChild(link);

    if (item.creator) {
      const creator = document.createElement("span");
      creator.className = "item-creator";
      creator.textContent = item.creator;
      info.appendChild(creator);
    }

    const controls = document.createElement("div");
    controls.className = "item-controls";

    const upBtn = document.createElement("button");
    upBtn.type = "button";
    upBtn.className = "move-btn";
    upBtn.title = "Move up";
    upBtn.setAttribute("aria-label", `Move ${item.title} up`);
    upBtn.textContent = "↑";
    upBtn.disabled = index === 0;
    upBtn.addEventListener("click", () => moveItem(index, index - 1));

    const downBtn = document.createElement("button");
    downBtn.type = "button";
    downBtn.className = "move-btn";
    downBtn.title = "Move down";
    downBtn.setAttribute("aria-label", `Move ${item.title} down`);
    downBtn.textContent = "↓";
    downBtn.disabled = index === currentQueue.length - 1;
    downBtn.addEventListener("click", () => moveItem(index, index + 1));

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "remove-btn";
    removeBtn.title = "Remove from queue";
    removeBtn.setAttribute("aria-label", `Remove ${item.title}`);
    removeBtn.textContent = "×";
    removeBtn.addEventListener("click", () => removeItem(item.id));

    controls.appendChild(upBtn);
    controls.appendChild(downBtn);
    controls.appendChild(removeBtn);

    li.appendChild(handle);
    li.appendChild(info);
    li.appendChild(controls);
    queueListEl.appendChild(li);
  });
}

async function loadQueue() {
  const data = await chrome.storage.local.get({
    [STORAGE_KEY]: [],
    [AUTOPLAY_KEY]: true,
  });
  autoplayToggle.checked = Boolean(data[AUTOPLAY_KEY]);
  render(data[STORAGE_KEY]);
}

autoplayToggle.addEventListener("change", async () => {
  await chrome.storage.local.set({ [AUTOPLAY_KEY]: autoplayToggle.checked });
});

async function removeItem(id) {
  await saveQueue(currentQueue.filter((item) => item.id !== id));
}

async function getTabMetadata(tab) {
  const parsed = parseYouTubeUrl(tab.url);
  if (!parsed) return null;

  try {
    const meta = await chrome.tabs.sendMessage(tab.id, {
      type: "GET_VIDEO_META",
    });
    if (meta && meta.id) {
      return {
        id: meta.id,
        url: meta.url || parsed.url,
        title: meta.title || "Untitled Video",
        creator: meta.creator || "",
        addedAt: Date.now(),
      };
    }
  } catch {
    // Tab may be discarded or not yet running content.js; fall back to tab title.
  }

  const fallbackTitle = (tab.title || "")
    .replace(/\s*-\s*YouTube$/, "")
    .trim();
  return {
    id: parsed.id,
    url: parsed.url,
    title: fallbackTitle || "Untitled Video",
    creator: "",
    addedAt: Date.now(),
  };
}

importTabsBtn.addEventListener("click", async () => {
  importTabsBtn.disabled = true;
  try {
    const tabs = await chrome.tabs.query({
      url: ["https://www.youtube.com/watch*", "https://www.youtube.com/shorts/*"],
    });

    const existingIds = new Set(currentQueue.map((item) => item.id));
    const metas = await Promise.all(tabs.map(getTabMetadata));
    const additions = [];

    for (const meta of metas) {
      if (!meta || existingIds.has(meta.id)) continue;
      existingIds.add(meta.id);
      additions.push(meta);
    }

    if (additions.length > 0) {
      await saveQueue([...currentQueue, ...additions]);
    }

    importTabsBtn.textContent =
      additions.length > 0 ? `Added ${additions.length}` : "No new tabs";
    if (additions.length > 0) {
      importTabsBtn.classList.add("imported");
    }
    setTimeout(() => {
      importTabsBtn.textContent = "+ Open Tabs";
      importTabsBtn.classList.remove("imported");
    }, 1500);
  } finally {
    importTabsBtn.disabled = false;
  }
});

clearBtn.addEventListener("click", async () => {
  await saveQueue([]);
});

copyMdBtn.addEventListener("click", async () => {
  if (currentQueue.length === 0) return;
  const markdown = formatQueueAsMarkdown(currentQueue);
  await navigator.clipboard.writeText(markdown);

  copyMdBtn.textContent = "Copied!";
  copyMdBtn.classList.add("copied");
  setTimeout(() => {
    copyMdBtn.textContent = "Copy Markdown";
    copyMdBtn.classList.remove("copied");
  }, 1400);
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes[STORAGE_KEY]) {
    render(changes[STORAGE_KEY].newValue);
  }
});

loadQueue();
