// Tâches et rappels : parseur, bascule d'une case, vue Today.
// Lancer : npm run test:chaine

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  analyserLigne, analyserNote, basculerTache, vueAujourdhui, rappelsAProgrammer,
  ligneTache, ajouterAInbox, instantLocal, jourLocal, ajouterJours, nomDeNote, tachesWidget,
  resumerNote, estListe, vueListes, ajouterALaListe, fichierDeListe, LISTE_ANCIENNE_MS, texteLisible, listesWidget,
} from "./taches.js";

// Node relit TZ à chaque changement : chaque test fixe le fuseau qu'il suppose.
function dansFuseau(tz, fn) {
  const avant = process.env.TZ;
  process.env.TZ = tz;
  try { return fn(); } finally {
    if (avant === undefined) delete process.env.TZ; else process.env.TZ = avant;
  }
}

test("formats : ⏰ avec heure, ⏰ sans heure, 📅, ✅, puces et listes numérotées", () => {
  dansFuseau("Europe/Paris", () => {
    const a = analyserLigne("- [ ] Call the bank ⏰ 2026-11-03 14:30");
    assert.equal(a.fait, false);
    assert.equal(a.texte, "Call the bank");
    assert.equal(a.heure, "14:30");
    assert.equal(a.jour, "2026-11-03");
    assert.equal(a.rappel, Date.UTC(2026, 10, 3, 13, 30));

    const b = analyserLigne("* [ ] Pay rent 📅 2026-11-05");
    assert.equal(b.texte, "Pay rent");
    assert.equal(b.echeance, "2026-11-05");
    assert.equal(b.heure, null);
    assert.equal(b.rappel, Date.UTC(2026, 10, 5, 8, 0), "échéance : rappel à 9 h locales");

    const c = analyserLigne("+ [ ] Water plants ⏰ 2026-11-04");
    assert.equal(c.rappel, Date.UTC(2026, 10, 4, 8, 0), "⏰ sans heure : 9 h");

    const d = analyserLigne("1. [x] Send the form ✅ 2026-11-02");
    assert.equal(d.fait, true);
    assert.equal(d.faitLe, "2026-11-02");
    assert.equal(d.texte, "Send the form");

    assert.equal(analyserLigne("  - [X] Nested done").fait, true);
    assert.equal(analyserLigne("> - [ ] In a callout ⏰ 2026-11-03 08:00").heure, "08:00");
    assert.equal(analyserLigne("- [ ] Early ⏰ 2026-11-03 7:05").heure, "07:05");
    assert.equal(analyserLigne("- [ ] Windows line ⏰ 2026-11-03 10:00\r").heure, "10:00");

    // ⏰ l'emporte sur 📅 pour l'heure du rappel, 📅 reste l'échéance.
    const e = analyserLigne("- [ ] Both 📅 2026-11-10 ⏰ 2026-11-08 18:00");
    assert.equal(e.jour, "2026-11-08");
    assert.equal(e.echeance, "2026-11-10");
    assert.equal(e.rappel, Date.UTC(2026, 10, 8, 17, 0));
    assert.equal(e.texte, "Both");

    // Les autres champs de Tasks restent dans le texte, l'identifiant de bloc non.
    assert.equal(analyserLigne("- [ ] Weekly 🔁 every week ⏰ 2026-11-03 09:00 ^abc-1").texte, "Weekly 🔁 every week");
  });
});

