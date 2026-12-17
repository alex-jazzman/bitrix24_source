# Noto Color Emoji v2.057 (2D)

- Upstream release: https://github.com/googlefonts/noto-emoji/releases/tag/v2026-09-24-unicode18_0
- Upstream font: https://github.com/googlefonts/noto-emoji/blob/v2026-09-24-unicode18_0/2D/fonts/Noto-COLRv1.ttf
- Upstream filename: `Noto-COLRv1.ttf`. The shipment does not include this TTF.
- Format shipped: twelve WOFF2 chunks, COLR v1, one family `Noto Color Emoji`.
- Source TTF size: 5,038,236 bytes.
- SHA-256 of the source TTF (`NotoColorEmoji.ttf`): `b8e25ea68db82f9e4d0aee921f4420be2be39887bd5c893a2ad98710531f9d0c`
- License and copyright: [OFL.txt](OFL.txt), copied unchanged from
  https://github.com/googlefonts/noto-emoji/blob/v2026-09-24-unicode18_0/LICENSE
- SHA-256 (`OFL.txt`): `500bb1ccf43df7bbb522112f9133a52b16e1c35e809632f5d8609b179152de5b`

The release identifies its 2D fonts as v2.057. Chunks are cut from that TTF by
`ui/dev/fonts/split-noto-color-emoji.py`. The whole WOFF2 is a size check recorded in
`manifest.json`; pages request only the chunks in this directory. Rebuild from the upstream file:

`python3 ui/dev/fonts/split-noto-color-emoji.py --source /path/to/NotoColorEmoji.ttf`

The measured cmap of the source is 1,508 code points. Chrome supports COLR v1 since version 98.
