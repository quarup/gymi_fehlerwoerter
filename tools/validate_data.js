/*
 * Prüft die generierten Datendateien gegen die Original-Wortliste aus dem
 * GVZH-PDF «Die häufigsten Fehlerwörter» und gegen die Regeln der App:
 *   node tools/validate_data.js
 */
'use strict';

const { WORDS } = require('../js/data_words.js');
const { PAIRS } = require('../js/data_pairs.js');

// Kanonische Liste: alle 201 Einträge des PDFs, Schrägstrich-Varianten als
// eigene Wörter aufgeteilt (222 Karten). Diese Liste ist die Referenz — die
// Datendatei muss exakt damit übereinstimmen.
const CANONICAL = [
  'Adresse', 'aggressiv', 'ähnlich', 'Aktion', 'Aktivität', 'aktiv', 'allein',
  'alphabetisch', 'am meisten', 'Analyse', 'Anerkennung', 'anscheinend',
  'Apparat', 'Appetit', 'aufrechterhalten', 'aufwendig', 'ausserdem', 'Ballett',
  'beeindruckend', 'Befehl', 'befehlen', 'befreien', 'beherrschen', 'Beispiel',
  'betreten', 'bevor', 'Bezug', 'beziehen', 'bezüglich', 'bisschen', 'bloss',
  'brennt', 'brillant', 'Business', 'Chauffeur', 'Chef', 'Chirurg', 'dann',
  'Daten', 'des Weiteren', 'detailliert', 'differenzieren', 'Dilemma',
  'Diskussion', 'Disziplin', 'downloaden', 'du weisst', 'Ehrgeiz', 'eigentlich',
  'einzeln', 'einzig', 'Empfänger', 'empfehlen', 'entzündet', 'Entzündung',
  'erraten', 'erreichen', 'errichtet', 'erschrak', 'erschrocken', 'Existenz',
  'existenziell', 'Fähigkeit', 'fahren', 'Fahrer', 'Fahrrad', 'Fassade',
  'fast immer', 'Fehler', 'fehlerhaft', 'finanziell', 'fleissig', 'Frieden',
  'Galerie', 'gecrasht', 'gefährlich', 'gefallen', 'gelb', 'Gelegenheit',
  'generell', 'genügend', 'gerade', 'Gerät', 'gesamt', 'Geschäft', 'gesund',
  'Gewissen', 'gewissenhaft', 'giesst', 'glücklich', 'Grammatik',
  'herausfinden', 'heute Morgen', 'hinuntergehen', 'Hobbys', 'Hygiene',
  'illegal', 'im Allgemeinen', 'im Einzelnen', 'im Folgenden', 'im Übrigen',
  'im Voraus', 'im Wesentlichen', 'immerhin', 'infolge', 'intelligent',
  'Interesse', 'interessant', 'interessiert', 'Jahrhundert', 'Karussell',
  'Katastrophe', 'Kehrtwende', 'kennen', 'Kenntnis', 'kennenlernen',
  'Klimaanlage', 'Kolonne', 'kommen', 'Kommentar', 'Konkurrenz', 'können',
  'Konsequenz', 'korrigieren', 'kräftig', 'Kreativität', 'kreativ', 'Kriterien',
  'Lärm', 'lassen', 'lässt', 'manchmal', 'Manieren', 'Massnahme', 'Material',
  'Medizin', 'meistens', 'Messer', 'messen', 'Millimeter', 'Mittelpunkt',
  'Möglichkeit', 'Müdigkeit', 'nachdem', 'nämlich', 'nerven', 'nervös',
  'niemand', 'nötig', 'Notizen', 'Notwendigkeit', 'obwohl', 'offiziell',
  'originell', 'parallel', 'persönlich', 'plötzlich', 'Problem',
  'professionell', 'Projekt', 'rasieren', 'Reflexion', 'relevant', 'rennen',
  'Reparatur', 'Ressourcen', 'Restaurant', 'Rhythmus', 'riskieren', 'Rückgrat',
  'sass', 'Satellit', 'schiebt', 'Schiff', 'schliesslich', 'schrecklich',
  'schwierig', 'schwimmt', 'selbst', 'sicherlich', 'Silvester', 'Spass',
  'spazieren', 'stattfinden', 'Stelle', 'Strasse', 'Strategie', 'Styling',
  'Symmetrie', 'tatsächlich', 'Teller', 'Themen', 'Therapie', 'Toleranz',
  'übrigens', 'ungefähr', 'unter anderem', 'verhältnismässig',
  'verwandtschaftlich', 'vielleicht', 'vor allem', 'voraus', 'voraussehen',
  'voraussichtlich', 'wählt', 'wahr', 'während', 'wahrnehmen', 'weiss',
  'wichtig', 'widerlegen', 'widerspiegeln', 'Widerspruch', 'wiedergeben',
  'wissen', 'ziemlich', 'zu Hause', 'zuletzt', 'zum einen', 'zum anderen',
  'zurzeit', 'zuwider',
];

const EXPECTED_PAIR_IDS = [
  'das-dass', 'seid-seit', 'war-wahr', 'wider-wieder', 'als-wie', 'denn-den',
  'desto-umso', 'im-indem', 'zur-zuder', 'ins-indas', 'morgen-gross-klein',
  'morgens-klein', 'das-beste',
];
const MIN_ITEMS_PER_PAIR = 5;

