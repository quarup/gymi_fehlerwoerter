/* Leitner-Lernkartei: reine Logik, wird von der App und den Node-Tests benutzt. */
(function () {
  'use strict';

  // Fach 1..5 → Wartezeit in Tagen, bis die Karte wieder fällig ist.
  var INTERVALS_DAYS = [0, 1, 3, 7, 21];
  var DAY_MS = 24 * 60 * 60 * 1000;
  var MAX_BOX = 5;

  function newState() {
    return { box: 1, right: 0, wrong: 0, due: 0, seen: false };
  }

  function isDue(state, now) {
    return state.due <= now;
  }

  function applyAnswer(state, correct, now) {
    var s = Object.assign({}, state, { seen: true });
    if (correct) {
      s.box = Math.min(MAX_BOX, s.box + 1);
      s.right += 1;
    } else {
      s.box = 1;
      s.wrong += 1;
    }
    s.due = now + INTERVALS_DAYS[s.box - 1] * DAY_MS;
    return s;
  }

  // Wählt die Karten für eine Übungsrunde: zuerst fällige Karten (tiefstes Fach
  // und meiste Fehler zuerst), dann neue, noch nie geübte Karten.
  function buildSession(ids, states, opts) {
    var size = opts.size;
    var now = opts.now;
    var onlyMistakes = !!opts.onlyMistakes;
    var info = ids.map(function (id) { return { id: id, st: states[id] || newState() }; });
    var seen = info.filter(function (x) { return x.st.seen; });
    if (onlyMistakes) {
      seen = seen.filter(function (x) { return x.st.wrong > 0 && x.st.box < MAX_BOX; });
    }
    // Ein gezieltes Fehlerwörter-Training ignoriert die Fälligkeit – wer seine
    // Fehler üben will, soll nicht auf das Fälligkeitsdatum warten müssen.
    var due = seen.filter(function (x) { return onlyMistakes || isDue(x.st, now); });
    due.sort(function (a, b) { return (a.st.box - b.st.box) || (b.st.wrong - a.st.wrong); });
    var chosen = due.slice(0, size).map(function (x) { return x.id; });
    if (!onlyMistakes && chosen.length < size) {
      for (var i = 0; i < info.length && chosen.length < size; i++) {
        if (!info[i].st.seen) chosen.push(info[i].id);
      }
    }
    return chosen;
  }

  // Warteschlange innerhalb einer Runde: jede Karte muss richtig beantwortet
  // werden; nach einem Fehler braucht die Karte zwei richtige Antworten in
  // Folge, bevor sie die Runde verlässt.
  var REINSERT_AFTER_WRONG = 3;
  var REINSERT_AFTER_RIGHT = 6;

  function makeQueue(ids) {
    return ids.map(function (id) { return { id: id, needed: 1, attempted: false }; });
  }

  function processAnswer(queue, correct) {
    var entry = queue[0];
    var rest = queue.slice(1);
    var e = { id: entry.id, needed: entry.needed, attempted: entry.attempted };
    var firstAttempt = !e.attempted;
    e.attempted = true;
    var q = rest;
    var finishedCard = false;
    if (correct) {
      e.needed -= 1;
      if (e.needed > 0) q = insertAt(rest, REINSERT_AFTER_RIGHT, e);
      else finishedCard = true;
    } else {
      e.needed = 2;
      q = insertAt(rest, REINSERT_AFTER_WRONG, e);
    }
    return { queue: q, firstAttempt: firstAttempt, finishedCard: finishedCard };
  }

  function insertAt(arr, pos, item) {
    var a = arr.slice();
    a.splice(Math.min(pos, a.length), 0, item);
    return a;
  }

  var Leitner = {
    INTERVALS_DAYS: INTERVALS_DAYS,
    DAY_MS: DAY_MS,
    MAX_BOX: MAX_BOX,
    newState: newState,
    isDue: isDue,
    applyAnswer: applyAnswer,
    buildSession: buildSession,
    makeQueue: makeQueue,
    processAnswer: processAnswer,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Leitner;
  if (typeof window !== 'undefined') window.Leitner = Leitner;
})();
