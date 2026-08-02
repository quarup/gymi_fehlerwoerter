const assert = require('assert');
const L = require('../js/leitner.js');

// applyAnswer: richtig → ein Fach hoch, falsch → zurück in Fach 1
const now = 1000;
let st = L.newState();
let s2 = L.applyAnswer(st, true, now);
assert.strictEqual(s2.box, 2);
assert.strictEqual(s2.right, 1);
assert.ok(s2.seen);
assert.strictEqual(s2.due, now + 1 * L.DAY_MS);

let s3 = L.applyAnswer(s2, true, now);
assert.strictEqual(s3.box, 3);
assert.strictEqual(s3.due, now + 3 * L.DAY_MS);

let s4 = L.applyAnswer(s3, false, now);
assert.strictEqual(s4.box, 1);
assert.strictEqual(s4.wrong, 1);
assert.strictEqual(s4.due, now); // sofort wieder fällig

let top = s2;
for (let i = 0; i < 10; i++) top = L.applyAnswer(top, true, now);
assert.strictEqual(top.box, 5); // Fach 5 ist das Maximum

// buildSession: fällige zuerst (tiefstes Fach, meiste Fehler), dann neue
const ids = ['a', 'b', 'c', 'd', 'e'];
const states = {
  a: { box: 2, right: 1, wrong: 0, due: 0, seen: true },
  b: { box: 1, right: 0, wrong: 3, due: 0, seen: true },
  c: { box: 4, right: 4, wrong: 0, due: 99e12, seen: true }, // nicht fällig
};
let sess = L.buildSession(ids, states, { size: 3, now: 1, onlyMistakes: false });
assert.deepStrictEqual(sess, ['b', 'a', 'd']);

sess = L.buildSession(ids, states, { size: 10, now: 1, onlyMistakes: true });
assert.deepStrictEqual(sess, ['b']);

// Fehlerwörter-Training ignoriert die Fälligkeit
const notDue = { a: { box: 2, right: 1, wrong: 2, due: 99e12, seen: true } };
sess = L.buildSession(['a', 'b'], notDue, { size: 5, now: 1, onlyMistakes: true });
assert.deepStrictEqual(sess, ['a']);

sess = L.buildSession(ids, {}, { size: 2, now: 1, onlyMistakes: false });
assert.deepStrictEqual(sess, ['a', 'b']); // alles neu → in Listenreihenfolge

// Warteschlange: nach Fehler zwei richtige Antworten in Folge nötig
let q = L.makeQueue(['x', 'y', 'z']);
let r = L.processAnswer(q, true); // x richtig → fertig
assert.ok(r.firstAttempt);
assert.ok(r.finishedCard);
assert.strictEqual(r.queue.length, 2);

r = L.processAnswer(r.queue, false); // y falsch → hinten wieder einreihen
assert.ok(r.firstAttempt);
assert.ok(!r.finishedCard);
assert.strictEqual(r.queue.length, 2);
assert.strictEqual(r.queue[0].id, 'z');
assert.strictEqual(r.queue[1].id, 'y');
assert.strictEqual(r.queue[1].needed, 2);

r = L.processAnswer(r.queue, true); // z richtig → fertig
assert.ok(r.finishedCard);
assert.strictEqual(r.queue[0].id, 'y');

r = L.processAnswer(r.queue, true); // y richtig (2 → 1) → nochmals einreihen
assert.ok(!r.firstAttempt);
assert.ok(!r.finishedCard);
assert.strictEqual(r.queue.length, 1);
assert.strictEqual(r.queue[0].needed, 1);

r = L.processAnswer(r.queue, true); // y zweites Mal richtig → fertig
assert.ok(r.finishedCard);
assert.strictEqual(r.queue.length, 0);

// Fehler bei leerer Rest-Schlange: Karte kommt sofort wieder
q = L.makeQueue(['solo']);
r = L.processAnswer(q, false);
assert.strictEqual(r.queue.length, 1);
assert.strictEqual(r.queue[0].id, 'solo');

console.log('leitner.test.js: alle Tests bestanden');
