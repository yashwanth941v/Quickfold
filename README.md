# Quickfold for X

Quickfold uses the existing bookmark icon on English X timelines. The fill follows X’s bookmark state. Open the extension popup for **Show views instead of Grok**. It defaults to off. When enabled the action row shows a chart and, where X exposes one in the action label, a compact count. Missing counts stay blank.

| Gesture | Result |
|---|---|
| Click a new bookmark | Save to All Bookmarks |
| Click a saved bookmark | Choose a folder without unsaving |
| Hold for 340 ms or Shift-click | Open the picker without saving first |
| Double-click | Start the default save, then open the picker |
| ↓ on the focused bookmark | Open the picker |
| Type, ↑ ↓, Enter | Filter, choose and confirm |
| Escape or outside click | Close the picker |

The picker starts on All Bookmarks. Existing folder assignments and ambiguous names are disabled. A confirmation beside the button follows X’s own saved state. Folder confirmation can briefly reopen X’s picker under the custom interface for readback. On an unconfirmed save, check X before trying again. Use Share → Bookmark to Folder for the native experience.

## Install or update

In the Chromium extensions manager, enable developer mode and choose **Load unpacked** with the `extension` directory. In Radian use Settings → profile → Extensions → Developer Mode. Keep that folder in place. After an update, reload Quickfold in the manager and use a new X tab. Existing tabs may still have the previous script.

## Scope

Requires X's current English post links, native bookmark controls and Share → Bookmark to Folder for folder management. If X changes its markup, use X directly. This UI reads the rendered state, which cannot guarantee backend persistence or guard against simultaneous changes on another device. There are no network calls from the extension, credentials, post archives, folder caches or global hotkeys. The storage permission saves the views preference locally.

## Browser tests

From the repository root run `python3 -m http.server 8372 --bind 127.0.0.1`. Keep each test tab in front until its title says PASS.

- [Interaction suite](http://127.0.0.1:8372/test.html) covers synthetic writes, delayed lists, gestures, errors, saved status, missing counts and navigation. Use the bottom switch to explore demo, worst case, empty, one or 1,000 folders.
- [Layout checks](http://127.0.0.1:8372/matrix.html) compare demo and worst-case geometry at three widths in light and dark modes.

For a read-only live smoke test, focus a bookmark using Tab, press ↓, search, move the highlight, and dismiss with Escape. Avoid clicking unsaved posts during read-only tests.