test("fuseaux : la même ligne sonne à 9 h murales partout, heure d'été comprise", () => {
  const ligne = "- [ ] Standup ⏰ 2026-11-03 09:00";
  assert.equal(dansFuseau("Europe/Paris", () => analyserLigne(ligne).rappel), Date.UTC(2026, 10, 3, 8, 0));
  assert.equal(dansFuseau("America/New_York", () => analyserLigne(ligne).rappel), Date.UTC(2026, 10, 3, 14, 0));
  assert.equal(dansFuseau("Asia/Tokyo", () => analyserLigne(ligne).rappel), Date.UTC(2026, 10, 3, 0, 0));
  assert.equal(dansFuseau("UTC", () => analyserLigne(ligne).rappel), Date.UTC(2026, 10, 3, 9, 0));
  // Été : Paris est à UTC+2.
  assert.equal(dansFuseau("Europe/Paris", () => analyserLigne("- [ ] Summer ⏰ 2026-07-01 09:00").rappel), Date.UTC(2026, 6, 1, 7, 0));
  // Heure sautée (29 mars 2026, 2:00 → 3:00 à Paris) : le rappel tombe juste après le saut.
  dansFuseau("Europe/Paris", () => {
    const t = analyserLigne("- [ ] Gap ⏰ 2026-03-29 02:30").rappel;
    assert.ok(t !== null);
    assert.ok(t >= Date.UTC(2026, 2, 29, 1, 0) && t <= Date.UTC(2026, 2, 29, 1, 30));
  });
  // Le jour local se calcule dans le fuseau de l'appareil.
  assert.equal(dansFuseau("America/Los_Angeles", () => jourLocal(Date.UTC(2026, 10, 3, 5, 0))), "2026-11-02");
  assert.equal(dansFuseau("Europe/Paris", () => jourLocal(Date.UTC(2026, 10, 3, 5, 0))), "2026-11-03");
  assert.equal(dansFuseau("Europe/Paris", () => ajouterJours("2026-03-28", 1)), "2026-03-29");
  assert.equal(dansFuseau("Europe/Paris", () => ajouterJours("2026-12-29", 7)), "2027-01-05");
});

test("lignes ambiguës : pas une tâche, ou pas de rappel", () => {
  dansFuseau("Europe/Paris", () => {
    for (const l of [
      "- [ ]",                        // case vide sans texte
      "- [ ]    ",
      "-[ ] glued",                   // pas d'espace après le tiret
      "- [] no space",
      "- [y] other status",           // statut inconnu : ni ouverte ni faite
      "- [-] cancelled",
      "[ ] no bullet",
      "Text - [ ] in the middle",
      "    ```- [ ] not a list",
    ]) assert.equal(analyserLigne(l), null, l);

    // Dates impossibles : la tâche existe, sans rappel.
    for (const l of [
      "- [ ] Bad day ⏰ 2026-02-30 10:00",
      "- [ ] Bad hour ⏰ 2026-11-03 24:00",
      "- [ ] Bad minute ⏰ 2026-11-03 10:61",
      "- [ ] Bad month 📅 2026-13-01",
      "- [ ] Short year ⏰ 26-11-03 10:00",
      "- [ ] No date ⏰ tomorrow",
    ]) {
      const t = analyserLigne(l);
      assert.ok(t, l);
      assert.equal(t.rappel, null, l);
      assert.equal(t.jour, null, l);
    }
    // ⏰ invalide mais 📅 valide : l'échéance sert de rappel.
    const t = analyserLigne("- [ ] Fallback ⏰ 2026-11-03 25:00 📅 2026-11-04");
    assert.equal(t.jour, "2026-11-04");
    assert.equal(t.rappel, Date.UTC(2026, 10, 4, 8, 0));
  });
});

test("une note : blocs de code, en-tête YAML et bloc lector-generated ignorés, lignes du fichier", () => {
  const note = [
    "---",
    "tags: [x]",
    "- [ ] in front matter",
    "---",
    "# Title",
    "",
    "- [ ] First ⏰ 2026-11-03 09:00",
    "```",
    "- [ ] in code",
    "```",
    "~~~~md",
    "- [ ] in tilde code",
    "~~~",
    "- [ ] still in code (shorter fence)",
    "~~~~",
    "  - [x] Second ✅ 2026-11-01",
    "<!-- lector-generated -->",
    "- [ ] generated",
    "<!-- /lector-generated -->",
  ].join("\n");
  const taches = analyserNote(note, "Notes/Week.md");
  assert.deepEqual(taches.map((t) => [t.ligne, t.texte]), [[7, "First"], [16, "Second"]]);
  assert.equal(taches[0].chemin, "Notes/Week.md");
  assert.deepEqual(analyserNote(""), []);
  assert.deepEqual(analyserNote(null), []);
});

