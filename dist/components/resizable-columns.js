let M = 0;
function N(t) {
  return t.replace(/([a-z\d])([A-Z])/g, "$1-$2").replace(/[_\s.]+/g, "-").toLowerCase();
}
function D(t) {
  return typeof window.CSS?.escape == "function" ? window.CSS.escape(t) : t.replace(/[^a-zA-Z0-9_-]/g, (o) => `\\${o}`);
}
function O(t, o) {
  const l = `[data-villament-resizable="${t}"]`, p = [
    // The zone under the pointer: the cursor, and a line on the border
    // that would move (the side is physical - the module works it out
    // from the cell's own direction).
    `${l} th[data-villament-resize-edge], ${l} th[data-villament-resize-edge] * { cursor: col-resize !important; }`,
    `${l} th[data-villament-resize-edge="right"] { box-shadow: inset -2px 0 0 0 var(--primary-500); }`,
    `${l} th[data-villament-resize-edge="left"] { box-shadow: inset 2px 0 0 0 var(--primary-500); }`
  ];
  for (const [d, s] of Object.entries(o)) {
    const c = D(N(d)), a = `${s}px`;
    p.push(
      `${l} th.fi-ta-header-cell-${c}, ${l} td.fi-ta-cell-${c}, ${l} td[data-villament-column="${D(d)}"] { width: ${a} !important; min-width: ${a} !important; max-width: ${a} !important; overflow: hidden; text-overflow: ellipsis; }`
    );
  }
  return p.join(`
`);
}
function Z(t, o) {
  const l = o.minWidth ?? 40, p = o.maxWidth ?? 1200, d = `v${++M}`, s = { ...o.widths ?? {} }, c = /* @__PURE__ */ new Map();
  for (const e of o.columns ?? []) {
    const n = `fi-ta-header-cell-${N(e)}`;
    c.has(n) || c.set(n, e);
  }
  const a = document.createElement("style");
  a.setAttribute("data-villament-resizable-styles", ""), t.setAttribute("data-villament-resizable", d), t.appendChild(a);
  function v() {
    a.textContent = O(d, s);
  }
  v();
  function L(e) {
    if (!e)
      return null;
    for (const n of e.classList) {
      const i = c.get(n);
      if (i !== void 0)
        return i;
    }
    return null;
  }
  function h(e) {
    const i = (e.target instanceof Element ? e.target : null)?.closest("th") ?? null;
    if (!i || !t.contains(i) || !i.closest("thead"))
      return null;
    const m = i.getBoundingClientRect(), k = getComputedStyle(i).direction === "rtl", S = e.clientX - m.left, R = m.right - e.clientX, W = k ? S : R, X = k ? R : S;
    if (W <= 6) {
      const f = L(i);
      return f === null ? null : { cell: i, key: f, hovered: i, side: k ? "left" : "right" };
    }
    if (X <= 6) {
      const f = i.previousElementSibling, B = L(f);
      return B === null ? null : { cell: f, key: B, hovered: i, side: k ? "right" : "left" };
    }
    return null;
  }
  let g = null;
  function b(e, n) {
    g && g !== e && g.removeAttribute("data-villament-resize-edge"), g = e, e?.setAttribute("data-villament-resize-edge", n);
  }
  let r = null, y = 0, u = !1;
  function $() {
    o.onChange?.({ ...s });
  }
  function E(e) {
    if (r) {
      const i = (e.clientX - r.startX) * r.direction, m = Math.round(Math.min(p, Math.max(l, r.startWidth + i)));
      m !== s[r.key] && (r.moved = !0, s[r.key] = m, cancelAnimationFrame(y), y = requestAnimationFrame(v));
      return;
    }
    const n = h(e);
    b(n?.hovered ?? null, n?.side);
  }
  function z(e) {
    if (e.button !== 0)
      return;
    u = !1;
    const n = h(e);
    n && (e.preventDefault(), e.stopPropagation(), r = {
      key: n.key,
      startX: e.clientX,
      startWidth: n.cell.getBoundingClientRect().width,
      direction: getComputedStyle(n.cell).direction === "rtl" ? -1 : 1,
      moved: !1
    }, document.documentElement.style.setProperty("user-select", "none"), document.documentElement.style.setProperty("cursor", "col-resize"), document.addEventListener("pointermove", E, !0), document.addEventListener("pointerup", w, !0), document.addEventListener("pointercancel", w, !0));
  }
  function C() {
    document.documentElement.style.removeProperty("user-select"), document.documentElement.style.removeProperty("cursor"), document.removeEventListener("pointermove", E, !0), document.removeEventListener("pointerup", w, !0), document.removeEventListener("pointercancel", w, !0);
  }
  function w() {
    const e = r;
    r = null, C(), cancelAnimationFrame(y), v(), e && (u = !0, setTimeout(() => {
      u = !1;
    }, 50)), e?.moved && $();
  }
  function x(e) {
    (u || h(e)) && (u = !1, e.preventDefault(), e.stopPropagation());
  }
  function A(e) {
    const n = h(e);
    n && (e.preventDefault(), e.stopPropagation(), n.key in s && (delete s[n.key], v(), $()));
  }
  function P() {
    r || b(null);
  }
  return t.addEventListener("pointermove", E), t.addEventListener("pointerleave", P), t.addEventListener("pointerdown", z, !0), t.addEventListener("click", x, !0), t.addEventListener("dblclick", A, !0), {
    widths: () => ({ ...s }),
    destroy() {
      r = null, C(), cancelAnimationFrame(y), b(null), t.removeEventListener("pointermove", E), t.removeEventListener("pointerleave", P), t.removeEventListener("pointerdown", z, !0), t.removeEventListener("click", x, !0), t.removeEventListener("dblclick", A, !0), t.removeAttribute("data-villament-resizable"), a.remove();
    }
  };
}
export {
  Z as attach,
  O as buildCss,
  N as kebab
};
