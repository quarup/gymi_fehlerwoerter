/* Gymi Fehlerwörter Trainer – App-Logik */
(function () {
  'use strict';

  var STORAGE_KEY = 'gymi_fehlerwoerter_v1';

  var WORDS_BY_KEY = {};
  WORDS.forEach(function (x) { WORDS_BY_KEY[x.w] = x; });
  var PAIRS_BY_ID = {};
  PAIRS.forEach(function (p) { PAIRS_BY_ID[p.id] = p; });

  // ---------- Speicher ----------

  function loadStore() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var st = JSON.parse(raw);
        if (st && typeof st === 'object') {
          return { words: st.words || {}, pairs: st.pairs || {} };
        }
      }
    } catch (e) { /* defekte Daten → neu anfangen */ }
    return { words: {}, pairs: {} };
  }

  var store = loadStore();

  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(store)); } catch (e) { /* z. B. privater Modus */ }
  }

  function wordState(w) { return store.words[w] || Leitner.newState(); }
  function pairState(id) { return store.pairs[id] || Leitner.newState(); }

  // ---------- Helfer ----------

  var view = document.getElementById('view');
  var session = null;
  var autoTimer = null;

  function clearAutoTimer() {
    if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; }
  }

  function esc(s) {
    return String(s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function normalize(s) { return s.replace(/\s+/g, ' ').trim(); }

  var LETTER = /[A-Za-zÄÖÜäöüßéèàâê]/;

  // Findet das Zielwort als eigenständiges Wort (nicht als Teil eines längeren Wortes).
  function findWordIndex(sentence, word) {
    var from = 0;
    for (;;) {
      var i = sentence.indexOf(word, from);
      if (i < 0) return -1;
      var before = i > 0 ? sentence[i - 1] : ' ';
      var after = i + word.length < sentence.length ? sentence[i + word.length] : ' ';
      if (!LETTER.test(before) && !LETTER.test(after)) return i;
      from = i + 1;
    }
  }

  function clozeHtml(sentence, word) {
    var i = findWordIndex(sentence, word);
    if (i < 0) return esc(sentence);
    return esc(sentence.slice(0, i)) +
      '<span class="gap" role="img" aria-label="Lücke"></span>' +
      esc(sentence.slice(i + word.length));
  }

  function filledHtml(sentence, word, cls) {
    var i = findWordIndex(sentence, word);
    if (i < 0) return esc(sentence);
    return esc(sentence.slice(0, i)) +
      '<strong class="' + cls + '">' + esc(word) + '</strong>' +
      esc(sentence.slice(i + word.length));
  }

  // Markiert im richtigen Wort den Teil, der sich von der Antwort unterscheidet.
  function diffHtml(expected, typed) {
    var p = 0;
    while (p < expected.length && p < typed.length && expected[p] === typed[p]) p++;
    var s = 0;
    while (s < expected.length - p && s < typed.length - p &&
           expected[expected.length - 1 - s] === typed[typed.length - 1 - s]) s++;
    var head = esc(expected.slice(0, p));
    var mid = esc(expected.slice(p, expected.length - s));
    var tail = esc(expected.slice(expected.length - s));
    return head + (mid ? '<mark>' + mid + '</mark>' : '') + tail;
  }

  // ---------- Vorlesen (Text-to-Speech) ----------

  var tts = {
    voice: null,
    init: function () {
      if (!('speechSynthesis' in window)) return;
      var self = this;
      var pick = function () {
        var vs = window.speechSynthesis.getVoices();
        if (!vs.length) return;
        self.voice =
          vs.filter(function (v) { return v.lang === 'de-CH'; })[0] ||
          vs.filter(function (v) { return (v.lang || '').indexOf('de') === 0; })[0] ||
          null;
      };
      pick();
      window.speechSynthesis.onvoiceschanged = pick;
    },
    available: function () { return 'speechSynthesis' in window; },
    speak: function (text, rate) {
      if (!this.available()) return;
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      if (this.voice) u.voice = this.voice;
      u.lang = (this.voice && this.voice.lang) || 'de-DE';
      u.rate = rate || 0.85;
      window.speechSynthesis.speak(u);
    },
    stop: function () {
      if (this.available()) window.speechSynthesis.cancel();
    },
  };
  tts.init();

  function speakCard(item) {
    tts.speak(item.w + '. ' + item.s + ' ' + item.w + '.');
  }

  // ---------- Startseite ----------

  function wordCounts() {
    var now = Date.now();
    var c = { mastered: 0, learning: 0, fresh: 0, due: 0, wrongTotal: 0 };
    WORDS.forEach(function (x) {
      var st = store.words[x.w];
      if (!st || !st.seen) { c.fresh++; return; }
      c.wrongTotal += st.wrong;
      if (st.box >= Leitner.MAX_BOX) c.mastered++; else c.learning++;
      if (Leitner.isDue(st, now)) c.due++;
    });
    return c;
  }

  function pairCounts() {
    var now = Date.now();
    var c = { mastered: 0, fresh: 0, due: 0 };
    PAIRS.forEach(function (p) {
      var st = store.pairs[p.id];
      if (!st || !st.seen) { c.fresh++; return; }
      if (st.box >= Leitner.MAX_BOX) c.mastered++;
      if (Leitner.isDue(st, now)) c.due++;
    });
    return c;
  }

  function setNav(name) {
    var btns = document.querySelectorAll('.nav-btn');
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('active', btns[i].getAttribute('data-nav') === name);
    }
  }

  function showHome(message) {
    clearAutoTimer();
    tts.stop();
    session = null;
    setNav('home');
    var c = wordCounts();
    var pc = pairCounts();
    var mistakes = WORDS.filter(function (x) {
      var st = store.words[x.w];
      return st && st.wrong > 0 && st.box < Leitner.MAX_BOX;
    }).length;
    view.innerHTML =
      (message ? '<div class="banner">' + esc(message) + '</div>' : '') +
      '<section class="card">' +
      '<h2>📖 Wörter-Diktat</h2>' +
      '<p>Du hörst ein Wort mit einem Satz und tippst das Wort. Nach einem Fehler kommt das Wort so lange zurück, bis du es sicher kannst.</p>' +
      '<p class="meta">' + c.due + ' fällig · ' + c.fresh + ' neu · ' + c.mastered + ' von ' + WORDS.length + ' gemeistert</p>' +
      '<div class="controls">' +
      '<label>Karten: <select id="word-size">' +
      '<option value="10">10</option><option value="15" selected>15</option>' +
      '<option value="20">20</option><option value="30">30</option>' +
      '</select></label>' +
      '<label class="check"><input type="checkbox" id="only-mistakes"' + (mistakes ? '' : ' disabled') + '> nur meine Fehlerwörter (' + mistakes + ')</label>' +
      '</div>' +
      '<button type="button" class="primary" id="start-words">Diktat starten</button>' +
      (tts.available() ? '' : '<p class="meta">⚠️ Vorlesen ist in diesem Browser nicht verfügbar – das Wort wird stattdessen kurz angezeigt.</p>') +
      '</section>' +
      '<section class="card">' +
      '<h2>⚖️ Stolperpaare</h2>' +
      '<p>das oder dass? seid oder seit? Wähle die richtige Form im Satz.</p>' +
      '<p class="meta">' + pc.due + ' fällig · ' + pc.fresh + ' neu · ' + pc.mastered + ' von ' + PAIRS.length + ' gemeistert</p>' +
      '<div class="controls">' +
      '<label>Paare: <select id="pair-size">' +
      '<option value="4">4</option><option value="7" selected>7</option><option value="13">alle 13</option>' +
      '</select></label>' +
      '</div>' +
      '<button type="button" class="primary" id="start-pairs">Übung starten</button>' +
      '</section>';
    document.getElementById('start-words').addEventListener('click', function () {
      var size = parseInt(document.getElementById('word-size').value, 10);
      var only = document.getElementById('only-mistakes').checked;
      startWordSession(size, only);
    });
    document.getElementById('start-pairs').addEventListener('click', function () {
      var size = parseInt(document.getElementById('pair-size').value, 10);
      startPairSession(size);
    });
  }

  // ---------- Wörter-Diktat ----------

  function startWordSession(size, onlyMistakes) {
    var ids = Leitner.buildSession(
      WORDS.map(function (x) { return x.w; }),
      store.words,
      { size: size, now: Date.now(), onlyMistakes: onlyMistakes }
    );
    if (!ids.length) {
      showHome(onlyMistakes
        ? 'Super – im Moment gibt es keine Fehlerwörter zum Üben!'
        : 'Im Moment ist nichts fällig. Komm später wieder!');
      return;
    }
    session = {
      kind: 'words',
      params: { size: size, onlyMistakes: onlyMistakes },
      queue: Leitner.makeQueue(shuffle(ids)),
      total: ids.length,
      done: 0,
      firstTry: 0,
      missed: [],
    };
    renderWordCard();
  }

  function sessionTopHtml() {
    var pct = Math.round((session.done / (session.done + session.queue.length)) * 100);
    return '<div class="session-top">' +
      '<button type="button" class="link" id="quit">✕</button>' +
      '<div class="bar"><div class="bar-fill" style="width:' + pct + '%"></div></div>' +
      '<span class="meta">' + session.done + ' fertig · ' + session.queue.length + ' übrig</span>' +
      '</div>';
  }

  function wireQuit() {
    document.getElementById('quit').addEventListener('click', function () { showHome(); });
  }

  function renderWordCard() {
    clearAutoTimer();
    if (!session.queue.length) { renderSessionEnd(); return; }
    var entry = session.queue[0];
    var item = WORDS_BY_KEY[entry.id];
    view.innerHTML =
      sessionTopHtml() +
      '<section class="card quiz">' +
      (entry.attempted ? '<p class="again">🔁 Dieses Wort nochmals!</p>' : '') +
      '<p class="cloze" lang="de">' + clozeHtml(item.s, item.w) + '</p>' +
      '<div class="audio-row">' +
      (tts.available()
        ? '<button type="button" class="ghost" id="speak">🔊 Nochmals vorlesen</button>'
        : '<button type="button" class="ghost" id="flash">👀 Wort kurz zeigen</button>') +
      '</div>' +
      '<div id="flash-word" class="flash-word" hidden></div>' +
      '<form id="answer-form" autocomplete="off">' +
      '<input id="answer" lang="de" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="Wort hier tippen …" aria-label="Deine Antwort">' +
      '<button type="submit" class="primary">Prüfen</button>' +
      '</form>' +
      '<div id="feedback"></div>' +
      '</section>';
    wireQuit();
    if (tts.available()) {
      document.getElementById('speak').addEventListener('click', function () { speakCard(item); });
      speakCard(item);
    } else {
      document.getElementById('flash').addEventListener('click', function () { flashWord(item.w); });
      flashWord(item.w);
    }
    var form = document.getElementById('answer-form');
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      onWordAnswer(item);
    });
    document.getElementById('answer').focus();
  }

  function flashWord(word) {
    var el = document.getElementById('flash-word');
    if (!el) return;
    el.textContent = word;
    el.hidden = false;
    setTimeout(function () {
      var e2 = document.getElementById('flash-word');
      if (e2) e2.hidden = true;
    }, Math.max(1400, word.length * 170));
  }

  function onWordAnswer(item) {
    var input = document.getElementById('answer');
    var typed = normalize(input.value);
    if (!typed) { input.focus(); return; }
    var correct = typed === item.w;
    var prevBox = wordState(item.w).box;
    var wasSeen = wordState(item.w).seen;
    var res = Leitner.processAnswer(session.queue, correct);
    session.queue = res.queue;
    if (res.firstAttempt) {
      store.words[item.w] = Leitner.applyAnswer(wordState(item.w), correct, Date.now());
      if (correct) session.firstTry++;
      else if (session.missed.indexOf(item.w) < 0) session.missed.push(item.w);
      save();
    } else if (!correct) {
      var st = Object.assign({}, wordState(item.w));
      st.wrong += 1;
      store.words[item.w] = st;
      save();
    }
    if (res.finishedCard) session.done++;
    input.disabled = true;
    document.querySelector('#answer-form button').disabled = true;
    if (correct) {
      showWordCorrect(item, res.firstAttempt, wasSeen, prevBox);
    } else {
      showWordWrong(item, typed, res.firstAttempt, prevBox);
    }
  }

  function showWordCorrect(item, firstAttempt, wasSeen, prevBox) {
    var fb = document.getElementById('feedback');
    var boxInfo = '';
    if (firstAttempt) {
      var nowBox = wordState(item.w).box;
      boxInfo = '<span class="box-move">📦 ' +
        (wasSeen ? 'Fach ' + prevBox + ' → Fach ' + nowBox : 'Neu → Fach ' + nowBox) +
        '</span>';
    }
    fb.className = 'feedback ok';
    fb.innerHTML =
      '<p class="head">✅ Richtig!</p>' +
      '<p class="cloze" lang="de">' + filledHtml(item.s, item.w, 'filled-ok') + '</p>' +
      boxInfo + '<br>' +
      '<button type="button" class="primary" id="next">Weiter</button>';
    document.getElementById('next').addEventListener('click', nextCard);
    autoTimer = setTimeout(nextCard, 1600);
  }

  function nextCard() {
    clearAutoTimer();
    if (!session) return;
    if (session.kind === 'words') renderWordCard();
    else renderPairCard();
  }

  function showWordWrong(item, typed, firstAttempt, prevBox) {
    tts.stop();
    var fb = document.getElementById('feedback');
    fb.className = 'feedback no';
    fb.innerHTML =
      '<p class="head">❌ Noch nicht richtig.</p>' +
      '<p>Deine Antwort: <span class="typed" lang="de">' + esc(typed) + '</span></p>' +
      '<span class="solution" lang="de">' + diffHtml(item.w, typed) + '</span>' +
      (firstAttempt && prevBox > 1 ? '<span class="box-move">📦 Zurück in Fach 1</span><br>' : '') +
      '<p class="meta">Präg dir das Wort gut ein!</p>' +
      '<button type="button" class="primary" id="memorized">Gemerkt – jetzt aus dem Kopf schreiben</button>';
    document.getElementById('memorized').addEventListener('click', function () {
      showRetype(item);
    });
  }

  // Nachschreiben aus dem Kopf: Lösung wird versteckt (Karte «umgedreht»),
  // erst ein korrekt geschriebenes Wort führt weiter.
  function showRetype(item) {
    var fb = document.getElementById('feedback');
    fb.className = 'feedback no';
    fb.innerHTML =
      '<p class="head">✍️ Schreibe das Wort aus dem Kopf:</p>' +
      '<form class="retype-form">' +
      '<input class="retype-input" lang="de" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" aria-label="Wort nachschreiben">' +
      '<button type="submit" class="primary">Prüfen</button>' +
      '</form>';
    var form = fb.querySelector('form');
    var input = fb.querySelector('input');
    input.focus();
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var typed = normalize(input.value);
      if (!typed) { input.focus(); return; }
      if (typed === item.w) {
        fb.className = 'feedback ok';
        fb.innerHTML = '<p class="head">💪 Genau! Das Wort kommt gleich nochmals.</p>';
        autoTimer = setTimeout(nextCard, 1100);
      } else {
        fb.className = 'feedback no';
        fb.innerHTML =
          '<p class="head">Fast! Schau nochmals genau hin:</p>' +
          '<span class="solution" lang="de">' + diffHtml(item.w, typed) + '</span>' +
          '<button type="button" class="primary" id="memorized">Gemerkt – nochmals versuchen</button>';
        document.getElementById('memorized').addEventListener('click', function () {
          showRetype(item);
        });
      }
    });
  }

  // ---------- Stolperpaare ----------

  function startPairSession(size) {
    var ids = Leitner.buildSession(
      PAIRS.map(function (p) { return p.id; }),
      store.pairs,
      { size: size, now: Date.now(), onlyMistakes: false }
    );
    if (!ids.length) {
      showHome('Im Moment ist kein Stolperpaar fällig. Komm später wieder!');
      return;
    }
    session = {
      kind: 'pairs',
      params: { size: size },
      queue: Leitner.makeQueue(shuffle(ids)),
      total: ids.length,
      done: 0,
      firstTry: 0,
      missed: [],
      used: {},
      current: null,
    };
    renderPairCard();
  }

  function pickItem(pair) {
    var used = session.used[pair.id] || (session.used[pair.id] = []);
    var candidates = [];
    for (var i = 0; i < pair.items.length; i++) {
      if (used.indexOf(i) < 0) candidates.push(i);
    }
    if (!candidates.length) {
      used.length = 0;
      for (var k = 0; k < pair.items.length; k++) candidates.push(k);
    }
    var idx = candidates[Math.floor(Math.random() * candidates.length)];
    used.push(idx);
    return pair.items[idx];
  }

  function pairClozeHtml(text) {
    var i = text.indexOf('___');
    if (i < 0) return esc(text);
    return esc(text.slice(0, i)) +
      '<span class="gap" role="img" aria-label="Lücke"></span>' +
      esc(text.slice(i + 3));
  }

  function pairFilledHtml(text, answer) {
    var i = text.indexOf('___');
    if (i < 0) return esc(text);
    return esc(text.slice(0, i)) +
      '<strong class="filled-answer">' + esc(answer) + '</strong>' +
      esc(text.slice(i + 3));
  }

  function renderPairCard() {
    clearAutoTimer();
    if (!session.queue.length) { renderSessionEnd(); return; }
    var entry = session.queue[0];
    var pair = PAIRS_BY_ID[entry.id];
    var item = pickItem(pair);
    session.current = item;
    var options = shuffle(item.options);
    view.innerHTML =
      sessionTopHtml() +
      '<section class="card quiz">' +
      (entry.attempted ? '<p class="again">🔁 Dieses Paar nochmals!</p>' : '') +
      '<p class="pair-title">' + esc(pair.title) + '</p>' +
      '<p class="cloze" lang="de">' + pairClozeHtml(item.text) + '</p>' +
      '<div class="option-row">' +
      options.map(function (o, i) {
        return '<button type="button" class="option-btn" data-opt="' + i + '" lang="de">' + esc(o) + '</button>';
      }).join('') +
      '</div>' +
      '<div id="feedback"></div>' +
      '</section>';
    wireQuit();
    var btns = view.querySelectorAll('.option-btn');
    for (var i = 0; i < btns.length; i++) {
      (function (btn, idx) {
        btn.addEventListener('click', function () {
          onPairAnswer(pair, item, options[idx]);
        });
      })(btns[i], i);
    }
  }

  function onPairAnswer(pair, item, chosen) {
    var correct = chosen === item.answer;
    var res = Leitner.processAnswer(session.queue, correct);
    session.queue = res.queue;
    if (res.firstAttempt) {
      store.pairs[pair.id] = Leitner.applyAnswer(pairState(pair.id), correct, Date.now());
      if (correct) session.firstTry++;
      else if (session.missed.indexOf(pair.title) < 0) session.missed.push(pair.title);
      save();
    } else if (!correct) {
      var st = Object.assign({}, pairState(pair.id));
      st.wrong += 1;
      store.pairs[pair.id] = st;
      save();
    }
    if (res.finishedCard) session.done++;
    var btns = view.querySelectorAll('.option-btn');
    for (var i = 0; i < btns.length; i++) btns[i].disabled = true;
    var fb = document.getElementById('feedback');
    if (correct) {
      fb.className = 'feedback ok';
      fb.innerHTML =
        '<p class="head">✅ Richtig!</p>' +
        '<p class="cloze" lang="de">' + pairFilledHtml(item.text, item.answer) + '</p>' +
        '<button type="button" class="primary" id="next">Weiter</button>';
      document.getElementById('next').addEventListener('click', nextCard);
      autoTimer = setTimeout(nextCard, 1600);
    } else {
      fb.className = 'feedback no';
      fb.innerHTML =
        '<p class="head">❌ Nicht ganz – richtig ist:</p>' +
        '<p class="cloze" lang="de">' + pairFilledHtml(item.text, item.answer) + '</p>' +
        '<div class="rule-box">💡 ' + esc(pair.rule) + '</div>' +
        '<p class="meta">Das Paar kommt gleich nochmals.</p>' +
        '<button type="button" class="primary" id="next">Weiter</button>';
      document.getElementById('next').addEventListener('click', nextCard);
    }
  }

  // ---------- Rundenende ----------

  function renderSessionEnd() {
    clearAutoTimer();
    tts.stop();
    var perfect = session.missed.length === 0;
    var label = session.kind === 'words' ? 'Wörter' : 'Fragen';
    var html =
      '<section class="card quiz">' +
      '<p class="end-hero">' + (perfect ? '🎉' : '💪') + '</p>' +
      '<h2>' + (perfect ? 'Perfekte Runde!' : 'Runde geschafft!') + '</h2>' +
      '<p>' + session.firstTry + ' von ' + session.total + ' ' + label + ' beim ersten Versuch richtig.</p>';
    if (!perfect) {
      html += '<p class="meta">Diese musst du noch üben – sie sind zurück in Fach 1:</p>' +
        '<div class="chips">' +
        session.missed.map(function (w) { return '<span class="chip" lang="de">' + esc(w) + '</span>'; }).join('') +
        '</div>';
    }
    html += '<div class="end-actions">' +
      '<button type="button" class="primary" id="again">Nochmals üben</button>' +
      '<button type="button" class="ghost" id="home">Fertig für jetzt</button>' +
      '</div></section>';
    view.innerHTML = html;
    var params = session.params;
    var kind = session.kind;
    document.getElementById('again').addEventListener('click', function () {
      if (kind === 'words') startWordSession(params.size, params.onlyMistakes);
      else startPairSession(params.size);
    });
    document.getElementById('home').addEventListener('click', function () { showHome(); });
  }

  // ---------- Statistik ----------

  function showStats() {
    clearAutoTimer();
    tts.stop();
    session = null;
    setNav('stats');
    var c = wordCounts();
    var boxes = [0, 0, 0, 0, 0];
    WORDS.forEach(function (x) {
      var st = store.words[x.w];
      if (st && st.seen) boxes[st.box - 1]++;
    });
    var hardest = WORDS
      .map(function (x) { return { w: x.w, st: store.words[x.w] }; })
      .filter(function (x) { return x.st && x.st.wrong > 0; })
      .sort(function (a, b) { return (b.st.wrong - a.st.wrong) || (a.st.box - b.st.box); })
      .slice(0, 12);
    var pct = Math.round((c.mastered / WORDS.length) * 100);
    view.innerHTML =
      '<section class="card">' +
      '<h2>Dein Fortschritt</h2>' +
      '<div class="tiles">' +
      '<div class="tile"><div class="tile-num">' + c.mastered + '</div><div class="tile-label">gemeistert</div></div>' +
      '<div class="tile"><div class="tile-num">' + c.learning + '</div><div class="tile-label">in Übung</div></div>' +
      '<div class="tile"><div class="tile-num">' + c.fresh + '</div><div class="tile-label">noch neu</div></div>' +
      '<div class="tile"><div class="tile-num">' + c.wrongTotal + '</div><div class="tile-label">Fehler total</div></div>' +
      '</div>' +
      '<div class="meter" role="img" aria-label="' + pct + ' Prozent gemeistert">' +
      '<div class="meter-fill" style="width:' + pct + '%"></div></div>' +
      '<p class="meta">' + c.mastered + ' von ' + WORDS.length + ' Wörtern in Fach 5 (' + pct + ' %)</p>' +
      '</section>' +
      '<section class="card">' +
      '<h2>Lernkartei-Fächer</h2>' +
      '<div class="boxes">' +
      boxes.map(function (n, i) {
        return '<div class="box box-' + (i + 1) + '"><div class="box-num">' + n + '</div>' +
          '<div class="box-label">Fach ' + (i + 1) + '</div></div>';
      }).join('') +
      '<div class="box box-new"><div class="box-num">' + c.fresh + '</div><div class="box-label">neu</div></div>' +
      '</div>' +
      '<p class="meta">Richtig beantwortet → ein Fach nach hinten. Fehler → zurück in Fach 1. Ziel: alle Wörter in Fach 5.</p>' +
      '</section>' +
      '<section class="card">' +
      '<h2>Deine schwierigsten Wörter</h2>' +
      (hardest.length
        ? '<table class="hardest"><thead><tr><th>Wort</th><th>Fehler</th><th>Fach</th></tr></thead><tbody>' +
          hardest.map(function (x) {
            return '<tr><td lang="de">' + esc(x.w) + '</td><td>' + x.st.wrong + '</td><td>' + x.st.box + '</td></tr>';
          }).join('') +
          '</tbody></table>' +
          '<button type="button" class="primary" id="train-hardest">Diese Wörter jetzt üben</button>'
        : '<p class="meta">Noch keine Fehler aufgezeichnet – übe zuerst ein paar Runden Diktat.</p>') +
      '</section>' +
      '<section class="card">' +
      '<h2>Stolperpaare</h2>' +
      '<ul class="pair-list">' +
      PAIRS.map(function (p) {
        var st = store.pairs[p.id];
        var badge = st && st.seen ? 'Fach ' + st.box : 'neu';
        return '<li><span lang="de">' + esc(p.title) + '</span><span class="badge">' + badge + '</span></li>';
      }).join('') +
      '</ul>' +
      '</section>' +
      '<section class="card">' +
      '<h2>Daten</h2>' +
      '<div class="controls">' +
      '<button type="button" class="ghost" id="export">Fortschritt als Datei sichern</button>' +
      '<label class="ghost file-label">Fortschritt laden<input type="file" id="import" accept=".json,application/json" hidden></label>' +
      '<button type="button" class="danger" id="reset">Alles zurücksetzen</button>' +
      '</div>' +
      '<p class="meta">Der Fortschritt wird nur in diesem Browser gespeichert.</p>' +
      '</section>';
    var trainBtn = document.getElementById('train-hardest');
    if (trainBtn) {
      trainBtn.addEventListener('click', function () {
        setNav('home');
        startWordSession(15, true);
      });
    }
    document.getElementById('export').addEventListener('click', function () {
      var blob = new Blob([JSON.stringify(store, null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'fehlerwoerter-fortschritt.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(a.href);
    });
    document.getElementById('import').addEventListener('change', function (ev) {
      var file = ev.target.files && ev.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var data = JSON.parse(reader.result);
          if (!data || typeof data !== 'object' || (!data.words && !data.pairs)) {
            throw new Error('ungültig');
          }
          store = { words: data.words || {}, pairs: data.pairs || {} };
          save();
          showStats();
        } catch (e) {
          alert('Diese Datei konnte nicht gelesen werden.');
        }
      };
      reader.readAsText(file);
    });
    document.getElementById('reset').addEventListener('click', function () {
      if (confirm('Wirklich den ganzen Fortschritt löschen?')) {
        store = { words: {}, pairs: {} };
        save();
        showStats();
      }
    });
  }

  // ---------- Navigation ----------

  var navBtns = document.querySelectorAll('.nav-btn');
  for (var i = 0; i < navBtns.length; i++) {
    navBtns[i].addEventListener('click', function (ev) {
      var name = ev.currentTarget.getAttribute('data-nav');
      if (session && session.queue.length &&
          !confirm('Übung abbrechen? Dein Fortschritt bleibt gespeichert.')) {
        return;
      }
      if (name === 'stats') showStats();
      else showHome();
    });
  }

  showHome();
})();
