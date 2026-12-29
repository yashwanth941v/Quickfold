# Quickfold for X

Click the bookmark to save a new post or edit a saved one. Dismiss the picker to keep the bookmark. X handles success notifications.

- Choose a folder to move the post there. Quickfold checks the new selection before clearing previously checked folders.
- Option-click (Alt-click) or Option-Return to toggle a folder without closing the picker or changing the others.
- Click a checked folder to leave just that folder. Uncheck **All Bookmarks** to unsave everywhere. This also works with Option-click or Option-Return and always closes the picker.
- Type to jump to a folder without filtering. ↑ ↓ or Control-P/N move focus. Hold either arrow to cycle through the list. From the first folder, ↑ focuses All Bookmarks. Home or ⌘↑ reaches it from anywhere. Option-↑/↓ pages through long lists. Return saves to one folder or unchecks the selected folder. Escape closes.

The picker opens once X supplies the folder rows and dismisses its own sheet. A slow connection can delay opening. Quickfold rechecks each choice in X before applying it.

Moves use separate X actions. If interrupted, the post may remain in multiple folders. Reopen the picker to check.

The toolbar popup includes **Show views instead of Grok**. It defaults to off. Quickfold uses counts exposed by X in the action label. Otherwise it hides that slot and spaces the remaining actions across the row.

## Why a folder can show ? after a re-save

If you remove a bookmark and quickly save the same post again, X’s native picker can still show the previous folder as checked. X’s “Added to your Bookmarks” message confirms the general save. It doesn’t confirm a folder assignment.

Since 0.7.5, Quickfold shows **?** for folders X reports as checked when Quickfold first reads the folder list after a fresh save. Moves skip these uncertain folders.

- **To save there**, click the **?** row or press Return for **Save if missing**. Quickfold checks X again and saves only if X now shows the folder as unchecked.
- **If the folder stays unconfirmed**, Quickfold leaves it untouched. Check the folder directly or reopen the picker later in the same tab. Reloading the page clears Quickfold’s record of the conflict.

### What we observed

In two Helium trials with Quickfold 0.7.2, the test post appeared first in the folder before removal. After re-saving, X confirmed the general bookmark in both trials.

| Time between removal and re-save | X’s native picker | Quickfold 0.7.2 | Freshly loaded folder |
| --- | --- | --- | --- |
| 2.247 seconds | Checked | Checked | Post missing from first results |
| 60.694 seconds | Unchecked | Unchecked | Post missing from first results |

Both pickers agreed in each trial. The discrepancy also occurred in X’s native UI. These observations don’t establish the underlying cause or a minimum wait time. The folder check covered only the first loaded results.

## Install or update

In a Chromium extensions manager enable developer mode and load the unpacked `extension` folder. In Radian use Settings → profile → Extensions → Developer Mode. After an update, reload Quickfold in the manager and open X in a fresh tab. Existing tabs can keep the previous script.

## Scope

Uses the English X timeline, native bookmark control, and Share → Bookmark to Folder. No direct network requests or credentials. Only the views preference is stored on disk. The tab temporarily tracks fresh bookmark IDs and conflicting folder names in memory. Reloading clears this protection, and existing bookmarks rely on X’s displayed state. The extension checks the rendered state, which cannot guarantee server persistence or detect concurrent edits in another tab. If X changes its controls, an operation may be unconfirmed. Verify it in X before trying again. A removed post may disappear before X exposes the updated button.

## Browser tests

Run `python3 -m http.server 8372 --bind 127.0.0.1` from the repository root. Keep the tab in front until the title says PASS.

- [Synthetic interaction suite](http://127.0.0.1:8372/test.html) covers save, dismissal, folder assignment and unassignment, removal, stale actions, rapid input, delayed folders and failures. The bottom controls switch between fixtures.
- [Layout checks](http://127.0.0.1:8372/matrix.html) compare three widths in light and dark modes with demo and worst-case labels.

Use only synthetic posts for write tests. On live X check the edit hint and settings without changing bookmarks.
