# Chessnut artwork

Copyright 2015 Alexis Luengas. Apache License 2.0; see LICENSE.txt.

- Original source: https://github.com/LexLuengas/chessnut-pieces/tree/2b8eaf14a31edad7e9deb53b1473e1d4857868a9
- Upstream archive SHA-256: 10fc440fd9dc88f155831b10421c1d432430cf36943bfe0d8ce80bcb29a4c4cf
- The vendored source files have normalized line endings and insignificant outer/trailing whitespace. The in-app version strips editor metadata and IDs, converts inline styling to presentation attributes, preserves shapes, tints the artwork to this app's ivory and plum colors, and uses a tighter view box for small displays. Decorative picker illustrations are unchanged.
- Build: `python3 scripts/vendor-chessnut.py` regenerates the bounded section in `public/view.js`; `--check` checks it without editing. The copyright and license text travel with that served/embedded JavaScript. The pieces render from a local SVG symbol sheet with no external image requests.
