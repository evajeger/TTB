# Twitch Tag Blocker (TTB)

A lightweight browser extension (Manifest V3) for Firefox and Chrome that hides Twitch streams matching your blocked tags or locally banned channels.

Everything runs **100% locally** using `storage.local` — no accounts, no tracking, and no data is sent anywhere.

## How It Works

- **Tag rules (`Ignore` or `Local Ban`):**
  - **Ignore** — hides matching stream cards from the current view and logs the hit.
  - **Ban (local)** — hides the stream card and adds the channel to your local ban list so it stays hidden even on streams without that tag.
- **Right-click context menu on Twitch:**
  - *Ignore tag* / *Block tag* — right-click a tag or selected text to add a rule immediately.
  - *Ban channel* — right-click a stream card or channel link to ban the channel locally.
- **Management & backup pages:**
  - Click the **TTB** toolbar icon to open settings, switch language (**Українська / English**), manage tags, switch modes, and view counts.
  - View all banned channels and ignore logs, unban or change channel modes, and **Export / Import JSON** backups.
  - Ignore logs are automatically cleared on browser startup while local bans are kept.

## Localization

Built-in support for **19 languages** — the default matches your browser language and can be switched anytime in the settings page:

`Українська (uk)` · `English (en)` · `Deutsch (de)` · `Polski (pl)` · `Lietuvių (lt)` · `Latviešu (lv)` · `Eesti (et)` · `Norsk (nb)` · `Svenska (sv)` · `Suomi (fi)` · `Nederlands (nl)` · `Français (fr)` · `Slovenčina (sk)` · `Čeština (cs)` · `Magyar (hu)` · `Română (ro / Moldova)` · `Български (bg)` · `Српски (sr)` · `Español (es)`

To add a new language, add a new locale object to `MESSAGES` inside `src/shared/i18n.js`; it will automatically appear in the language dropdown.

## Install from GitHub

1. Download this repository:
   - Click **Code → Download ZIP** and extract it, or clone it:
     ```bash
     git clone https://github.com/evajeger/TTB.git
     ```

### Firefox
1. Open `about:debugging#/runtime/this-firefox` in the address bar.
2. Click **Load Temporary Add-on…**.
3. Select `manifest.json` inside the downloaded `TTB` folder.

> Note: Temporary add-ons are removed when Firefox restarts.

### Chrome / Edge / Brave (Chromium)
Chrome MV3 uses `manifest.chrome.json` as its manifest, so build the Chrome package first:

1. Run the build script (requires Python 3):
   ```bash
   python3 build.py
   ```
   This creates `dist/ttb-chrome-v1.3.zip` and `dist/ttb-firefox-v1.3.zip`.
2. Extract `dist/ttb-chrome-v1.3.zip` into a folder.
3. Open `chrome://extensions` and enable **Developer mode** (top right).
4. Click **Load unpacked** and select the extracted folder.

## Usage

1. Click the **TTB** icon in your browser toolbar to add tags (e.g., `vtuber`).
2. Visit Twitch — matching stream cards are hidden automatically.
3. Choose **Ignore** or **Ban (local)** for each tag in settings, or right-click directly on Twitch.
4. Use **Export JSON** / **Import JSON** on the bans page to back up or move your lists.

## Project Structure

```text
TTB/
├── manifest.json              # Firefox MV3 manifest
├── manifest.chrome.json       # Chrome MV3 manifest
├── build.py                   # Builds store ZIPs into dist/
├── icons/                     # SVG and PNG icons
└── src/
    ├── background/            # Background script / service worker & context menus
    ├── content/               # Twitch DOM filtering & toast notifications
    ├── pages/
    │   ├── options/           # Settings & language switcher page
    │   └── tags/              # Banned channels & JSON backup page
    └── shared/
        └── i18n.js            # Localization module (uk / en)
```

## Development

To generate store-ready ZIP packages for both Firefox Add-ons and Chrome Web Store:

```bash
python3 build.py
```

Outputs:
- `dist/ttb-firefox-v1.3.zip`
- `dist/ttb-chrome-v1.3.zip`
