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
    const l = t === 0 && c !== null ? c : o();
    t === 0 && (b = l), f.push([g, l], [e, m(l)]);
  }), { key: b, replacements: f };
}
function y(s, o) {
  return o.reduce((m, [c, f]) => m.split(c).join(f), s);
}
function D(s, o) {
  return JSON.parse(y(JSON.stringify(s), o));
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
  for (let n = 0; n < m; n++)
    c[n >> 2] |= o[n] << n % 4 * 8;
  c[m >> 2] |= 128 << m % 4 * 8, c[c.length - 2] = m * 8 >>> 0, c[c.length - 1] = Math.floor(m / 536870912);
  const f = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21], b = Array.from({ length: 64 }, (n, r) => Math.floor(Math.abs(Math.sin(r + 1)) * 4294967296) >>> 0);
  let g = 1732584193, e = 4023233417, t = 2562383102, l = 271733878;
  for (let n = 0; n < c.length; n += 16) {
    let r = g, i = e, a = t, u = l;
    for (let h = 0; h < 64; h++) {
      const p = h >> 4;
      let d, v;
      p === 0 ? (d = i & a | ~i & u, v = h) : p === 1 ? (d = u & i | ~u & a, v = (5 * h + 1) % 16) : p === 2 ? (d = i ^ a ^ u, v = (3 * h + 5) % 16) : (d = a ^ (i | ~u), v = 7 * h % 16);
      const A = r + d + b[h] + c[n + v] >>> 0, R = f[p * 4 + h % 4];
      r = u, u = a, a = i, i = i + (A << R | A >>> 32 - R) >>> 0;
    }
    g = g + r >>> 0, e = e + i >>> 0, t = t + a >>> 0, l = l + u >>> 0;
  }
  return [g, e, t, l].map((n) => Array.from({ length: 4 }, (r, i) => (n >>> i * 8 & 255).toString(16).padStart(2, "0")).join("")).join("");
}
const I = ":scope > template[data-villament-repeater-template]", E = "data-villament-repeater-action", K = ':scope > ul.fi-fo-repeater-items, :scope > ul.fi-fo-simple-repeater-items, :scope > table > tbody[x-ref="reorderItems"]', O = ":scope > .fi-fo-repeater-add, :scope > .fi-fo-simple-repeater-add, :scope > .fi-fo-table-repeater-add", X = ".fi-fo-repeater-item-header-end-actions, .fi-fo-simple-repeater-item-actions, .fi-fo-table-repeater-actions", x = "[data-reorder-direction], [x-sortable-handle]", z = ":scope > .fi-fo-repeater-item-content, :scope > .fi-fo-simple-repeater-item-content", S = "data-villament-repeater-pending", L = ":scope > template[data-villament-repeater-slot]", V = {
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
          this.villamentPressed = this.villamentControlAt(e);
        }, this.$root.addEventListener("pointerdown", this.villamentPressListener, !0), (this.$nextTick ?? ((e) => e()))(() => this.villamentSyncRows()), this.villamentRemoveMessageHook = globalThis.Livewire?.interceptMessage?.(({ message: e, onSuccess: t, onFinish: l, onCancel: n }) => {
          if (e.component.id !== this.$wire.$id)
            return;
          this.villamentInFlight.add(e);
          const r = () => this.villamentInFlight.delete(e);
          l?.(r), n?.(r), t(({ onMorphed: i }) => i(() => {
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
        const t = e.target.sortable?.toArray?.() ?? this.villamentItemElements().map((l) => l.getAttribute("x-sortable-item"));
        this.villamentWrite(_(this.villamentRead(), t)), this.villamentRefresh(), this.finish?.();
      },
      /**
       * @param {MouseEvent} event
       */
      villamentHandleClick(e) {
        const t = this.villamentPressedControl(e), l = (
          /** @type {?HTMLElement} */
          (e.target instanceof Element ? e.target.closest(`[${E}]`) : null) ?? t
        );
        !l || !this.villamentOwns(l) || (e.preventDefault(), e.stopPropagation(), !this.villamentIsDisabled(l) && this.villamentRun(l.getAttribute(E), l));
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
       * pressing "add" had to press twice. Every press after it, while
       * that request is still in flight, never reaches the button at
       * all, the pointer going down beside it too.
       *
       * So a control is found by where the pointer IS
       * (`villamentControlAt()`), both when it goes down and when the
       * click comes, and a click is honoured when both name the same
       * control.
       *
       * @param {MouseEvent} event
       * @returns {?HTMLElement}
       */
      villamentPressedControl(e) {
        const t = this.villamentPressed;
        return this.villamentPressed = null, t?.isConnected && this.villamentControlAt(e) === t ? t : null;
      },
      /**
       * The control under the pointer: the one the event names, or —
       * when the event went to an element around it because the
       * control takes no pointer — the one of ours, inside that
       * element, whose box holds the point.
       *
       * @param {MouseEvent} event
       * @returns {?HTMLElement}
       */
      villamentControlAt(e) {
        if (!(e.target instanceof Element))
          return null;
        const t = (
          /** @type {?HTMLElement} */
          e.target.closest(`[${E}]`)
        );
        if (t)
          return t;
        for (
          const l of
          /** @type {NodeListOf<HTMLElement>} */
          e.target.querySelectorAll(`[${E}]`)
        ) {
          if (!this.villamentOwns(l))
            continue;
          const n = l.getBoundingClientRect();
          if (e.clientX >= n.left && e.clientX <= n.right && e.clientY >= n.top && e.clientY <= n.bottom)
            return l;
        }
        return null;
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
        const n = this.villamentItemOf(t)?.getAttribute("x-sortable-item") ?? null;
        switch (e) {
          case "add":
            return this.villamentAdd(null);
          case "addBetween":
            return this.villamentAdd(this.villamentItemBefore(t)?.getAttribute("x-sortable-item") ?? null, !0);
          case "delete":
            return n && this.villamentDelete(n);
          case "clone":
            return n && this.villamentClone(n);
          case "moveUp":
            return n && this.villamentMove(n, "up", t);
          case "moveDown":
            return n && this.villamentMove(n, "down", t);
        }
      },
      /**
       * @param {?string} afterKey
       * @param {boolean} [isBetween]
       */
      villamentAdd(e, t = !1) {
        const l = this.villamentMeta(), n = this.villamentRead();
        if (!l || t && e === null || !C(Object.keys(n).length, l.maxItems))
          return;
        const { key: r, replacements: i } = T(l.tokens, o.generateKey, o.hash);
        this.villamentWrite(N(n, r, D(l.state, i), e));
        const a = this.villamentItemFromTemplate(i);
        return a && (this.villamentMarkRendered(a, r, l), this.villamentInsert(a, e)), this.villamentRefresh(), r;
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
        const t = this.villamentMeta(), l = this.villamentRead();
        if (!t || !Object.hasOwn(l, e) || !C(Object.keys(l).length, t.maxItems))
          return;
        const { key: n, replacements: r } = T(t.tokens, o.generateKey, o.hash);
        this.villamentWrite(j(l, e, n));
        const i = this.villamentItemFromTemplate(r);
        return i && (this.villamentMarkRendered(i, n, t), this.villamentInsert(i, null)), this.villamentRefresh(), n;
      },
      /**
       * @param {string} key
       * @param {'up' | 'down'} direction
       * @param {?HTMLElement} [control]
       */
      villamentMove(e, t, l = null) {
        const n = this.villamentRead(), r = F(n, e, t);
        if (r === n)
          return;
        const i = l !== null && document.activeElement === l, a = this.villamentItemElements().map((v) => v.getAttribute("x-sortable-item")), u = Object.keys(n), h = a.length === u.length && a.every((v, A) => v === u[A]);
        this.villamentWrite(r);
        const p = this.villamentItemElement(e), d = this.villamentList();
        if (!h)
          this.villamentReconcileOrder();
        else if (p && d) {
          const v = this.villamentItemElements(), A = v.indexOf(p);
          t === "up" ? d.insertBefore(p, v[A - 1]) : d.insertBefore(p, v[A + 1].nextSibling);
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
        return t ? this.villamentParse(y(t.outerHTML, e)) : null;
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
        let l = e.closest("[x-sortable-item]");
        for (; l && l.parentElement !== t; )
          l = l.parentElement?.closest("[x-sortable-item]") ?? null;
        return (
          /** @type {?HTMLElement} */
          l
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
        let l = e.closest("li");
        for (; l && l.parentElement !== t; )
          l = l.parentElement?.closest("li") ?? null;
        let n = l?.previousElementSibling ?? null;
        for (; n && !n.hasAttribute("x-sortable-item"); )
          n = n.previousElementSibling;
        return n;
      },
      /**
       * @param {Element} element
       * @param {?string} afterKey
       */
      villamentInsert(e, t) {
        const l = this.villamentEnsureList();
        if (!l)
          return;
        const n = t === null ? null : this.villamentItemElement(t);
        n ? l.insertBefore(e, n.nextSibling) : l.appendChild(e);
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
        const t = this.villamentTemplatePart("table"), l = t ?? this.villamentTemplatePart("ul");
        if (!l)
          return null;
        const n = (
          /** @type {HTMLElement} */
          l.cloneNode(t !== null)
        );
        return this.$root.insertBefore(n, this.villamentChromeAnchor(O)), t ? n.querySelector("tbody") : n;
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
        const l = t.length, n = !C(l, e.maxItems);
        if (l === 0) {
          const r = this.villamentList();
          (r?.closest("table") ?? r)?.remove();
        }
        this.villamentRefreshSeparators(t, n), t = this.villamentItemElements(), e.layout === "table" && e.reorderColumn && this.villamentRefreshReorderColumn(t, e), t.forEach((r, i) => {
          const a = r.getAttribute("x-sortable-item") ?? "";
          this.villamentSetDisabled(this.villamentControl(r, "moveUp"), i === 0), this.villamentSetDisabled(this.villamentControl(r, "moveDown"), i === l - 1), e.hasItemNumbers && this.villamentNumber(r, i + 1), e.actions.clone && this.villamentRefreshClone(r, a, e, n);
        }), e.actions.add && this.villamentRefreshAdd(n), this.$root.querySelector(":scope > .fi-fo-repeater-actions")?.classList.toggle("fi-hidden", l < 2), this.villamentRefreshDescriptions(t, e), this.$root.dataset.reorderItems = JSON.stringify(t.map((r) => r.getAttribute("x-sortable-item"))), this.updateHandles?.();
      },
      /**
       * @param {HTMLElement[]} items
       * @param {boolean} isFull
       */
      villamentRefreshSeparators(e, t) {
        const l = this.villamentList();
        if (!l)
          return;
        for (const i of [...l.children])
          i.hasAttribute("x-sortable-item") || i.remove();
        const n = this.villamentNestedTemplateHtml(`template[data-villament-repeater-separator="${t ? "full" : "addable"}"]`), r = this.villamentMeta()?.token ?? "";
        n && e.slice(0, -1).forEach((i) => {
          const a = this.villamentParse(y(n, [[r, i.getAttribute("x-sortable-item") ?? ""]]));
          a && l.insertBefore(a, i.nextSibling);
        });
      },
      /**
       * @param {HTMLElement} item
       * @param {string} operation
       * @returns {?HTMLElement}
       */
      villamentControl(e, t) {
        return [...e.querySelectorAll(`[${E}="${t}"]`)].find((l) => this.villamentItemOf(l) === e) ?? null;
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
        const l = [...e.querySelectorAll(".fi-fo-repeater-item-header-label")].find((r) => this.villamentItemOf(r) === e);
        if (!l)
          return;
        const n = (l.textContent ?? "").trim().replace(/\s+\d+$/, "");
        l.textContent = `${n} ${t}`;
      },
      /**
       * Stock hides the clone button at `maxItems` (`isCloneable()`).
       *
       * @param {HTMLElement} item
       * @param {string} key
       * @param {TemplateMeta} meta
       * @param {boolean} isFull
       */
      villamentRefreshClone(e, t, l, n) {
        const r = this.villamentControl(e, "clone");
        if (n) {
          r?.parentElement?.remove();
          return;
        }
        if (r)
          return;
        const a = this.villamentTemplateItem()?.querySelector(`[${E}="clone"]`)?.parentElement, u = [...e.querySelectorAll(X)].filter((v) => this.villamentItemOf(v) === e && !v.querySelector(x)).at(-1);
        if (!a || !u)
          return;
        const h = this.villamentParse(y(a.outerHTML, this.villamentRowReplacements(l, t))), d = this.villamentControl(e, "delete")?.parentElement ?? null ?? u.querySelector(":scope > .fi-fo-repeater-item-header-collapsible-actions");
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
        const l = e.tokens?.[0]?.hash;
        return l ? [[e.token, t], [l, o.hash(t)]] : [[e.token, t]];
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
        const l = this.villamentList()?.closest("table"), n = this.villamentTemplatePart("table"), r = this.villamentTemplateItem(), i = l?.querySelector(":scope > thead > tr"), a = n?.querySelector(":scope > thead > tr");
        if (!i || !a || !r)
          return;
        const u = e.length > 1, h = i.children.length === a.children.length;
        u && !h ? i.insertBefore(a.firstElementChild.cloneNode(!0), i.firstElementChild) : !u && h && i.firstElementChild?.remove();
        const p = (d) => d?.tagName === "TD" && d.querySelector(`:scope > .fi-fo-table-repeater-actions :is(${x})`) !== null;
        for (const d of e) {
          const v = p(d.firstElementChild);
          if (u && !v) {
            const A = d.getAttribute("x-sortable-item") ?? "", R = this.villamentParse(y(r.firstElementChild.outerHTML, this.villamentRowReplacements(t, A)));
            R && d.insertBefore(R, d.firstElementChild);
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
        const l = this.villamentNestedTemplateHtml("template[data-villament-repeater-add]"), n = l ? this.villamentParse(l) : null;
        n && this.$root.insertBefore(n, this.villamentChromeAnchor());
      },
      /**
       * Rebuilds stock's `getReorderingDescriptionHtml()`: one hidden
       * span per item that the move buttons' `aria-describedby` names.
       *
       * @param {HTMLElement[]} items
       * @param {TemplateMeta} meta
       */
      villamentRefreshDescriptions(e, t) {
        const l = [...this.$root.querySelectorAll(":scope > span[data-reorder-description]")], n = new Map(l.map((a) => [a.getAttribute("data-reorder-description"), a.getAttribute("data-reorder-label")])), i = this.villamentTemplatePart("span[data-reorder-description]")?.getAttribute("data-reorder-label") ?? "";
        l.forEach((a) => a.remove()), e.forEach((a, u) => {
          const h = a.getAttribute("x-sortable-item") ?? "", p = n.get(h) ?? i, d = document.createElement("span");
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
        const t = this.$root.querySelector(':scope > [x-ref="reorderStatus"]'), l = this.villamentItemElements().map((r) => r.getAttribute("x-sortable-item")), n = [...this.$root.querySelectorAll(":scope > span[data-reorder-description]")].find((r) => r.getAttribute("data-reorder-description") === e);
        !t || !g || !n || (t.textContent = g.replace(/:label|:position|:count/g, (r) => ({
          ":label": n.getAttribute("data-reorder-label") ?? "",
          ":position": String(l.indexOf(e) + 1),
          ":count": String(l.length)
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
        for (const l of this.villamentItemElements())
          this.villamentSyncRow(l, e, t);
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
        const t = this.villamentRead(), l = Object.keys(t);
        let n = !1;
        for (const i of this.villamentItemElements())
          l.includes(i.getAttribute("x-sortable-item") ?? "") || (i.remove(), n = !0);
        const r = new Set(this.villamentItemElements().map((i) => i.getAttribute("x-sortable-item")));
        for (const [i, a] of l.entries()) {
          if (r.has(a) || !e)
            continue;
          const { replacements: u } = T(e.tokens, o.generateKey, o.hash, a), h = this.villamentItemFromTemplate(u);
          h && (this.villamentMarkRendered(h, a, e), this.villamentInsert(h, i === 0 ? null : l[i - 1]), i === 0 && this.villamentList()?.insertBefore(h, this.villamentList()?.firstElementChild ?? null), n = !0);
        }
        n && this.villamentRefresh();
      },
      /**
       * A drag that lands while a request is in flight keeps its new
       * order in the state (Livewire only patches what the server
       * changed), but the response's morph puts the rows back in the
       * order that request saw. Re-applies the state's order; the next
       * request carries it to the server.
       */
      villamentReconcileOrder() {
        const e = this.villamentList(), t = this.villamentItemElements(), l = t.map((i) => i.getAttribute("x-sortable-item")), n = Object.keys(this.villamentRead()), r = l.length === n.length && n.every((i) => l.includes(i));
        if (!(!e || !r || l.every((i, a) => i === n[a]))) {
          for (const i of n)
            e.appendChild(t[l.indexOf(i)]);
          this.villamentRefresh();
        }
      },
      /**
       * @param {HTMLElement} item
       * @param {TemplateMeta} meta
       * @param {Record<string, string[]>} errors
       */
      villamentSyncRow(e, t, l) {
        const n = e.getAttribute("x-sortable-item") ?? "", r = this.villamentContentOf(e);
        if (r) {
          if (this.villamentIsPending(r))
            this.villamentFillContent(r, n, t), r.removeAttribute(S);
          else if (!r.__villamentAdopted) {
            this.villamentAdopt(e, r, n, t, l);
            return;
          }
          this.villamentApplySlot(e, r, n), this.villamentApplyErrors(r, n, t, l);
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
      villamentFillContent(e, t, l) {
        const n = (
          /** @type {?HTMLElement} */
          this.villamentTemplateItem()
        ), r = n ? this.villamentContentOf(n) : null;
        if (!r)
          return;
        const { replacements: i } = T(l.tokens, o.generateKey, o.hash, t);
        if (e.tagName === "TR") {
          const { start: a, count: u } = l.rendering?.cells ?? { start: 0, count: 0 }, h = [...r.children].filter((p) => p.tagName === "TD").slice(a, a + u);
          [...e.querySelectorAll(`:scope > td[${S}]`)].forEach((p, d) => {
            const v = h[d] ? this.villamentParse(y(h[d].outerHTML, i)) : null;
            v && p.replaceWith(v);
          });
        } else
          e.innerHTML = y(r.innerHTML, i);
        e.__villamentAdopted = !0, this.villamentRememberUnits(e, t, l);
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
      villamentMarkRendered(e, t, l) {
        const n = this.villamentContentOf(e);
        !l.rendering || !n || (n.removeAttribute(S), n.__villamentAdopted = !0, this.villamentRememberUnits(n, t, l));
      },
      /**
       * @param {HTMLElement} item
       * @param {HTMLElement} content
       * @param {string} key
       * @param {TemplateMeta} meta
       * @param {Record<string, string[]>} errors
       */
      villamentAdopt(e, t, l, n, r) {
        t.__villamentAdopted = !0;
        for (const [i, a] of Object.entries(this.villamentSlotHashes(e))) {
          const u = this.villamentUnit(t, i);
          u && (u.__villamentHash = a);
        }
        for (const i of n.rendering?.fields ?? []) {
          const a = this.villamentUnit(t, this.villamentUnitKey(n, l, i.key));
          a && (a.__villamentError = this.villamentFirstError(r, `${b}.${l}.${i.path}`, i.nested) ?? "");
        }
      },
      /**
       * @param {HTMLElement} content
       * @param {string} key
       * @param {TemplateMeta} meta
       */
      villamentRememberUnits(e, t, l) {
        for (const n of l.rendering?.server ?? []) {
          const r = this.villamentUnit(e, this.villamentUnitKey(l, t, n));
          r && (r.__villamentHash = l.rendering?.unitHashes?.[n] ?? null);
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
      villamentApplySlot(e, t, l) {
        const n = this.villamentSlotUnits(e);
        for (const [r, i] of Object.entries(this.villamentSlotHashes(e))) {
          const a = this.villamentUnit(t, r), u = n.find((p) => p.getAttribute("wire:partial") === r);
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
      villamentApplyErrors(e, t, l, n) {
        const r = l.rendering, i = this.villamentTemplateItem();
        for (const a of r?.fields ?? []) {
          const u = this.villamentUnit(e, this.villamentUnitKey(l, t, a.key)), h = this.villamentFirstError(n, `${b}.${t}.${a.path}`, a.nested), p = h ?? "";
          if (!u || (u.__villamentError ?? "") === p)
            continue;
          let d = h === null ? i ? this.villamentUnit(i, this.villamentUnitKey(l, l.token, a.key))?.outerHTML : null : a.invalid?.split(r.errorSentinel).join(a.html ? h : Z(h));
          if (!d)
            continue;
          d = y(d, [[l.token, t]]);
          const v = (
            /** @type {?HTMLElement} */
            this.villamentParse(d)
          );
          if (!v)
            continue;
          (o.morph ?? G)(u, v);
          const A = this.villamentUnit(e, this.villamentUnitKey(l, t, a.key));
          A && (A.__villamentError = p);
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
      villamentFirstError(e, t, l) {
        const n = e[t];
        if (n?.length)
          return String(n[0]);
        if (!l)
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
        return t ? [...t.content.children].filter((l) => l.hasAttribute("wire:partial")) : [];
      },
      /**
       * @param {TemplateMeta} meta
       * @param {string} key
       * @param {string} unit
       * @returns {string}
       */
      villamentUnitKey(e, t, l) {
        return `schema-component::${e.rendering?.key}.${t}.${l}`;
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
          [...(e instanceof HTMLTemplateElement ? e.content : e).querySelectorAll("[wire\\:partial]")].find((l) => l.getAttribute("wire:partial") === t) ?? null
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
        const l = this.villamentControl(e, t === "up" ? "moveUp" : "moveDown"), n = this.villamentControl(e, t === "up" ? "moveDown" : "moveUp");
        [l, n].find((i) => i && !i.hasAttribute("disabled") && !i.hasAttribute("data-reorder-hidden"))?.focus({ preventScroll: !0 });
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
  const l = s.id.split(f.item).join(t.token), r = (
    /** @type {?HTMLTemplateElement} */
    [...H(g)?.querySelectorAll("[data-reorder-owner]") ?? []].find((h) => h.id === l)?.querySelector(I) ?? null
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
