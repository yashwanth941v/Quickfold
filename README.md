# Quickfold for X

Click the bookmark to save. Click it again to unsave.

Saving opens a small list. Click a folder to add the post or uncheck it to remove the post from only that folder. Unchecking **All Bookmarks** removes the whole bookmark, including its folder assignments. Dismiss the list to keep the save.

For an already saved post, use Share → Bookmark to Folder, or press ↓ on the focused bookmark to reopen Quickfold. Type to filter. Search is visible automatically for more than six folders. Escape closes the list.

The toolbar popup includes **Show views instead of Grok**. It defaults to off. Only counts exposed by X in the action label appear.

## Install or update

In a Chromium extensions manager enable developer mode and load the unpacked `extension` folder. In Radian use Settings → profile → Extensions → Developer Mode. After an update, reload Quickfold in the manager and open X in a fresh tab. Existing tabs can keep the previous script.

## Scope

Uses the English X timeline, native bookmark control, and Share → Bookmark to Folder. No extra network requests, credentials, bookmark history or folder cache. Only the views preference is stored locally. The extension checks the rendered state, which cannot guarantee server persistence or detect concurrent edits in another tab. If X changes its controls, an operation may be unconfirmed. Verify it in X before trying again. A removed post may disappear before X exposes the updated button.

## Browser tests

Run `python3 -m http.server 8372 --bind 127.0.0.1` from the repository root. Keep the tab in front until the title says PASS.

- [Synthetic interaction suite](http://127.0.0.1:8372/test.html) covers save, dismissal, folder assignment and unassignment, removal, stale actions, rapid input, delayed folders and failures. The bottom controls switch between fixtures.
- [Layout checks](http://127.0.0.1:8372/matrix.html) compare three widths in light and dark modes with demo and worst-case labels.

Use only synthetic posts for write tests. On live X check the edit hint and settings without changing bookmarks.
