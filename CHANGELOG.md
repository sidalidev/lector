# Changelog

## 2.4.7 (2026-12-25)

- Mac: Print booklet prints at once on your default printer, two-sided and in color, without the print window. Under the button, Lector says where the booklet is: printing, printed, or stopped because the printer is out of paper, jammed, has a cover open, is out of ink, is paused or cannot be reached. Cancel stops it while it waits or prints.
- Mac: Other printer, under the booklet, opens the print window as before. Print booklet opens it too when no default printer is set, or when yours cannot print on both sides.

## 2.4.6 (2026-12-21)

- Pinned notes stay at the top of the list, on the phone and on the computer. Swipe a note to the right, touch and hold it, or use the menu when it is open; on the computer, right-click it in the list. The pin lives in the note itself (`pinned: true` in its front matter, hidden in the editor), so it follows the note to every device and survives a rename.
- Phone: swipe a note in the list, to the right to pin it, to the left to delete it. A small tick tells you when letting go will act; let go before, and the note slides back. Delete still offers Undo.
- Android 14 and later: the back gesture shows where it leads. The note follows your finger and uncovers the list, a sheet slides down, and going back before the end leaves everything in place.
- A note's front matter (the `---` block at the very top) no longer shows as a line and a title: it folds away, or becomes a small Properties button when it holds more than a pin. Touch it to edit. It stays out of the booklet and the note's name too.

## 2.4.5 (2026-12-21)

- Phone, navigation: the list of notes is a screen of its own. Folders come first, then your notes, the latest on top, each with its first lines and its date. Touch a folder to go in, a note to open it: it slides over the list, and the arrow at the top or the back gesture goes back one step at a time (a sheet, a note, a folder, then the home screen). A note opened from Tasks or Recent goes back there. The round buttons that floated over the page are gone.
- Phone, writing: a bar above the keyboard with heading, bold, italic, checkbox, bullets, link, undo, redo and a button to put the keyboard away. Bold or italic at the end of a marked word steps out of it.
- Phone, writing: the page follows the cursor when you write at the bottom of a long note; the last lines used to go behind the keyboard. The keyboard capitalizes the start of a sentence and corrects as you type.
- New note opens at once with the keyboard up, without waiting for the network. It is created with its first line, which names it as soon as you go back to the list; left empty, it never existed. On the phone it goes in the folder you are looking at.
- Delete a note: touch and hold it in the list, or use the menu when it is open. Undo brings it back for a few seconds.
- Fix: when another device changes the note you are typing in, both versions are kept again. A background refresh of Tasks could let yours replace the other one without a word.
- Android: turning dark mode on or off while Lector is open updates the status bar too.

## 2.4.4 (2026-12-20)

- Android widget: each Tasks widget shows what you choose when you add it, your reminders (Overdue, Today, Next 7 days), your Inbox or one of your lists. Change it later from the widget's settings button (touch and hold the widget). A list widget is titled with the list's name and shows its open tasks in the order of the note.
- Tick a task right on the widget: its ring fills at once, and the task is written as done in its note in the background, without opening Lector. Offline, it waits on the phone and is written as soon as the network is back, or when you open Lector. Touch it again before then to take it back.
- On a list widget, + opens the list's card in Tasks with the cursor in its field and the keyboard up, ready for the next line; the title opens the Tasks page on that card. Touching a task still opens its note at its line.
- Tasks, on the phone: while you type a task, the field sits in the middle of the screen above the keyboard and the round buttons step aside; closing the keyboard brings them back.

## 2.4.3 (2026-12-20)

