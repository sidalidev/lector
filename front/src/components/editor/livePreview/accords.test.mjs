// Diagrammes d'accords (```chords) : lecture des lignes et dessin.
// Lancer : npm run test:chaine

import { test } from "node:test";
import assert from "node:assert/strict";
import { lireAccord, accordsHtml, estBlocAccords } from "./accords.js";

test("une ligne : nom, frettes, doigts", () => {
  assert.deepEqual(lireAccord("Sol (G) 0232 0132"), { nom: "Sol (G)", frettes: [0, 2, 3, 2], doigts: [0, 1, 3, 2] });
  assert.deepEqual(lireAccord("Am 2000"), { nom: "Am", frettes: [2, 0, 0, 0], doigts: null });
  assert.deepEqual(lireAccord("C x32010"), { nom: "C", frettes: [null, 3, 2, 0, 1, 0], doigts: null });
  assert.deepEqual(lireAccord("D haut x,10,12,12"), { nom: "D haut", frettes: [null, 10, 12, 12], doigts: null });
});

test("une ligne sans frettes n'est pas un accord", () => {
  assert.equal(lireAccord("Le refrain"), null);
  assert.equal(lireAccord("0003"), null);
  assert.equal(accordsHtml("rien ici\n\n"), null);
});

test("le dessin : sillet, cordes à vide, doigts, noms des cordes", () => {
  const html = accordsHtml("Do (C) 0003 0003");
  assert.match(html, /class="lx-sillet"/);
  assert.equal(html.match(/class="lx-vide"/g).length, 3);
  assert.equal(html.match(/<circle class="lx-point"/g).length, 1);
  assert.match(html, /class="lx-doigt"[^>]*>3</);
  assert.match(html, />G<\/text>.*>C<\/text>.*>E<\/text>.*>A<\/text>/);
});

test("haut du manche : numéro de case au lieu du sillet", () => {
  const html = accordsHtml("D x,10,12,12");
  assert.doesNotMatch(html, /lx-sillet/);
  assert.match(html, /class="lx-case"[^>]*>10</);
  assert.match(html, /class="lx-muette"/);
});

test("barré : un même doigt sur plusieurs cordes", () => {
  const html = accordsHtml("Bb 3211 3211");
  assert.equal(html.match(/<rect class="lx-point"/g).length, 1);
  assert.equal(html.match(/<circle class="lx-point"/g).length, 2);
});

test("le nom est échappé", () => {
  assert.match(accordsHtml("<b>x</b> 0003"), /&lt;b&gt;x&lt;\/b&gt;/);
});

test("le nom du bloc dit l'instrument : noms des cordes", () => {
  const cordes = (html) => [...html.matchAll(/class="lx-nom-corde"[^>]*>([A-G])</g)].map((m) => m[1]).join("");
  assert.equal(cordes(accordsHtml("Am 022000", "guitalele")), "ADGCEA");
  assert.equal(cordes(accordsHtml("Em 022000", "guitar")), "EADGBE");
  assert.equal(cordes(accordsHtml("Em 022000", "chords")), "EADGBE");
  assert.equal(cordes(accordsHtml("C 0003", "ukulele")), "GCEA");
  // Un nombre de cordes qui ne colle pas à l'instrument : pas de noms plutôt que des faux.
  assert.equal(cordes(accordsHtml("C 0003", "guitalele")), "");
});

test("langues reconnues", () => {
  assert.ok(estBlocAccords("chords"));
  assert.ok(estBlocAccords(" Accords "));
  assert.ok(estBlocAccords("Guitalele"));
  assert.ok(!estBlocAccords("js"));
  assert.ok(!estBlocAccords("constructor"));
});
