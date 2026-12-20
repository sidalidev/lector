// Notes arrivées d'ailleurs : comparaison avec les notes connues de l'appareil.
// Lancer : npm run test:chaine

import { test } from "node:test";
import assert from "node:assert/strict";
import { comparer, sansChemin, empreinte, DUREE_MS, MAX } from "./arrivees.js";

const T = 1_800_000_000_000;

test("première comparaison : tout est connu, rien n'est arrivé", () => {
  const r = comparer({ connus: null, chemins: ["cloud://a.md", "cloud://b.md"], maintenant: T });
  assert.deepEqual(r.arrivees, []);
  assert.deepEqual(new Set(r.connus), new Set([empreinte("cloud://a.md"), empreinte("cloud://b.md")]));
});

test("une note inconnue arrive, en tête ; une note écrite ici n'arrive pas", () => {
  const base = comparer({ connus: null, chemins: ["cloud://a.md"], maintenant: T });
  const r = comparer({
    connus: base.connus,
    chemins: ["cloud://a.md", "cloud://Maison/livret.md", "cloud://Lists/Courses.md"],
    ecrits: ["cloud://Lists/Courses.md"],
    maintenant: T + 1000,
  });
  assert.deepEqual(r.arrivees, [{ chemin: "cloud://Maison/livret.md", le: T + 1000 }]);
  // Une seconde arrivée passe devant ; la première ne revient pas.
  const s = comparer({ connus: r.connus, chemins: ["cloud://a.md", "cloud://Maison/livret.md", "cloud://Lists/Courses.md", "cloud://z.md"], arrivees: r.arrivees, maintenant: T + 5000 });
  assert.deepEqual(s.arrivees.map((a) => a.chemin), ["cloud://z.md", "cloud://Maison/livret.md"]);
});

test("une arrivée part quand sa note disparaît ou après 7 jours", () => {
  const arrivees = [{ chemin: "cloud://neuve.md", le: T }, { chemin: "cloud://partie.md", le: T }];
  const connus = ["cloud://neuve.md", "cloud://partie.md"].map(empreinte);
  const r = comparer({ connus, chemins: ["cloud://neuve.md"], arrivees, maintenant: T + 1000 });
  assert.deepEqual(r.arrivees.map((a) => a.chemin), ["cloud://neuve.md"]);
  const tard = comparer({ connus, chemins: ["cloud://neuve.md"], arrivees, maintenant: T + DUREE_MS });
  assert.deepEqual(tard.arrivees, []);
});

test("une note retirée puis remise n'arrive pas une seconde fois", () => {
  const base = comparer({ connus: null, chemins: ["cloud://a.md", "cloud://b.md"], maintenant: T });
  const sans = comparer({ connus: base.connus, chemins: ["cloud://a.md"], maintenant: T + 1 });
  const avec = comparer({ connus: sans.connus, chemins: ["cloud://a.md", "cloud://b.md"], maintenant: T + 2 });
  assert.deepEqual(avec.arrivees, []);
});

test("la liste garde 50 arrivées au plus, et les empreintes sont refaites quand elles ont trop grossi", () => {
  const base = comparer({ connus: null, chemins: ["cloud://a.md"], maintenant: T });
  const beaucoup = Array.from({ length: 80 }, (_, i) => `cloud://n${i}.md`);
  const r = comparer({ connus: base.connus, chemins: ["cloud://a.md", ...beaucoup], maintenant: T + 1 });
  assert.equal(r.arrivees.length, MAX);
  const gonfle = [...r.connus, ...Array.from({ length: 2000 }, (_, i) => empreinte(`cloud://vieux${i}.md`))];
  const s = comparer({ connus: gonfle, chemins: ["cloud://a.md"], maintenant: T + 2 });
  assert.deepEqual(s.connus, [empreinte("cloud://a.md")]);
});

test("sansChemin retire la note ouverte ; deux chemins n'ont pas la même empreinte", () => {
  assert.deepEqual(sansChemin([{ chemin: "x", le: 1 }, { chemin: "y", le: 2 }], "x"), [{ chemin: "y", le: 2 }]);
  const vues = new Set(Array.from({ length: 5000 }, (_, i) => empreinte(`cloud://Dossier ${i % 37}/Note numéro ${i}.md`)));
  assert.equal(vues.size, 5000);
});
