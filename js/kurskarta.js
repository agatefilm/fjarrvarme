/* Kursmall: kurskarta.html renderar kursflödet från data/modules.json och markerar progression (samma nyckel som js/main.js).
   Blockets färg tas från "farg" i modules.json, annars från profilpaletten i tur och ordning. */
(function () {
  "use strict";
  var NINETY = 90 * 24 * 3600 * 1000;
  var scriptSrc = ((document.currentScript && document.currentScript.src) || "").split("?")[0].split("#")[0];
  var BASE = /js\/kurskarta\.js$/.test(scriptSrc) ? scriptSrc.replace(/js\/kurskarta\.js$/, "") : scriptSrc.replace(/[^/]*$/, "");
  var ROOTPATH = (function () { try { return new URL(BASE, location.href).pathname; } catch (e) { return "/"; } })();
  var KEY = "kurs:" + ROOTPATH + ":v2";
  var VER = "20261230";
  var PALETTE = ["#6EAEB9", "#476D88", "#DFBB62", "#A86465", "#9FB07C", "#CF8255", "#836344", "#D9A899"];
  function passed(q) { return !!q && (q.ok === true || (q.ok !== false && q.score === q.total)); }

  function loadStore() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY) || "null");
      if (s && s.lastTs && Date.now() - s.lastTs > NINETY) return { quiz: {} };
      return s || { quiz: {} };
    } catch (e) { return { quiz: {} }; }
  }
  function loadModules() {
    return fetch(BASE + "data/modules.json?v=" + VER, { cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
      .then(function (j) {
        if (j) return j;
        return new Promise(function (resolve) {
          var s = document.createElement("script");
          s.src = BASE + "data/modules.js?v=" + VER;
          s.onload = function () { resolve(window.KURS_MODULES || null); };
          s.onerror = function () { resolve(null); };
          document.head.appendChild(s);
        });
      });
  }
  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function render(data) {
    var status = document.getElementById("karta-status");
    var flow = document.getElementById("karta-flow");
    if (!status || !flow || !data || !data.moduler || !data.block) return;
    var quiz = loadStore().quiz || {};
    var mods = data.moduler.filter(function (m) { return m.fragor !== 0; }).slice().sort(function (a, b) { return a.num - b.num; });
    if (!mods.length) return;
    var done = mods.filter(function (m) { return passed(quiz[m.num]); }).length;
    var next = null;
    mods.forEach(function (m) { if (!passed(quiz[m.num]) && !next) next = m; });

    /* Statusruta överst */
    status.innerHTML = "";
    var row = document.createElement("div");
    row.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;gap:14px;";
    var txt = document.createElement("strong");
    txt.textContent = "Moduler klara: " + done + " av " + mods.length;
    row.appendChild(txt);
    var bar = document.createElement("div");
    bar.style.cssText = "flex:1 1 200px;height:14px;background:#fff;border:1px solid #D0D4D7;border-radius:999px;overflow:hidden;";
    var fill = document.createElement("span");
    fill.style.cssText = "display:block;height:100%;width:" + Math.round(done / mods.length * 100) + "%;background:#152938;border-radius:999px;transition:width .3s;";
    bar.appendChild(fill);
    row.appendChild(bar);
    if (next) {
      var a = document.createElement("a");
      a.className = "btn small";
      a.href = BASE + next.block + "/" + next.slug + "/01_modulstart.html";
      a.textContent = "Fortsätt med Modul " + next.num;
      row.appendChild(a);
    } else {
      var doneTxt = document.createElement("strong");
      doneTxt.textContent = "Alla " + mods.length + " moduler klara ✓";
      row.appendChild(doneTxt);
    }
    status.appendChild(row);

    /* Flöde av block */
    flow.innerHTML = "";
    data.block.forEach(function (b, bi) {
      var bmods = mods.filter(function (m) { return m.block === b.id; });
      if (!bmods.length) return;
      var bdone = bmods.filter(function (m) { return passed(quiz[m.num]); }).length;
      var allDone = bdone === bmods.length;
      var isNextBlock = next && next.block === b.id;
      var card = document.createElement("section");
      card.className = "kblock" + (allDone ? " doneall" : "") + (isNextBlock && !allDone ? " nextblock" : "");
      card.style.borderTopColor = b.farg || PALETTE[bi % PALETTE.length];
      var head = document.createElement("div");
      head.className = "kblock-head";
      var left = document.createElement("div");
      var label = document.createElement("div");
      label.className = "kblock-label";
      label.textContent = b.etikett + " · " + bdone + " av " + bmods.length + " klara";
      var h2 = document.createElement("h2");
      h2.textContent = b.titel;
      left.appendChild(label); left.appendChild(h2);
      head.appendChild(left);
      card.appendChild(head);
      var pbar = document.createElement("div");
      pbar.className = "progressbar";
      var pfill = document.createElement("span");
      pfill.style.width = Math.round(bdone / bmods.length * 100) + "%";
      pbar.appendChild(pfill);
      card.appendChild(pbar);
      var wrap = document.createElement("div");
      wrap.className = "kmods";
      bmods.forEach(function (m) {
        var doneM = passed(quiz[m.num]);
        var isNext = next && next.num === m.num;
        var chip = document.createElement("a");
        chip.className = "kmod" + (doneM ? " done" : "") + (isNext ? " next" : "");
        chip.href = BASE + m.block + "/" + m.slug + "/01_modulstart.html";
        chip.innerHTML = "<strong>Modul " + m.num + "</strong> · " + esc(m.titel) +
          (doneM ? " <span class='kmod-check'>✓</span>" : "") +
          (isNext ? " <span class='kmod-badge'>Nästa</span>" : "");
        wrap.appendChild(chip);
      });
      card.appendChild(wrap);
      flow.appendChild(card);
    });
  }
  function update() {
    loadModules().then(render);
  }
  document.addEventListener("kurs:quizdone", update);
  window.addEventListener("pageshow", update);
  window.addEventListener("focus", update);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", update);
  else update();
})();
