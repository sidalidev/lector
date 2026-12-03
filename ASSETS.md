# Assets and licences

## Fonts

| Font | Use | Licence | Files |
|---|---|---|---|
| Bricolage Grotesque | Headings | SIL Open Font License 1.1 | `front/src/assets/fonts/bricolage-grotesque/` (variable TTF from github.com/google/fonts, `ofl/bricolagegrotesque`), subset in `front/landing/fonts/` |
| Figtree | Interface | SIL Open Font License 1.1 | `front/src/assets/fonts/figtree/` (variable TTF from github.com/google/fonts, `ofl/figtree`), subset in `front/landing/fonts/` |
| JetBrains Mono | Code | SIL Open Font License 1.1 | npm package `@fontsource-variable/jetbrains-mono` (latin and latin-ext subsets only) |
| Noto Naskh Arabic | Arabic text | SIL Open Font License 1.1 | npm package `@fontsource-variable/noto-naskh-arabic` (Arabic subset only) |

Each OFL licence sits next to its font files.

## Icons

The app icon (open book, honey stroke on fir ink) is drawn for Lector on a 24 grid, stroke 2.1, round caps and joins. Interface icons come from Lucide (ISC licence, npm package `lucide-react`).

## Sounds

`front/src/assets/sons/` (coche, decoche, note): generated sound effects, trimmed, faded and normalised around -18 LUFS with ffmpeg (mono MP3, 64 kbit/s, 1 to 3 KB each).
