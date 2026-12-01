// Copie hors ligne du vault web : tout se relit après un redémarrage sans
// réseau, chiffré sur l'appareil, et une écriture ne remplace jamais en silence
// une version plus récente du casier.
import assert from "node:assert/strict";
import { test } from "node:test";
import { creerServeurSimule } from "./serveur-simule.mjs";
import { clientDe, nouvelleChaine } from "./service.js";
import { preparer } from "./crypto.js";
import { VaultWebChaine } from "./web-vault.js";
import { fileEnMemoire, estErreurReseau } from "./attente.js";
import { copieEnMemoire } from "./copie.js";

const URL = "http://serveur.test";

async function monter() {
  const serveur = creerServeurSimule();
  const { S } = await nouvelleChaine();
  const cles = await preparer(S);
  let coupe = false;
  let lectures = 0;
  const fetch = (u, o) => {
    if (coupe) return Promise.reject(new TypeError("Failed to fetch"));
    if ((o?.method || "GET") === "GET" && String(u).includes("/docs/")) lectures++;
    return serveur.fetch(u, o);
  };
  const ailleurs = new VaultWebChaine({ client: clientDe(cles, { serverUrl: URL, fetch: serveur.fetch }), cles });
  await ailleurs.client.creer();
  const attente = fileEnMemoire();
  const copie = copieEnMemoire();
  // Chaque appel : un démarrage de l'app, mémoire vide, même disque.
  const demarrer = () => new VaultWebChaine({ client: clientDe(cles, { serverUrl: URL, fetch }), cles, attente, copie });
  return { ailleurs, demarrer, copie, couper: (v) => { coupe = v; }, lectures: () => lectures };
}

async function aJour(v) {
  await v.lister();
  await v.remplissage;
}

test("redémarrage sans réseau : la liste et des notes jamais ouvertes ici, sans rien en clair", async () => {
  const { ailleurs, demarrer, copie, couper } = await monter();
  await ailleurs.ecrire("A.md", "texte secret A\n");
  await ailleurs.ecrire("Dossier/B.md", "texte secret B\n");
  await aJour(demarrer());
  for (const d of await copie.docIds()) assert.ok(!Buffer.from((await copie.bloc(d)).bloc).toString("latin1").includes("secret"));
  assert.ok(!JSON.stringify(await copie.manifeste()).includes("Dossier"));

  couper(true);
  const v = demarrer();
  assert.deepEqual((await v.lister()).map((d) => d.chemin), ["A.md", "Dossier/B.md"]);
  assert.equal(await v.lireTexte("Dossier/B.md"), "texte secret B\n");
});

test("sans copie et sans réseau : l'erreur réseau remonte", async () => {
  const { demarrer, couper } = await monter();
  couper(true);
  await assert.rejects(demarrer().lister(), (e) => estErreurReseau(e));
});

test("une copie à jour évite le téléchargement, une note changée ailleurs est relue", async () => {
  const { ailleurs, demarrer, lectures } = await monter();
  await ailleurs.ecrire("A.md", "un\n");
  await aJour(demarrer());
  const n = lectures();
  const v = demarrer();
  await aJour(v);
  assert.equal(await v.lireTexte("A.md"), "un\n");
  assert.equal(lectures(), n);
  await ailleurs.ecrire("A.md", "deux\n");
  await aJour(v);
  assert.equal(await v.lireTexte("A.md"), "deux\n");
});

test("modifiée ici hors ligne après redémarrage et ailleurs entre-temps : rien n'est perdu", async () => {
  const { ailleurs, demarrer, couper } = await monter();
  await ailleurs.ecrire("A.md", "base\n");
  await aJour(demarrer());
  couper(true);
  const v = demarrer();
  await v.lister();
  await v.lireTexte("A.md");
  assert.deepEqual(await v.ecrire("A.md", "du train\n"), { enAttente: true });
  await ailleurs.ecrire("A.md", "de la maison\n");
  couper(false);
  await demarrer().envoyerEnAttente();
  const textes = [];
  for (const d of await ailleurs.lister()) textes.push(await ailleurs.lireTexte(d.chemin));
  assert.deepEqual(textes.sort(), ["de la maison\n", "du train\n"]);
});

test("écrite, créée ou supprimée en ligne : la copie suit sans attendre la liste suivante", async () => {
  const { demarrer, couper } = await monter();
  const v = demarrer();
  await aJour(v);
  await v.ecrire("A.md", "un\n");
  await v.ecrire("B.md", "b\n");
  await v.ecrire("A.md", "deux\n");
  await v.supprimer("B.md");
  couper(true);
  const w = demarrer();
  assert.deepEqual((await w.lister()).map((d) => d.chemin), ["A.md"]);
  assert.equal(await w.lireTexte("A.md"), "deux\n");
});

test("supprimée ailleurs : son bloc quitte la copie ; un bloc abîmé n'est jamais servi", async () => {
  const { ailleurs, demarrer, copie, couper } = await monter();
  await ailleurs.ecrire("A.md", "a\n");
  await ailleurs.ecrire("B.md", "b\n");
  await aJour(demarrer());
  await ailleurs.supprimer("B.md");
  await aJour(demarrer());
  assert.equal((await copie.docIds()).length, 1);
  const [d] = await copie.docIds();
  const c = await copie.bloc(d);
  await copie.garderBloc(d, { ...c, bloc: c.bloc.map((x, i) => (i === 20 ? x ^ 1 : x)) });
  couper(true);
  const v = demarrer();
  await v.lister();
  await assert.rejects(v.lireTexte("A.md"), (e) => estErreurReseau(e));
});