const LETTER = /[A-Za-zÄÖÜäöüßéèàâê]/;

function findStandalone(sentence, word) {
  const hits = [];
  let from = 0;
  for (;;) {
    const i = sentence.indexOf(word, from);
    if (i < 0) return hits;
    const before = i > 0 ? sentence[i - 1] : ' ';
    const after = i + word.length < sentence.length ? sentence[i + word.length] : ' ';
    if (!LETTER.test(before) && !LETTER.test(after)) hits.push(i);
    from = i + 1;
  }
}

const errors = [];

// --- Wörter ---
if (CANONICAL.length !== 222) errors.push(`CANONICAL hat ${CANONICAL.length} Einträge, erwartet 222`);
if (WORDS.length !== CANONICAL.length) {
  errors.push(`WORDS hat ${WORDS.length} Einträge, erwartet ${CANONICAL.length}`);
}
const wordSet = new Set(WORDS.map((x) => x.w));
for (const w of CANONICAL) {
  if (!wordSet.has(w)) errors.push(`Fehlendes Wort: «${w}»`);
}
const canonicalSet = new Set(CANONICAL);
const seen = new Set();
for (const x of WORDS) {
  if (!canonicalSet.has(x.w)) errors.push(`Unerwartetes Wort: «${x.w}»`);
  if (seen.has(x.w)) errors.push(`Doppeltes Wort: «${x.w}»`);
  seen.add(x.w);
  const s = x.s || '';
  if (!s) { errors.push(`Kein Satz für «${x.w}»`); continue; }
  if (/ß/.test(s)) errors.push(`ß im Satz für «${x.w}»: ${s}`);
  if (/[…_"«»„“–—:;!?0-9]/.test(s)) errors.push(`Unerlaubtes Zeichen im Satz für «${x.w}»: ${s}`);
  if (!/\.$/.test(s)) errors.push(`Satz endet nicht mit Punkt für «${x.w}»: ${s}`);
  const occ = findStandalone(s, x.w);
  if (occ.length === 0) errors.push(`Zielwort nicht (exakt) im Satz für «${x.w}»: ${s}`);
  if (occ.length > 1) errors.push(`Zielwort ${occ.length}× im Satz für «${x.w}»: ${s}`);
  if (occ.length === 1 && occ[0] === 0) errors.push(`Zielwort am Satzanfang für «${x.w}»: ${s}`);
  if (s.length > 140) errors.push(`Satz zu lang (${s.length}) für «${x.w}»`);
  if (s.split(' ').length < 4) errors.push(`Satz zu kurz für «${x.w}»: ${s}`);
  const e = x.e || '';
  if (!e || typeof e !== 'string') errors.push(`Keine englische Übersetzung für «${x.w}»`);
  if (e.length > 60) errors.push(`Übersetzung zu lang für «${x.w}»: ${e}`);
}

// --- Stolperpaare ---
const pairIds = new Set(PAIRS.map((p) => p.id));
for (const id of EXPECTED_PAIR_IDS) {
  if (!pairIds.has(id)) errors.push(`Fehlendes Stolperpaar: ${id}`);
}
for (const p of PAIRS) {
  if (!EXPECTED_PAIR_IDS.includes(p.id)) errors.push(`Unerwartetes Stolperpaar: ${p.id}`);
  if (!p.title || !p.rule) errors.push(`Titel/Regel fehlt für ${p.id}`);
  if (!Array.isArray(p.items) || p.items.length < MIN_ITEMS_PER_PAIR) {
    errors.push(`Zu wenige Übungssätze für ${p.id}: ${(p.items || []).length}`);
    continue;
  }
  for (const it of p.items) {
    const t = it.text || '';
    const gaps = t.split('___').length - 1;
    if (gaps !== 1) errors.push(`${p.id}: nicht genau eine Lücke: ${t}`);
    if (t.indexOf('___') === 0) errors.push(`${p.id}: Lücke am Satzanfang: ${t}`);
    if (/ß/.test(t)) errors.push(`${p.id}: ß im Satz: ${t}`);
    if (!Array.isArray(it.options) || it.options.length !== 2) {
      errors.push(`${p.id}: nicht genau 2 Optionen: ${t}`);
      continue;
    }
    if (it.options[0] === it.options[1]) errors.push(`${p.id}: identische Optionen: ${t}`);
    if (!it.options.includes(it.answer)) errors.push(`${p.id}: answer nicht in options: ${t}`);
    for (const o of it.options) {
      if (/ß/.test(o)) errors.push(`${p.id}: ß in Option «${o}»`);
    }
  }
}

if (errors.length) {
  console.error(`FEHLGESCHLAGEN – ${errors.length} Problem(e):`);
  for (const e of errors) console.error('  · ' + e);
  process.exit(1);
} else {
  const items = PAIRS.reduce((n, p) => n + p.items.length, 0);
  console.log(`OK – ${WORDS.length} Wörter mit Sätzen, ${PAIRS.length} Stolperpaare mit ${items} Übungssätzen.`);
}
