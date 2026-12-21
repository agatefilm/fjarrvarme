/* Tester för js/progress-code.js - körs med: node tests/progress-code.test.js */
"use strict";
var assert = require("assert");
var PC = require("../js/progress-code.js");

function states(map) {
  var s = [];
  for (var i = 0; i < 21; i++) s.push(0);
  Object.keys(map).forEach(function (k) { s[Number(k) - 1] = map[k]; });
  return s;
}
var alla2 = [];
for (var i = 0; i < 21; i++) alla2.push(2);

/* De fyra exempel-koderna från kravet */
assert.strictEqual(PC.encode(states({})), "AAAAAA", "alla 0");
assert.strictEqual(PC.encode(states({ 1: 1 })), "AAAAAB", "quiz 1 = 1");
assert.strictEqual(PC.encode(states({ 7: 1, 8: 1 })), "AAAAtk", "quiz 7 och 8 = 1");
assert.strictEqual(PC.encode(alla2), "JvfFKy", "alla = 2");

assert.deepStrictEqual(PC.decode("AAAAAA"), states({}), "decode alla 0");
assert.deepStrictEqual(PC.decode("AAAAAB"), states({ 1: 1 }), "decode quiz 1");
assert.deepStrictEqual(PC.decode("AAAAtk"), states({ 7: 1, 8: 1 }), "decode quiz 7+8");
assert.deepStrictEqual(PC.decode("JvfFKy"), alla2, "decode alla 2");

/* Roundtrip för blandade tillstånd */
var mix = states({ 2: 2, 5: 1, 13: 2, 21: 1 });
assert.deepStrictEqual(PC.decode(PC.encode(mix)), mix, "roundtrip mix");
assert.strictEqual(PC.encode(PC.decode("JvfFKy")), "JvfFKy", "roundtrip kod");

/* Mellanslag/radbrytningar ignoreras */
assert.deepStrictEqual(PC.decode(" AAAAAB\n"), states({ 1: 1 }), "whitespace ignoreras");
assert.deepStrictEqual(PC.decode("AA AAAB"), states({ 1: 1 }), "inre mellanslag ignoreras");

/* Ogiltiga koder avvisas */
assert.strictEqual(PC.decode("AAAAA"), null, "5 tecken avvisas");
assert.strictEqual(PC.decode("AAAAAAA"), null, "7 tecken avvisas");
assert.strictEqual(PC.decode(""), null, "tom sträng avvisas");
assert.strictEqual(PC.decode("AAAAA!"), null, "ogiltigt tecken avvisas");
assert.strictEqual(PC.decode("AAAAA/"), null, "slash är ogiltigt tecken");
assert.notDeepStrictEqual(PC.decode("AAAAAb"), PC.decode("AAAAAB"), "skiftläge är signifikant (små bokstäver ger annan kod)");
assert.strictEqual(PC.decode("______"), null, "N = 64^6-1 >= 3^21 avvisas");
assert.strictEqual(PC.decode(null), null, "null avvisas");
assert.strictEqual(PC.decode(123), null, "icke-sträng avvisas");

/* Andra antal moduler (kursmall) */
assert.strictEqual(PC.lengthFor(21), 6, "21 moduler ger 6 tecken");
assert.strictEqual(PC.lengthFor(5), 2, "5 moduler ger 2 tecken");
assert.strictEqual(PC.lengthFor(30), 8, "30 moduler ger 8 tecken");
var fem = [1, 0, 2, 1, 1];
assert.deepStrictEqual(PC.decode(PC.encode(fem), 5), fem, "roundtrip 5 moduler");
var trettio = []; for (var t = 0; t < 30; t++) trettio.push(t % 3);
assert.deepStrictEqual(PC.decode(PC.encode(trettio), 30), trettio, "roundtrip 30 moduler");
assert.strictEqual(PC.decode(PC.encode(fem), 21), null, "fel antal moduler ger fel längd");

/* Gränsvärde: största giltiga N = 3^21 - 1 = alla tillstånd 2 */
assert.strictEqual(PC.decode("JvfFKy").length, 21, "decode ger 21 tillstånd");

console.log("Alla tester godkända (progress-code)");
