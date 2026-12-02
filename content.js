(() => {
  const STORAGE_KEY = "ytQueue";
  const BTN_CLASS = "ytq-add-btn";
  const QUEUED_CLASS = "ytq-queued";
  const THUMB_SELECTOR = "ytd-thumbnail, yt-thumbnail-view-model";
  const RENDERER_SELECTOR = [
    "ytd-rich-item-renderer",
    "ytd-video-renderer",
    "ytd-compact-video-renderer",
    "ytd-grid-video-renderer",
    "ytd-playlist-video-renderer",
    "ytd-playlist-panel-video-renderer",
    "yt-lockup-view-model",
    "ytd-reel-item-renderer",
    "ytm-shorts-lockup-view-model",
  ].join(", ");

  let queuedIds = new Set();
  let scanScheduled = false;
  let toastTimer = null;

  function showToast(message, isRemoved = false) {
    let toast = document.getElementById("ytq-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "ytq-toast";
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.toggle("ytq-toast-removed", isRemoved);
    toast.classList.add("ytq-toast-visible");

    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove("ytq-toast-visible");
    }, 1800);
  }

  function cleanText(text) {
    return (text || "").replace(/\s+/g, " ").trim();
  }

  function parseVideoLink(href) {
    if (!href) return null;
    try {
      const url = new URL(href, window.location.origin);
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

  function findThumbLink(thumb) {
    const direct = thumb.querySelector(
      'a#thumbnail[href*="/watch"], a#thumbnail[href*="/shorts"], a[href*="/watch"], a[href*="/shorts"]'
    );
    if (direct) return direct;
    const ancestorLink = thumb.closest('a[href*="/watch"], a[href*="/shorts"]');
    if (ancestorLink) return ancestorLink;
    const renderer = thumb.closest(RENDERER_SELECTOR);
    if (renderer) {
      return renderer.querySelector('a[href*="/watch"], a[href*="/shorts"]');
    }
    return null;
  }

  function extractTitle(renderer, link) {
    const selectors = [
      "a#video-title-link",
      "#video-title",
      "a.yt-lockup-metadata-view-model__title",
      ".yt-lockup-metadata-view-model__title",
      'h3 a[href*="/watch"]',
      'h3 a[href*="/shorts"]',
      'a[href*="/watch"][title]',
      'a[href*="/shorts"][title]',
    ];
    for (const sel of selectors) {
      const el = renderer?.querySelector(sel);
      if (el) {
        const text = cleanText(el.getAttribute("title") || el.textContent);
        if (text) return text;
      }
    }
    const fallback = cleanText(
      link?.getAttribute("title") || link?.getAttribute("aria-label")
    );
    return fallback || "Untitled Video";
  }

  function extractCreator(renderer) {
    const selectors = [
      "ytd-channel-name #text",
      "ytd-channel-name a",
      "#channel-name #text",
      "#channel-name a",
      "#byline-container #text",
      "#byline-container a",
      ".yt-content-metadata-view-model__metadata-row a",
      ".yt-content-metadata-view-model__metadata-row .yt-core-attributed-string",
    ];
    for (const sel of selectors) {
      const el = renderer?.querySelector(sel);
      const text = cleanText(el?.textContent);
      if (text) return text;
    }
    // Channel pages omit the creator name on each video card; fall back to page header.
    const pageChannel = document.querySelector(
      "#channel-header-container ytd-channel-name #text, yt-page-header-view-model h1"
    );
    return cleanText(pageChannel?.textContent);
  }

  function extractMetadata(thumb) {
    const link = findThumbLink(thumb);
    const parsed = parseVideoLink(link?.getAttribute("href"));
    if (!parsed) return null;

    const renderer = thumb.closest(RENDERER_SELECTOR) || thumb.parentElement;
    return {
      id: parsed.id,
      url: parsed.url,
      title: extractTitle(renderer, link),
      creator: extractCreator(renderer),
    };
  }

  function updateButtonState(btn, videoId) {
    btn.dataset.videoId = videoId;
    const isQueued = queuedIds.has(videoId);
    btn.classList.toggle(QUEUED_CLASS, isQueued);
    btn.textContent = isQueued ? "✓ Queued" : "+ Queue";
    btn.title = isQueued ? "Remove from queue" : "Add to queue";
    btn.setAttribute("aria-pressed", String(isQueued));
  }

  function refreshAllButtons() {
    document.querySelectorAll(`.${BTN_CLASS}`).forEach((btn) => {
      const thumb = btn.closest(THUMB_SELECTOR);
      const link = thumb ? findThumbLink(thumb) : null;
      const parsed = parseVideoLink(link?.getAttribute("href"));
      if (parsed) {
        updateButtonState(btn, parsed.id);
      }
    });
  }

  async function toggleQueueItemByMeta(meta, btn = null) {
    if (!meta) return;

    const data = await chrome.storage.local.get({ [STORAGE_KEY]: [] });
    const queue = Array.isArray(data[STORAGE_KEY]) ? data[STORAGE_KEY] : [];
    const existingIdx = queue.findIndex((item) => item.id === meta.id);
    let removed = false;

    if (existingIdx >= 0) {
      queue.splice(existingIdx, 1);
      queuedIds.delete(meta.id);
      removed = true;
    } else {
      queue.push({
        id: meta.id,
        url: meta.url,
        title: meta.title,
        creator: meta.creator,
        addedAt: Date.now(),
      });
      queuedIds.add(meta.id);
    }

    await chrome.storage.local.set({ [STORAGE_KEY]: queue });
    if (btn) {
      updateButtonState(btn, meta.id);
    } else {
      refreshAllButtons();
    }
    showToast(
      removed ? `Removed: ${meta.title}` : `✓ Added: ${meta.title}`,
      removed
    );
  }

  async function toggleQueueItem(thumb, btn) {
    await toggleQueueItemByMeta(extractMetadata(thumb), btn);
  }

  function extractMetadataFromTarget(target) {
    if (!(target instanceof Element)) return null;

    // Ignore channel/creator links so middle-clicking a channel still opens it in a new tab.
    const anchor = target.closest("a");
    if (
      anchor &&
      !anchor.matches('a[href*="/watch"], a[href*="/shorts"]')
    ) {
      return null;
    }

    // Handle YouTube's floating inline preview overlay.
    const preview = target.closest("ytd-video-preview");
    if (preview) {
      const previewLink = preview.querySelector(
        'a[href*="/watch"], a[href*="/shorts"]'
      );
      const parsed = parseVideoLink(previewLink?.getAttribute("href"));
      if (!parsed) return null;

      const cardLink = Array.from(
        document.querySelectorAll(`a[href*="${parsed.id}"]`)
      ).find((el) => el.closest(RENDERER_SELECTOR));
      const renderer = cardLink?.closest(RENDERER_SELECTOR);
      return {
        id: parsed.id,
        url: parsed.url,
        title: extractTitle(renderer, cardLink || previewLink),
        creator: extractCreator(renderer),
      };
    }

    // Handle thumbnails, Shorts, or video title links inside a card.
    const thumb = target.closest(THUMB_SELECTOR);
    if (thumb) {
      return extractMetadata(thumb);
    }

    if (anchor) {
      const parsed = parseVideoLink(anchor.getAttribute("href"));
      if (!parsed) return null;
      const renderer = anchor.closest(RENDERER_SELECTOR);
      if (!renderer) return null;
      return {
        id: parsed.id,
        url: parsed.url,
        title: extractTitle(renderer, anchor),
        creator: extractCreator(renderer),
      };
    }

    return null;
  }

  function attachButton(thumb) {
    const link = findThumbLink(thumb);
    const parsed = parseVideoLink(link?.getAttribute("href"));

    let btn = thumb.querySelector(`:scope > .${BTN_CLASS}`);
    if (!parsed) {
      if (btn) btn.remove();
      return;
    }

    if (!btn) {
      btn = document.createElement("button");
      btn.type = "button";
      btn.className = BTN_CLASS;

      // Prevent YouTube's thumbnail link/ripple handlers from navigating.
      for (const evt of ["mousedown", "pointerdown", "mouseup"]) {
        btn.addEventListener(evt, (e) => {
          e.stopPropagation();
        });
      }
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleQueueItem(thumb, btn);
      });

      thumb.classList.add("ytq-thumb-host");
      thumb.appendChild(btn);
    }

    updateButtonState(btn, parsed.id);
  }

  function scanThumbnails() {
    scanScheduled = false;
    document.querySelectorAll(THUMB_SELECTOR).forEach(attachButton);
  }

  function scheduleScan() {
    if (scanScheduled) return;
    scanScheduled = true;
    requestAnimationFrame(scanThumbnails);
  }

  async function init() {
    const data = await chrome.storage.local.get({ [STORAGE_KEY]: [] });
    const queue = Array.isArray(data[STORAGE_KEY]) ? data[STORAGE_KEY] : [];
    queuedIds = new Set(queue.map((item) => item.id));

    scanThumbnails();

    const observer = new MutationObserver(scheduleScan);
    observer.observe(document.body, { childList: true, subtree: true });

    window.addEventListener("yt-navigate-finish", scheduleScan);

    // Intercept middle-click (button 1) on video/short thumbnails, titles, and previews.
    document.addEventListener(
      "mousedown",
      (e) => {
        if (e.button !== 1) return;
        if (extractMetadataFromTarget(e.target)) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
        }
      },
      true
    );

    document.addEventListener(
      "auxclick",
      (e) => {
        if (e.button !== 1) return;
        const meta = extractMetadataFromTarget(e.target);
        if (!meta) return;
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        toggleQueueItemByMeta(meta);
      },
      true
    );

    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && changes[STORAGE_KEY]) {
        const next = Array.isArray(changes[STORAGE_KEY].newValue)
          ? changes[STORAGE_KEY].newValue
          : [];
        queuedIds = new Set(next.map((item) => item.id));
        refreshAllButtons();
      }
    });

    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (msg?.type !== "GET_VIDEO_META") return false;
      const parsed = parseVideoLink(window.location.href);
      if (!parsed) {
        sendResponse(null);
        return false;
      }

      let title = "";
      let creator = "";
      if (window.location.pathname.startsWith("/shorts/")) {
        const activeReel = document.querySelector(
          "ytd-reel-video-renderer[is-active]"
        );
        title = cleanText(
          activeReel?.querySelector(
            "h2.title, .ytShortsVideoTitleViewModelShortsVideoTitle"
          )?.textContent
        );
        creator = cleanText(
          activeReel?.querySelector(
            "ytd-channel-name #text, ytd-channel-name a"
          )?.textContent
        );
      } else {
        title = cleanText(
          document.querySelector(
            "ytd-watch-metadata h1 yt-formatted-string, h1.ytd-watch-metadata"
          )?.textContent
        );
        creator = cleanText(
          document.querySelector(
            "ytd-watch-metadata ytd-channel-name #text, ytd-watch-metadata ytd-channel-name a, #owner ytd-channel-name #text"
          )?.textContent
        );
      }

      if (!title) {
        title = cleanText(document.title.replace(/\s*-\s*YouTube$/, ""));
      }

      sendResponse({
        id: parsed.id,
        url: parsed.url,
        title: title || "Untitled Video",
        creator,
      });
      return false;
    });
  }

  init();
})();
