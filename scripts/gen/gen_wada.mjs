// Sanzo Wada: „A Dictionary of Color Combinations” – 159 szín, 348 kombináció → src/data/wada.json.
// Forrás: mattdesl/dictionary-of-colour-combinations (MIT), rögzített commit. Ez a változat a könyv CMYK-értékeit
// nyomdai profillal (U.S. Web Coated SWOP v2 → sRGB) számolta át; a dblodorn/sanzo-wada (sanzo-wada.dmbk.io) egyszerű
// CMYK→RGB képlettel túl élénk, ezért nem azt használjuk.
// Futtatás: docker compose exec dev node scripts/gen/gen_wada.mjs
import { writeFileSync } from 'node:fs';

const REPO = 'mattdesl/dictionary-of-colour-combinations';
const COMMIT = 'c142bd0bc8049ea48db4da5eb397981f047e8ef4';
const raw = (f) => `https://raw.githubusercontent.com/${REPO}/${COMMIT}/${f}`;

const colors = await (await fetch(raw('colors.json'))).json();
const license = (await (await fetch(raw('LICENSE.md'))).text()).trim();
if (!Array.isArray(colors) || colors.length !== 159) throw new Error(`Váratlan adat: ${colors.length} szín`);

const out = {
  meta: {
    source: `https://github.com/${REPO} (commit ${COMMIT.slice(0, 7)})`,
    book: 'Sanzo Wada (1883–1967): A Dictionary of Color Combinations (Seigensha)',
    fetchedAt: new Date().toISOString().slice(0, 10),
    note: 'A hex a könyv CMYK-értékeiből nyomdai profillal (SWOP v2 → sRGB) számolt közelítés; a nyomat és a képernyő eltér.',
    license,
  },
  colors: colors.map((c) => ({ name: c.name, hex: c.hex, combinations: c.combinations })),
};
writeFileSync('src/data/wada.json', JSON.stringify(out, null, 1) + '\n');
console.log(`${out.colors.length} szín, ${new Set(out.colors.flatMap((c) => c.combinations)).size} kombináció → src/data/wada.json`);
