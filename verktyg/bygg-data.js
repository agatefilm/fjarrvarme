/* Bygger reservfilerna i data/ (används när sajten öppnas direkt från disk, file://, där fetch inte fungerar).
   Kör från sajtens rotmapp:  node verktyg/bygg-data.js
   Läser:  config.json, data/modules.json, data/quiz-<nr>.json
   Skriver: data/config.js (window.KURS_CONFIG), data/modules.js (window.KURS_MODULES), data/quiz-all.js (window.KURS_QUIZ) */
"use strict";
var fs = require("fs");
var path = require("path");
var root = path.resolve(__dirname, "..");
function read(p) { return JSON.parse(fs.readFileSync(path.join(root, p), "utf8")); }
function write(p, txt) { fs.writeFileSync(path.join(root, p), txt, "utf8"); console.log("skrev " + p); }

var config = read("config.json");
var modules = read("data/modules.json");
write("data/config.js", "window.KURS_CONFIG=" + JSON.stringify(config) + ";\n");
write("data/modules.js", "window.KURS_MODULES=" + JSON.stringify(modules) + ";\n");

var parts = [], saknas = [];
modules.moduler.forEach(function (m) {
  if (m.fragor === 0) return;
  var f = "data/quiz-" + m.num + ".json";
  if (!fs.existsSync(path.join(root, f))) { saknas.push(f); return; }
  var q = read(f);
  if (m.fragor && q.fragor && q.fragor.length !== m.fragor) console.warn("OBS: " + f + " har " + q.fragor.length + " frågor men modules.json säger " + m.fragor);
  parts.push(m.num + ":" + JSON.stringify(q));
});
write("data/quiz-all.js", "window.KURS_QUIZ={\n" + parts.join(",\n") + "\n};\n");
if (saknas.length) console.warn("Saknade quizfiler: " + saknas.join(", "));