test("bascule : écriture exacte du fichier, aller et retour", () => {
  const avant = "# Week\n\n- [ ] Call the bank ⏰ 2026-11-03 14:30\n- [ ] Other\n";
  const coche = basculerTache(avant, 3, "2026-11-02");
  assert.equal(coche.fait, true);
  assert.equal(coche.contenu, "# Week\n\n- [x] Call the bank ⏰ 2026-11-03 14:30 ✅ 2026-11-02\n- [ ] Other\n");
  const decoche = basculerTache(coche.contenu, 3, "2026-11-04");
  assert.equal(decoche.fait, false);
  assert.equal(decoche.contenu, avant, "décocher rend le fichier d'origine");

  // [X] majuscule sans date de fin : décochée proprement.
  assert.equal(basculerTache("- [X] Done", 1, "2026-11-02").contenu, "- [ ] Done");
  // Identifiant de bloc : la date se place avant, comme le plugin Tasks.
  assert.equal(basculerTache("- [ ] Ref ^id-1", 1, "2026-11-02").contenu, "- [x] Ref ✅ 2026-11-02 ^id-1");
  // Une date de fin déjà là n'est pas dupliquée.
  assert.equal(basculerTache("- [ ] Again ✅ 2026-10-01", 1, "2026-11-02").contenu, "- [x] Again ✅ 2026-11-02");
  // Fins de ligne Windows, indentation, liste numérotée et citation conservées.
  assert.equal(basculerTache("a\r\n  3) [ ] Item\r\nb\r\n", 2, "2026-11-02").contenu, "a\r\n  3) [x] Item ✅ 2026-11-02\r\nb\r\n");
  assert.equal(basculerTache("> - [ ] Quoted", 1, "2026-11-02").contenu, "> - [x] Quoted ✅ 2026-11-02");
  // Pas de saut de ligne final : il n'en apparaît pas.
  assert.equal(basculerTache("- [ ] Last", 1, "2026-11-02").contenu, "- [x] Last ✅ 2026-11-02");
});

test("bascule : refuse ce qui n'est pas une tâche, suit une ligne déplacée", () => {
  assert.equal(basculerTache("# Title\n- [ ] A", 1, "2026-11-02"), null);
  assert.equal(basculerTache("- [ ] A", 5, "2026-11-02"), null);
  assert.equal(basculerTache("```\n- [ ] code\n```", 2, "2026-11-02"), null);
  assert.equal(basculerTache("- [-] cancelled", 1, "2026-11-02"), null);

  // Une ligne ajoutée au-dessus entre-temps : la tâche est retrouvée par son texte.
  const r = basculerTache("New line\n# W\n- [ ] Call", 2, "2026-11-02", "- [ ] Call");
  assert.equal(r.ligne, 3);
  assert.equal(r.contenu, "New line\n# W\n- [x] Call ✅ 2026-11-02");
  // Introuvable ou en double : rien n'est écrit.
  assert.equal(basculerTache("- [ ] Changed", 1, "2026-11-02", "- [ ] Call"), null);
  assert.equal(basculerTache("- [ ] Call\n- [ ] Call", 3, "2026-11-02", "- [ ] Call"), null);
});

