// Écrit LECTOR-FORMATS.md à la racine du vault : ce que Lector affiche.
// Réécrit quand LECTOR_FORMATS_VERSION change.

const fs = require('fs')
const path = require('path')

const LECTOR_FORMATS_VERSION = '2.3.5'
const FILE_NAME = 'LECTOR-FORMATS.md'

const TEMPLATE = `---
lector-formats-version: ${LECTOR_FORMATS_VERSION}
managed-by: lector
do-not-edit-directly: "Lector rewrites this file when the format spec changes"
---

# What Lector renders in your vault

This file is written by Lector. It documents what gets rendered nicely when you
open a \`.md\` file in Lector. Don't edit it: it is overwritten when Lector
ships a new format spec.

---

## Formatted as you write

Lector opens each note in one formatted editor: the Markdown syntax shows only
on the line you are writing.

- Headings (\`#\` to \`######\`), at full size, used to build the table of contents
- Bold \`**text**\`, italic \`*text*\`, strikethrough \`~~text~~\`, inline code
- Lists, ordered and unordered, nested; Enter continues the list
- Blockquotes \`>\` and horizontal rules \`---\`
- Task lists \`- [ ]\` and \`- [x]\` with a checkbox
- Reminders: end a task with \`⏰ 2027-03-02 14:30\` (date and time) or \`📅 2027-03-05\` (due that day, reminder at 9:00)
- Pinned notes: \`pinned: true\` in the front matter (a \`---\` block at the very top) keeps a note at the top of the list, on every device; the editor hides the block
- Lists: a note made mostly of checkboxes (at least as many tasks as lines of text, titles aside) shows up as a card in Tasks, next to Inbox.md
- Tables (GFM), shown as a table until you click into them
- Fenced code blocks, in a monospace font (no syntax colors)
- Diagrams: \`\`\`mermaid blocks, drawn in the app's colors
- Sheet music: \`\`\`abc blocks (ABC notation) drawn as a staff; \`\`\`abc-guitalele, \`\`\`abc-guitar or \`\`\`abc-ukulele add the tablature under it
- Fretboard: \`\`\`fretboard-guitalele (or -ukulele, -guitar) draws the neck with every note and its color; write a range such as \`0-12\` inside, and \`do\` (Do Ré Mi) or \`abc\` (C D E) after it to show one name per note
- Instrument: \`\`\`instrument-guitalele (or -ukulele, -guitar) draws the instrument in fine lines, its strings in the color of their note; write \`back\` to see it from behind, \`lying\` to lay it down, \`parts\` to name its parts
- Chord diagrams: a \`\`\`chords block, one chord per line: name, frets, then fingers if you like (\`G xx0232 000132\`), \`x\` for a muted string. Name the block \`ukulele\`, \`guitalele\` or \`guitar\` to see the string names
- Note names: a note takes its color (C red, D orange, E yellow, F green, G blue, A indigo, B violet) when you write it with its letter, Do (C), fa♯ (F♯), La m (Am), or alone between backticks with its capital: \`Do\`, \`Fa♯\`, \`La m\`, \`Sol 7\`
- Links and bare URLs: a click opens them; \`[text](./other-doc.md)\` opens the note in Lector
- Images \`![alt](path/to/image.png)\`: relative paths from the note, \`https:\` URLs, and \`data:image/\` images written in the note itself (a small SVG drawing travels with its note)

## Shown as plain text

- Math: \`$...$\` and \`$$...$$\` (no LaTeX / KaTeX rendering)
- Raw HTML: never rendered, scripts and styles included
- Footnotes, wikilinks \`[[file]]\`, YAML front matter
- Video links (YouTube, Vimeo, Rumble) stay links

## File-system conventions

- **Folders** = sections in the sidebar (no special meaning, just hierarchy)
- **\`.lector-sync/\`** at vault root: sync metadata, leave it alone
- **Only markdown travels** between your devices (\`.md\` and \`.markdown\`). Images,
  PDFs and other files stay on the device where they are
- **\`<filename> (conflict YYYY-MM-DD-HH-MM).md\`**: produced when the same file was edited on two devices at once; keep the version you want

## Tips

- Keep each note under the relay's size limit (512 KB by default): a larger one stays on this device and does not sync
- Prefer 1 H1 per file (used as title)

---

*Lector \`v${LECTOR_FORMATS_VERSION}\`: open this file in Lector to see how it renders.*
`

function maintainFormatsReadme(vaultRoot) {
  const fp = path.join(vaultRoot, FILE_NAME)
  if (fs.existsSync(fp)) {
    try {
      const head = fs.readFileSync(fp, 'utf8').slice(0, 500)
      const m = head.match(/lector-formats-version:\s*(\S+)/)
      if (m && m[1] === LECTOR_FORMATS_VERSION) return false // up to date
    } catch {}
  }
  fs.writeFileSync(fp, TEMPLATE)
  return true
}

module.exports = { maintainFormatsReadme, LECTOR_FORMATS_VERSION }
