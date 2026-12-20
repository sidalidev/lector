// Partitions (```abc) : quels blocs sont des partitions, avec ou sans tablature.
// Lancer : npm run test:chaine

import { test } from "node:test";
import assert from "node:assert/strict";
import { estBlocPartition } from "./partition.js";

test("blocs reconnus : abc, et abc suivi d'un instrument connu", () => {
  for (const l of ["abc", "ABC", "abc-guitalele", "abc-guitalélé", "abc-guitar", "abc-guitare", "abc-ukulele"]) {
    assert.ok(estBlocPartition(l), l);
  }
});

test("le reste reste du code", () => {
  for (const l of ["", "js", "abcd", "abc-piano", "chords", "mermaid"]) {
    assert.ok(!estBlocPartition(l), l);
  }
});
