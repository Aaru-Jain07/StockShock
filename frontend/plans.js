/* STOCKSHOCK · plans.js — "My plans" in the command centre sidebar, the BriefReady way.
   At the top is always one empty "Untitled plan": your own, real one (at most one empty plan at a time).
   Pick what to pre-buy and a place, and it is named after them ("Goa · Hotels") and kept; + New plan opens a fresh one.
   Below it sit two sample plans, labelled as made up, that open the planner on a ready example.
   Plans are kept in this browser per account; opening one hands the planner its place the same way the landing does. */
(function () {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const t = (k, f) => (window.I18N ? I18N.t(k) : f) || f;
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const side = $("#side"), anchor = $("#sideQ");
  if (!side || !anchor) return;
  let who = "guest"; try { const u = JSON.parse(localStorage.getItem("ss_user") || "null"); if (u && u.email) who = String(u.email).toLowerCase(); } catch (e) {}
  const KEY = "ss_plans:" + who, AKEY = "ss_plan_on:" + who;
  const PLANNERS = ["flights", "hotels", "experiences"];
  const SAMPLES = [
    { id: "demo-1", demo: true, mod: "hotels", risk: "careful", sel: { dest: "goa", name: "Goa", cc: "IN", airport: "GOI" }, tk: "pl.d1", tf: "Goa · hotels for the holiday season", sk: "pl.d1s", sf: "Careful · sample" },
    { id: "demo-2", demo: true, mod: "flights", risk: "bold", sel: { dest: "dubai", name: "Dubai", cc: "AE", airport: "DXB" }, tk: "pl.d2", tf: "Dubai · seat blocks from Delhi", sk: "pl.d2s", sf: "Bold · sample" },
  ];
  const uid = () => "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const load = () => { try { const a = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(a) ? a.filter((p) => p && p.id && !p.demo) : []; } catch (e) { return []; } };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(plans)); } catch (e) {} };
  let plans = load();
  // always exactly one empty Untitled plan, first in the list (reuse an empty one, never a pile of them)
  const blanks = plans.filter((p) => !p.sel);
  plans = plans.filter((p) => p.sel);
  const blank = blanks[0] || { id: uid(), sel: null, updated: Date.now() };
  plans.sort((a, b) => (b.updated || 0) - (a.updated || 0)); plans.unshift(blank); save();
  let on = null; try { on = sessionStorage.getItem(AKEY); } catch (e) {}
  if (!on || !plans.concat(SAMPLES).some((p) => p.id === on)) on = blank.id;
  const setOn = (id) => { on = id; try { sessionStorage.setItem(AKEY, id); } catch (e) {} paint(); };
  const titleOf = (p) => (p.demo ? t(p.tk, p.tf) : p.sel ? `${p.sel.name} · ${t("mod." + p.mod, p.mod)}` : t("pl.untitled", "Untitled plan"));
  const subOf = (p) => (p.demo ? t(p.sk, p.sf) : p.sel ? [p.sel.airport, p.sel.cc].filter(Boolean).join(" · ") : t("pl.empty", "Empty · pick what to pre-buy"));

  // the list, between the filter box and today's places
  const box = el("div", "plans"), head = el("p", "side-k"), list = el("ul", "side-list plans-list");
  head.appendChild(el("span", null, t("pl.mine", "My plans")));
  box.append(head, list);
  anchor.parentNode.insertBefore(box, anchor);
  function row(p) {
    const li = el("li", p.demo ? "pl-demo" : p.sel ? "" : "pl-blank"), b = el("button", p.id === on ? "on" : ""); b.type = "button";
    b.append(el("span", null, titleOf(p)), el("small", null, subOf(p)));
    b.addEventListener("click", () => open(p)); li.appendChild(b);
    if (!p.demo && p.sel) {
      const x = el("button", "pl-x", "×"); x.type = "button"; x.title = t("pl.del", "Remove plan");
      x.setAttribute("aria-label", t("pl.del", "Remove plan"));
      x.addEventListener("click", (e) => { e.stopPropagation(); plans = plans.filter((q) => q !== p); if (!plans.some((q) => !q.sel)) plans.unshift({ id: uid(), sel: null, updated: Date.now() }); if (on === p.id) on = plans[0].id; save(); paint(); });   // the Untitled plan comes back if you remove your last one
      li.appendChild(x);
    }
    return li;
  }
  function paint() {
    head.firstChild.textContent = t("pl.mine", "My plans");
    list.textContent = "";
    plans.forEach((p) => list.appendChild(row(p)));
    list.appendChild(el("li", "pl-hdr", t("pl.samples", "Sample plans · made up to show every feature")));
    SAMPLES.forEach((p) => list.appendChild(row(p)));
  }
  function open(p) {
    setOn(p.id);
    if (!p.sel) { if (window.SS_SHELL && SS_SHELL.newPlan) SS_SHELL.newPlan(true); return; }
    try { sessionStorage.setItem("ss_handoff", JSON.stringify({ mod: p.mod, sel: p.sel, risk: p.risk })); } catch (e) {}
    side.classList.remove("open");
    const h = "#/console/" + p.mod;
    if (location.hash === h) dispatchEvent(new HashChangeEvent("hashchange")); else location.hash = h;
  }
  // + New plan opens the empty Untitled plan (made fresh if you've used it)
  const nb = $("#newPlan");
  if (nb) nb.addEventListener("click", () => {
    let b = plans.find((p) => !p.sel);
    if (!b) { b = { id: uid(), sel: null, updated: Date.now() }; plans.unshift(b); save(); }
    setOn(b.id);
  }, true);
  // a place picked in a planner: the Untitled plan becomes a real one named after it; a plan you opened follows your pick
  addEventListener("ss:pick", (e) => {
    const d = e.detail || {};
    if (!PLANNERS.includes(d.mod) || !d.sel) return;
    let p = plans.find((q) => q.id === on);
    if (!p || p.demo || !p.sel) p = p && !p.demo ? p : plans.find((q) => !q.sel) || null;
    if (!p) { p = { id: uid() }; plans.unshift(p); }
    Object.assign(p, { mod: d.mod, sel: d.sel, risk: d.risk, updated: Date.now() });
    plans = plans.filter((q) => q !== p); plans.unshift(p);   // newest first, like the brief list
    save(); setOn(p.id);
  });
  addEventListener("ss:lang", paint);
  paint();
  window.SS_PLANS = { list: () => plans.slice(), samples: SAMPLES };
})();
