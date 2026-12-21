# A234TG Fjärrvärme och fjärrkyla, kurswebbplats (HT 2027)

Byggd från mallbiblioteket i `../Mallar`. Statisk webbplats utan byggprocess: öppna `index.html` via en webbserver (till exempel GitHub Pages eller `python -m http.server`).

- `index.html` startsida, `kurskarta.html`, `begrepp.html` (51 begrepp)
- `block-a` till `block-e`: blocksidor (`index.html`) och moduler `modul-N-.../01_modulstart.html` och framåt
- `files/block-x/`: föreläsnings-PDF:er, talmanus-PDF:er, interaktiva övningar (`M*_*.html`), AI-handledare för Copilot, formelsamling och varaktighetsdata (CSV)
- `img/`: diagram och foton. Se Lärarmaterial för bildkällor att kontrollera.
- `config.json` redigeras med `settings.html` (Canvas- och HB Play-länkar). Kör `node verktyg/bygg-data.js` efter ändringar i config eller quizfiler.

Föreläsningsvideor kopplas till `modul-1`, `modul-4`, `modul-7`, `modul-10` och `modul-13`.
