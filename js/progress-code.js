/* Progressionskod (kursmall): kodar N quiz-tillstånd (0 = ej genomförd, 1 = klarad, 2 = ej klarad)
   som en kort kod. Tillstånden tolkas som ett tal i bas 3:
   T = summa states[i] * 3^i (states[0] minst signifikant), T < 3^N.
   T kodas med 6 bitar per tecken, alfabetet A-Z a-z 0-9 - _ (base64 URL-safe, mest signifikanta tecknet först).
   Kodlängden räknas fram ur antalet moduler: minsta L där 64^L >= 3^N (N = 21 ger 6 tecken).
   Exempel med N = 21: alla 0 = AAAAAA, quiz 1 klarad = AAAAAB, quiz 7+8 klarade = AAAAtk, alla ej klarade = JvfFKy.
   API: encode(states) och decode(code, count). count kan utelämnas om setCount(n) har anropats (standard 21). */
(function (root, factory) {
  var api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.KURS_PROGRESS = api;
})(typeof self !== "undefined" ? self : (typeof globalThis !== "undefined" ? globalThis : this), function () {
  "use strict";
  var ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  var INDEX = {};
  for (var i = 0; i < ALPHABET.length; i++) INDEX[ALPHABET.charAt(i)] = i;
  var defaultCount = 21;

  function pow3(i) { return 3n ** BigInt(i); }
  function lengthFor(count) {
    var max = pow3(count), len = 1;
    while (64n ** BigInt(len) < max) len++;
    return len;
  }

  /* states: array med 0/1/2 -> kod */
  function encode(states) {
    if (!states || !states.length) throw new Error("states måste vara en icke-tom array");
    var count = states.length, n = 0n;
    for (var i = 0; i < count; i++) {
      var s = states[i] | 0;
      if (s < 0 || s > 2) throw new Error("tillstånd måste vara 0, 1 eller 2");
      n += BigInt(s) * pow3(i);
    }
    var len = lengthFor(count), out = "";
    for (var j = len - 1; j >= 0; j--) out += ALPHABET.charAt(Number((n >> BigInt(6 * j)) & 63n));
    return out;
  }

  /* code -> array med count tillstånd, eller null om koden är ogiltig.
     Mellanslag och radbrytningar ignoreras. Skiftlägeskänslig. */
  function decode(code, count) {
    if (typeof code !== "string") return null;
    count = count || defaultCount;
    var len = lengthFor(count);
    var clean = code.replace(/\s+/g, "");
    if (clean.length !== len) return null;
    var n = 0n;
    for (var k = 0; k < len; k++) {
      var v = INDEX[clean.charAt(k)];
      if (v === undefined) return null;
      n = n * 64n + BigInt(v);
    }
    if (n >= pow3(count)) return null;
    var states = [];
    for (var i = 0; i < count; i++) states.push(Number((n / pow3(i)) % 3n));
    return states;
  }

  function setCount(n) { if (n > 0) defaultCount = n; }

  return { encode: encode, decode: decode, lengthFor: lengthFor, setCount: setCount, ALPHABET: ALPHABET };
});
