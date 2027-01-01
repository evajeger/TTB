# Twitch Tag Blocker (TTB)

<p align="center">
  <img src="assets/promo-440x280.png" alt="Twitch Tag Blocker: hide Twitch streams by tag, locally" width="440">
</p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/twitch-tag-blocker/nhdglfkpaffbpbogjfoahpbncccemeee"><img src="https://img.shields.io/badge/Chrome_Web_Store-available-4285F4" alt="Chrome Web Store"></a>
  <a href="https://addons.mozilla.org/en-US/firefox/addon/twitch-tag-blocker/"><img src="https://img.shields.io/badge/Firefox_Add--ons-available-FF7139" alt="Firefox Add-ons"></a>
  <img src="https://img.shields.io/badge/version-1.8-9147ff" alt="Version 1.8">
  <img src="https://img.shields.io/badge/languages-19-brightgreen" alt="19 languages">
</p>

A lightweight browser extension (Manifest V3) for Firefox and Chrome that hides Twitch streams matching your blocked tags, categories, or locally banned channels.

Everything runs **100% locally** using `storage.local` — no accounts, no tracking, and no data is sent anywhere.

## How It Works

- **Tag rules (`Ignore` or `Local Ban`):**
  - **Ignore** — hides matching stream cards for this tag only. A channel that also has other tags stays visible; it is hidden only when a blocked tag matches.
  - **Ban (local)** — blocks the channel itself: it stays hidden on every stream, regardless of its tags.
  - Changing a tag's mode also changes every channel that was blocked through it (Ignore ↔ Ban).
- **Partial match (optional, per rule)** — with the `~` button on the settings page, a tag or category also matches when it appears inside a longer name (for example `Final Fantasy` matches `Final Fantasy XIV`). Off by default; short rule names (3 characters or fewer) show a warning.
- **Unified rules (`Tag` or `Category`, each with `Ignore` or `Local Ban`):** add and manage both types in one settings list. Category matching is exact unless partial matching is enabled; Ignore hides streams in that category, while Local Ban also adds their channels to the local ban list. Category links are excluded from tag matching.
- **Notifications:** a small queue in the corner shows automatic blocks one at a time. Turn them off, choose which types to show, or silence individual tag/category rules with the bell icon.
- **Optional automatic "Not interested":** when a recommended stream is hidden on the Twitch home page, the extension can click "Not interested" so a new stream takes its place. It is intentionally disabled on `/directory` and category pages to avoid layout jumps. Off by default; enable it in settings and choose whether it applies to ignored streams, banned streams, or both.
- **Inline TTB card menu:** each Twitch stream card and category card has a TTB button in the upper-right corner. It opens channel/tag/category actions, including ignore or local ban, unblock existing rules/channels, notifications, and exact or partial matching.
- **Category page controls:** category detail pages add a TTB button beside the Follow/Followed controls, so the current category can be ignored or locally banned directly.
- **Category card overlays:** ignored or blocked category cards stay in their original position and are covered by a labeled TTB overlay. They do not increase category/ignore statistics and do not create fake channel history entries.
- **One-time directory notice:** the Twitch layout notice on `/directory` and category pages is dismissed once per page in the current tab session, instead of reopening during navigation.
- **Category card support:** category cards on the home and directory pages expose the same category rule controls and can be replaced through “Not interested” when automatic recommendations are enabled.
- **Lightweight card handling:** menu positioning uses one-time checks instead of continuous animation loops, DOM filtering is debounced, and already attached cards are cached to avoid repeated injection.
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
4. Change a rule's type or action in the same list or with the TTB button on a Twitch stream or category card.
5. Use **Export JSON** / **Import JSON** on the bans page to back up or move your lists.

## Project Structure

```text
TTB/
├── assets/                        # README images (promo banner, version badge)
├── dist/                          # Generated store ZIP packages (created by build.py)
├── icons/                         # Extension icons (SVG source and PNG sizes 16–128)
├── src/
│   ├── background/                # Service worker: startup and storage transactions
│   │   ├── background.js          # Background entry point
│   │   ├── transaction-rules.js   # Rule-related storage transactions
│   │   └── transactions.js        # Shared storage transaction helpers
│   ├── content/                   # Content scripts injected into Twitch pages
│   │   ├── content.js             # Content script entry point
│   │   ├── state.js               # Content script state
│   │   ├── twitch-dom.js          # Twitch card DOM access
│   │   ├── card-visibility.js     # Hides or shows stream cards
│   │   ├── context-actions.js     # Shared channel and tag page actions
│   │   ├── card-menu.js           # Inline TTB menu on stream and category cards
│   │   ├── recommendations.js     # "Not interested" handling for recommendations
│   │   └── rules-and-notifications.js # Rule matching and notification queue
│   ├── pages/
│   │   ├── options/               # Settings page
│   │   │   ├── options.html
│   │   │   ├── options.css
│   │   │   ├── options.js         # Settings page controller
│   │   │   ├── options-state.js   # Settings page state
│   │   │   └── rules-list.js      # Tag/category rules list
│   │   └── tags/                  # Ban management page
│   │       ├── tag.html
│   │       ├── tag.css
│   │       ├── tag.js             # Ban management page controller
│   │       ├── tag-state.js       # Ban management page state
│   │       └── tag-table.js       # Banned channels and ignore logs table
│   └── shared/                    # Code shared across the extension
│       ├── i18n.js                # Localization API
│       └── locales/               # One dictionary file per language (19 total)
├── tests/
│   └── transaction-rule-type.test.js  # Storage-transaction tests
├── .gitignore
├── build.py                       # Builds Firefox and Chrome ZIPs into dist/
├── manifest.json                  # Firefox MV3 manifest
├── manifest.chrome.json           # Chrome MV3 manifest
└── README.md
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
- `dist/ttb-firefox-v1.8.zip`
- `dist/ttb-chrome-v1.8.zip`
