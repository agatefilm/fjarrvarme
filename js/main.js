/* Kursmall: interaktivt lager för en statisk kurswebbplats.
   Läser config.json (kursinfo, Canvas-länkar, video, progression) och data/modules.json (block och moduler).
   Inget i filen är kursspecifikt: antal moduler, antal frågor, godkändgräns och lagringsnyckel kommer från data. */
(function () {
  "use strict";
  var scriptSrc = ((document.currentScript && document.currentScript.src) || "").split("?")[0].split("#")[0];
  var BASE = /js\/main\.js$/.test(scriptSrc) ? scriptSrc.replace(/js\/main\.js$/, "") : scriptSrc.replace(/[^/]*$/, "");
  var VER = "20261230";
  /* Lagringsnyckeln bygger på sajtens rotmapp, så två kurser på samma domän (t.ex. två GitHub Pages-repon) aldrig delar progression. */
  var ROOTPATH = (function () { try { return new URL(BASE, location.href).pathname; } catch (e) { return "/"; } })();
  var KEY = "kurs:" + ROOTPATH + ":v2";
  var NINETY_DAYS = 90 * 24 * 3600 * 1000;
  var config = {};
  var modulesData = null;
  var store = null;

  function loadJSON(url) {
    return fetch(url, { cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }
  function loadScriptOnce(src) {
    return new Promise(function (resolve) {
      var s = document.createElement("script");
      s.src = src;
      s.onload = function () { resolve(true); };
      s.onerror = function () { resolve(false); };
      document.head.appendChild(s);
    });
  }
  function emptyStore() { return { visited: {}, quiz: {}, lastPage: null, lastTs: 0 }; }
  function loadStore() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) return Object.assign(emptyStore(), JSON.parse(raw));
    } catch (e) {}
    return emptyStore();
  }
  function saveStore() { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {} }
  /* Flytta progression från en äldre nyckel (config.progression.tidigare_nyckel) en gång */
  function migrateOldKey() {
    var old = config.progression && config.progression.tidigare_nyckel;
    if (!old || old === KEY) return false;
    try {
      if (localStorage.getItem(KEY + ":migrerad")) return false;
      localStorage.setItem(KEY + ":migrerad", "1");
      var raw = localStorage.getItem(old);
      if (!raw) return false;
      var o = JSON.parse(raw);
      if (!o || !o.quiz) return false;
      Object.keys(o.quiz).forEach(function (k) { if (!store.quiz[k]) store.quiz[k] = o.quiz[k]; });
      Object.keys(o.visited || {}).forEach(function (k) { if (!store.visited[k]) store.visited[k] = o.visited[k]; });
      store.lastTs = Math.max(store.lastTs || 0, o.lastTs || 0);
      saveStore();
      return true;
    } catch (e) { return false; }
  }
  function cleanup() {
    var now = Date.now();
    if (store.lastTs && now - store.lastTs > NINETY_DAYS) {
      store = emptyStore();
      saveStore();
    }
  }
  function recordVisit() {
    var p = location.pathname;
    if (/settings\.html$/.test(p) || /canvas_lankar\.html$/.test(p)) return;
    store.visited[p] = Date.now();
    store.lastPage = p;
    store.lastTs = Date.now();
    saveStore();
  }
  function moduleNumberFromTitle() {
    var m = /^Modul (\d+)/.exec(document.title || "");
    return m ? parseInt(m[1], 10) : null;
  }
  function moduleStart(mod) {
    return BASE + mod.block + "/" + mod.slug + "/01_modulstart.html";
  }
  /* Moduler som har ett modulquiz (fragor saknas = 6, fragor 0 = inget quiz), sorterade på nummer */
  function quizMods() {
    if (!modulesData || !modulesData.moduler) return [];
    return modulesData.moduler.filter(function (m) { return m.fragor !== 0; }).slice().sort(function (a, b) { return a.num - b.num; });
  }
  function modByNum(num) {
    var r = null;
    quizMods().forEach(function (m) { if (m.num === num) r = m; });
    return r;
  }
  function quizTotalFor(num) { var m = modByNum(num); return (m && m.fragor) || 6; }
  function quizWord(num) { var m = modByNum(num); return (m && m.fragor_etikett) || "frågor"; }
  function passPercent() {
    var p = config.progression && Number(config.progression.quiz_godkand_procent);
    return p > 0 && p <= 100 ? p : 100;
  }
  function passText() { return passPercent() >= 100 ? "alla rätt" : "minst " + passPercent() + " % rätt"; }
  function quizPassed(q) {
    if (!q) return false;
    if (q.ok === true) return true;
    if (q.ok === false) return false;
    return q.score === q.total;
  }
  function quizDoneCount() {
    var mods = quizMods(), n = 0;
    if (!mods.length) { Object.keys(store.quiz).forEach(function (k) { if (quizPassed(store.quiz[k])) n++; }); return n; }
    mods.forEach(function (m) { if (quizPassed(store.quiz[m.num])) n++; });
    return n;
  }

  /* ---------- Progressionskod: alla quiz-tillstånd som en kort kod (js/progress-code.js) ---------- */
  function progressCodec() { return window.KURS_PROGRESS || null; }
  function isStartPage() {
    if (!/(^|\/)(index\.html)?$/.test(location.pathname)) return false;
    var pageDir = location.pathname.replace(/[^/]*$/, "");
    return pageDir === ROOTPATH;
  }
  function statesFromStore() {
    return quizMods().map(function (m) {
      var q = store.quiz[m.num];
      return !q ? 0 : (quizPassed(q) ? 1 : 2);
    });
  }
  function applyStates(states) {
    quizMods().forEach(function (m, i) {
      var t = quizTotalFor(m.num);
      if (states[i] === 0) delete store.quiz[m.num];
      else if (states[i] === 1) store.quiz[m.num] = { score: t, total: t, ts: Date.now(), ok: true };
      else store.quiz[m.num] = { score: 0, total: t, ts: Date.now(), ok: false };
    });
    store.lastTs = Date.now();
    saveStore();
  }
  function refreshProgressUI() {
    topChip();
    indexExtras();
    blockExtras();
  }
  /* Om URL:en på startsidan har en hash #KOD: avkoda och använd tillståndet */
  function applyHashCode() {
    var PC = progressCodec();
    if (!PC || !isStartPage() || !quizMods().length) return;
    var h = (location.hash || "").slice(1);
    if (!/^[A-Za-z0-9\-_]+$/.test(h)) return;
    var st = PC.decode(h, quizMods().length);
    if (!st) return;
    applyStates(st);
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
    refreshProgressUI();
  }
  /* Textruta i headern på startsidan: visar aktuell kod, Enter/ändring applicerar en ny kod */
  function codeBox() {
    var PC = progressCodec();
    if (!PC || !isStartPage() || !modulesData || !quizMods().length) return null;
    var box = document.createElement("span");
    box.className = "codebox";
    var lab = document.createElement("span");
    lab.className = "codelabel";
    lab.textContent = "Kod";
    box.appendChild(lab);
    var inp = document.createElement("input");
    inp.className = "codeinput";
    inp.type = "text";
    inp.value = PC.encode(statesFromStore());
    inp.setAttribute("spellcheck", "false");
    inp.setAttribute("autocomplete", "off");
    inp.setAttribute("aria-label", "Progressionskod. Skriv in en kod och tryck Enter för att återställa framsteg.");
    inp.title = "Din progression som en kort kod. Kopiera koden till en annan enhet, eller skriv in en kod här för att återställa framsteg.";
    function flash(ok) {
      box.classList.remove("ok", "err");
      void box.offsetWidth;
      box.classList.add(ok ? "ok" : "err");
      setTimeout(function () { box.classList.remove("ok", "err"); }, 1200);
    }
    function apply() {
      var st = PC.decode(inp.value, quizMods().length);
      if (st) {
        applyStates(st);
        refreshProgressUI(); /* bygger om chipen, denna ruta visar då den nya koden */
      } else {
        inp.value = PC.encode(statesFromStore());
        flash(false);
      }
    }
    inp.addEventListener("change", apply);
    inp.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); apply(); }
      e.stopPropagation();
    });
    box.appendChild(inp);
    var cp = document.createElement("button");
    cp.type = "button";
    cp.className = "codecopy";
    cp.textContent = "Kopiera";
    cp.title = "Kopiera progressionskoden (t.ex. till en annan enhet)";
    cp.addEventListener("click", function () {
      var v = inp.value;
      var done = function () { cp.textContent = "Kopierad ✓"; setTimeout(function () { cp.textContent = "Kopiera"; }, 1200); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(v).then(done, done);
      else { inp.focus(); inp.select(); try { document.execCommand("copy"); } catch (e2) {} done(); }
    });
    box.appendChild(cp);
    return box;
  }


  /* ---------- Quiz: CTA längst ner på modulens sammanfattningssida ---------- */
  function initQuizCTA() {
    var file = location.pathname.split("/").pop();
    if (file === "quiz.html") return;
    if (/checkpoint|inlamning/i.test(file)) return; /* bara på sammanfattningssidan, inte på checkpoint/inlämning */
    if (document.querySelector(".quizcta")) return;
    var num = moduleNumberFromTitle();
    if (!num || !modByNum(num)) return;
    var isSummary = /sammanfattning/i.test(file);
    if (!isSummary) return; /* A234TG: quizknappen visas bara på sammanfattningssidan */
    if (false) {
      var nav = document.querySelector("nav.pagenav");
      var last = nav ? nav.querySelector("a:last-child") : null;
      if (!last || last.getAttribute("href").split("/").pop() !== file) return;
      if (/hb[-_]?play|forelasning/i.test(file)) return;
    }
    var main = document.querySelector("main");
    if (!main) return;
    var content = main.querySelector(".panel.quizpanel") || main.querySelector(".panel") || main;
    var saved = store.quiz[num];
    var wrap = document.createElement("div");
    wrap.className = "quizcta";
    var a = document.createElement("a");
    a.href = "quiz.html";
    a.className = "btn big full";
    a.textContent = (saved ? "Gör om modulquizet" : "Starta modulquizet") + " · " + quizTotalFor(num) + " " + quizWord(num);
    wrap.appendChild(a);
    content.appendChild(wrap);
    var hint = document.createElement("p");
    hint.className = "hint quizcta-hint";
    hint.textContent = saved
      ? "Självrättande quiz, en fråga i taget med direkt återkoppling. Senaste sparade resultat: " + saved.score + " av " + saved.total + " rätt, " + (quizPassed(saved) ? "modulen är markerad som klar på startsidan (✓)." : "inte godkänt ännu (✗). Gör om quizet tills du har " + passText() + ".")
      : "Självrättande quiz, en fråga i taget med direkt återkoppling. Resultatet sparas bara lokalt i denna webbläsare och modulen markeras som klar (✓) på startsidan när du har " + passText() + ".";
    content.appendChild(hint);
  }

  /* ---------- Videoplatshållare (HB Play / Kaltura embed) ---------- */
  /* Plocka ut src ur ev. hel <iframe>-inbäddningskod, dekoda &amp; */
  function hbEmbedSrc(v) {
    if (!v) return "";
    v = String(v).trim();
    var m = /<iframe[^>]*\ssrc\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(v);
    if (m) v = m[1] || m[2] || "";
    return v.replace(/&amp;/g, "&");
  }

  function initVideo() {
    var slot = document.querySelector(".video-slot[data-hbplay]");
    if (!slot) return;
    var num = moduleNumberFromTitle();
    if (!num) { var pm = /modul-([0-9]+)-/.exec(location.pathname); if (pm) num = parseInt(pm[1], 10); }
    if (!num) return;
    var entry = config.hb_play && config.hb_play["modul-" + num];
    var url = hbEmbedSrc(entry && typeof entry === "object" ? entry.url : entry);
    var titel = entry && typeof entry === "object" ? entry.titel : "";
    var ph = slot.querySelector(".placeholder");
    if (url && /^https:\/\//i.test(url)) {
      var f = document.createElement("iframe");
      f.src = url;
      f.setAttribute("allowfullscreen", "");
      f.setAttribute("allow", "fullscreen; autoplay; encrypted-media; picture-in-picture");
      f.title = titel || ("Föreläsning Modul " + num);
      if (ph) ph.parentNode.replaceChild(f, ph); else slot.appendChild(f);
      var cap = document.createElement("p");
      cap.className = "video-cap";
      cap.textContent = (titel || "Föreläsning Modul " + num) + ".";
      slot.appendChild(cap);
    } else if (titel && ph) {
      var st = ph.querySelector(".video-titel");
      if (st) st.textContent = titel;
    }
  }

  /* ---------- Canvas-länkar och schema från config ---------- */
  function initCanvasLinks() {
    var els = document.querySelectorAll("[data-canvas]");
    for (var i = 0; i < els.length; i++) {
      var el = els[i], key = el.getAttribute("data-canvas");
      var url = config.canvas && config.canvas[key];
      if (url && /^https:\/\//i.test(url)) {
        el.setAttribute("href", url);
        el.setAttribute("target", "_blank");
        el.setAttribute("rel", "noopener");
        el.classList.add("canvaslink");
      } else {
        var start = config.canvas && config.canvas.start;
        el.setAttribute("href", (start && /^https:\/\//i.test(start)) ? start : "#");
        el.classList.add("canvaslink-pending");
      }
    }
    var sbs = document.querySelectorAll("[data-kronox]");
    for (var j = 0; j < sbs.length; j++) {
      var sb = sbs[j];
      var su = (config.kurs && config.kurs.kronox) || "";
      if (/^https:\/\//i.test(su)) { sb.setAttribute("href", su); sb.setAttribute("target", "_blank"); sb.setAttribute("rel", "noopener"); }
      else if (config.canvas && /^https:\/\//i.test(config.canvas.start || "")) sb.setAttribute("href", config.canvas.start);
      else sb.setAttribute("href", "#");
    }
  }

  /* ---------- Kurstexter från config: <span data-kurs="namn|kod|ar|hp|uppdaterad|checkpoint_procent|quiz_godkand_procent"> ---------- */
  function initKursText() {
    var els = document.querySelectorAll("[data-kurs]");
    for (var i = 0; i < els.length; i++) {
      var k = els[i].getAttribute("data-kurs");
      var v = (config.kurs && config.kurs[k]) || (config.progression && config.progression[k]);
      if (v === undefined || v === null || v === "") continue;
      els[i].textContent = String(v);
    }
  }

  /* ---------- Agentfiler: "Visa i webbläsaren" + "Ladda ner" ---------- */
  /* En länk räknas som agent om den har data-agent, eller pekar på en .html-fil i files/ som varken är en
     interaktiv övning (M<nr>_*.html, bäddas in) eller en filförteckning (index-*.html). */
  function isAgentLink(a, h) {
    if (a.hasAttribute("data-agent")) return true;
    if (!/(^|\/)files\/.+\.html$/i.test(h)) return false;
    var file = h.split("/").pop();
    if (/^M\d+_/i.test(file) || /^index/i.test(file)) return false;
    return true;
  }
  function initAgentDownloads() {
    var links = document.querySelectorAll('a[href*="files/"], a[data-agent]');
    for (var i = 0; i < links.length; i++) {
      var a = links[i], h = a.getAttribute("href") || "";
      if (a.classList.contains("agentdl") || a.classList.contains("agentview")) continue;
      if (a.parentNode && a.parentNode.querySelector("a.agentdl")) continue;
      if (a.closest && a.closest(".site-foot, .site-top, .filelist")) { if (/\.(docx|pdf|xlsx|zip|csv|pptx)$/i.test(h)) a.setAttribute("download", h.split("/").pop()); continue; }
      var file = h.split("/").pop();
      if (isAgentLink(a, h)) {
        var name = a.getAttribute("data-agent") || a.textContent.replace(/^Ladda ner\s*/i, "").replace(/^Visa\s*/i, "").replace(/\s*i webbläsaren\s*$/i, "").replace(/\s*\(HTML-fil\)\s*$/i, "").replace(/^agentfilen\s*/i, "").trim();
        a.removeAttribute("download");
        a.className = "btn secondary full agentview";
        a.setAttribute("target", "_blank");
        a.setAttribute("rel", "noopener");
        a.textContent = "Visa " + name + " i webbläsaren";
        var dl = document.createElement("a");
        dl.href = h;
        dl.className = "btn full agentdl";
        dl.setAttribute("download", file);
        dl.textContent = "Ladda ner " + name + " (HTML-fil)";
        var p = a.parentNode;
        if (p && p.tagName === "DIV" && p.parentNode && !p.classList.contains("btnstack")) {
          var wrap = document.createElement("div");
          wrap.className = "btnstack";
          p.parentNode.insertBefore(wrap, p);
          wrap.appendChild(a);
          wrap.appendChild(dl);
          if (!p.children.length && !p.textContent.trim()) p.remove();
        } else {
          a.insertAdjacentElement("afterend", dl);
        }
      } else if (/\.(docx|pdf|xlsx|zip|csv|pptx)$/i.test(file)) {
        a.setAttribute("download", file);
      }
    }
  }

  /* ---------- Modulstart: flytta metaraden (tid/DigComp/kursmål) upp i hero som badges ---------- */
  function initHeroBadges() {
    var heroWrap = document.querySelector(".hero .wrap");
    if (!heroWrap) return;
    var lead = heroWrap.querySelector(".lead");
    if (!lead) return;
    var divs = document.querySelectorAll("div");
    for (var i = 0; i < divs.length; i++) {
      var d = divs[i];
      if (d.classList.contains("badges") || d.children.length === 0) continue;
      var ok = true;
      for (var j = 0; j < d.children.length; j++) {
        if (d.children[j].tagName !== "SPAN") { ok = false; break; }
      }
      if (!ok || !/^Cirka/i.test(d.children[0].textContent || "")) continue;
      d.className = "badges";
      for (var k = 0; k < d.children.length; k++) d.children[k].className = "badge";
      heroWrap.insertBefore(d, lead.nextSibling);
    }
  }

  /* ---------- Interaktiva övningar (files/.../M*.html) bäddas in direkt på sidan ---------- */
  function ovningCss(css, prefix) {
    var out = [], i = 0, n = css.length;
    while (i < n) {
      var open = css.indexOf("{", i);
      if (open === -1) { out.push(css.slice(i)); break; }
      var sel = css.slice(i, open).replace(/\/\*[\s\S]*?\*\//g, "").trim();
      if (sel.charAt(0) === "@") {
        var depth = 1, j = open + 1;
        while (j < n && depth > 0) { var c = css.charAt(j); if (c === "{") depth++; else if (c === "}") depth--; j++; }
        out.push(sel + "{" + ovningCss(css.slice(open + 1, j - 1), prefix) + "}");
        i = j;
      } else {
        var close = css.indexOf("}", open);
        if (close === -1) { out.push(css.slice(i)); break; }
        if (sel) out.push(sel.split(",").map(function (s) { s = s.trim(); if (/^(:root|html|body|main)$/i.test(s)) return prefix.trim(); return prefix + s.replace(/^(:root|html|body|main)\s+/i, ""); }).join(",") + "{" + css.slice(open + 1, close) + "}");
        i = close + 1;
      }
    }
    return out.join("\n");
  }

  function initEmbeddedOvingar() {
    var links = document.querySelectorAll('a[href*="files/"]');
    for (var i = 0; i < links.length; i++) {
      (function (a) {
        var h = a.getAttribute("href") || "";
        if (!/\/files\/[^/]+\/M\d+_[^/]*\.html$/i.test(h)) return;
        var host = a.parentNode;
        var panel = host && host.closest ? host.closest(".panel") : null;
        var box = document.createElement("div");
        box.className = "ovning";
        box.innerHTML = '<p class="hint">Laddar övningen …</p>';
        if (panel && panel.parentNode) panel.parentNode.insertBefore(box, panel.nextSibling);
        else if (host && host.parentNode) host.parentNode.insertBefore(box, host);
        if (host && host !== panel && host.parentNode) host.remove();
        var url = h + (h.indexOf("?") === -1 ? "?" : "&") + "v=" + VER;
        fetch(url, { cache: "no-cache" })
          .then(function (r) { if (!r.ok) throw new Error("http " + r.status); return r.text(); })
          .then(function (html) {
            var doc = new DOMParser().parseFromString(html, "text/html");
            var css = "";
            doc.querySelectorAll("style").forEach(function (st) { css += ovningCss(st.textContent, ".ovning "); });
            if (css) { var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st); }
            box.innerHTML = '<p class="hint"><a href="' + h + '" target="_blank" rel="noopener">Öppna övningen i eget fönster</a></p>';
            var m = doc.querySelector("main");
            if (m) { while (m.firstChild) box.appendChild(m.firstChild); }
            doc.querySelectorAll("script").forEach(function (sc) {
              if (sc.src && /main\.js/.test(sc.src)) return;
              var ns = document.createElement("script");
              if (sc.src) ns.src = sc.src; else ns.textContent = sc.textContent;
              box.appendChild(ns);
            });
          })
          .catch(function () {
            box.innerHTML = '<p class="hint">Kunde inte ladda övningen här. <a href="' + h + '">Öppna den som separat sida</a>.</p>';
          });
      })(links[i]);
    }
  }

  /* ---------- Statuschip i headern ---------- */
  function topChip() {
    var header = document.querySelector(".site-top .wrap");
    if (!header) return;
    var oldChip = header.querySelector(".profilechip");
    if (oldChip) oldChip.remove();
    var total = quizMods().length;
    if (modulesData && !total) return; /* kursen har inga modulquiz */
    var chip = document.createElement("span");
    chip.className = "profilechip";
    var mainPart = document.createElement("span");
    mainPart.className = "chipmain";
    var done = quizDoneCount();
    mainPart.appendChild(document.createTextNode("Moduler klara: " + done + (total ? "/" + total : "") + " "));
    if (total) {
      var bar = document.createElement("span");
      bar.className = "chipbar";
      bar.setAttribute("role", "progressbar");
      bar.setAttribute("aria-valuenow", String(done));
      bar.setAttribute("aria-valuemin", "0");
      bar.setAttribute("aria-valuemax", String(total));
      bar.setAttribute("aria-label", "Moduler klara");
      var fill = document.createElement("span");
      fill.style.width = Math.round(done / total * 100) + "%";
      bar.appendChild(fill);
      mainPart.appendChild(bar);
      mainPart.appendChild(document.createTextNode(" · "));
      var nextMod = null;
      quizMods().forEach(function (mod) { if (!quizPassed(store.quiz[mod.num]) && !nextMod) nextMod = mod; });
      if (nextMod) {
        var a = document.createElement("a");
        a.href = moduleStart(nextMod);
        a.textContent = "Fortsätt · Modul " + nextMod.num;
        a.className = "btn small";
        mainPart.appendChild(a);
      } else {
        mainPart.appendChild(document.createTextNode("Alla " + total + " quiz klara ✓"));
      }
      mainPart.appendChild(document.createTextNode(" · "));
    }
    chip.appendChild(mainPart);
    var cb = codeBox();
    if (cb) chip.appendChild(cb);
    header.appendChild(chip);
  }
  /* Blocksektion på startsidan: <section class="blocksec" data-block="block-id"> (äldre: aria-labelledby="hb-a" ... "hb-r") */
  function sectionBlockId(s) {
    var b = s.getAttribute("data-block");
    if (b) return b;
    var lbl = s.getAttribute("aria-labelledby") || "";
    if (lbl === "hb-r") return "repetition";
    return /^hb-[a-z]$/.test(lbl) ? "block-" + lbl.charAt(3) : null;
  }
  function setQuizState(ql, row, qr, okCls) {
    row.classList.remove("done", "fel", "klar");
    ql.classList.remove("done", "fel");
    if (quizPassed(qr)) { row.classList.add(okCls); ql.classList.add("done"); ql.textContent = "Quiz ✓"; }
    else if (qr) { row.classList.add("fel"); ql.classList.add("fel"); ql.textContent = "Quiz ✗"; }
    else ql.textContent = "Quiz";
  }
  function indexExtras() {
    if (!modulesData || !isStartPage()) return;
    var secs = document.querySelectorAll("section.blocksec, section[aria-labelledby^='hb-']");
    for (var si = 0; si < secs.length; si++) {
      var s = secs[si];
      var bid = sectionBlockId(s);
      if (!bid) continue;
      var mods2 = quizMods().filter(function (m) { return m.block === bid; });
      if (!mods2.length) continue;
      var klarI = mods2.filter(function (m) { return quizPassed(store.quiz[m.num]); }).length;
      var body = s.querySelector(".body") || s.children[1];
      if (!body) continue;
      var oldProg = body.querySelectorAll(".secprog");
      for (var oi = 0; oi < oldProg.length; oi++) oldProg[oi].remove();
      var d = document.createElement("div");
      d.className = "secprog";
      var pct2 = Math.round(klarI / mods2.length * 100);
      d.innerHTML = '<div class="progressbar" role="progressbar" aria-valuenow="' + klarI + '" aria-valuemin="0" aria-valuemax="' + mods2.length + '" aria-label="Progression"><span style="width:' + pct2 + '%"></span></div><span class="secprog-txt">' + klarI + " av " + mods2.length + " moduler klara</span>";
      var list = body.querySelector("ul.modlist");
      if (list) body.insertBefore(d, list); else body.insertBefore(d, body.firstChild);
      var lis = s.querySelectorAll("a[href$='01_modulstart.html']");
      for (var li = 0; li < lis.length; li++) {
        var href = lis[li].getAttribute("href");
        var mod = null;
        mods2.forEach(function (mm) { if (href.indexOf("/" + mm.slug + "/") !== -1) mod = mm; });
        if (!mod) continue;
        var liEl = lis[li].parentNode;
        if (!liEl.classList.contains("modrow")) continue;
        var ql = liEl.querySelector("a.quizlink");
        if (!ql) {
          ql = document.createElement("a");
          ql.className = "quizlink";
          ql.href = bid + "/" + mod.slug + "/quiz.html";
          liEl.appendChild(ql);
        }
        setQuizState(ql, liEl, store.quiz[mod.num], "done");
      }
    }
  }
  /* ---------- Blocköversikter: klar/fel per modulkort ---------- */
  function blockExtras() {
    if (!modulesData || !modulesData.block) return;
    var m = /\/([^/]+)\/index\.html$/.exec(location.pathname);
    if (!m) return;
    var isBlock = modulesData.block.some(function (b) { return b.id === m[1]; });
    if (!isBlock) return;
    var cards = document.querySelectorAll(".card");
    for (var i = 0; i < cards.length; i++) {
      var card = cards[i];
      var ql = card.querySelector("a.quizlink[href$='quiz.html']");
      if (!ql) continue;
      var href = ql.getAttribute("href");
      var mod = null;
      quizMods().forEach(function (mm) { if (href.indexOf("/" + mm.slug + "/") !== -1) mod = mm; });
      if (!mod) continue;
      setQuizState(ql, card, store.quiz[mod.num], "klar");
    }
  }
  function footerLinks() {
    var foot = document.querySelector(".site-foot");
    if (!foot || foot.querySelector(".footadmin")) return;
    var span = document.createElement("span");
    span.className = "footadmin";
    span.appendChild(document.createTextNode(" · "));
    var s = document.createElement("a");
    s.href = BASE + "settings.html";
    s.textContent = "Inställningar";
    span.appendChild(s);
    span.appendChild(document.createTextNode(" · "));
    var c = document.createElement("a");
    c.href = BASE + "canvas_lankar.html";
    c.textContent = "Canvas-länkar";
    span.appendChild(c);
    foot.appendChild(span);
  }

  function init() {
    store = loadStore();
    cleanup();
    recordVisit();
    topChip();
    initAgentDownloads();
    initHeroBadges();
    initEmbeddedOvingar();
    footerLinks();
    function reload() { store = loadStore(); refreshProgressUI(); }
    document.addEventListener("kurs:quizdone", reload);
    window.addEventListener("pageshow", reload);
    window.addEventListener("focus", reload);
    Promise.all([loadJSON(BASE + "config.json?v=" + VER), loadJSON(BASE + "data/modules.json?v=" + VER)]).then(function (res) {
      var tasks = [];
      if (!res[0]) tasks.push(loadScriptOnce(BASE + "data/config.js?v=" + VER).then(function () { res[0] = window.KURS_CONFIG || null; }));
      if (!res[1]) tasks.push(loadScriptOnce(BASE + "data/modules.js?v=" + VER).then(function () { res[1] = window.KURS_MODULES || null; }));
      return Promise.all(tasks).then(function () { return res; });
    }).then(function (res) {
      config = res[0] || {};
      modulesData = res[1];
      if (window.KURS_PROGRESS && quizMods().length) window.KURS_PROGRESS.setCount(quizMods().length);
      migrateOldKey();
      initCanvasLinks();
      initKursText();
      initVideo();
      initQuizCTA();
      applyHashCode();
      refreshProgressUI();
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
