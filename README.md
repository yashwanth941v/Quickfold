# Quickfold for X

Click the folder-plus icon beside Share, then choose a folder. Type to filter, use ↑ and ↓ to move, Enter to save, or Escape to close. Checked folders are unavailable. The ordinary bookmark button stays unchanged.

## Install

Open the Chromium extensions manager (in Radian, Settings → your profile → Extensions → Developer Mode). Enable developer mode if needed, choose **Load unpacked**, and select this repository’s `extension` directory. Open a fresh X tab. Keep the directory in place. After changing the script, reload Quickfold in the manager and open another fresh tab.

## Scope

Requires English X with Share → Bookmark to Folder, an existing folder and a post permalink. Quickfold uses X’s visible controls, checks the post route and clicks only an unselected, uniquely named folder. It checks X’s selected state afterward, reopening the picker if necessary. This can briefly show X’s dialog. If unconfirmed, inspect the folder before trying again. The check reflects X’s UI and cannot guarantee server persistence or detect simultaneous changes in another tab.

No external requests, storage, global shortcuts, background service or extra permissions. Use X’s native menu for folder management or if its markup changes.

## Check

Run `python3 -m http.server 8372 --bind 127.0.0.1` from this directory. Open http://127.0.0.1:8372/test.html in a current Chromium browser and keep it foregrounded until the title says PASS Quickfold. The fixture uses synthetic controls and simulated writes. For a read-only live check, open the picker on saved and unsaved posts, filter, move with arrows and press Escape.
