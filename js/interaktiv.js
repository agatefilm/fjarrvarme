/* interaktiv.js · återanvändbara interaktiva komponenter för kurswebbplatsen
   Komponenterna styrs helt av data i sidan (script type="application/json")
   och fungerar utan server (även via file://). Inget skickas någonstans:
   det som sparas ligger bara i studentens webbläsare (localStorage).

   1. Självskattning      <div data-sjalvskattning="ID" data-spara="start" [data-jamfor="start"]>
                            <script type="application/json">{...}</script></div>
   2. Studieplanerare     <div data-studieplan="ID"><script type="application/json">{...}</script></div>
   3. Begreppslista       <div data-begrepp><script type="application/json">{...}</script></div>
   Se Mallar/README.md för dataformatet. */
(function () {
  "use strict";

  var me = document.currentScript || document.querySelector('script[src*="interaktiv.js"]');
  var src = me ? me.src : location.href;
  var BASE = /js\/interaktiv\.js(\?.*)?$/.test(src) ? src.replace(/js\/interaktiv\.js(\?.*)?$/, "") : src.replace(/[^/]*$/, "");
  var ROOTPATH = (function () { try { return new URL(BASE, location.href).pathname; } catch (e) { return "/"; } })();
  var PREFIX = "kurs:" + ROOTPATH + ":";

  function store(key, val) {
    try {
      if (val === undefined) { var s = localStorage.getItem(PREFIX + key); return s ? JSON.parse(s) : null; }
      if (val === null) { localStorage.removeItem(PREFIX + key); return null; }
      localStorage.setItem(PREFIX + key, JSON.stringify(val));
    } catch (e) { return null; }
    return val;
  }
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      if (!Object.prototype.hasOwnProperty.call(attrs, k)) continue;
      if (k === "text") n.textContent = attrs[k];
      else if (k === "html") n.innerHTML = attrs[k];
      else if (k.slice(0, 2) === "on") n.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== null && attrs[k] !== false) n.setAttribute(k, attrs[k] === true ? "" : attrs[k]);
    }
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return n;
  }
  function readData(host) {
    var s = host.querySelector('script[type="application/json"]');
    if (!s) return null;
    try { return JSON.parse(s.textContent); } catch (e) {
      host.appendChild(el("p", { "class": "fb bad show", text: "Övningens data kunde inte läsas (fel i JSON)." }));
      return null;
    }
  }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function isoDate(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  var VECKODAG = ["sön", "mån", "tis", "ons", "tor", "fre", "lör"];
  function svDate(d) { return VECKODAG[d.getDay()] + " " + d.getDate() + "/" + (d.getMonth() + 1); }
  function parseDate(s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ""); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
  function addDays(d, n) { var x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
  function dayDiff(a, b) { return Math.round((b - a) / 86400000); }
  var uid = 0;
  function nextId(p) { uid += 1; return p + "-" + uid; }
  function download(name, text, type) {
    var blob = new Blob([text], { type: type || "text/plain;charset=utf-8" });
    var a = el("a", { href: URL.createObjectURL(blob), download: name });
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function copyText(text, statusEl) {
    function ok() { statusEl.textContent = "Kopierat."; }
    function fail() { statusEl.textContent = "Kunde inte kopiera automatiskt. Markera texten och kopiera själv."; }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, fail);
    else fail();
  }

  /* ---------------- 1. Självskattning ---------------- */
  function initSjalvskattning(host) {
    var data = readData(host); if (!data || !data.omraden) return;
    var id = host.getAttribute("data-sjalvskattning") || "sjalvskattning";
    var sparaSom = host.getAttribute("data-spara") || "start";
    var jamfor = host.getAttribute("data-jamfor");
    var skala = data.skala || ["Stämmer inte", "Stämmer delvis", "Stämmer ganska bra", "Stämmer helt"];
    var max = skala.length;
    var key = "sjalvskattning:" + id;
    var saved = store(key) || {};
    var form = el("form", { "class": "ss-form", novalidate: true });
    var qn = 0;

    data.omraden.forEach(function (omr, oi) {
      var fs = el("fieldset", { "class": "ss-omrade" }, [el("legend", { text: (oi + 1) + ". " + omr.namn })]);
      (omr.pastaenden || []).forEach(function (p, pi) {
        qn += 1;
        var name = id + "-" + oi + "-" + pi, lid = nextId("ssq");
        var row = el("div", { "class": "ss-rad", role: "radiogroup", "aria-labelledby": lid }, [el("p", { "class": "ss-pastaende", id: lid, text: p })]);
        var opts = el("div", { "class": "ss-skala" });
        skala.forEach(function (s, si) {
          var iid = nextId("ssr");
          opts.appendChild(el("span", { "class": "ss-val" }, [
            el("input", { type: "radio", id: iid, name: name, value: String(si + 1) }),
            el("label", { "for": iid, text: s })
          ]));
        });
        row.appendChild(opts); fs.appendChild(row);
      });
      form.appendChild(fs);
    });

    var status = el("p", { "class": "hint", "aria-live": "polite" });
    var result = el("div", { "class": "ss-resultat", tabindex: "-1" });
    var btnVisa = el("button", { type: "submit", "class": "btn", text: data.knapptext || "Visa min profil" });
    var btnRensa = el("button", { type: "button", "class": "btn secondary", text: "Rensa mina svar" });
    form.appendChild(el("div", { "class": "ovnnav" }, [btnVisa, btnRensa]));
    form.appendChild(status);
    host.appendChild(form);
    host.appendChild(result);
    host.appendChild(el("p", { "class": "hint", text: "Dina svar sparas bara i den här webbläsaren. Inget skickas till läraren." }));

    function values() {
      var res = [], missing = 0;
      data.omraden.forEach(function (omr, oi) {
        var sum = 0, n = 0;
        (omr.pastaenden || []).forEach(function (p, pi) {
          var c = form.querySelector('input[name="' + id + "-" + oi + "-" + pi + '"]:checked');
          if (c) { sum += +c.value; n += 1; } else missing += 1;
        });
        res.push(n ? Math.round((sum / n) * 10) / 10 : null);
      });
      return { medel: res, saknas: missing };
    }
    function answers() {
      var a = {};
      form.querySelectorAll("input:checked").forEach(function (c) { a[c.name] = c.value; });
      return a;
    }
    function restore(sv) {
      if (!sv || !sv.svar) return;
      Object.keys(sv.svar).forEach(function (n) {
        var c = form.querySelector('input[name="' + n + '"][value="' + sv.svar[n] + '"]');
        if (c) c.checked = true;
      });
    }
    function bar(v, cls, label) {
      var pct = v == null ? 0 : Math.round((v / max) * 100);
      return el("div", { "class": "ss-bar " + (cls || "") }, [
        el("span", { "class": "ss-barlabel", text: label }),
        el("span", { "class": "ss-bartrack", "aria-hidden": "true" }, [el("span", { "class": "ss-barfill", style: "width:" + pct + "%" })]),
        el("span", { "class": "ss-barvarde", text: v == null ? "inget svar" : String(v).replace(".", ",") + " av " + max })
      ]);
    }
    function render(medel) {
      result.innerHTML = "";
      var tidigare = jamfor ? saved[jamfor] : null;
      result.appendChild(el("h3", { text: data.resultatrubrik || "Din profil" }));
      if (jamfor && !tidigare) result.appendChild(el("p", { "class": "hint", text: data.saknarJamforelse || "Det finns ingen tidigare skattning sparad i den här webbläsaren att jämföra med." }));
      var list = el("div", { "class": "ss-staplar" });
      data.omraden.forEach(function (omr, oi) {
        var g = el("div", { "class": "ss-grupp" }, [el("strong", { text: omr.namn })]);
        if (tidigare && tidigare.medel) g.appendChild(bar(tidigare.medel[oi], "tidigare", (data.etiketter && data.etiketter[jamfor]) || "Tidigare"));
        g.appendChild(bar(medel[oi], "nu", (data.etiketter && data.etiketter[sparaSom]) || "Nu"));
        if (tidigare && tidigare.medel && tidigare.medel[oi] != null && medel[oi] != null) {
          var d = Math.round((medel[oi] - tidigare.medel[oi]) * 10) / 10;
          g.appendChild(el("p", { "class": "hint", text: d > 0 ? "Upp " + String(d).replace(".", ",") + " sedan " + ((data.etiketter && data.etiketter[jamfor]) || "förra gången") + "." : d < 0 ? "Ned " + String(-d).replace(".", ",") + ". Det är vanligt: när man vet mer ser man också vad man inte kan." : "Oförändrat." }));
        }
        list.appendChild(g);
      });
      result.appendChild(list);
      var lagst = null;
      medel.forEach(function (v, i) { if (v != null && (lagst === null || v < medel[lagst])) lagst = i; });
      if (lagst !== null) {
        var omr = data.omraden[lagst];
        var box = el("div", { "class": "notebox info" }, [el("h3", { text: "Fokusområde" })]);
        box.appendChild(el("p", { text: "Lägst skattning: " + omr.namn + "." + (omr.moduler ? " Lägg lite extra tid på " + omr.moduler + "." : "") }));
        if (data.rad) box.appendChild(el("p", { text: data.rad }));
        result.appendChild(box);
      }
    }

    restore(saved[sparaSom]);
    if (saved[sparaSom] && saved[sparaSom].medel) render(saved[sparaSom].medel);

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var v = values();
      if (v.saknas === qn) { status.textContent = "Svara på minst ett påstående först."; return; }
      status.textContent = v.saknas ? v.saknas + " påståenden saknar svar. Profilen bygger på dem du har svarat på." : "Profilen är sparad i webbläsaren.";
      saved[sparaSom] = { datum: isoDate(new Date()), medel: v.medel, svar: answers() };
      store(key, saved);
      render(v.medel);
      result.focus();
    });
    btnRensa.addEventListener("click", function () {
      form.reset(); result.innerHTML = "";
      delete saved[sparaSom]; store(key, saved);
      status.textContent = "Dina svar är borttagna.";
    });
  }

  /* ---------------- 2. Studieplanerare ---------------- */
  function initStudieplan(host) {
    var data = readData(host); if (!data || !data.omraden) return;
    var id = host.getAttribute("data-studieplan") || "studieplan";
    var key = "studieplan:" + id;
    var saved = store(key) || {};
    var pass = data.pass || [
      "Skriv ned allt du minns, utan att titta. Jämför sedan med sammanfattningen.",
      "Gör om quizen och självtesten utan att titta i materialet.",
      "Förklara de viktigaste principerna med egna ord, högt eller för någon annan."
    ];
    var idag = new Date(); idag.setHours(0, 0, 0, 0);

    var fStart = nextId("sp"), fSlut = nextId("sp"), fMin = nextId("sp");
    var form = el("form", { "class": "sp-form", novalidate: true });
    form.appendChild(el("div", { "class": "sp-falt" }, [
      el("span", {}, [el("label", { "for": fStart, text: "Jag börjar" }), el("input", { type: "date", id: fStart, value: saved.start || isoDate(idag), required: true })]),
      el("span", {}, [el("label", { "for": fSlut, text: data.slutetikett || "Tentamen" }), el("input", { type: "date", id: fSlut, value: saved.slut || "", required: true })]),
      el("span", {}, [el("label", { "for": fMin, text: "Minuter per pass" }), (function () {
        var s = el("select", { id: fMin });
        [15, 20, 25, 30, 45].forEach(function (m) { s.appendChild(el("option", { value: String(m), text: m + " min", selected: String(saved.min || 20) === String(m) })); });
        return s;
      })()])
    ]));
    var fs = el("fieldset", { "class": "sp-omraden" }, [el("legend", { text: data.omradesetikett || "Vad vill du repetera?" })]);
    data.omraden.forEach(function (o, i) {
      var cid = nextId("spo");
      var checked = saved.val ? saved.val.indexOf(i) > -1 : true;
      fs.appendChild(el("span", { "class": "sp-val" }, [
        el("input", { type: "checkbox", id: cid, value: String(i), checked: checked }),
        el("label", { "for": cid, text: o.namn + (o.moduler ? " (" + o.moduler + ")" : "") })
      ]));
    });
    form.appendChild(fs);
    var status = el("p", { "class": "hint", "aria-live": "polite" });
    form.appendChild(el("div", { "class": "ovnnav" }, [el("button", { type: "submit", "class": "btn", text: "Skapa min plan" })]));
    form.appendChild(status);
    var out = el("div", { "class": "sp-resultat", tabindex: "-1" });
    host.appendChild(form); host.appendChild(out);
    host.appendChild(el("p", { "class": "hint", text: "Planen sparas bara i den här webbläsaren." }));

    function plan(start, slut, val) {
      var dagar = dayDiff(start, slut);
      var rader = [];
      var sista = addDays(slut, -1);
      var fonster = Math.max(dagar - 1, 1);
      // Tre pass per område med växande mellanrum: ca 0 %, 35 % och 75 % av tiden.
      var andelar = [0, 0.35, 0.75];
      val.forEach(function (oi, k) {
        var forskj = val.length > 1 ? Math.round((k / val.length) * Math.min(fonster * 0.3, 6)) : 0;
        var used = {};
        andelar.forEach(function (a, pi) {
          var d = Math.min(Math.round(a * fonster) + forskj, fonster - 1);
          while (used[d] && d < fonster - 1) d += 1;
          used[d] = true;
          rader.push({ datum: addDays(start, Math.max(d, 0)), omr: data.omraden[oi].namn, akt: "Pass " + (pi + 1) + ": " + pass[pi % pass.length] });
        });
      });
      rader.push({ datum: dagar >= 1 ? sista : start, omr: data.slutnamn || "Hela kursen", akt: data.slutpass || "Kort genomgång: det du markerat som osäkert. Ingen ny läsning." });
      rader.sort(function (a, b) { return a.datum - b.datum || (a.omr > b.omr ? 1 : -1); });
      return rader;
    }
    function ics(rader, min) {
      var L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//kurswebbplats//studieplan//SV", "CALSCALE:GREGORIAN"];
      var stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
      rader.forEach(function (r, i) {
        var d = isoDate(r.datum).replace(/-/g, "");
        L.push("BEGIN:VEVENT", "UID:" + d + "-" + i + "-" + id + "@kurswebbplats", "DTSTAMP:" + stamp,
          "DTSTART;VALUE=DATE:" + d, "DTEND;VALUE=DATE:" + isoDate(addDays(r.datum, 1)).replace(/-/g, ""),
          "SUMMARY:" + ("Repetera: " + r.omr + " (" + min + " min)").replace(/[,;]/g, function (c) { return "\\" + c; }),
          "DESCRIPTION:" + r.akt.replace(/[,;]/g, function (c) { return "\\" + c; }), "END:VEVENT");
      });
      L.push("END:VCALENDAR");
      return L.join("\r\n");
    }
    function render(start, slut, min, val) {
      out.innerHTML = "";
      var dagar = dayDiff(start, slut);
      var rader = plan(start, slut, val);
      out.appendChild(el("h3", { text: "Din plan: " + rader.length + " pass à " + min + " minuter" }));
      if (dagar < 7) out.appendChild(el("div", { "class": "notebox warn" }, [el("p", { text: "Det är bara " + dagar + " dagar kvar. Planen blir tät och ger mindre effekt av spacing. Börja hellre tidigare nästa gång." })]));
      var tw = el("div", { "class": "tablewrap" });
      var t = el("table", { "class": "data" }, [el("caption", { "class": "visually-hidden", text: "Studieplan" }),
        el("thead", {}, [el("tr", {}, [el("th", { scope: "col", text: "Dag" }), el("th", { scope: "col", text: "Område" }), el("th", { scope: "col", text: "Gör så här" })])])]);
      var tb = el("tbody");
      rader.forEach(function (r) { tb.appendChild(el("tr", {}, [el("td", { text: svDate(r.datum) }), el("td", { text: r.omr }), el("td", { text: r.akt })])); });
      t.appendChild(tb); tw.appendChild(t); out.appendChild(tw);
      var st = el("p", { "class": "hint", "aria-live": "polite" });
      var txt = rader.map(function (r) { return isoDate(r.datum) + "  " + r.omr + "  " + r.akt; }).join("\n");
      out.appendChild(el("div", { "class": "ovnnav" }, [
        el("button", { type: "button", "class": "btn", text: "Ladda ner till kalendern (.ics)", onclick: function () { download("studieplan.ics", ics(rader, min), "text/calendar;charset=utf-8"); } }),
        el("button", { type: "button", "class": "btn secondary", text: "Kopiera som text", onclick: function () { copyText(txt, st); } })
      ]));
      out.appendChild(st);
    }
    function read() {
      var start = parseDate(form.querySelector("#" + fStart).value), slut = parseDate(form.querySelector("#" + fSlut).value);
      var min = form.querySelector("#" + fMin).value;
      var val = []; fs.querySelectorAll("input:checked").forEach(function (c) { val.push(+c.value); });
      return { start: start, slut: slut, min: min, val: val };
    }
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var v = read();
      if (!v.start || !v.slut) { status.textContent = "Fyll i båda datumen."; return; }
      if (dayDiff(v.start, v.slut) < 1) { status.textContent = "Slutdatum måste ligga efter startdatum."; return; }
      if (!v.val.length) { status.textContent = "Välj minst ett område."; return; }
      status.textContent = "";
      store(key, { start: isoDate(v.start), slut: isoDate(v.slut), min: v.min, val: v.val });
      render(v.start, v.slut, v.min, v.val);
      out.focus();
    });
    if (saved.start && saved.slut && saved.val && saved.val.length) {
      var s0 = parseDate(saved.start), s1 = parseDate(saved.slut);
      if (s0 && s1 && dayDiff(s0, s1) >= 1) render(s0, s1, saved.min || 20, saved.val);
    }
  }

  /* ---------------- 3. Begreppslista ---------------- */
  function initBegrepp(host) {
    var data = readData(host); if (!data || !data.begrepp) return;
    var mods = (window.KURS_MODULES && window.KURS_MODULES.moduler) || [];
    function modUrl(n) {
      for (var i = 0; i < mods.length; i++) if (+mods[i].num === +n) return BASE + mods[i].block + "/" + mods[i].slug + "/01_modulstart.html";
      return null;
    }
    function modTitel(n) {
      for (var i = 0; i < mods.length; i++) if (+mods[i].num === +n) return mods[i].titel;
      return "";
    }
    var termer = data.begrepp.slice().sort(function (a, b) { return a.t.localeCompare(b.t, "sv"); });
    var alla = {};
    termer.forEach(function (b) { (b.m || []).forEach(function (n) { alla[n] = true; }); });
    var modnr = Object.keys(alla).map(Number).sort(function (a, b) { return a - b; });

    var sid = nextId("bg"), mid = nextId("bg");
    var sok = el("input", { type: "search", id: sid, autocomplete: "off", placeholder: "Till exempel synk, MFA eller formatmall" });
    var sel = el("select", { id: mid }, [el("option", { value: "", text: "Alla moduler" })]);
    modnr.forEach(function (n) { sel.appendChild(el("option", { value: String(n), text: "Modul " + n + (modTitel(n) ? ": " + modTitel(n) : "") })); });
    var antal = el("p", { "class": "hint", "aria-live": "polite" });
    host.appendChild(el("div", { "class": "bg-filter" }, [
      el("span", {}, [el("label", { "for": sid, text: "Sök begrepp" }), sok]),
      el("span", {}, [el("label", { "for": mid, text: "Visa modul" }), sel])
    ]));
    host.appendChild(antal);
    var lista = el("dl", { "class": "bg-lista" });
    var rader = termer.map(function (b) {
      var dt = el("dt", { id: "b-" + b.t.toLowerCase().replace(/[^a-z0-9åäö]+/g, "-") , text: b.t });
      var dd = el("dd");
      dd.appendChild(el("p", { text: b.d }));
      if (b.m && b.m.length) {
        var p = el("p", { "class": "bg-moduler" }, ["Tas upp i "]);
        b.m.forEach(function (n, i) {
          var u = modUrl(n);
          if (i) p.appendChild(document.createTextNode(i === b.m.length - 1 ? " och " : ", "));
          p.appendChild(u ? el("a", { href: u, text: "Modul " + n }) : document.createTextNode("Modul " + n));
        });
        dd.appendChild(p);
      }
      lista.appendChild(dt); lista.appendChild(dd);
      var hay = (b.t + " " + b.d + " " + (b.s || "")).toLowerCase();
      return { b: b, dt: dt, dd: dd, hay: hay };
    });
    host.appendChild(lista);
    var tom = el("p", { "class": "notebox", hidden: true, text: "Inga begrepp matchar. Pröva ett kortare sökord." });
    host.appendChild(tom);

    function filter() {
      var q = sok.value.trim().toLowerCase(), m = sel.value, n = 0;
      rader.forEach(function (r) {
        var vis = (!q || r.hay.indexOf(q) > -1) && (!m || (r.b.m || []).indexOf(+m) > -1);
        r.dt.hidden = r.dd.hidden = !vis; if (vis) n += 1;
      });
      antal.textContent = n + " av " + rader.length + " begrepp visas.";
      tom.hidden = n > 0;
    }
    function fromHash() {
      var h = /^#m(\d+)$/.exec(location.hash);
      if (h && sel.querySelector('option[value="' + h[1] + '"]')) { sel.value = h[1]; filter(); }
    }
    sok.addEventListener("input", filter);
    sel.addEventListener("change", function () {
      filter();
      try { history.replaceState(null, "", sel.value ? "#m" + sel.value : location.pathname + location.search); } catch (e) {}
    });
    window.addEventListener("hashchange", fromHash);
    filter(); fromHash();
  }

  function init() {
    document.querySelectorAll("[data-sjalvskattning]").forEach(initSjalvskattning);
    document.querySelectorAll("[data-studieplan]").forEach(initStudieplan);
    document.querySelectorAll("[data-begrepp]").forEach(initBegrepp);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