test("vue Today : en retard, du jour, 7 jours, cochées du jour, triées", () => {
  dansFuseau("Europe/Paris", () => {
    const maintenant = Date.UTC(2026, 10, 2, 10, 0); // lundi 2 novembre, 11 h à Paris
    const notes = {
      "Inbox.md": [
        "- [ ] Late ⏰ 2026-10-30 18:00",
        "- [ ] Today later ⏰ 2026-11-02 16:00",
        "- [ ] Today due 📅 2026-11-02",
        "- [ ] In a week 📅 2026-11-09",
        "- [ ] Too far 📅 2026-11-10",
        "- [ ] No date",
        "- [x] Old done ⏰ 2026-10-01 10:00 ✅ 2026-10-01",
        "- [x] Done today ⏰ 2026-11-02 08:00 ✅ 2026-11-02",
      ].join("\n"),
      "Work/Plan.md": "- [ ] Earlier today ⏰ 2026-11-02 08:30\n- [ ] Tomorrow ⏰ 2026-11-03 10:00",
    };
    const taches = Object.entries(notes).flatMap(([c, t]) => analyserNote(t, c));
    const v = vueAujourdhui(taches, maintenant);
    assert.deepEqual(v.enRetard.map((t) => t.texte), ["Late"]);
    assert.deepEqual(v.aujourdhui.map((t) => t.texte), ["Earlier today", "Today due", "Today later", "Done today"]);
    assert.deepEqual(v.aVenir.map((t) => t.texte), ["Tomorrow", "In a week"]);
    assert.equal(v.aujourdhui[0].chemin, "Work/Plan.md");

    const vide = vueAujourdhui([], maintenant);
    assert.deepEqual(vide, { enRetard: [], aujourdhui: [], aVenir: [] });
  });
});

test("rappels : seulement ouverts et à venir, plus proches d'abord, ids stables et distincts", () => {
  dansFuseau("Europe/Paris", () => {
    const maintenant = Date.UTC(2026, 10, 2, 10, 0);
    const taches = analyserNote([
      "- [ ] Past ⏰ 2026-11-02 08:00",
      "- [ ] Soon ⏰ 2026-11-02 12:00",
      "- [x] Done ⏰ 2026-11-02 13:00 ✅ 2026-11-02",
      "- [ ] Due 📅 2026-11-04",
      "- [ ] Plain",
    ].join("\n"), "Notes/Day.md");
    const r = rappelsAProgrammer(taches, maintenant);
    assert.deepEqual(r.map((x) => x.titre), ["Soon", "Due"]);
    assert.equal(r[0].note, "Day");
    assert.equal(r[0].ligne, 2);
    assert.equal(r[0].quand, Date.UTC(2026, 10, 2, 11, 0));
    assert.ok(r.every((x) => Number.isInteger(x.id) && x.id > 0 && x.id < 2 ** 31));
    assert.deepEqual(rappelsAProgrammer(taches, maintenant).map((x) => x.id), r.map((x) => x.id), "stables");
    // Deux lignes identiques dans la même note : deux ids.
    const doubles = rappelsAProgrammer(analyserNote("- [ ] Same ⏰ 2026-11-05 10:00\n- [ ] Same ⏰ 2026-11-05 10:00", "a.md"), maintenant);
    assert.equal(new Set(doubles.map((x) => x.id)).size, 2);
    // Plafond.
    const beaucoup = analyserNote(Array.from({ length: 80 }, (_, i) => `- [ ] T${i} ⏰ 2026-12-${String((i % 28) + 1).padStart(2, "0")} 10:00`).join("\n"), "b.md");
    assert.equal(rappelsAProgrammer(beaucoup, maintenant).length, 50);
  });
});