- Phone: the Notes sheet scrolls again. On a recent Android WebView (Chromium 144 or later, GrapheneOS's included), the list of notes stayed stuck where it opened.
- Find a note, at the top of the note list, also looks at folder names: type a folder and its notes come up, each with its folder under its name. It says so when nothing matches.

## 2.4.2 (2026-12-20)

- Recent, Just arrived: a note created somewhere else (another device, or another app that writes into your folder) shows at the top of Recent until you open it, a week at most, and Recent in the note list counts them. The list stays on the device, like the rest of Recent.
- Tasks: lists come most recent first. A list untouched for two months waits under Older lists, and a list with nothing left to do leaves the page.
- Tasks: a task shows three lines at most on a card, without its Markdown marks (bold, links); reminders and the Android widget show the same clean text.

## 2.4.1 (2026-12-20)

- Tasks, as a board of cards: after your reminders (Overdue, Today, Next 7 days), the Inbox and every note made mostly of checkboxes show as a card, wherever the note lives. A card shows the first open tasks of its note, checks them right there, and its field adds a line to the note; the tasks checked today stay under the others, to uncheck. New list (on the page, or in the command palette) starts a note in the Lists folder. Touch a title to open the note.
- Mac: a note written into your folder by another app shows up in Lector about a second later, instead of three.
- Booklet (Tools, or the command palette with Cmd+Shift+P): the open note, or its whole folder with each note as a chapter, as a small A5 book to flip through: cover with the note's title, contents on page 2, chapters starting on the right, page numbers in the outer corners, running heads (title on the left, section on the right, none where a chapter starts), in Lector's fonts. Print booklet sends the sheets in booklet order (A4 landscape, two pages per side, backs already turned for the default two-sided setting); Save PDF keeps the same sheets as a file. Choose Staples (two marks on the fold of the outer sheet) or Sewing (three hole marks in the middle of the booklet); fold marks on every sheet.
- Recent is back, under Tasks (and Recent notes in the command palette): the notes you opened, grouped by day with the time, newest first. The list stays on the device; Clear this list empties it, and a note that no longer exists leaves the list when you touch it.
- With a sync chain (Mac and browser), Lector opens the note you had open last, as on the phone. With no note open, the empty screen now says to open a note instead of "Choose your source".
- Mac: updates arrive on their own again. The update server still offered an old 1.x version, so 2.x apps never saw a newer one.
- A calmer window on the Mac and in the browser: the round buttons that floated over the note and the list are gone. The title bar holds the note list button on the left, the folder and the note in the middle (Garden › Tomatoes, without ".md"), and History, Share, New note, Tools and Contents on the right. The version number moved to About. On the phone the round buttons stay, and Tools is there even with no note open.
- A dot next to the note's name tells how sync is going: green when everything is sent, pulsing while a change leaves, "Offline" when notes wait for the network, "Not synced" when the locker refuses a note. Click it to open Sync.
- The note list starts with Find a note, then Tasks, Recent and New note. Change source moved to Tools, and only shows for a folder you picked yourself: with a sync chain it led back to the same notes.
- The command palette (Cmd+Shift+P) finds your notes by name too, and with nothing typed it offers the notes you opened last. Each shortcut sits on the right of its command, and a command that does not apply right now (Print with no note open) is not offered. New command: Search all notes (Cmd+Shift+F).
- Mac: Cmd+N starts a new note.
- One word for one thing: "note" everywhere, instead of file or document.
- Chord diagrams: a ```chords block draws chord boxes, in the note, in print and in the booklet. One chord per line: its name, the frets, then the fingers if you like, as in `G xx0232 000132`; `x` mutes a string, and a chord high on the neck shows its first fret. Name the block after the instrument to see its strings under each box: ```ukulele (G C E A), ```guitalele (A D G C E A) or ```guitar (E A D G B E).
- Sheet music is back: an ```abc block (ABC notation) is drawn as a staff, in the note, in print and in the booklet, with chord names and lyrics under the notes. ```abc-guitalele, ```abc-guitar and ```abc-ukulele add the tablature of the instrument under the staff. Drawn on the device by abcjs, loaded only for a note that has sheet music; no sound, nothing fetched from another site.
- Notes in color, to learn the position and the note together: each note has its color in the sheet music (note head and tablature number), on chord boxes (each finger dot and string name) and on the fretboard, in rainbow order as in the Boomwhackers code: C red, D orange, E yellow, F green, G blue, A indigo, B violet, sharps in between.
- Fretboard: a ```fretboard-guitalele block (or -ukulele, -guitar) draws the neck with every note in its color and both its names (Do C), frets 0 to 12 or the range you write. Add do (Do Ré Mi) or abc (C D E) after the range to show one name per note.
- Every note you name takes its color too, in the text, tables, titles, contents and booklet: write it with its letter, Do (C), fa♯ (F♯), La m (Am), or alone between backticks with its capital, `Do`, `Fa♯`, `La m`, `Sol 7`. A chord block with French names (La m) shows French string names (La Ré Sol Do Mi La). Chord names above the staff and on chord boxes take the color of their note, the note names under the staff too (smaller, with the letter below), and each tablature number sits on a small disc of its note's color.
- Instrument: an ```instrument-guitalele block (or -ukulele, -guitar) draws the instrument in fine lines, its strings in the color of their note. Write back to see it from behind, lying to lay it down, parts to name its parts (headstock, nut, frets, bridge…).
- Booklet of a folder: a note named Cover (or Couverture) decorates the cover under the title, and a note named Back (or Dos) fills the back cover; neither counts as a chapter. A folder you printed whole opens as Whole folder the next time.
- Booklet: mermaid diagrams are drawn in it, on white paper whatever the app's theme, and images show at their size, never wider than the text or taller than the page. An image that cannot be found leaves its description, as in the note.
- Mac: in the booklet, This note / Whole folder, Staples / Sewing and the close button answer the click again (they sat under the window's title bar, which took the click to move the window).
- Booklet, prettier with less ink: chapter titles in the app's color with their number above, contents titled in the language of the text, a hairline frame instead of a grey fill around code and tablatures, no ligatures in code, and French punctuation (: ; ? !) never starts a line.
- Shared editing: the server uses a fixed version of its WebSocket library (ws 8.23), so a client can no longer make it use more and more memory by flooding it with pings.

## 2.4.0 (2026-12-04)

- Sounds: a soft tick when you check a task, a lower one when you uncheck it, a light pop for a new note, each under a quarter of a second. On Android they play only when the phone rings (never on vibrate or silent). Tools, Sounds turns them off.
- Reading ruler is back (Tools, or the command palette): a clear band follows the line you read and the rest fades. On a computer it follows the pointer on a spring; on the phone it stays two fifths down the screen and the text scrolls under it.
- Spring animations: buttons press down at once and come back on a spring, panels open with a light bounce. "Reduce motion" in the system turns them off.
- Tasks is the new name of Today: overdue, today and the next 7 days, from every note.
- Android: a Tasks widget for the home screen. It shows what is overdue, due today and in the next 7 days, in the app's colors, light or dark. Touch a task to open its note at that line, + to add one, the title to open Tasks. It reads only the list the app already keeps for reminders: no network, nothing new leaves the phone.
- The file list no longer says "No .md files" while your notes are still loading, or when the network failed: it waits and tries again.
- Print the open note (Tools, the command palette or Cmd+Option+P). The whole note prints, on as many pages as it needs, at a size made for paper and across the full width of the sheet. A title stays with the text that follows it, a table row is never cut in two, and numbered lists keep their numbers.
- Tables no longer cut a word in two when a column is narrow.

## 2.3.1 (2026-12-03)

### Everywhere
- Mermaid diagrams are back: a ```` ```mermaid ```` block shows as a diagram, in the app's colors, light or dark. Touch it to edit the text. The diagram code loads only when a note has one, so Lector starts as fast as before; on the web it is downloaded the first time, then kept for offline use.

### Android
- The update banner shows on every screen, the first one included, and Lector checks once an hour instead of once a day.
- Tools, About: Check for updates.

### Mac
- Automatic updates work again: the Mac app was missing two files it needs to download an update.
- The window shows the app that ships inside the signed Mac app, never code from the server: a hacked server cannot change what reads your notes or your key.
- Deleting many notes at once (a folder emptied or moved by mistake, a faulty device) is held until you choose: Put Them Back, Delete Everywhere or Decide Later. Renaming a folder is not a deletion.
- A note deleted on another device goes to the hidden .lector-sync/trash folder, and the version a sync replaces is kept in .lector-sync/previous (the first of each day). Both are kept 90 days.

## 2.3.0 (2026-12-01)

- Open Lector and write: one button, no folder to choose, no words to copy first, and sync is on from the first note, even if you start offline (web and Android). If your password manager already holds your key, the same button opens your notes.
- Your key is saved afterwards: Android offers it to your password manager right away, and a banner reminds you until it is saved. "I have other 12 words", in Sync, joins your other devices and brings along the notes written here.
- Phones that use a folder without sync keep it.
- A + button starts a note at once. It takes the name of its first line when you leave it, and goes away if it stayed empty.
- Import notes brings in a folder of Markdown files (web and Android). Nothing is overwritten, nothing is imported twice, and your folder is left as it is.
- Search, import and sync are now in the Tools panel of the phone.
- On the phone and the web, all your synced notes can be read and edited offline, even after a restart and even if you never opened them on this device. The copy kept on the device stays encrypted.
- Android, with the app closed: notes and reminders written on another device arrive within seconds, and what you wrote offline is sent when the network is back. No Google push service.
- Android reminders ring at the exact time, follow a change of time zone, come back after a restart, and go away when you check the task on another device. A reminder that came in late because the phone was offline is shown on arrival.
- The phone always opens on your synced notes, and tapping a reminder opens its note.

## 2.2.3 (2026-12-01)

- New icon, the same everywhere: the cursive L in morocco red on parchment, between four gilt corners.
- New colors to match: sepia ink and morocco red on cream, dark leather and gilt at night.

## 2.2.0 (unreleased)

Lector stays a light Markdown editor: everything not about writing or viewing Markdown is gone, so the app starts fast and stays fast while you type. Details and reasons in [docs/REMOVED.md](docs/REMOVED.md).

### Mac
- The window is the web app (lector.sidali.dev): the same Lector everywhere, opening instantly and offline once visited. A short "You are offline" page offers to try again if the very first opening has no connection.
- A folder of `.md` files stays in sync in the background, like a cloud drive, even with the window closed; only Quit stops it. Sync menu: folder and last sync, Show the Folder in Finder, Keep a Folder in Sync…, Stop Syncing This Folder. The folder gets the Lector icon unless it already has one of its own.
- Open at Login (Lector menu): on by default once a folder is in sync; Lector then starts without a window.
- No more typing the 12 words twice: the window signs in with the key of this Mac, or gives the Mac the key you create or enter in it. Use the Key of This Window for the Folder… moves the folder to the key of the window (the previous storage is not erased).
- Updates are checked at launch and every 6 hours, downloaded in the background and installed when you quit, with a quiet notification.
- Removed from the Mac app: opening `.md` files from the Finder, the separate desktop screens and file dialogs, PDF export, the old iCloud Drive settings sync.

### Removed
- Sheet music and music: ABC notation, chord, tab and strum blocks, MIDI and Guitar Pro playback, MusicXML.
- Study tools: flashcards, spaced repetition review, quizzes, mastery scores, streaks and activity tracking.
- The assistant and everything that called an AI or voice provider: chat, generated summaries, keywords, glossary, difficulty and mind maps, the API keys screen, the local command-line assistant on a computer, and reading aloud.
- YouTube transcript import on a computer. A link to a YouTube, Vimeo or Rumble video still shows the video.
- Reading ruler, auto-scroll, highlights panel, tags, mind map and note graph, the second reading progress bar, subtitle (`.srt`) files.
- On a computer: EPUB export and the window opacity slider.
- Math rendering (KaTeX): `$...$` and `$$...$$` now stay plain text.
- Mermaid diagrams: a ```` ```mermaid ```` block now shows as plain code.
- PDF export of a note or a folder (print).
- Vim-style navigation keys (j, k, h, l, g, G). ⌘[ and ⌘] still go back and forward.
- The hosted training mode of the web app (`?hosted=`, `/formation/`).
- Demo mode (`?demo`): a new key opens a welcome note instead.
- Focus mode and the reading progress bar.
- "Show Markdown syntax" (raw source mode): the formatted editor is the only mode, the syntax shows on the line you edit.
- Favorites and recent files in the sidebar. The file tree, quick open (⌘P) and search remain.
- Text size (⌘+, ⌘−, ⌘0): use the browser or system zoom.
- Syntax colors in code blocks: notes open in the formatted editor, where code blocks use a monospace font without colors.
- On a computer, the old sync of reading positions and settings through iCloud Drive (`.lector/` in the iCloud container). Reading positions stay on each device.

### Improved
- The web app shows your notes much sooner: its startup JavaScript went from about 1.3 MB to about 80 KB (gzip), where the page used to stay blank for about 4 seconds. A shared document (`/d/`) went from about 320 KB to about 185 KB. A test now fails if the startup of the web app grows past 150 KB.
- The app runs on Preact, a much smaller engine with the same components.
- Lighter fonts: Figtree and Bricolage Grotesque as compressed Latin subsets; other fonts load only when a note needs them.
- A lighter editor: no bracket matching, auto-closed brackets or auto-indent, which served code, not Markdown. Lists still continue on Enter.
- Opening a note no longer waits for the editor to download step by step: as soon as your notes folder is known, or while you create or enter your key, the note view and the editor download together.
- Fewer fonts: Literata, unused, is gone; JetBrains Mono keeps only its Latin subsets and Noto Naskh Arabic only its Arabic subset, each downloaded only when a note shows such characters. The site pages use WOFF2.
- The web app opens instantly and offline once visited: a small service worker keeps its files (code, styles, Latin fonts, icons). The page itself always comes from the network first, so a new version is used at the next reload. Your documents and every call to the relay (`/v1`) never go through this cache.
- The formats guide written in your vault on a computer (`LECTOR-FORMATS.md`) now says math and Mermaid diagrams are no longer rendered.

### Privacy
- Fewer outgoing connections: Lector no longer contacts Anthropic, ElevenLabs, `paulrosen.github.io` or `surikov.github.io`, and no longer runs yt-dlp. What is left: sync and updates (`lector.dockerbop.fr`, `github.com`), videos you link to (YouTube, Vimeo, Rumble) and "Search the web" (Google). The About screen lists them.
- At startup, Lector erases what earlier versions kept on the device for the removed features: saved API keys (on a computer, `api-keys.dat`), flashcards, quizzes, highlights, tags, cached answers, chat history and reading activity. Your notes are not touched.

## 2.1.1 (2026-11-09)

### Fixed
- On a computer, a network drop (sleep, Wi-Fi change) could open a second connection for update notices, and each later drop doubled them, until the whole system ran short of resources and froze. Lector now keeps one connection at a time, waits longer between retries when the server does not answer, and does nothing while the computer sleeps.

## 2.1.0 (2026-11-02)

### New
- Tasks in any note: tap a `- [ ]` box to check it off. Lector writes `- [x]` and the date, `✅ 2026-11-02`, into the file, like the Obsidian Tasks plugin, and syncs it like any other edit.
- Reminders written in your notes: `⏰ 2026-11-03 14:30` for a time, `📅 2026-11-05` for a due date (reminder at 9:00). Each device schedules its own local notifications; no server knows about them.
- Today, at the top of the sidebar: overdue tasks, those due today and the next 7 days from all your notes, with the note they come from. Check them off from there.
- New task (⌘N on a computer, or the command palette) adds a line to Inbox.md, with an optional date and time.

### Improved
- Touching a reminder opens its note at the right line.
- On Android, checking a task gives a light haptic tick that follows the system setting, with no vibration permission.
- Notifications are asked for only when you create your first reminder, with a sentence that says why. Reminders are inexact by default to save battery; "Remind on time" in Today turns on exact alarms if you allow them.
- A code block without a language no longer stops a document from displaying.

### Known issues
- A reminder written on another device is scheduled on the phone only after Lector next opens or comes back to the foreground there: there is no background service, by choice, to save battery.
- On a computer, reminders appear while Lector is running; on the web, while the tab is open.
- Reminders on Android have not been tested on a real device yet.

## 2.0.1 (2026-11-01)

### New
- A new first launch in two screens at most: choose where your notes live, then set up sync or skip it.
- "Create my Lector folder" makes a Lector Vault folder you own: Documents/Lector Vault on a computer, a folder you pick on Android, the Lector folder of iCloud Drive on iOS, a folder kept in the browser on the web. An existing Lector Vault is offered instead of creating a new one, and "Use an existing folder" opens an Obsidian vault or any other folder.
- On Android, Lector only sees the folder you chose, through the system folder picker. It asks for no storage permission, and grants for other folders are released.
- The sync screen says what fits: free, end-to-end encrypted, Markdown notes up to 20 MB in total. Notes already in your folder are copied to the chain, never overwriting a document already there.

### Improved
- An empty folder gets the welcome document; a folder that already has notes is never touched.
- The first launch picks up where it stopped if the app is closed halfway.
- Existing users, with a folder or a chain already set up, go straight to their notes.

### Known issues
- The Android first launch has not been tested on a real device yet.
- On iOS, notes live in the Lector folder of iCloud Drive: picking another existing folder is not available yet.

## 2.0.0 (2026-11-01)

### New
- Lector is free, with no account: no email, no password, no subscription, no license key. Purchases and accounts are gone (see [docs/REMOVED.md](docs/REMOVED.md)).
- Sync between your devices through a chain of 12 words, end-to-end encrypted: documents and their paths are encrypted on the device, and the relay only stores what it cannot read.
- Join a chain with the 12 words, from your password manager, or by scanning a QR code in browsers that can.
- Save the 12 words to your password manager, print a recovery kit, and check three of the words to make sure you wrote them down.
- On Android, the 12 words can be saved to and filled from your password manager through the system (Android 14 and later).
- "New chain" on a computer cuts off a lost or stolen device: the old words stop working.
- "Erase everything" deletes your chain from the relay. On a computer, you can also move your local folder to the Trash; on the web and on mobile, the app forgets its keys and local data.
- Android updates itself: signed APKs on GitHub Releases, checked against a signed manifest before installation. Obtainium works too.
- About screen with the version, our principles, the security review, the privacy policy and font credits.
- A `security.txt` file to report security issues.

### Improved
- New look, "Miel du Champsaur": honey and fir colors in light and dark mode, flat, rounded everywhere, contrast checked to WCAG AA.
- Headings in Bricolage Grotesque and interface in Figtree; documents keep Literata for long reading.
- New open book icon on macOS, Windows, iOS, Android (adaptive, with a themed monochrome layer), the web app and the site; launch screens follow the theme, with no light flash in dark mode on Android.
- Diagrams, mind maps and code blocks use the same palette and follow light or dark mode.
- The interface and the macOS menus are in English only.
- Questions and reading aloud use your own Anthropic or ElevenLabs API key, kept on your device and called directly from it.
- Only Markdown files sync, up to 512 KB per document and 20 MB per chain; a larger document stays on the device and the Sync screen says so.
- Safer documents: HTML in documents is sanitized, diagrams render in strict mode, and a content security policy covers web, mobile and desktop. Fonts are bundled instead of loaded from Google.
- On a computer, the app only reads and writes the folders you opened yourself; showing the words, renewing and erasing the chain require Touch ID or a confirmation.
- iOS web updates are signed and checked (signature and SHA-256) before they are applied.
- Android backups to Google and device transfer are turned off, so your keys never leave the device that way.
- Up to date foundations: Electron 45, Capacitor 8.5.3, Node 24 on the relay, a single KaTeX version for math.

### Known issues
- Your local vault is not encrypted at rest yet: documents are plain Markdown files on your device, protected by your system like any other file.
- Saving and filling the 12 words with Proton Pass on Android still has to be verified on a real device.
- There is no local vault on the web and on mobile yet: documents are read from the relay, which may hold the only copy of them there.
