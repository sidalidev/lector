# Privacy

Lector is a free Markdown editor made by Sid (https://sidali.dev). This page says, in plain words, what leaves your device and what happens to it. The detailed record, with legal bases, is in [`docs/legal/REGISTRE.md`](docs/legal/REGISTRE.md). The website version is at https://lector.sidali.dev/privacy.

## The short version

- No account. No email, no password, no profile.
- No analytics, no crash reports, no ads, no cookies, no third-party SDK.
- Your documents stay on your device unless you turn on sync.
- Sync is end-to-end encrypted: our server stores blocks it cannot read.
- Writing together is end-to-end encrypted too: only people with the link can read the document.
- Your documents are **not** encrypted on your device by Lector. Your system protects them like any other file.
- **The web app is code our server sends at each visit.** End-to-end encryption in the browser protects you from a server that only stores your blocks. It cannot protect you from a server that is hacked or forced to send modified code: that code could read your notes and your 12 words. For sensitive notes, use the desktop app or the Android or iOS app, whose code is signed and ships inside the app.

## Sync

On the web and on Android, sync is on from the first note; on a computer, you choose a folder to keep in sync. Your device draws a secret, written as 12 words. Every key comes from those words, on your device. We never receive the 12 words or the keys, and we cannot recover them for you.

Only Markdown files travel. Each file and its path are encrypted on your device (AES-256-GCM) before upload.

**What our server sees:**

- a chain identifier, derived from your 12 words, and a hash (SHA-256) of the proof your devices send with each request;
- for each document: an opaque document identifier (an HMAC of its path, unreadable without your keys), the encrypted path, the encrypted block and its SHA-256 hash, the size of the block and of the encrypted path, the modification time sent by your device, when it was last updated on the server, when it was deleted, and an encrypted deletion marker;
- how many documents you have and how much space they use;
- a random identifier drawn by each installation (`X-Lector-Device` header), sent with sync requests so that a device can ignore its own changes in the live update stream. The relay holds it in memory only and never stores it;
- when the chain was created and last used (to the hour);
- the IP address of each request. The relay uses it in memory to limit abuse and never writes it to its database or its own logs. To stop a chain from being used to share files between strangers, it also counts how many different networks read each chain over the last 24 hours, using only a hash of the network prefix with a random key replaced every day; this count stays in memory and is never written down. The reverse proxy in front of it writes every request (IP address, time, address requested, status) to an access log, kept 7 days today. Document requests name the opaque document identifier, which the database links to its chain, so while that log exists, whoever runs the server could connect an IP address to a chain. Copies of this log may also be in the server backups below until they expire. Reducing this (errors only, 3 days, no log in backups) is planned, not done.

**What our server never sees:** the content of your documents, their titles, file names or folders, your 12 words, your keys.

**How long:** a deleted document leaves an encrypted deletion marker for 30 days, so your other devices remove it too. A chain with no activity for 180 days (about 6 months) is deleted with everything in it. "Erase everything" in the app deletes your chain from the server immediately.

**Backups:** the server is backed up automatically. Backups hold the encrypted blocks and the metadata above, never your 12 words or keys. They are kept up to 30 days on the server, and monthly archives up to 6 months off site. An erased chain can stay in these backups, still encrypted, until they expire. The backup setup is server configuration, outside this repository.

**Where:** a server rented from Hetzner in Germany. Off-site backup copies are kept on the developer's computer (France) and in Apple iCloud Drive.

## Writing together (optional)

When you share a document, your device draws a new key for that document only. It is not your 12 words and gives no access to your other documents. The key is in the link, after `#`: browsers never send that part to a server, so we never receive it.

Your text, your first name, your colour and your cursor are encrypted on your device (AES-256-GCM) before they leave it. Our server passes them to the other people in the document and keeps an encrypted copy so that someone who was offline can catch up.

**What our server sees:**

- a document identifier derived from the key (it cannot be turned back into the key), a hash (SHA-256) of the proof sent when connecting, and a hash of a secret only the owner's device holds (to stop sharing);
- encrypted messages: when they arrive and their approximate size (rounded up to 64 bytes). This shows when someone types and roughly how much;
- how many people are connected to the document;
- when the document was shared and last used (to the hour);
- the IP address of each connection, in memory, to limit abuse; it is never written to the database or the application logs. The reverse proxy access log described above records the connection (IP address, time, the fixed address `/v1/collab`), never the document identifier.

**What our server never sees:** the text, the title, the names, the cursors, the key.

**How long:** a shared document with no activity for 90 days is deleted. "Stop sharing" deletes it at once; its identifier is kept for a year so the old link cannot be reused, then forgotten. Encrypted copies may remain in the server backups until they expire.

**On your device and theirs:** the shared document, its key and your first name are stored in the browser (IndexedDB and local storage), not encrypted by Lector. When you stop sharing, the others keep the copy they have; Lector cannot take it back. Anyone who has the link can read and edit the document, so send it only to the people you write with.

## Features that talk to someone else

Only when you use them, directly from your device, never through our server:

| Feature | Goes to | What they get |
|---|---|---|
| A video embedded in a document | YouTube, Vimeo or Rumble | Your IP address and the video. |
| An image in a document that points to another website (in a shared document, only after you click it) | That website | Your IP address and the image. |
| "Search the web" (desktop menu) | Google, in your browser | The selected text. |

## Updates

- Desktop and iOS apps ask `lector.sidali.dev` (also reachable as `lector.dockerbop.fr`) for updates. The Android app asks GitHub (`github.com`). These requests carry no identifier.
- The web app is downloaded from our server at each visit, so it is only as trustworthy as that server at that moment (see "The short version"). The desktop and mobile apps run the code inside the signed app.

## The website

No analytics, no cookies, nothing loaded from other websites. The reverse proxy access log described above (IP address, page, time) also covers the website and is kept 7 days today, for security. The web server keeps no access log of its own, but its error log can record the IP address of a failed request; it is kept in the server's container log until that log is rotated.

## On your device

Lector stores your preferences, the version history of your notes, an encrypted copy of your synced notes so you can read them offline (web and mobile), notes waiting to be sent while offline (already encrypted) and the sync state on your device. On desktop, the sync secret is encrypted with the system's secure storage when available. On web and mobile, only non-exportable encryption keys are kept. One exception: when a key is created there, its 12 words stay on the device, encrypted with a non-exportable key, until you save them elsewhere; they are then deleted. On Android, live sync also keeps the chain identifier and its proof (encrypted by the system keystore; they cannot open a note) and the text of your upcoming reminders, so they ring while the app is closed. The phone then stays connected to the relay, which sees its IP address while it is connected.

Lector 2.2 no longer has an assistant, reading aloud or study tools. At startup it deletes what earlier versions left on the device for them: API keys, flashcards, quizzes, highlights, tags, cached answers, chat history and reading activity.

## Deleting your data

Open **Sync**, choose **Erase everything**. The chain and every encrypted block are deleted from the server at once, for all your devices; encrypted copies remain in backups until they expire. On web and mobile the server may hold the only copy of your documents. Because there is no account, we cannot find your data from your name or email: erasing is done from a device of the chain.

## Children

Lector is not directed at children under 13. We do not knowingly collect information about children.

## Contact

contact@sidali.dev. You can also complain to the CNIL (France).

## Changes

This page changes when the code changes. See the history of this file.
