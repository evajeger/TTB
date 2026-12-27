#!/usr/bin/env python3
"""Build ZIP packages for Firefox Add-ons (AMO) and Chrome Web Store (CWS)."""

import json
import os
import zipfile

ROOT = os.path.dirname(os.path.abspath(__file__))
DIST = os.path.join(ROOT, 'dist')

LOCALE_CODES = [
    'uk', 'en', 'de', 'pl', 'lt', 'lv', 'et', 'nb', 'sv', 'fi',
    'nl', 'fr', 'sk', 'cs', 'hu', 'ro', 'bg', 'sr', 'es',
]

COMMON_FILES = [f'src/shared/locales/{code}.js' for code in LOCALE_CODES] + [
    'src/shared/i18n.js',
    'src/background/background.js',
    'src/background/context-menus.js',
    'src/background/transaction-rules.js',
    'src/background/transactions.js',
    'src/content/state.js',
    'src/content/twitch-dom.js',
    'src/content/context-actions.js',
    'src/content/recommendations.js',
    'src/content/card-visibility.js',
    'src/content/rules-and-notifications.js',
    'src/content/content.js',
    'src/pages/options/options.html',
    'src/pages/options/options.css',
    'src/pages/options/options-state.js',
    'src/pages/options/tag-list.js',
    'src/pages/options/category-list.js',
    'src/pages/options/options.js',
    'src/pages/tags/tag.html',
    'src/pages/tags/tag.css',
    'src/pages/tags/tag-state.js',
    'src/pages/tags/tag-table.js',
    'src/pages/tags/tag.js',
    'icons/icon.svg',
    'icons/icon-16.png',
    'icons/icon-32.png',
    'icons/icon-48.png',
    'icons/icon-128.png',
]


def build_zip(target_name, manifest_file, files):
    manifest_path = os.path.join(ROOT, manifest_file)
    with open(manifest_path, 'r', encoding='utf-8') as f:
        manifest = json.load(f)

    version = manifest.get('version', '0.0')
    out_path = os.path.join(DIST, f'ttb-{target_name}-v{version}.zip')

    with zipfile.ZipFile(out_path, 'w', compression=zipfile.ZIP_DEFLATED) as zf:
        zf.write(manifest_path, arcname='manifest.json')
        for rel_path in files:
            abs_path = os.path.join(ROOT, rel_path)
            if not os.path.isfile(abs_path):
                raise FileNotFoundError(f'Missing required file: {rel_path}')
            zf.write(abs_path, arcname=rel_path)

    size_kb = os.path.getsize(out_path) / 1024
    print(f'Built {out_path} ({size_kb:.1f} KB)')


def main():
    os.makedirs(DIST, exist_ok=True)
    build_zip('firefox', 'manifest.json', COMMON_FILES)
    build_zip('chrome', 'manifest.chrome.json', COMMON_FILES)


if __name__ == '__main__':
    main()
