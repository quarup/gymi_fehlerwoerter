# Gymi Fehlerwörter – Trainer

Ein Rechtschreibtrainer für die häufigsten deutschen Fehlerwörter
(Gymi-Vorbereitung, **Schweizer Schreibweise**: ss statt ß) – als einfache
Web-App ohne Anmeldung und ohne Server.

**➜ Üben: https://quarup.github.io/gymi_fehlerwoerter/**

## Was die App macht

- **Wörter-Diktat** – Die App liest ein Wort mit einem Beispielsatz vor
  (Text-to-Speech, deutsche Stimme); im Satz ist das Wort durch eine Lücke
  ersetzt. Das Kind tippt das Wort und bekommt sofort Rückmeldung – bei einem
  Fehler wird die falsche Stelle markiert, das Wort muss aus dem Kopf
  nachgeschrieben werden («Karte umdrehen, nicht abschreiben») und kommt in
  derselben Runde **so lange zurück, bis es zweimal in Folge richtig** war.
- **Stolperpaare** – das/dass, seid/seit, wider/wieder, als/wie usw.:
  Lückensätze mit zwei Auswahlknöpfen, bei Fehlern wird die Merkhilfe gezeigt.
- **Lernkartei nach Leitner** – 5 Fächer. Richtig beantwortet wandert ein Wort
  ein Fach nach hinten (und wird seltener gefragt: sofort / 1 / 3 / 7 / 21
  Tage), bei einem Fehler zurück in Fach 1. Fehlerwörter werden also
  automatisch am häufigsten geübt. Ziel: alle Wörter in Fach 5.
- **Statistik** – Fortschritt, Fächerübersicht und die persönlich
  schwierigsten Wörter, die sich direkt gezielt üben lassen
  («nur meine Fehlerwörter»).
- **Profile** – mehrere Kinder am selben Gerät: Die Profilleiste im Kopf der
  Seite ist immer sichtbar, ein Klick auf einen Namen wechselt sofort, «+»
  legt ein neues Profil an (ohne Passwörter). Umbenennen und Löschen in der
  Statistik unter «Profil &amp; Daten».

Der Fortschritt wird im Browser gespeichert (localStorage) und kann in der
Statistik als Datei gesichert / auf ein anderes Gerät übertragen werden.

## Inhalt

- **222 Wortkarten** – die rund 300 häufigsten Fehlerwörter des GVZH-PDFs
  «Die häufigsten Fehlerwörter» (201 Einträge, Schrägstrich-Varianten wie
  *Aktivität / aktiv* als eigene Karten), jede mit einem kindgerechten
  Diktatsatz.
- **13 Stolperpaare** mit über 90 Lückensätzen und Merkhilfen.

## Lokal benutzen / entwickeln

Einfach `index.html` im Browser öffnen – es braucht keinen Build und keinen
Server. (Fürs Vorlesen braucht der Browser eine deutsche
Text-to-Speech-Stimme; sonst wird das Wort kurz angezeigt statt vorgelesen.)

Tests und Daten-Validierung (Node.js):

```sh
node test/leitner.test.js     # Logik der Lernkartei
node tools/validate_data.js   # Datendateien gegen die Original-Wortliste
```

## Struktur

```
index.html          App-Gerüst
css/style.css       Layout (hell/dunkel)
js/data_words.js    222 Wörter mit Diktatsätzen
js/data_pairs.js    13 Stolperpaare mit Übungssätzen
js/leitner.js       Lernkartei-Logik (pur, auch von den Tests benutzt)
js/app.js           UI: Diktat, Stolperpaare, Statistik
test/               Unit-Tests
tools/              Daten-Validierung
```

## Quellen

Wortliste: «Die häufigsten Fehlerwörter» der Gymivorbereitung Zürich (GVZH),
basierend auf «Die 200 häufigsten Fehlerwörter» von Caroline von St. Ange,
für die Schweiz in ss-Schreibweise angepasst. Häufigkeits-Grundlage:
Dr. Gero Tacke (Studien von Menzel 1985 und Nickel 1978). Lernmethode:
Lernkartei nach Leitner. Die Beispielsätze wurden für diese App neu erstellt.