test("ajout rapide : ligne écrite et Inbox.md", () => {
  assert.equal(ligneTache("  Call  the\nbank "), "- [ ] Call the bank");
  assert.equal(ligneTache("Call", { date: "2026-11-03", heure: "14:30" }), "- [ ] Call ⏰ 2026-11-03 14:30");
  assert.equal(ligneTache("Call", { date: "2026-11-03" }), "- [ ] Call 📅 2026-11-03");
  assert.equal(ligneTache("Call", { heure: "14:30" }), "- [ ] Call", "heure sans date ignorée");
  assert.equal(ligneTache("   "), null);

  assert.equal(ajouterAInbox(null, "- [ ] A"), "# Inbox\n\n- [ ] A\n");
  assert.equal(ajouterAInbox("# Inbox\n\n- [ ] A\n", "- [ ] B"), "# Inbox\n\n- [ ] A\n- [ ] B\n");
  assert.equal(ajouterAInbox("# Inbox\n\n- [ ] A", "- [ ] B"), "# Inbox\n\n- [ ] A\n- [ ] B\n");
  assert.equal(ajouterAInbox("# Inbox\r\n\r\n- [ ] A\r\n", "- [ ] B"), "# Inbox\r\n\r\n- [ ] A\r\n- [ ] B\r\n");
  assert.equal(
    ajouterAInbox("# Inbox\n- [ ] A\n\n<!-- lector-generated -->\nx\n<!-- /lector-generated -->\n", "- [ ] B"),
    "# Inbox\n- [ ] A\n- [ ] B\n\n<!-- lector-generated -->\nx\n<!-- /lector-generated -->\n",
  );
  // La tâche ajoutée se relit.
  assert.equal(analyserNote(ajouterAInbox(null, ligneTache("X", { date: "2026-11-03", heure: "09:00" })))[0].heure, "09:00");
});

test("utilitaires", () => {
  assert.equal(nomDeNote("cloud://Work/Plan.md"), "Plan");
  assert.equal(nomDeNote("content://x/tree/primary%3ANotes%2FInbox.md"), "Inbox");
  assert.equal(nomDeNote("C:\\Notes\\Day.markdown"), "Day");
  assert.equal(instantLocal(2026, 2, 29, 9, 0), null);
});

test("widget : tâches ouvertes, en retard ou dans les 14 jours, par jour", () => {
  dansFuseau("Europe/Paris", () => {
    const maintenant = instantLocal(2026, 12, 4, 12, 0);
    const taches = analyserNote([
      "- [ ] Later ⏰ 2026-12-30 10:00",
      "- [ ] Soon 📅 2026-12-10",
      "- [x] Done ⏰ 2026-12-04 10:00",
      "- [ ] Late ⏰ 2026-11-20 08:00",
      "- [ ] Now ⏰ 2026-12-04 14:30",
      "- [ ] No date",
    ].join("\n"), "cloud://Work/Plan.md");
    const w = tachesWidget(taches, maintenant);
    assert.deepEqual(w.map((t) => t.titre), ["Late", "Now", "Soon"]);
    assert.deepEqual(w[1], { titre: "Now", note: "Plan", chemin: "cloud://Work/Plan.md", ligne: 5, brut: "- [ ] Now ⏰ 2026-12-04 14:30", jour: "2026-12-04", heure: "14:30" });
    assert.equal(w[2].heure, null);
  });
});

// --- Listes de la page Tasks ---

test("resumerNote : compte les lignes de texte, pas les titres, les filets, l'en-tête ni le bloc généré", () => {
  const note = [
    "---", "tags: courses", "---",
    "# Courses", "",
    "## Frais",
    "- [ ] lait",
    "- [x] œufs ✅ 2026-12-20",
    "***",
    "Penser au marché du samedi.",
    "- pain (sans case)",
    "```", "- [ ] dans du code", "```",
    "<!-- lector-generated -->", "- [ ] générée", "du texte généré", "<!-- /lector-generated -->",
  ].join("\n");
  const r = resumerNote(note, "cloud://Courses.md");
  assert.deepEqual(r.taches.map((x) => [x.ligne, x.texte, x.fait]), [[7, "lait", false], [8, "œufs", true]]);
  assert.equal(r.autres, 3, "la phrase, la puce sans case et la ligne de code");
  assert.deepEqual(analyserNote(note, "cloud://Courses.md"), r.taches, "analyserNote rend les mêmes tâches");
});

