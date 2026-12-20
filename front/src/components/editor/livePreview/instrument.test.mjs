// L'instrument dessiné (```instrument-guitalele) : face, dos, couché, parties nommées.
// Lancer : npm run test:chaine

import { test } from "node:test";
import assert from "node:assert/strict";
import { estBlocInstrument, instrumentHtml } from "./instrument.js";

test("blocs reconnus", () => {
  for (const l of ["instrument", "instrument-guitalele", "instrument-ukulele", "instrument-guitar"]) assert.ok(estBlocInstrument(l), l);
  for (const l of ["instrument-piano", "guitalele", "fretboard-guitalele"]) assert.ok(!estBlocInstrument(l), l);
});

test("guitalélé de face : six cordes à la couleur de leur note, seize barrettes avant la dernière", () => {
  const html = instrumentHtml("", "instrument-guitalele");
  const cordes = [...html.matchAll(/class="lx-i-corde (lx-n\d+)"/g)].map((m) => m[1]);
  assert.deepEqual(cordes, ["lx-n9", "lx-n2", "lx-n7", "lx-n0", "lx-n4", "lx-n9"]);
  assert.equal((html.match(/class="lx-i-barrette"/g) || []).length, 16);
  assert.match(html, /aria-label="guitalele, front"/);
});

test("ukulélé : quatre cordes ; de dos : ni cordes ni barrettes", () => {
  assert.equal((instrumentHtml("", "instrument-ukulele").match(/lx-i-corde/g) || []).length, 4);
  const dos = instrumentHtml("dos", "instrument-guitalele");
  assert.doesNotMatch(dos, /lx-i-corde|lx-i-barrette/);
  assert.match(dos, /aria-label="guitalele, back"/);
});

test("couché : cadre en largeur ; parties : dix noms, en français ou en anglais", () => {
  const cadre = (h) => /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(h).slice(1).map(Number);
  const [w, h] = cadre(instrumentHtml("", "instrument-guitalele"));
  const [wc, hc] = cadre(instrumentHtml("couché", "instrument-guitalele"));
  assert.ok(h > w && wc > hc && wc === h);
  const noms = (s) => [...instrumentHtml(s, "instrument-guitalele").matchAll(/class="lx-i-nom"[^>]*>([^<]+)</g)].map((m) => m[1]);
  assert.equal(noms("parties").length, 10);
  assert.ok(noms("parties").includes("Chevalet") && noms("parts").includes("Bridge"));
  assert.equal(noms("").length, 0);
});
