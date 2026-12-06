# Extension Manager

A small Chrome extension for turning extensions on or off quickly.

## Features

- See your installed extensions in a compact list
- Click a row to turn an extension on or off
- Search by name
- Reload one unpacked extension, or reload all unpacked extensions
- Open the browser's extensions page
- Locked extensions are shown but can't be changed

## Install (unpacked)

1. Open `chrome://extensions` (or `brave://extensions`, `edge://extensions`).
2. Turn on **Developer mode**.
3. Click **Load unpacked**.
4. Select this folder.

## Notes

- This extension uses the `management` permission to list and change extensions.
- Reload is for unpacked extensions.

## Files

- `manifest.json` — extension manifest
- `popup.html`, `popup.css`, `popup.js` — popup UI
- `icons/` — icons
