# Noto Color Emoji v2.057 (2D)

- Upstream release: https://github.com/googlefonts/noto-emoji/releases/tag/v2026-09-24-unicode18_0
- Upstream font: https://github.com/googlefonts/noto-emoji/blob/v2026-09-24-unicode18_0/2D/fonts/Noto-COLRv1.ttf
- Upstream filename: `Noto-COLRv1.ttf`; distributed as `NotoColorEmoji.ttf` without changing its bytes.
- Format: TrueType (`.ttf`) with COLR v1 and CPAL color glyphs.
- File size: 5,038,236 bytes.
- SHA-256 (`NotoColorEmoji.ttf`): `b8e25ea68db82f9e4d0aee921f4420be2be39887bd5c893a2ad98710531f9d0c`
- License and copyright: [OFL.txt](OFL.txt), copied unchanged from
  https://github.com/googlefonts/noto-emoji/blob/v2026-09-24-unicode18_0/LICENSE
- SHA-256 (`OFL.txt`): `500bb1ccf43df7bbb522112f9133a52b16e1c35e809632f5d8609b179152de5b`

The release identifies its 2D fonts as v2.057. Chrome supports COLR v1 since version 98; the selected font
rendered color emoji, flags and a family ZWJ sequence in local Chrome 155 and Firefox 157 tests. The measured
cmap is identical to the release's CBDT font (1,508 code points). The source TTF is 5,691,888 bytes smaller
than that CBDT alternative. This resource is shipped locally at
`/bitrix/js/ui/fonts/noto-color-emoji/v2.057/NotoColorEmoji.ttf` with no external font request.

The effect on first display and fallback in Windows/Linux and desktop Chromium 140 must be checked with the
conditional loader in the integrated scenarios.
