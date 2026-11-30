function N(s, o, m, c = null) {
  if (c === null)
    return { ...s, [o]: m };
  if (!Object.hasOwn(s, c))
    return s;
  const f = {};
  for (const [b, g] of Object.entries(s))
    f[b] = g, b === c && (f[o] = m);
  return f;
}
function q(s, o) {
  const m = { ...s };
  return delete m[o], m;
}
function j(s, o, m) {
  return Object.hasOwn(s, o) ? { ...s, [m]: w(s[o]) } : s;
}
function F(s, o, m) {
  const c = Object.keys(s), f = c.indexOf(o), b = m === "up" ? f - 1 : f + 1;
  return f === -1 || b < 0 || b >= c.length ? s : ([c[f], c[b]] = [c[b], c[f]], _(s, c));
}
function _(s, o) {
  if (o.some((c) => !Object.hasOwn(s, c)))
    return s;
  const m = {};
  for (const c of o)
    m[c] = s[c];
  for (const [c, f] of Object.entries(s))
    Object.hasOwn(m, c) || (m[c] = f);
  return m;
}
function T(s, o, m, c = null) {
  const f = [];
  let b = "";
  return s.forEach(({ token: g, hash: e }, t) => {
    const n = t === 0 && c !== null ? c : o();
    t === 0 && (b = n), f.push([g, n], [e, m(n)]);
  }), { key: b, replacements: f };
}
function A(s, o) {
  return o.reduce((m, [c, f]) => m.split(c).join(f), s);
}
function D(s, o) {
  return JSON.parse(A(JSON.stringify(s), o));
}
function C(s, o) {
  return o == null || s < o;
}
function w(s) {
  return s === void 0 ? void 0 : JSON.parse(JSON.stringify(s));
}
function B(s) {
  return !s || Array.isArray(s) ? Array.isArray(s) ? { ...w(s) } : {} : w(s);
}
function W(s = globalThis.crypto) {
  if (typeof s?.randomUUID == "function")
    return s.randomUUID();
  const o = s.getRandomValues(new Uint8Array(16));
  o[6] = o[6] & 15 | 64, o[8] = o[8] & 63 | 128;
  const m = Array.from(o, (c) => c.toString(16).padStart(2, "0")).join("");
  return `${m.slice(0, 8)}-${m.slice(8, 12)}-${m.slice(12, 16)}-${m.slice(16, 20)}-${m.slice(20)}`;
}
function J(s) {
  const o = new TextEncoder().encode(s), m = o.length, c = new Uint32Array(((m + 8 >>> 6) + 1) * 16);
  for (let l = 0; l < m; l++)
    c[l >> 2] |= o[l] << l % 4 * 8;
  c[m >> 2] |= 128 << m % 4 * 8, c[c.length - 2] = m * 8 >>> 0, c[c.length - 1] = Math.floor(m / 536870912);
  const f = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21], b = Array.from({ length: 64 }, (l, r) => Math.floor(Math.abs(Math.sin(r + 1)) * 4294967296) >>> 0);
  let g = 1732584193, e = 4023233417, t = 2562383102, n = 271733878;
  for (let l = 0; l < c.length; l += 16) {
    let r = g, i = e, a = t, u = n;
    for (let h = 0; h < 64; h++) {
      const p = h >> 4;
      let d, v;
      p === 0 ? (d = i & a | ~i & u, v = h) : p === 1 ? (d = u & i | ~u & a, v = (5 * h + 1) % 16) : p === 2 ? (d = i ^ a ^ u, v = (3 * h + 5) % 16) : (d = a ^ (i | ~u), v = 7 * h % 16);
      const y = r + d + b[h] + c[l + v] >>> 0, E = f[p * 4 + h % 4];
      r = u, u = a, a = i, i = i + (y << E | y >>> 32 - E) >>> 0;
    }
    g = g + r >>> 0, e = e + i >>> 0, t = t + a >>> 0, n = n + u >>> 0;
  }
  return [g, e, t, n].map((l) => Array.from({ length: 4 }, (r, i) => (l >>> i * 8 & 255).toString(16).padStart(2, "0")).join("")).join("");
}
const I = ":scope > template[data-villament-repeater-template]", R = "data-villament-repeater-action", K = ':scope > ul.fi-fo-repeater-items, :scope > ul.fi-fo-simple-repeater-items, :scope > table > tbody[x-ref="reorderItems"]', O = ":scope > .fi-fo-repeater-add, :scope > .fi-fo-simple-repeater-add, :scope > .fi-fo-table-repeater-add", X = ".fi-fo-repeater-item-header-end-actions, .fi-fo-simple-repeater-item-actions, .fi-fo-table-repeater-actions", x = "[data-reorder-direction], [x-sortable-handle]", z = ":scope > .fi-fo-repeater-item-content, :scope > .fi-fo-simple-repeater-item-content", S = "data-villament-repeater-pending", L = ":scope > template[data-villament-repeater-slot]", V = {
  generateKey: () => W(),
  // Filament's own md5 when its `support` bundle exposes it (it always
  // does), ours otherwise: never the raw value, or the ids the browser
  // derives would stop matching the ones the server rendered.
  hash: (s) => typeof globalThis.jsMd5 == "function" ? globalThis.jsMd5(s) : J(s)
}, Y = {
  /**
   * @param {any} el
   * @param {any} toEl
   * @param {() => void} childrenOnly
   * @param {() => void} skip
   * @param {() => void} [skipChildren]
   */
  updating(s, o, m, c, f) {
    if (typeof s?.hasAttribute == "function") {
      if (s.__livewire_ignore === !0)
        return c();
      if (s.__livewire_ignore_self === !0 && m(), s.__livewire_ignore_children === !0)
        return f?.();
    }
  },
  /**
   * @param {any} el
   * @returns {?string|undefined}
   */
  key(s) {
    if (typeof s?.hasAttribute == "function")
      return s.hasAttribute("wire:id") ? s.getAttribute("wire:id") : s.hasAttribute("wire:key") ? s.getAttribute("wire:key") : s.id;
  },
  lookahead: !1
};
function G(s, o) {
  const m = globalThis.Alpine?.morph;
  if (typeof m == "function") {
    m(s, o, Y);
    return;
  }
  s.replaceWith(o);
}
function Q(s, o = V) {
  return function(c) {
    const f = s(c), { statePath: b, message: g } = c;
    return {
      ...f,
      /** @type {?(event: MouseEvent) => void} */
      villamentClickListener: null,
      /** @type {?() => void} */
      villamentRemoveMessageHook: null,
      /** @type {?(event: PointerEvent) => void} */
      villamentPressListener: null,
      /**
       * The control the pointer went down on, until its click.
       *
       * @type {?HTMLElement}
       */
      villamentPressed: null,
      /**
       * This component's Livewire messages still in flight.
       *
       * @type {Set<any>}
       */
      villamentInFlight: /* @__PURE__ */ new Set(),
      init() {
        f.init?.call(this), this.villamentClickListener = (e) => this.villamentHandleClick(e), this.$root.addEventListener("click", this.villamentClickListener, !0), this.villamentPressListener = (e) => {
          this.villamentPressed = e.target instanceof Element ? e.target.closest(`[${R}]`) : null;
        }, this.$root.addEventListener("pointerdown", this.villamentPressListener, !0), (this.$nextTick ?? ((e) => e()))(() => this.villamentSyncRows()), this.villamentRemoveMessageHook = globalThis.Livewire?.interceptMessage?.(({ message: e, onSuccess: t, onFinish: n, onCancel: l }) => {
          if (e.component.id !== this.$wire.$id)
            return;
          this.villamentInFlight.add(e);
          const r = () => this.villamentInFlight.delete(e);
          n?.(r), l?.(r), t(({ onMorphed: i }) => i(() => {
            this.$root.isConnected && this.villamentSyncRows();
          }));
        }) ?? null;
      },
      destroy() {
        f.destroy?.call(this), this.$root.removeEventListener("click", this.villamentClickListener, !0), this.$root.removeEventListener("pointerdown", this.villamentPressListener, !0), this.villamentRemoveMessageHook?.();
      },
      /**
       * Drag reorder. Sortable has already moved the element; stock
       * would now call the server's `reorder` action.
       *
       * @param {CustomEvent & { target: any }} event
       */
      reorder(e) {
        if (!this.villamentMeta()?.actions?.reorder)
          return f.reorder?.call(this, e);
        if (e.target !== this.villamentList())
          return;
        const t = e.target.sortable?.toArray?.() ?? this.villamentItemElements().map((n) => n.getAttribute("x-sortable-item"));
        this.villamentWrite(_(this.villamentRead(), t)), this.villamentRefresh(), this.finish?.();
      },
      /**
       * @param {MouseEvent} event
       */
      villamentHandleClick(e) {
        const t = this.villamentPressedControl(e), n = (
          /** @type {?HTMLElement} */
          (e.target instanceof Element ? e.target.closest(`[${R}]`) : null) ?? t
        );
        !n || !this.villamentOwns(n) || (e.preventDefault(), e.stopPropagation(), !this.villamentIsDisabled(n) && this.villamentRun(n.getAttribute(R), n));
      },
      /**
       * The control a click was MEANT for, when it landed beside it.
       *
       * Pressing a button blurs the field before it; a field with
       * `live(onBlur: true)` sends its request then, and while that
       * request is in flight Filament marks every action button busy
       * (`wire:loading.class="fi-disabled"`), which is
       * `pointer-events: none`. The pointer comes up on the element
       * under the button, so the click is dispatched at the nearest
       * element holding both ends of the press — the button's
       * wrapper — and named no control: a person typing a name and
       * pressing "add" had to press twice. The press is remembered on
       * `pointerdown`, before the blur, and honoured when the click
       * that ended it landed on an ancestor of that control, inside
       * the control's own box.
       *
       * @param {MouseEvent} event
       * @returns {?HTMLElement}
       */
      villamentPressedControl(e) {
        const t = this.villamentPressed;
        if (this.villamentPressed = null, !t?.isConnected || !(e.target instanceof Element) || !e.target.contains(t))
          return null;
        const n = t.getBoundingClientRect();
        return e.clientX >= n.left && e.clientX <= n.right && e.clientY >= n.top && e.clientY <= n.bottom ? t : null;
      },
      /**
       * Whether the control is really disabled, not merely busy.
       *
       * Filament's action buttons carry `wire:loading.attr="aria-disabled"`
       * (and `wire:loading.class="fi-disabled"`): while ANY request of
       * the component is in flight they read as disabled. Stock's
       * click is a Livewire request queued behind that one, so a press
       * still counts; ours runs in the browser and needs no wait at
       * all. The case that matters: a field with `live(onBlur: true)`
       * is typed into and "add" is pressed — the press blurs the field,
       * its request starts before the click lands, and refusing the
       * busy button swallowed the press.
       *
       * Really disabled is `disabled` (stock's disabled button, and
       * ours from `villamentRefresh()`), or `aria-disabled` while no
       * request explains it (a disabled button with a tooltip, which
       * Filament renders without `disabled`).
       *
       * @param {HTMLElement} control
       * @returns {boolean}
       */
      villamentIsDisabled(e) {
        return e.hasAttribute("disabled") ? !0 : e.getAttribute("aria-disabled") !== "true" ? !1 : !(e.hasAttribute("wire:loading.attr") && this.villamentInFlight.size > 0);
      },
      /**
       * @param {?string} operation
       * @param {HTMLElement} control
       */
      villamentRun(e, t) {
        const l = this.villamentItemOf(t)?.getAttribute("x-sortable-item") ?? null;
        switch (e) {
          case "add":
            return this.villamentAdd(null);
          case "addBetween":
            return this.villamentAdd(this.villamentItemBefore(t)?.getAttribute("x-sortable-item") ?? null, !0);
          case "delete":
            return l && this.villamentDelete(l);
          case "clone":
            return l && this.villamentClone(l);
          case "moveUp":
            return l && this.villamentMove(l, "up", t);
          case "moveDown":
            return l && this.villamentMove(l, "down", t);
        }
      },
      /**
       * @param {?string} afterKey
       * @param {boolean} [isBetween]
       */
      villamentAdd(e, t = !1) {
        const n = this.villamentMeta(), l = this.villamentRead();
        if (!n || t && e === null || !C(Object.keys(l).length, n.maxItems))
          return;
        const { key: r, replacements: i } = T(n.tokens, o.generateKey, o.hash);
        this.villamentWrite(N(l, r, D(n.state, i), e));
        const a = this.villamentItemFromTemplate(i);
        return a && (this.villamentMarkRendered(a, r, n), this.villamentInsert(a, e)), this.villamentRefresh(), r;
      },
      /**
       * @param {string} key
       */
      villamentDelete(e) {
        this.villamentWrite(q(this.villamentRead(), e)), this.villamentItemElement(e)?.remove(), this.villamentRefresh();
      },
      /**
       * @param {string} key
       */
      villamentClone(e) {
        const t = this.villamentMeta(), n = this.villamentRead();
        if (!t || !Object.hasOwn(n, e) || !C(Object.keys(n).length, t.maxItems))
          return;
        const { key: l, replacements: r } = T(t.tokens, o.generateKey, o.hash);
        this.villamentWrite(j(n, e, l));
        const i = this.villamentItemFromTemplate(r);
        return i && (this.villamentMarkRendered(i, l, t), this.villamentInsert(i, null)), this.villamentRefresh(), l;
      },
      /**
       * @param {string} key
       * @param {'up' | 'down'} direction
       * @param {?HTMLElement} [control]
       */
      villamentMove(e, t, n = null) {
        const l = this.villamentRead(), r = F(l, e, t);
        if (r === l)
          return;
        const i = n !== null && document.activeElement === n, a = this.villamentItemElements().map((v) => v.getAttribute("x-sortable-item")), u = Object.keys(l), h = a.length === u.length && a.every((v, y) => v === u[y]);
        this.villamentWrite(r);
        const p = this.villamentItemElement(e), d = this.villamentList();
        if (!h)
          this.villamentReconcileOrder();
        else if (p && d) {
          const v = this.villamentItemElements(), y = v.indexOf(p);
          t === "up" ? d.insertBefore(p, v[y - 1]) : d.insertBefore(p, v[y + 1].nextSibling);
        }
        this.villamentRefresh(), this.villamentAnnounceMove(e), i && p && this.villamentRestoreFocus(p, t);
      },
      // ---- state ---------------------------------------------------
      /** @returns {Record<string, any>} */
      villamentRead() {
        return B(this.$wire.get(b));
      },
      /**
       * Deferred: no request now. The next commit — a save, a live
       * field, a `callSchemaComponentMethod()` from a searchable
       * select in the new row — carries it before its own call.
       *
       * @param {Record<string, any>} items
       */
      villamentWrite(e) {
        this.$wire.set(b, e, !1);
      },
      // ---- template ------------------------------------------------
      /**
       * This repeater's template: its own, or — for a repeater nested in
       * a row of another `ClientRepeater` — the copy the ancestor's
       * template carries, re-keyed for this row.
       *
       * @returns {?HTMLTemplateElement}
       */
      villamentTemplate() {
        return M(this.$root);
      },
      /** @returns {?TemplateMeta} */
      villamentMeta() {
        const e = this.villamentTemplatePart("script[data-villament-repeater-meta]");
        if (!e)
          return null;
        try {
          return JSON.parse(e.textContent ?? "");
        } catch {
          return null;
        }
      },
      /**
       * @param {string} selector
       * @returns {?Element}
       */
      villamentTemplatePart(e) {
        return [...this.villamentTemplate()?.content.children ?? []].find((t) => t.matches(e)) ?? null;
      },
      /**
       * The template's item: an `<li>`, or — `table()` — the `<tr>` in
       * its own nested template (where the HTML parser keeps it).
       *
       * @returns {?HTMLElement}
       */
      villamentTemplateItem() {
        return H(this.villamentTemplate());
      },
      /**
       * @param {string} selector
       * @returns {?string}
       */
      villamentNestedTemplateHtml(e) {
        const t = (
          /** @type {?HTMLTemplateElement} */
          this.villamentTemplatePart(e)
        );
        return t ? t.innerHTML : null;
      },
      /**
       * @param {Array<[string, string]>} replacements
       * @returns {?Element}
       */
      villamentItemFromTemplate(e) {
        const t = this.villamentTemplateItem();
        return t ? this.villamentParse(A(t.outerHTML, e)) : null;
      },
      /**
       * Parsed through a fresh `<template>`, so nothing initializes
       * before the element is in the document; Alpine (and with it
       * every `wire:*` directive) picks it up from its mutation
       * observer once it is inserted.
       *
       * @param {string} html
       * @returns {?Element}
       */
      villamentParse(e) {
        const t = document.createElement("template");
        return t.innerHTML = e.trim(), t.content.firstElementChild;
      },
      // ---- DOM -----------------------------------------------------
      /**
       * @param {Element} element
       * @returns {boolean}
       */
      villamentOwns(e) {
        return e.closest("[data-reorder-owner]") === this.$root;
      },
      /** @returns {?HTMLElement} */
      villamentList() {
        return this.$root.querySelector(K);
      },
      /** @returns {HTMLElement[]} */
      villamentItemElements() {
        const e = this.villamentList();
        return e ? (
          /** @type {HTMLElement[]} */
          [...e.children].filter((t) => t.hasAttribute("x-sortable-item"))
        ) : [];
      },
      /**
       * @param {string} key
       * @returns {?HTMLElement}
       */
      villamentItemElement(e) {
        return this.villamentItemElements().find((t) => t.getAttribute("x-sortable-item") === e) ?? null;
      },
      /**
       * @param {Element} control
       * @returns {?HTMLElement}
       */
      villamentItemOf(e) {
        const t = this.villamentList();
        let n = e.closest("[x-sortable-item]");
        for (; n && n.parentElement !== t; )
          n = n.parentElement?.closest("[x-sortable-item]") ?? null;
        return (
          /** @type {?HTMLElement} */
          n
        );
      },
      /**
       * The item an "add between" separator follows.
       *
       * @param {Element} control
       * @returns {?Element}
       */
      villamentItemBefore(e) {
        const t = this.villamentList();
        let n = e.closest("li");
        for (; n && n.parentElement !== t; )
          n = n.parentElement?.closest("li") ?? null;
        let l = n?.previousElementSibling ?? null;
        for (; l && !l.hasAttribute("x-sortable-item"); )
          l = l.previousElementSibling;
        return l;
      },
      /**
       * @param {Element} element
       * @param {?string} afterKey
       */
      villamentInsert(e, t) {
        const n = this.villamentEnsureList();
        if (!n)
          return;
        const l = t === null ? null : this.villamentItemElement(t);
        l ? n.insertBefore(e, l.nextSibling) : n.appendChild(e);
      },
      /**
       * Stock renders no `<ul>` at all for an empty repeater.
       *
       * @returns {?HTMLElement}
       */
      villamentEnsureList() {
        const e = this.villamentList();
        if (e)
          return e;
        const t = this.villamentTemplatePart("table"), n = t ?? this.villamentTemplatePart("ul");
        if (!n)
          return null;
        const l = (
          /** @type {HTMLElement} */
          n.cloneNode(t !== null)
        );
        return this.$root.insertBefore(l, this.villamentChromeAnchor(O)), t ? l.querySelector("tbody") : l;
      },
      /**
       * Where stock's chrome after the list starts: the add button,
       * then the reordering descriptions.
       *
       * @param {string} [selector]
       * @returns {?Element}
       */
      villamentChromeAnchor(e = "") {
        return (e ? this.$root.querySelector(e) : null) ?? this.$root.querySelector(":scope > span[data-reorder-description]");
      },
      /**
       * Brings everything stock re-renders after a structural action
       * back in line with the item list: the empty-list case, the
       * separators, first/last move buttons, item numbers, the clone
       * and add buttons at `maxItems`, collapse/expand-all, and the
       * screen-reader position descriptions.
       */
      villamentRefresh() {
        const e = this.villamentMeta();
        if (!e)
          return;
        let t = this.villamentItemElements();
        const n = t.length, l = !C(n, e.maxItems);
        if (n === 0) {
          const r = this.villamentList();
          (r?.closest("table") ?? r)?.remove();
        }
        this.villamentRefreshSeparators(t, l), t = this.villamentItemElements(), e.layout === "table" && e.reorderColumn && this.villamentRefreshReorderColumn(t, e), t.forEach((r, i) => {
          const a = r.getAttribute("x-sortable-item") ?? "";
          this.villamentSetDisabled(this.villamentControl(r, "moveUp"), i === 0), this.villamentSetDisabled(this.villamentControl(r, "moveDown"), i === n - 1), e.hasItemNumbers && this.villamentNumber(r, i + 1), e.actions.clone && this.villamentRefreshClone(r, a, e, l);
        }), e.actions.add && this.villamentRefreshAdd(l), this.$root.querySelector(":scope > .fi-fo-repeater-actions")?.classList.toggle("fi-hidden", n < 2), this.villamentRefreshDescriptions(t, e), this.$root.dataset.reorderItems = JSON.stringify(t.map((r) => r.getAttribute("x-sortable-item"))), this.updateHandles?.();
      },
      /**
       * @param {HTMLElement[]} items
       * @param {boolean} isFull
       */
      villamentRefreshSeparators(e, t) {
        const n = this.villamentList();
        if (!n)
          return;
        for (const i of [...n.children])
          i.hasAttribute("x-sortable-item") || i.remove();
        const l = this.villamentNestedTemplateHtml(`template[data-villament-repeater-separator="${t ? "full" : "addable"}"]`), r = this.villamentMeta()?.token ?? "";
        l && e.slice(0, -1).forEach((i) => {
          const a = this.villamentParse(A(l, [[r, i.getAttribute("x-sortable-item") ?? ""]]));
          a && n.insertBefore(a, i.nextSibling);
        });
      },
      /**
       * @param {HTMLElement} item
       * @param {string} operation
       * @returns {?HTMLElement}
       */
      villamentControl(e, t) {
        return [...e.querySelectorAll(`[${R}="${t}"]`)].find((n) => this.villamentItemOf(n) === e) ?? null;
      },
      /**
       * Stock's disabled icon button: `disabled`, `aria-disabled` and
       * `fi-disabled`, all three.
       *
       * @param {?HTMLElement} control
       * @param {boolean} isDisabled
       */
      villamentSetDisabled(e, t) {
        e && (t ? (e.setAttribute("disabled", "disabled"), e.setAttribute("aria-disabled", "true")) : (e.removeAttribute("disabled"), e.removeAttribute("aria-disabled")), e.classList.toggle("fi-disabled", t));
      },
      /**
       * `itemNumbers()`: the heading reads "<label> <n>".
       *
       * @param {HTMLElement} item
       * @param {number} position
       */
      villamentNumber(e, t) {
        const n = [...e.querySelectorAll(".fi-fo-repeater-item-header-label")].find((r) => this.villamentItemOf(r) === e);
        if (!n)
          return;
        const l = (n.textContent ?? "").trim().replace(/\s+\d+$/, "");
        n.textContent = `${l} ${t}`;
      },
      /**
       * Stock hides the clone button at `maxItems` (`isCloneable()`).
       *
       * @param {HTMLElement} item
       * @param {string} key
       * @param {TemplateMeta} meta
       * @param {boolean} isFull
       */
      villamentRefreshClone(e, t, n, l) {
        const r = this.villamentControl(e, "clone");
        if (l) {
          r?.parentElement?.remove();
          return;
        }
        if (r)
          return;
        const a = this.villamentTemplateItem()?.querySelector(`[${R}="clone"]`)?.parentElement, u = [...e.querySelectorAll(X)].filter((v) => this.villamentItemOf(v) === e && !v.querySelector(x)).at(-1);
        if (!a || !u)
          return;
        const h = this.villamentParse(A(a.outerHTML, this.villamentRowReplacements(n, t))), d = this.villamentControl(e, "delete")?.parentElement ?? null ?? u.querySelector(":scope > .fi-fo-repeater-item-header-collapsible-actions");
        h && u.insertBefore(h, d);
      },
      /**
       * The placeholder key, and the md5 Filament derives a11y ids from,
       * both swapped for `key`: what a piece of the template needs to
       * belong to one row.
       *
       * @param {TemplateMeta} meta
       * @param {string} key
       * @returns {Array<[string, string]>}
       */
      villamentRowReplacements(e, t) {
        const n = e.tokens?.[0]?.hash;
        return n ? [[e.token, t], [n, o.hash(t)]] : [[e.token, t]];
      },
      /**
       * `table()` renders a leading reorder column — a header cell and
       * one cell per row — only while there are two rows or more
       * (`$hasReorderColumn`). Adds or drops it as stock's re-render
       * would, from the template (rendered with two rows).
       *
       * @param {HTMLElement[]} items
       * @param {TemplateMeta} meta
       */
      villamentRefreshReorderColumn(e, t) {
        const n = this.villamentList()?.closest("table"), l = this.villamentTemplatePart("table"), r = this.villamentTemplateItem(), i = n?.querySelector(":scope > thead > tr"), a = l?.querySelector(":scope > thead > tr");
        if (!i || !a || !r)
          return;
        const u = e.length > 1, h = i.children.length === a.children.length;
        u && !h ? i.insertBefore(a.firstElementChild.cloneNode(!0), i.firstElementChild) : !u && h && i.firstElementChild?.remove();
        const p = (d) => d?.tagName === "TD" && d.querySelector(`:scope > .fi-fo-table-repeater-actions :is(${x})`) !== null;
        for (const d of e) {
          const v = p(d.firstElementChild);
          if (u && !v) {
            const y = d.getAttribute("x-sortable-item") ?? "", E = this.villamentParse(A(r.firstElementChild.outerHTML, this.villamentRowReplacements(t, y)));
            E && d.insertBefore(E, d.firstElementChild);
          } else !u && v && d.firstElementChild.remove();
        }
      },
      /**
       * Stock omits the add button at `maxItems` (`isAddable()`).
       *
       * @param {boolean} isFull
       */
      villamentRefreshAdd(e) {
        const t = this.$root.querySelector(O);
        if (e) {
          t?.remove();
          return;
        }
        if (t)
          return;
        const n = this.villamentNestedTemplateHtml("template[data-villament-repeater-add]"), l = n ? this.villamentParse(n) : null;
        l && this.$root.insertBefore(l, this.villamentChromeAnchor());
      },
      /**
       * Rebuilds stock's `getReorderingDescriptionHtml()`: one hidden
       * span per item that the move buttons' `aria-describedby` names.
       *
       * @param {HTMLElement[]} items
       * @param {TemplateMeta} meta
       */
      villamentRefreshDescriptions(e, t) {
        const n = [...this.$root.querySelectorAll(":scope > span[data-reorder-description]")], l = new Map(n.map((a) => [a.getAttribute("data-reorder-description"), a.getAttribute("data-reorder-label")])), i = this.villamentTemplatePart("span[data-reorder-description]")?.getAttribute("data-reorder-label") ?? "";
        n.forEach((a) => a.remove()), e.forEach((a, u) => {
          const h = a.getAttribute("x-sortable-item") ?? "", p = l.get(h) ?? i, d = document.createElement("span");
          d.className = "fi-sr-only", d.setAttribute("data-reorder-description", h), d.setAttribute("data-reorder-label", p), d.id = `${this.$root.id}-item-${o.hash(h)}`, d.textContent = t.positionMessage.replace(/:label|:position|:count/g, (v) => ({
            ":label": p,
            ":position": String(u + 1),
            ":count": String(e.length)
          })[v] ?? v), this.$root.appendChild(d);
        });
      },
      /**
       * The same live-region message stock's `reconcile()` sets.
       *
       * @param {string} key
       */
      villamentAnnounceMove(e) {
        const t = this.$root.querySelector(':scope > [x-ref="reorderStatus"]'), n = this.villamentItemElements().map((r) => r.getAttribute("x-sortable-item")), l = [...this.$root.querySelectorAll(":scope > span[data-reorder-description]")].find((r) => r.getAttribute("data-reorder-description") === e);
        !t || !g || !l || (t.textContent = g.replace(/:label|:position|:count/g, (r) => ({
          ":label": l.getAttribute("data-reorder-label") ?? "",
          ":position": String(n.indexOf(e) + 1),
          ":count": String(n.length)
        })[r] ?? r));
      },
      // ---- client rendering ----------------------------------------
      /**
       * Brings every row's content in line with the server: fills the
       * rows the server sent as pending shells, places the server
       * units from each row's slot, and draws validation errors.
       */
      villamentSyncRows() {
        const e = this.villamentMeta();
        if (this.villamentReconcileMembership(e), this.villamentReconcileOrder(), !e?.rendering)
          return;
        const t = this.villamentErrors();
        for (const n of this.villamentItemElements())
          this.villamentSyncRow(n, e, t);
      },
      /**
       * The rows must be the state's items, no more and no fewer. They
       * drift apart when the DOM and the state are restored from
       * different moments: Livewire's back button (`wire:navigate`)
       * puts back the DOM as it was left, rows the browser added
       * included, but the component's state from the last server
       * snapshot, where a deferred add never arrived. A row with no
       * item goes; an item with no row gets one from the template.
       *
       * @param {?TemplateMeta} meta
       */
      villamentReconcileMembership(e) {
        const t = this.villamentRead(), n = Object.keys(t);
        let l = !1;
        for (const i of this.villamentItemElements())
          n.includes(i.getAttribute("x-sortable-item") ?? "") || (i.remove(), l = !0);
        const r = new Set(this.villamentItemElements().map((i) => i.getAttribute("x-sortable-item")));
        for (const [i, a] of n.entries()) {
          if (r.has(a) || !e)
            continue;
          const { replacements: u } = T(e.tokens, o.generateKey, o.hash, a), h = this.villamentItemFromTemplate(u);
          h && (this.villamentMarkRendered(h, a, e), this.villamentInsert(h, i === 0 ? null : n[i - 1]), i === 0 && this.villamentList()?.insertBefore(h, this.villamentList()?.firstElementChild ?? null), l = !0);
        }
        l && this.villamentRefresh();
      },
      /**
       * A drag that lands while a request is in flight keeps its new
       * order in the state (Livewire only patches what the server
       * changed), but the response's morph puts the rows back in the
       * order that request saw. Re-applies the state's order; the next
       * request carries it to the server.
       */
      villamentReconcileOrder() {
        const e = this.villamentList(), t = this.villamentItemElements(), n = t.map((i) => i.getAttribute("x-sortable-item")), l = Object.keys(this.villamentRead()), r = n.length === l.length && l.every((i) => n.includes(i));
        if (!(!e || !r || n.every((i, a) => i === l[a]))) {
          for (const i of l)
            e.appendChild(t[n.indexOf(i)]);
          this.villamentRefresh();
        }
      },
      /**
       * @param {HTMLElement} item
       * @param {TemplateMeta} meta
       * @param {Record<string, string[]>} errors
       */
      villamentSyncRow(e, t, n) {
        const l = e.getAttribute("x-sortable-item") ?? "", r = this.villamentContentOf(e);
        if (r) {
          if (this.villamentIsPending(r))
            this.villamentFillContent(r, l, t), r.removeAttribute(S);
          else if (!r.__villamentAdopted) {
            this.villamentAdopt(e, r, l, t, n);
            return;
          }
          this.villamentApplySlot(e, r, l), this.villamentApplyErrors(r, l, t, n);
        }
      },
      /**
       * @param {HTMLElement} item
       * @returns {?HTMLElement}
       */
      villamentContentOf(e) {
        return e.tagName === "TR" ? e : e.querySelector(z);
      },
      /**
       * @param {HTMLElement} content
       * @returns {boolean}
       */
      villamentIsPending(e) {
        return e.tagName === "TR" ? e.querySelector(`:scope > td[${S}]`) !== null : e.hasAttribute(S);
      },
      /**
       * The template item's content, with this row's key. Nested
       * placeholder keys (in a server unit's provisional markup) get
       * fresh ones; the row's slot replaces those units anyway.
       *
       * @param {HTMLElement} content
       * @param {string} key
       * @param {TemplateMeta} meta
       */
      villamentFillContent(e, t, n) {
        const l = (
          /** @type {?HTMLElement} */
          this.villamentTemplateItem()
        ), r = l ? this.villamentContentOf(l) : null;
        if (!r)
          return;
        const { replacements: i } = T(n.tokens, o.generateKey, o.hash, t);
        if (e.tagName === "TR") {
          const { start: a, count: u } = n.rendering?.cells ?? { start: 0, count: 0 }, h = [...r.children].filter((p) => p.tagName === "TD").slice(a, a + u);
          [...e.querySelectorAll(`:scope > td[${S}]`)].forEach((p, d) => {
            const v = h[d] ? this.villamentParse(A(h[d].outerHTML, i)) : null;
            v && p.replaceWith(v);
          });
        } else
          e.innerHTML = A(r.innerHTML, i);
        e.__villamentAdopted = !0, this.villamentRememberUnits(e, t, n);
      },
      /**
       * A row the browser built from the template: its content is
       * client-owned from the start, and its server units are the
       * template's provisional ones until the row's slot arrives.
       *
       * @param {HTMLElement} item
       * @param {string} key
       * @param {TemplateMeta} meta
       */
      villamentMarkRendered(e, t, n) {
        const l = this.villamentContentOf(e);
        !n.rendering || !l || (l.removeAttribute(S), l.__villamentAdopted = !0, this.villamentRememberUnits(l, t, n));
      },
      /**
       * @param {HTMLElement} item
       * @param {HTMLElement} content
       * @param {string} key
       * @param {TemplateMeta} meta
       * @param {Record<string, string[]>} errors
       */
      villamentAdopt(e, t, n, l, r) {
        t.__villamentAdopted = !0;
        for (const [i, a] of Object.entries(this.villamentSlotHashes(e))) {
          const u = this.villamentUnit(t, i);
          u && (u.__villamentHash = a);
        }
        for (const i of l.rendering?.fields ?? []) {
          const a = this.villamentUnit(t, this.villamentUnitKey(l, n, i.key));
          a && (a.__villamentError = this.villamentFirstError(r, `${b}.${n}.${i.path}`, i.nested) ?? "");
        }
      },
      /**
       * @param {HTMLElement} content
       * @param {string} key
       * @param {TemplateMeta} meta
       */
      villamentRememberUnits(e, t, n) {
        for (const l of n.rendering?.server ?? []) {
          const r = this.villamentUnit(e, this.villamentUnitKey(n, t, l));
          r && (r.__villamentHash = n.rendering?.unitHashes?.[l] ?? null);
        }
      },
      /**
       * Replaces each server unit whose server markup changed. Units
       * are compared by the hash the server computed from its own
       * markup (row key factored out), never against the live DOM,
       * which Alpine has since changed.
       *
       * @param {HTMLElement} item
       * @param {HTMLElement} content
       * @param {string} key
       */
      villamentApplySlot(e, t, n) {
        const l = this.villamentSlotUnits(e);
        for (const [r, i] of Object.entries(this.villamentSlotHashes(e))) {
          const a = this.villamentUnit(t, r), u = l.find((p) => p.getAttribute("wire:partial") === r);
          if (!a || !u || a.__villamentHash === i)
            continue;
          const h = (
            /** @type {?HTMLElement} */
            this.villamentParse(u.outerHTML)
          );
          h && (h.__villamentHash = i, a.replaceWith(h));
        }
      },
      /**
       * @param {HTMLElement} item
       * @returns {Record<string, string>}
       */
      villamentSlotHashes(e) {
        const t = e.querySelector(L);
        try {
          return JSON.parse(t?.getAttribute("data-villament-repeater-hashes") ?? "{}");
        } catch {
          return {};
        }
      },
      /**
       * Draws `$wire.$errors` on the client-rendered fields: a field
       * with an error is morphed to the template's invalid variant (the
       * exact markup the server renders for an invalid field of that
       * type) with the real message; a field without one is morphed back
       * to the template's normal variant. Untouched while nothing
       * changed.
       *
       * @param {HTMLElement} content
       * @param {string} key
       * @param {TemplateMeta} meta
       * @param {Record<string, string[]>} errors
       */
      villamentApplyErrors(e, t, n, l) {
        const r = n.rendering, i = this.villamentTemplateItem();
        for (const a of r?.fields ?? []) {
          const u = this.villamentUnit(e, this.villamentUnitKey(n, t, a.key)), h = this.villamentFirstError(l, `${b}.${t}.${a.path}`, a.nested), p = h ?? "";
          if (!u || (u.__villamentError ?? "") === p)
            continue;
          let d = h === null ? i ? this.villamentUnit(i, this.villamentUnitKey(n, n.token, a.key))?.outerHTML : null : a.invalid?.split(r.errorSentinel).join(a.html ? h : Z(h));
          if (!d)
            continue;
          d = A(d, [[n.token, t]]);
          const v = (
            /** @type {?HTMLElement} */
            this.villamentParse(d)
          );
          if (!v)
            continue;
          (o.morph ?? G)(u, v);
          const y = this.villamentUnit(e, this.villamentUnitKey(n, t, a.key));
          y && (y.__villamentError = p);
        }
      },
      /** @returns {Record<string, string[]>} */
      villamentErrors() {
        try {
          return this.$wire.$errors?.messages?.() ?? {};
        } catch {
          return {};
        }
      },
      /**
       * Stock's rule: the field's own path, or — for a field with
       * nested recursive rules (CheckboxList, TagsInput, KeyValue) —
       * the first message under `{path}.*`.
       *
       * @param {Record<string, string[]>} errors
       * @param {string} path
       * @param {boolean} nested
       * @returns {?string}
       */
      villamentFirstError(e, t, n) {
        const l = e[t];
        if (l?.length)
          return String(l[0]);
        if (!n)
          return null;
        const r = Object.keys(e).find((i) => i.startsWith(`${t}.`) && e[i]?.length);
        return r ? String(e[r][0]) : null;
      },
      /**
       * @param {HTMLElement} item
       * @returns {Element[]}
       */
      villamentSlotUnits(e) {
        const t = (
          /** @type {?HTMLTemplateElement} */
          e.querySelector(L)
        );
        return t ? [...t.content.children].filter((n) => n.hasAttribute("wire:partial")) : [];
      },
      /**
       * @param {TemplateMeta} meta
       * @param {string} key
       * @param {string} unit
       * @returns {string}
       */
      villamentUnitKey(e, t, n) {
        return `schema-component::${e.rendering?.key}.${t}.${n}`;
      },
      /**
       * The component wrapper Filament renders for `partial` — matched by
       * attribute value, so keys never need CSS escaping.
       *
       * @param {Element} root
       * @param {?string} partial
       * @returns {?HTMLElement}
       */
      villamentUnit(e, t) {
        return t ? (
          /** @type {?HTMLElement} */
          [...(e instanceof HTMLTemplateElement ? e.content : e).querySelectorAll("[wire\\:partial]")].find((n) => n.getAttribute("wire:partial") === t) ?? null
        ) : null;
      },
      /**
       * Moving an element out from under the focus drops it; stock's
       * `reconcile()` puts it back on the same control, or the other
       * direction when that one is now disabled.
       *
       * @param {HTMLElement} item
       * @param {'up' | 'down'} direction
       */
      villamentRestoreFocus(e, t) {
        const n = this.villamentControl(e, t === "up" ? "moveUp" : "moveDown"), l = this.villamentControl(e, t === "up" ? "moveDown" : "moveUp");
        [n, l].find((i) => i && !i.hasAttribute("disabled") && !i.hasAttribute("data-reorder-hidden"))?.focus({ preventScroll: !0 });
      }
    };
  };
}
function Z(s) {
  return s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");
}
const k = /* @__PURE__ */ new WeakMap();
function M(s, o = 0) {
  const m = (
    /** @type {?HTMLTemplateElement} */
    s.querySelector(I)
  ), c = m?.getAttribute("data-villament-repeater-template-ref");
  if (!m || !c)
    return m;
  if (o > 32)
    return null;
  let f;
  try {
    f = JSON.parse(c);
  } catch {
    return null;
  }
  let b = s.parentElement?.closest("[data-reorder-owner]") ?? null;
  for (; b && b.id !== f.ancestor; )
    b = b.parentElement?.closest("[data-reorder-owner]") ?? null;
  const g = b ? M(b, o + 1) : null;
  if (!g)
    return null;
  const e = k.get(m);
  if (e?.ancestorTemplate === g)
    return e.template;
  const t = $(g);
  if (!t)
    return null;
  const n = s.id.split(f.item).join(t.token), r = (
    /** @type {?HTMLTemplateElement} */
    [...H(g)?.querySelectorAll("[data-reorder-owner]") ?? []].find((h) => h.id === n)?.querySelector(I) ?? null
  );
  if (!r)
    return null;
  const i = document.createElement("template");
  i.innerHTML = r.innerHTML.split(t.token).join(f.item);
  const a = [...i.content.children].find((h) => h.matches("script[data-villament-repeater-meta]")), u = $(i);
  return a && u && (a.textContent = JSON.stringify({ ...u, ...f.meta })), k.set(m, { ancestorTemplate: g, template: i }), i;
}
function $(s) {
  const o = [...s?.content.children ?? []].find((m) => m.matches("script[data-villament-repeater-meta]"));
  if (!o)
    return null;
  try {
    return JSON.parse(o.textContent ?? "");
  } catch {
    return null;
  }
}
function H(s) {
  for (const o of s?.content.children ?? []) {
    if (o.matches("[x-sortable-item]"))
      return (
        /** @type {HTMLElement} */
        o
      );
    if (o.matches("template[data-villament-repeater-row]"))
      return (
        /** @type {?HTMLElement} */
        /** @type {HTMLTemplateElement} */
        o.content.firstElementChild
      );
  }
  return null;
}
const P = new URL(import.meta.url), U = P.searchParams.get("base");
if (!U)
  throw new Error("[villament] client-repeater was loaded without its ?base= Filament repeater URL.");
const { default: ee } = await import(
  /* @vite-ignore */
  U
);
if (!globalThis.__villamentClientRepeaterHandshake) {
  globalThis.__villamentClientRepeaterHandshake = !0;
  const s = P.searchParams.get("v") ?? "";
  globalThis.Livewire?.hook?.("request", ({ options: o }) => {
    o.headers["X-Villament-Client-Repeater"] = s;
  });
}
const te = Q(ee);
export {
  te as clientRepeaterFormComponent,
  te as default
};