test("estListe : au moins une tâche, et pas plus de texte que de tâches", () => {
  assert.equal(estListe(0, 0), false, "une note sans tâche n'est pas une liste");
  assert.equal(estListe(1, 0), true);
  assert.equal(estListe(3, 3), true);
  assert.equal(estListe(3, 4), false, "un document avec quelques cases reste un document");
  assert.equal(estListe(19, 3), true);
});

test("vueListes : l'Inbox d'abord, les notes surtout faites de cases, les listes vides créées ici", () => {
  const midi = new Date(2026, 11, 20, 12).getTime();
  const courses = resumerNote("# Courses\n\n- [ ] lait\n- [x] œufs ✅ 2026-12-20\n- [x] sel ✅ 2026-12-01\n- [ ] riz\n", "cloud://Courses/Semaine.md");
  const doc = resumerNote("# Guide\n\nUn long texte.\nEncore du texte.\n- [ ] relire\n", "cloud://Guide.md");
  const inbox = resumerNote("# Inbox\n\nUne phrase.\nUne autre.\n- [ ] appeler\n", "cloud://Inbox.md");
  const autres = { "cloud://Courses/Semaine.md": courses.autres, "cloud://Guide.md": doc.autres, "cloud://Inbox.md": inbox.autres };
  const taches = [...doc.taches, ...courses.taches.slice().reverse(), ...inbox.taches];
  const v = vueListes(taches, { autres, vides: ["cloud://Lists/Vacances.md", "cloud://Courses/Semaine.md"], maintenant: midi });
  assert.deepEqual(v.map((c) => [c.nom, c.inbox, c.chemin]), [
    ["Inbox", true, "cloud://Inbox.md"],
    ["Semaine", false, "cloud://Courses/Semaine.md"],
    ["Vacances", false, "cloud://Lists/Vacances.md"],
  ], "le guide n'est pas une liste ; l'Inbox l'est toujours, même avec du texte");
  const semaine = v[1];
  assert.deepEqual(semaine.ouvertes.map((x) => x.texte), ["lait", "riz"], "dans l'ordre de la note");
  assert.deepEqual(semaine.faites.map((x) => x.texte), ["œufs"], "seulement celles cochées aujourd'hui");
  assert.equal(semaine.total, 4);
  assert.deepEqual([v[2].ouvertes.length, v[2].total], [0, 0], "une liste vide retenue sur cet appareil");
});

test("vueListes : une liste finie n'a plus de carte, sauf celle qu'on demande de garder", () => {
  const midi = new Date(2026, 11, 20, 12).getTime();
  const finie = resumerNote("# Courses\n\n- [x] lait ✅ 2026-12-01\n- [x] riz ✅ 2026-12-02\n", "cloud://Courses.md");
  const guide = resumerNote("# Guide\n\nDu texte.\nEncore.\n- [x] une case ✅ 2026-12-01\n", "cloud://Guide.md");
  const taches = [...finie.taches, ...guide.taches];
  const autres = { "cloud://Courses.md": finie.autres, "cloud://Guide.md": guide.autres };
  assert.deepEqual(vueListes(taches, { autres, maintenant: midi }).map((c) => c.nom), ["Inbox"]);
  const v = vueListes(taches, { autres, garder: ["cloud://Courses.md", "cloud://Guide.md"], maintenant: midi });
  assert.deepEqual(v.map((c) => [c.nom, c.ouvertes.length, c.total]), [["Inbox", 0, 0], ["Courses", 0, 2]], "le guide reste un document");
});

