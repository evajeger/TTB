# Twitch Tag Blocker (TTB)

<p align="center">
  <img src="assets/promo-440x280.png" alt="Twitch Tag Blocker: hide Twitch streams by tag, locally" width="440">
</p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/twitch-tag-blocker/nhdglfkpaffbpbogjfoahpbncccemeee"><img src="https://img.shields.io/badge/Chrome_Web_Store-available-4285F4" alt="Chrome Web Store"></a>
  <img src="assets/version-badge.svg" alt="Version 1.6">
  <img src="https://img.shields.io/badge/languages-19-brightgreen" alt="19 languages">
</p>

A lightweight browser extension (Manifest V3) for Firefox and Chrome that hides Twitch streams matching your blocked tags, categories, or locally banned channels.

Everything runs **100% locally** using `storage.local` — no accounts, no tracking, and no data is sent anywhere.

**Available on the [Chrome Web Store](https://chromewebstore.google.com/detail/twitch-tag-blocker/nhdglfkpaffbpbogjfoahpbncccemeee).**

**Available on the [Mozilla add-ons](https://addons.mozilla.org/en-US/firefox/addon/twitch-tag-blocker).**

## How It Works

- **Tag rules (`Ignore` or `Local Ban`):**
  - **Ignore** — hides matching stream cards for this tag only. A channel that also has other tags stays visible; it is hidden only when a blocked tag matches.
  - **Ban (local)** — blocks the channel itself: it stays hidden on every stream, regardless of its tags.
  - Changing a tag's mode also changes every channel that was blocked through it (Ignore ↔ Ban).
  - **Partial match (optional, per tag)** — with the `~` button on the settings page, a tag also matches when it appears inside a longer word (for example `спілкування` also matches `спілкуванняТут`). Off by default; short tags (3 characters or fewer) show a warning.
- **Unified rules (`Tag` or `Category`, each with `Ignore` or `Local Ban`):** add and manage both types in one settings list. Category matching is exact; Ignore hides streams in that category, while Local Ban also adds their channels to the local ban list. Category links are excluded from tag matching.
- **Notifications:** a small queue in the corner shows automatic blocks one at a time. Turn them off, choose which types to show, or silence individual tags with the bell icon.
- **Optional automatic "Not interested":** when a recommended stream is hidden, the extension can click "Not interested" on Twitch so a new stream takes its place. Off by default; enable it in the settings and choose whether it applies to ignored streams, banned streams, or both.
- **Right-click context menu on Twitch:**
  - *Ignore tag* / *Block tag* — right-click a tag or selected text to add a rule immediately.
  - *Ban channel* — right-click a stream card or channel link to ban the channel locally.
- **Management & backup pages:**
  - Click the **TTB** toolbar icon to open settings, switch language, manage tag/category rules, switch modes, and view counts.
  - View all banned channels and ignore logs, unban or change channel modes, and **Export / Import JSON** backups.
  - Ignore logs are automatically cleared on browser startup while local bans are kept.
  - Clear the list by type (all, bans, ignores, or manual bans): per tag on the tag page, or for the whole list on the overview page.
  - Removing a rule with the **−** button also removes its related channel records. Channels banned only through that rule are unbanned; other bans stay.

## Localization

Built-in support for **19 languages** — the default matches your browser language and can be switched anytime in the settings page:

`Українська (uk)` · `English (en)` · `Deutsch (de)` · `Polski (pl)` · `Lietuvių (lt)` · `Latviešu (lv)` · `Eesti (et)` · `Norsk (nb)` · `Svenska (sv)` · `Suomi (fi)` · `Nederlands (nl)` · `Français (fr)` · `Slovenčina (sk)` · `Čeština (cs)` · `Magyar (hu)` · `Română (ro / Moldova)` · `Български (bg)` · `Српски (sr)` · `Español (es)`

To add a language, create `src/shared/locales/<code>.js`, then register it before `i18n.js` in both manifests, the extension pages, and the Chrome background loader. Add its code to `LOCALE_CODES` in `build.py`.

## Usage

1. Click the **TTB** icon in your browser toolbar to open settings.
2. Choose **Tag** or **Category** when adding a rule (e.g., `vtuber` or `Warframe`); choose **Ignore** or **Ban (local)** for each rule.
3. Visit Twitch — matching stream cards are hidden automatically.
4. Change a rule's type or action in the same list, or right-click a tag directly on Twitch.
5. Use **Export JSON** / **Import JSON** on the bans page to back up or move your lists.

## Project Structure

```text
TTB/
├── manifest.json              # Firefox MV3 manifest
├── manifest.chrome.json       # Chrome MV3 manifest
├── build.py                   # Builds store ZIPs into dist/
├── icons/                     # SVG and PNG icons
├── assets/                    # README images (promo banner)
└── src/
    ├── background/            # Small startup/context-menu entrypoints and split storage transactions
    ├── content/               # Twitch card DOM, filtering, notices, recommendations, and notifications
    ├── pages/
    │   ├── options/           # Settings page, styles, and tag/category controllers
    │   └── tags/              # Ban management page, styles, table, and actions
    └── shared/
        ├── i18n.js            # Localization API
        └── locales/           # One dictionary file per supported language
```

## Development

To generate store-ready ZIP packages for both Firefox Add-ons and Chrome Web Store:

```bash
python3 build.py
```

Run the focused storage-transaction tests with:

```bash
node --test tests/transaction-rule-type.test.js
```

Outputs:
- `dist/ttb-firefox-v1.6.zip`
- `dist/ttb-chrome-v1.6.zip`
