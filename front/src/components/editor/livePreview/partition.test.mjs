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

test("des paroles qui ne nomment que des notes, « do(C) », s'écrivent en petit", async () => {
  const { parolesDeNotes } = await import("./partition.js");
  assert.ok(parolesDeNotes("X:1\nK:C\nC D | E F |]\nw: do(C) ré(D) | mi(E) fa(F)\n"));
  assert.ok(parolesDeNotes("X:1\nK:Am\n^G E |]\nw: sol♯(G♯) mi(E)\n"));
  assert.ok(parolesDeNotes("X:1\nK:C\nC D |]\nw: do ré\nw: (C) (D)\n"));
  assert.ok(!parolesDeNotes("X:1\nK:C\nA4 |]\nw: ronde\n"));
  assert.ok(!parolesDeNotes("X:1\nK:C\nC D |]\n"));
});