test("vueListes : sans note Inbox, une carte Inbox sans chemin ; une note sans décompte n'est pas une liste", () => {
  const t1 = analyserNote("- [ ] seule\n", "cloud://Seule.md");
  const v = vueListes(t1, { autres: {}, maintenant: new Date(2026, 11, 20, 12).getTime() });
  assert.deepEqual(v.map((c) => [c.nom, c.inbox, c.chemin, c.total]), [["Inbox", true, null, 0]]);
  const boites = [...analyserNote("- [ ] a\n", "cloud://Archives/Inbox.md"), ...analyserNote("- [ ] b\n", "cloud://Inbox.md")];
  const deux = vueListes(boites, { autres: {}, maintenant: 0 });
  assert.deepEqual(deux.map((c) => [c.chemin, c.inbox]), [["cloud://Inbox.md", true], ["cloud://Archives/Inbox.md", false]], "une seule Inbox, la plus proche de la racine");
  const racine = vueListes(boites.slice(0, 1), { autres: { "cloud://Archives/Inbox.md": 0 }, inbox: "cloud://Inbox.md", maintenant: 0 });
  assert.deepEqual(racine.map((c) => [c.chemin, c.inbox]), [[null, true], ["cloud://Archives/Inbox.md", false]], "avec le chemin de l'Inbox, une autre note du même nom reste une liste");
});

test("ajouterALaListe : titre à la création, ligne vide sous un titre, fin de texte sinon", () => {
  assert.equal(ajouterALaListe(null, "- [ ] riz", "Courses"), "# Courses\n\n- [ ] riz\n");
  assert.equal(ajouterALaListe("# Courses\n\n", "- [ ] riz", "Courses"), "# Courses\n\n- [ ] riz\n");
  assert.equal(ajouterALaListe("# Courses\n\n- [ ] riz\n", "- [ ] lait", "Courses"), "# Courses\n\n- [ ] riz\n- [ ] lait\n");
  assert.equal(ajouterALaListe("- [ ] riz\r\n", "- [ ] lait"), "- [ ] riz\r\n- [ ] lait\r\n", "les fins de ligne de la note sont gardées");
  assert.equal(ajouterAInbox(null, "- [ ] a"), "# Inbox\n\n- [ ] a\n");
});

test("fichierDeListe : un nom de fichier sûr, ou null", () => {
  assert.equal(fichierDeListe("  Courses  "), "Courses.md");
  assert.equal(fichierDeListe("Liste.md"), "Liste.md");
  assert.equal(fichierDeListe("a/b:c"), "a-b-c.md");
  assert.equal(fichierDeListe("..\n"), null);
  assert.equal(fichierDeListe(""), null);
});

test("vueListes : une liste finie disparaît, les listes vivantes vont de la plus récente à la plus vieille, les anciennes à la fin", () => {
  const midi = new Date(2026, 11, 20, 12).getTime();
  const jour = 24 * 3600 * 1000;
  const note = (texte, chemin) => resumerNote(texte, chemin);
  const finie = note("- [x] a ✅ 2026-05-01\n- [x] b ✅ 2026-05-02\n", "cloud://Journal.md");
  const duJour = note("- [x] pain ✅ 2026-12-20\n", "cloud://Courses/Boulangerie.md");
  const action = note("- [ ] pinceaux\n- [ ] volant\n", "cloud://Courses/Action.md");
  const reserves = note("- [ ] riz\n", "cloud://Courses/Réserves.md");
  const vieille = note("- [ ] préparer la salle\n", "cloud://Pro/Checklist.md");
  const sansDate = note("- [ ] un\n", "cloud://Zoo.md");
  const taches = [finie, duJour, action, reserves, vieille, sansDate].flatMap((r) => r.taches);
  const autres = Object.fromEntries(taches.map((x) => [x.chemin, 0]));
  const dates = {
    "cloud://Journal.md": midi - 200 * jour,
    "cloud://Courses/Boulangerie.md": midi - 90 * jour,
    "cloud://Courses/Action.md": midi - 1000,
    "cloud://Courses/Réserves.md": midi - 48 * jour,
    "cloud://Pro/Checklist.md": midi - LISTE_ANCIENNE_MS - 1,
  };
  const v = vueListes(taches, { autres, dates, inbox: "cloud://Inbox.md", maintenant: midi });
  assert.deepEqual(v.map((c) => [c.nom, c.ancienne]), [
    ["Inbox", false],
    ["Action", false],
    ["Réserves", false],
    ["Boulangerie", false],
    ["Zoo", false],
    ["Checklist", true],
  ], "le journal tout coché n'est plus une carte ; une tâche cochée aujourd'hui garde sa liste vivante");
  assert.equal(v.find((c) => c.nom === "Action").date, midi - 1000);
  assert.equal(v.find((c) => c.nom === "Zoo").date, null);
});

