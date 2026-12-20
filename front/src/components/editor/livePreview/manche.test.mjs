// Le manche dessiné (```fretboard-guitalele) : notes, noms et couleurs.
// Lancer : npm run test:chaine

import { test } from "node:test";
import assert from "node:assert/strict";
import { estBlocManche, mancheHtml } from "./manche.js";

test("blocs reconnus", () => {
  for (const l of ["fretboard", "fretboard-guitalele", "manche-ukulele", "fretboard-guitar"]) assert.ok(estBlocManche(l), l);
  for (const l of ["fretboard-piano", "chords", "abc"]) assert.ok(!estBlocManche(l), l);
});

test("guitalélé, case 3 : Do (C) sur la corde 6, Sol (G) sur la corde 2", () => {
  const html = mancheHtml("0-12", "fretboard-guitalele");
  const notes = [...html.matchAll(/class="lx-m-note [a-z]+ (lx-n\d+)"[^>]*><tspan class="lx-m-fr">([^<]+)<\/tspan><tspan class="lx-m-en" dx="3">([^<]+)</g)]
    .map((m) => `${m[2]}/${m[3]}/${m[1]}`);
  assert.equal(notes.length, 13 * 6);
  assert.deepEqual(notes.slice(0, 6), ["La/A/lx-n9", "Ré/D/lx-n2", "Sol/G/lx-n7", "Do/C/lx-n0", "Mi/E/lx-n4", "La/A/lx-n9"]);
  assert.deepEqual(notes.slice(18, 24), ["Do/C/lx-n0", "Fa/F/lx-n5", "la♯/A♯/lx-n10", "ré♯/D♯/lx-n3", "Sol/G/lx-n7", "Do/C/lx-n0"]);
});

test("en tête, chaque corde avec ses deux noms, sans parenthèses : La A, Ré D…", () => {
  const html = mancheHtml("0-12", "fretboard-guitalele");
  const tetes = [...html.matchAll(/class="lx-m-entete (lx-n\d+)"[^>]*><tspan class="lx-m-fr">([^<]+)<\/tspan><tspan class="lx-m-en" dx="3">([^<]+)</g)].map((m) => `${m[2]} ${m[3]}/${m[1]}`);
  assert.deepEqual(tetes, ["La A/lx-n9", "Ré D/lx-n2", "Sol G/lx-n7", "Do C/lx-n0", "Mi E/lx-n4", "La A/lx-n9"]);
});

test("plage de cases", () => {
  const html = mancheHtml("5-7", "fretboard-ukulele");
  assert.equal((html.match(/class="lx-m-numero"/g) || []).length, 3);
  assert.doesNotMatch(html, /lx-m-sillet/);
});

test("un seul nom par note : « do » pour Do Ré Mi, « abc » pour C D E", () => {
  const noms = (html) => [...html.matchAll(/class="lx-m-note [a-z]+ lx-n\d+"[^>]*>(.*?)<\/text>/g)].map((m) => m[1].replace(/<[^>]+>/g, "|").replace(/^\||\|$/g, ""));
  assert.deepEqual(noms(mancheHtml("0-0 do", "fretboard-guitalele")), ["La", "Ré", "Sol", "Do", "Mi", "La"]);
  assert.deepEqual(noms(mancheHtml("0-0 abc", "fretboard-guitalele")), ["A", "D", "G", "C", "E", "A"]);
  assert.deepEqual(noms(mancheHtml("0-0", "fretboard-guitalele"))[0], "La||A");
});
