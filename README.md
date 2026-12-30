# Quickfold for X

Click the bookmark on a timeline, a post detail page, or in the media viewer sidebar to save a new post or edit a saved one. Dismiss the picker to keep the bookmark. Only X shows bookmark notifications.

From a photo or video, Quickfold opens the matching post and shows the picker there. Closing the picker leaves you on the post. Uncheck a folder to keep the bookmark, or uncheck All Bookmarks to remove it everywhere.

The bookmark turns violet on hover. New Quickfold saves stay violet across tabs and reloads in the same browser profile while X shows the post as bookmarked. Earlier bookmarks keep X’s color. If the X profile link is unavailable, color history stays in the tab.

- Press **B** to do the same for the main post in the media viewer or on a detail page or the topmost fully visible post on Home. Posts clipped by the viewport or covered by the Home tabs are skipped. If none fit, B does nothing. Typing in an editor or the picker and X’s **G then B** shortcut still work.
- Choose a folder to move the post there. Quickfold checks the new selection before clearing previously checked folders.
- Option-click (Alt-click) or Option-Return to toggle a folder without closing the picker or changing the others.
- Click a checked folder to leave just that folder. Uncheck **All Bookmarks** to unsave everywhere. This also works with Option-click or Option-Return and always closes the picker.
- Type to jump to a folder without filtering. ↑ ↓ or Control-P/N move focus. Hold either arrow to cycle through the list. From the first folder, ↑ focuses All Bookmarks. Home or ⌘↑ reaches it from anywhere. Option-↑/↓ pages through long lists. Return saves to one folder or unchecks the selected folder. Escape closes.

The picker opens once X supplies the folder rows. A slow connection can delay opening. Quickfold rechecks each choice in X before applying it.

Moves use separate X actions. If interrupted, the post may remain in multiple folders. Reopen the picker to check.

The toolbar popup includes **Show views instead of Grok**. It defaults to off. Quickfold uses counts exposed by X in the action label. Otherwise it hides that slot and spaces the remaining actions across the row.

## Known issue

If you remove a bookmark and quickly save it again, X may still show the previous folder as checked even when the post is missing from that folder. For a new save in this tab, Quickfold shows a dash for any checked folder it hasn’t seen you add since that save. Select it to check again. For a dashed row, Quickfold loads a temporary copy of X’s folder picker when it can identify the account. It saves only if X shows the folder unchecked, then checks again in a fresh copy. Normal saves skip this step. If the dash remains, **Unverified** means Quickfold made no change.

## Install or update

In a Chromium extensions manager enable developer mode and load the unpacked `extension` folder. In Radian use Settings → profile → Extensions → Developer Mode. After an update, reload Quickfold in the manager and open X in a fresh tab. Existing tabs can keep the previous script.

## Scope

Uses the English X timeline and post detail pages, native bookmark control, and Share → Bookmark to Folder. No direct API calls or credentials. Quickfold stores the views preference and one local marker per Quickfold save, keyed by a hash of the X handle and post ID. It removes the marker when it observes an unsave. Changing handles or browser profiles starts a separate color history. No post text or folder names are written to disk. The tab temporarily tracks fresh bookmark IDs and folder names confirmed since each save in memory. Reloading clears this protection, and existing bookmarks rely on X’s displayed state. The extension checks the rendered state, which cannot guarantee server persistence or detect concurrent edits in another tab. If X changes its controls, an operation may be unconfirmed. Verify it in X before trying again. A removed post may disappear before X exposes the updated button.

## Browser tests

Run `python3 -m http.server 8372 --bind 127.0.0.1` from the repository root. Keep the tab in front until the title says PASS.

- [Synthetic interaction suite](http://127.0.0.1:8372/test.html) covers Home, detail and media viewer shortcuts, save, dismissal, folder assignment and unassignment, removal, stale actions, rapid input, delayed folders and failures. The bottom controls switch between fixtures.
- [Media regression tests](http://127.0.0.1:8372/test.html?viewerOnly) check that the picker opens on the matching post and stays there after edits.
- [Layout checks](http://127.0.0.1:8372/matrix.html) compare three widths in light and dark modes with demo and worst-case labels.

Use only synthetic posts for write tests. On live X check the edit hint and settings without changing bookmarks.
