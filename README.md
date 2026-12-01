# Lector

Lector is a light Markdown editor and viewer for your own `.md` files: write, read, and write together in real time.

- Markdown with GitHub extensions and code highlighting
- A CodeMirror editor, and real-time co-writing by invitation link, end-to-end encrypted
- File tree, quick open, full-text search, command palette, table of contents, themes
- Tasks and reminders written in your notes

## Principles

- **No account.** No email, no password, no subscription. Nothing to sign up for.
- **End-to-end encrypted sync.** Every document and its path are encrypted on your device (AES-256-GCM) before they leave it. The relay stores encrypted blocks and encrypted paths, plus the metadata it needs to sync them (an identifier for your chain and for each document, sizes, hashes of the encrypted blocks, timestamps, encrypted deletion markers): never the content, the titles or the paths in readable form. The full list is in [PRIVACY.md](PRIVACY.md).
- **No tracking.** No analytics, no ads and no tracking SDK, in the app or on the site.
- **Open source.** The apps and the relay are in this repository.

## Install

- **macOS**: download the universal DMG from the [GitHub releases page](https://github.com/sidalidev/lector/releases). The window shows the app shipped inside the signed Mac app (no code from the server), and a folder of `.md` files on your Mac stays in sync in the background, like a cloud drive (Sync menu). The app updates itself.
- **Android**: install the APK from [GitHub Releases](https://github.com/sidalidev/lector/releases), or add Lector to [Obtainium](https://apps.obtainium.imranr.dev/redirect?r=obtainium://add/https://github.com/sidalidev/lector). The app also updates itself: it checks a signed manifest on GitHub Releases and asks Android to install the new version. Android 7.0 or later; saving the 12 words to your password manager needs Android 14 or later.
- **iOS**: the App Store release of 2.0 is pending. Until then, build it from source with Xcode (see [CONTRIBUTING.md](CONTRIBUTING.md)). iOS 15 or later.
- **Web**: open [lector.sidali.dev](https://lector.sidali.dev/). Nothing to install. Once visited, it also opens offline.

Windows and Linux builds can be made with electron-builder (`npm run dist:win` for Windows, `npm run dist -- --linux` for Linux, since electron-builder otherwise builds for the current platform only) but are not published yet.

## Screenshots

<!-- TODO: add generated light and dark screenshots (desktop and Pixel) before the public release. No mockups. -->

## Tasks and reminders

Tasks are plain Markdown, the same syntax as the Obsidian Tasks and Reminder plugins, so your notes read the same in any editor:

```markdown
- [ ] Call the bank ⏰ 2026-11-03 14:30
- [ ] Pay rent 📅 2026-11-05
- [x] Send the form ✅ 2026-11-02
```

- `⏰ YYYY-MM-DD HH:mm`: a reminder at that time. `⏰ YYYY-MM-DD` alone reminds you at 9:00.
- `📅 YYYY-MM-DD`: due that day, with a reminder at 9:00 (a `⏰` on the same line wins).
- `✅ YYYY-MM-DD`: added when you check a task in Lector, removed when you uncheck it.
- Times are wall-clock times: 14:30 means 14:30 where the device is. Lines in code blocks are ignored.

Tap a box in any note to check it: Lector writes the change into the file, through the same path as the editor, so it syncs and handles conflicts like any other edit. **Today**, at the top of the sidebar, gathers overdue tasks, those due today and the next 7 days from all your notes. **New task** (⌘N on a computer, or the command palette) adds a line to `Inbox.md` at the root of your notes, with an optional date and time.

Each device reads your notes and schedules its own local notifications, at the exact time: Android and iOS through the system alarm (no Google service), macOS while Lector is running, the web while the tab is open. No server knows about your reminders. Notifications are asked for when one of your notes has a reminder.

On Android, a synced phone stays up to date with the app closed: a small service keeps one encrypted connection to the relay (Android shows a discreet permanent notification for it), reads changes as they arrive, schedules their reminders, keeps all your notes readable offline and sends what you wrote offline as soon as the network is back. It needs no Google push service, starts again after a restart of the phone, and never holds the keys that open your notes: they stay in the app's web view.

## How sync works

1. Press Start and write: your first device draws a random 128-bit secret, written as 12 words (BIP39), and sync is on, even if you start offline. Lector then asks you once to save the words in your password manager (or on paper).
2. Every key is derived from that secret on the device: the public id of your storage on the relay, the proof sent with each request, the encryption keys. The secret itself never leaves your devices.
3. Other devices join with the same 12 words (or a QR code, in browsers that can scan one). Only `.md` and `.markdown` files travel; images and other files stay where they are.
4. Each chain gets 20 MB in total, 512 KB per document and 5,000 documents. A chain with no activity for 6 months is deleted from the relay.

The full protocol, with test vectors: [docs/CHAINE.md](docs/CHAINE.md) (in French for now, also served at [lector.sidali.dev/sync](https://lector.sidali.dev/sync/)). In English: [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md) and [PRIVACY.md](PRIVACY.md).

## Security and audit

Audit status: No third-party audit yet; internal review on 2026-10-26 ([docs/security/2026-10-26.md](docs/security/2026-10-26.md), in French).

Exodus Privacy report: pending.

Documents are **not encrypted at rest on your device yet**. On a computer, your vault is a regular folder of Markdown files, protected by your system like any other file. Encryption is about what goes to the relay.

- [SECURITY.md](SECURITY.md): how to report a vulnerability, fingerprints, incident procedure
- [PRIVACY.md](PRIVACY.md): what leaves your device, and why
- [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md): what is protected, and what is not
- [NON_GOALS.md](NON_GOALS.md): what Lector will never do

## If Lector stops

Lector is built so that you can keep your documents without it.

- **Your vault is a folder of plain Markdown files.** On a computer, the folder you sync is readable by any text editor, Obsidian or `cat`.
- **The relay can be self-hosted.** Its code is in `back/` and the production setup (Docker Compose behind a Traefik reverse proxy, nginx for the site and the web app) is in `deploy/`. The web app talks to the relay of the origin it is served from, so a self-hosted web app uses your relay. The desktop and mobile apps point to `lector.dockerbop.fr` for now; a relay address setting is planned.
- **Export.** On a computer, the vault folder is your export. On the web and on mobile, Import notes brings in a folder of Markdown files, but there is no local vault and no "export everything" yet: the relay may hold the only copy of your documents there, so keep a computer in your chain if you need an offline copy.

## Development

Requires Node.js 22 or later.

```bash
npm ci                 # at the root
npm ci --prefix back   # relay

npm run dev            # front dev server (http://localhost:5173)
npm run start          # Vite + Electron in dev mode
npm run build          # front build into front/dist/
npm run dist           # build + Electron packages (DMG, ZIP)
```

Relay on your machine: copy `back/.env.example` to `back/.env`, then `cd back && npx prisma db push && npm start`.

### Tests

```bash
npm run test:chaine    # chain unit tests (crypto, client, sync, desktop)
npm run test:api       # /v1/chain API against a throwaway test relay (Playwright)
npm run test:flows     # UI flows in the browser (Playwright, uses the installed Chrome)
npm run test:poids     # fails if the startup JS of /app/ exceeds its budget (150 KB gzip)
npm run test           # every Playwright project
```

Playwright starts the test relay and Vite itself (`e2e/playwright.config.js`).

### Mobile

```bash
npm run cap:ios        # build + cap sync ios, then open front/mobile/ios/App/App.xcodeproj
npm run cap:android    # build + cap sync android
```

Mobile: Capacitor 8 (iOS, Android). On iOS, the web bundle updates through a signed OTA (`tools/sign-ota.mjs`). On Android, the whole app updates itself: a signed APK on GitHub Releases with an Ed25519-signed manifest (`tools/release-android.mjs`), checked in the app (signature, SHA-256, certificate, newer version) and installed through the system screen.

Android release signing: the keystore never lives in the repository. Copy `front/mobile/android/keystore.properties.example` to `keystore.properties` (ignored by git) and fill it in. Without it, the release build is not signed.

## Stack

- **Front**: Preact (with `preact/compat`) + Vite, one codebase for the web (PWA), desktop and mobile; CodeMirror 6 editor, Yjs for co-writing
- **Desktop**: Electron. macOS is published (DMG on the GitHub releases page)
- **Mobile**: Capacitor 8 (iOS, Android)
- **Relay**: Node + Express + Prisma + SQLite, a blind `/v1/chain` API (encrypted blocks only)

Where things live: [ARCHITECTURE.md](ARCHITECTURE.md).

## Contributing and support

- [CONTRIBUTING.md](CONTRIBUTING.md)
- [SUPPORT.md](SUPPORT.md)
- [CHANGELOG.md](CHANGELOG.md)
- [docs/REMOVED.md](docs/REMOVED.md): what was removed, and why

## License

The apps are under the MIT license ([LICENSE](LICENSE)). The relay in `back/` is under the AGPL-3.0 ([back/LICENSE](back/LICENSE)).

Made by Sid, [sidali.dev](https://sidali.dev). Contact: contact@sidali.dev.
