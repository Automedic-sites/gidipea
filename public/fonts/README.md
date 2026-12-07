# Fonts (THEMES-01)

Self-hosted, free-licensed fonts for the three site themes. All are licensed under the SIL Open Font License 1.1
(https://openfontlicense.org), which allows use, embedding and redistribution with the software. Files are the latin
subset woff2 builds from Fontsource (https://fontsource.org, @fontsource/<name>), downloaded 2026-12-06.

| Theme | Sans | Mono | Upstream |
|---|---|---|---|
| 1 Garage | Inter (rsms) | JetBrains Mono | github.com/rsms/inter, github.com/JetBrains/JetBrainsMono |
| 2 Steel | IBM Plex Sans | IBM Plex Mono | github.com/IBM/plex |
| 3 Field | Space Grotesk | Space Mono | github.com/floriankarsten/space-grotesk, github.com/googlefonts/spacemono |

`fonts.css` declares them as "GDP <name>" families. Glyphs outside latin (for example Ω) fall back to the system font.
