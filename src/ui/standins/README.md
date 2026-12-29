# Stand-in pictures

The children's bookshelf, library, book pile, paper tags, plank and discs. They were drawn for the
mock-ups and are to be replaced by the final art.

To swap one, put the new picture here under the same name (three pixels to a CSS px, with the same
shape and the same clear margin round it: tags have 8 px at the sides, 7 above and 11 below; `standin-paper`
and `standin-wood`, the opening screen's bookcase, are see-through grain with no margin), or change its
drawing in `scripts/bake-journeys/standins.mjs` and run `npm run bake-journeys -- standins`.
`pictures.json` has every picture's size. Only `standins.css` names the files.

They're part of the app (precached, vite.config.ts), not of a journey: words stand on them.
