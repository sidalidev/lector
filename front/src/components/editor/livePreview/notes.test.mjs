// Notes nommées dans le texte (« Do (C) ») : repérage et couleur.
// Lancer : npm run test:chaine

import { test } from "node:test";
import assert from "node:assert/strict";
import { notesNommees, decouperNoms, hauteurDuNom, hauteurDuJeton, racineAccord } from "./notes.js";
import { accordsHtml } from "./accords.js";

const vues = (s) => notesNommees(s).map(({ debut, fin, hauteur }) => [s.slice(debut, fin), hauteur]);

test("le nom français et sa lettre : la note et sa couleur", () => {
  assert.deepEqual(vues("Pose le doigt : c'est Do (C), puis Ré (D) et Si (B)."), [["Do (C)", 0], ["Ré (D)", 2], ["Si (B)", 11]]);
  assert.deepEqual(vues("la (A), sol (G), fa (F), mi (E)"), [["la (A)", 9], ["sol (G)", 7], ["fa (F)", 5], ["mi (E)", 4]]);
  assert.deepEqual(vues("do♯ (C♯) et ré♭ (D♭) sont le même son"), [["do♯ (C♯)", 1], ["ré♭ (D♭)", 1]]);
  assert.deepEqual(vues("Fa dièse (F#), Si bémol (Bb), La (A2)"), [["Fa dièse (F#)", 6], ["Si bémol (Bb)", 10], ["La (A2)", 9]]);
});

test("les accords écrits de même prennent la couleur de leur note", () => {
  assert.deepEqual(vues("La m (Am), Sol 7 (G7), Ré m (Dm), Do majeur (C)"), [["La m (Am)", 9], ["Sol 7 (G7)", 7], ["Ré m (Dm)", 2], ["Do majeur (C)", 0]]);
});

test("les mots courants restent sans couleur", () => {
  assert.deepEqual(vues("la maison, si tu veux, le sol, mi-temps"), []);
  assert.deepEqual(vues("voir la (a) et si (b)"), [], "lettre minuscule : une énumération");
  assert.deepEqual(vues("Do (A) et La (C)"), [], "pas la même note");
  assert.deepEqual(vues("Hola (A) Mila (A)"), [], "au milieu d'un mot");
});

test("découpe d'un texte", () => {
  assert.deepEqual(decouperNoms("Chasse aux Do (C)"), [{ texte: "Chasse aux ", hauteur: null }, { texte: "Do (C)", hauteur: 0 }]);
  assert.deepEqual(decouperNoms("Rien"), [{ texte: "Rien", hauteur: null }]);
});

test("paroles d'une partition et accords", () => {
  assert.equal(hauteurDuNom("sol♯"), 8);
  assert.equal(hauteurDuNom("Ré"), 2);
  assert.equal(hauteurDuNom("G♯"), 8);
  assert.equal(hauteurDuNom("do(C)"), 0);
  assert.equal(hauteurDuNom("(C)"), 0);
  assert.equal(hauteurDuNom("(G♯)"), 8);
  assert.equal(hauteurDuNom("sol♯(G♯)"), 8);
  assert.equal(hauteurDuNom("ronde"), null);
  assert.equal(hauteurDuNom("siB"), null, "pas un si bémol : deux lignes de paroles collées");
  assert.deepEqual(vues("SOL (G) et RÉ (D)"), [["SOL (G)", 7], ["RÉ (D)", 2]]);
  assert.equal(racineAccord("La m (Am)"), 9);
  assert.equal(racineAccord("Am"), 9);
  assert.equal(racineAccord("F#m7"), 6);
  assert.equal(racineAccord("Sol7"), 7);
  assert.equal(racineAccord("Bb"), 10);
  assert.equal(racineAccord("N.C."), null);
});

test("grille d'accord : le nom à la couleur de sa note, les cordes à vide aussi", () => {
  const html = accordsHtml("La m (Am) 022000", "guitalele");
  assert.match(html, /<figcaption class="lx-nommee lx-n9">La m \(Am\)<\/figcaption>/);
  const cordes = [...html.matchAll(/class="lx-nom-corde (lx-n\d+)"/g)].map((m) => m[1]);
  assert.deepEqual(cordes, ["lx-n9", "lx-n2", "lx-n7", "lx-n0", "lx-n4", "lx-n9"]);
});

test("une note seule entre accents graves : `Do`, `Fa♯`, `La m`", () => {
  assert.equal(hauteurDuJeton("Do"), 0);
  assert.equal(hauteurDuJeton("Fa♯"), 6);
  assert.equal(hauteurDuJeton("Sib"), 10);
  assert.equal(hauteurDuJeton("La m"), 9);
  assert.equal(hauteurDuJeton("Sol 7"), 7);
  assert.equal(hauteurDuJeton("Do majeur"), 0);
  for (const code of ["do", "la", "C", "C#", "Am", "Domaine", "La maison", "DO"]) assert.equal(hauteurDuJeton(code), null, code);
  assert.deepEqual(decouperNoms("Chasse aux `Do`, puis `Sol 7` et `code`"), [
    { texte: "Chasse aux ", hauteur: null }, { texte: "Do", hauteur: 0 }, { texte: ", puis ", hauteur: null },
    { texte: "Sol 7", hauteur: 7 }, { texte: " et `code`", hauteur: null },
  ]);
});

test("grille : des accords nommés en français, des cordes nommées en français", () => {
  const cordes = (html) => [...html.matchAll(/class="lx-nom-corde[^"]*"[^>]*>([^<]+)</g)].map((m) => m[1]).join(" ");
  assert.equal(cordes(accordsHtml("La m 022000 023000", "guitalele")), "La Ré Sol Do Mi La");
  assert.equal(cordes(accordsHtml("Am 022000 023000", "guitalele")), "A D G C E A");
  assert.match(accordsHtml("La m 022000", "guitalele"), /<figcaption class="lx-nommee lx-n9">La m<\/figcaption>/);
});
