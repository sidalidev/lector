// Champ « Find a note » de la liste des notes.
// Lancer : npm run test:chaine

import { test } from "node:test";
import assert from "node:assert/strict";
import { trouverNotes } from "./trouverNotes.js";

const notes = [
  { name: "1 - Les notes.md", dossier: "Apprentissage / Music / Guitalélé - les bases" },
  { name: "2 - Le manche.md", dossier: "Apprentissage / Music / Guitalélé - les bases" },
  { name: "Guitalélé - achats.md", dossier: "Courses" },
  { name: "Inbox.md", dossier: "" },
];

test("une note se trouve par le nom de son dossier, sans accent ni majuscule", () => {
  assert.deepEqual(trouverNotes(notes, "guital").map((n) => n.name), ["Guitalélé - achats.md", "1 - Les notes.md", "2 - Le manche.md"], "celle trouvée par son nom d'abord");
  assert.deepEqual(trouverNotes(notes, "GUITALÉLÉ manche").map((n) => n.name), ["2 - Le manche.md"], "tous les mots, où qu'ils soient");
  assert.deepEqual(trouverNotes(notes, "music").map((n) => n.name), ["1 - Les notes.md", "2 - Le manche.md"]);
});

test("rien de cherché : null ; rien de trouvé : liste vide ; 20 résultats au plus", () => {
  assert.equal(trouverNotes(notes, "   "), null);
  assert.deepEqual(trouverNotes(notes, "zèbre"), []);
  const beaucoup = Array.from({ length: 50 }, (_, i) => ({ name: `Note ${i}.md`, dossier: "" }));
  assert.equal(trouverNotes(beaucoup, "note").length, 20);
});
