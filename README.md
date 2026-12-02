# YouTube Queue Saver

A lightweight Brave / Chromium (Manifest V3) extension for building a persistent YouTube watch queue and exporting it as Markdown.

## Features

- **Middle-click to queue:** Middle-click any YouTube video or Short thumbnail, title, or playing inline preview to add/remove it from your queue without opening a new tab (middle-clicking channel links still opens the channel).
- **One-click `+ Queue` button:** Hover over any video thumbnail and click `+ Queue` (or `✓ Queued` to remove).
- **Import open tabs:** Click **+ Open Tabs** in the popup to add all currently open YouTube video and Short tabs.
- **Persistent & reorderable:** Queue persists across browser sessions (`chrome.storage.local`). Reorder items via drag-and-drop or `↑` / `↓` buttons, remove individual items, or clear the whole queue.
- **Auto-next & manual skip:** Toggle **Auto-next** in the popup to show a 5-second countdown overlay (works in fullscreen too, with **Play Now** / **Cancel** / `Esc`) when a video ends, automatically removing the finished video and redirecting to the next one. Press `Alt+N` anytime on a video to remove it and skip to the next queued video immediately.
- **Markdown export:** Copy the queue as a Markdown list with `[Title — Creator](url)` links.

## Installation (Brave / Chrome / Chromium)

1. Download or clone this repository (or grab the zip from Releases and unzip it).
2. Open `brave://extensions` (or `chrome://extensions`).
3. Enable **Developer mode** (top right).
4. Click **Load unpacked** and select the `yt-queue` folder.

## License

[MIT](LICENSE)