test("texteLisible : le texte d'une tâche sans gras, italique, code ni adresse de lien", () => {
  assert.equal(texteLisible("**CPAM : envoyer l'acte de naissance.** Reneta (RH) le 07/09"), "CPAM : envoyer l'acte de naissance. Reneta (RH) le 07/09");
  assert.equal(texteLisible("Réserver sur [Doctolib](https://www.doctolib.fr/dermatologue/gap/x_(y)) si besoin"), "Réserver sur Doctolib si besoin");
  assert.equal(texteLisible("Voir [[CT 206 du 14-08]] et [[Ramonage et entretien|le ramonage]]"), "Voir CT 206 du 14-08 et le ramonage");
  assert.equal(texteLisible("Lancer `npm ci` puis *vérifier* le ~~vieux~~ build _vite_"), "Lancer npm ci puis vérifier le vieux build vite");
  assert.equal(texteLisible("2 * 3 = 6, snake_case et 5*4*3 restent"), "2 * 3 = 6, snake_case et 5*4*3 restent");
  const t1 = analyserLigne("- [ ] 🔴 **QIS : message à Vincent**, avant d'ouvrir l'accès ⏰ 2026-12-21 09:30");
  assert.equal(t1.texte, "🔴 QIS : message à Vincent, avant d'ouvrir l'accès");
  assert.equal(analyserLigne("- [ ] **").texte, "**", "une tâche faite seulement de syntaxe garde son texte");
});

test("listesWidget : l'Inbox puis les listes, leurs tâches ouvertes dans l'ordre de la note", () => {
  const midi = new Date(2026, 11, 20, 12).getTime();
  const action = resumerNote("# Action\n\n- [ ] **Jeu de pinceaux**\n- [x] Ruban ✅ 2026-12-20\n- [ ] Housse de volant 📅 2026-12-21\n", "cloud://Courses/Action.md");
  const guide = resumerNote("# Guide\n\nDu texte.\nEncore.\n- [ ] une case\n", "cloud://Guide.md");
  const taches = [...action.taches, ...guide.taches];
  const autres = { "cloud://Courses/Action.md": action.autres, "cloud://Guide.md": guide.autres };
  const l = listesWidget(taches, { autres, inbox: "cloud://Inbox.md", maintenant: midi });
  assert.deepEqual(l.map((g) => [g.cle, g.nom, g.taches.length]), [["cloud://Inbox.md", "Inbox", 0], ["cloud://Courses/Action.md", "Action", 2]]);
  assert.deepEqual(l[1].taches[0], { titre: "Jeu de pinceaux", chemin: "cloud://Courses/Action.md", ligne: 3, brut: "- [ ] **Jeu de pinceaux**", jour: null, heure: null });
  assert.equal(l[1].taches[1].jour, "2026-12-21");
  const beaucoup = resumerNote(Array.from({ length: 60 }, (_, i) => `- [ ] n${i}`).join("\n"), "cloud://Longue.md");
  assert.equal(listesWidget(beaucoup.taches, { autres: { "cloud://Longue.md": 0 }, maintenant: midi })[1].taches.length, 40, "40 tâches au plus par liste");
  assert.equal(listesWidget([], { maintenant: midi })[0].cle, "inbox", "sans chemin connu, l'Inbox garde une clé");
});

