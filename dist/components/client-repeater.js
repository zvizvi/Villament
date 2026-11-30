function q(i, o, m, c = null) {
  if (c === null)
    return { ...i, [o]: m };
  if (!Object.hasOwn(i, c))
    return i;
  const f = {};
  for (const [v, g] of Object.entries(i))
    f[v] = g, v === c && (f[o] = m);
  return f;
}
function P(i, o) {
  const m = { ...i };
  return delete m[o], m;
}
function j(i, o, m) {
  return Object.hasOwn(i, o) ? { ...i, [m]: C(i[o]) } : i;
}
function D(i, o, m) {
  const c = Object.keys(i), f = c.indexOf(o), v = m === "up" ? f - 1 : f + 1;
  return f === -1 || v < 0 || v >= c.length ? i : ([c[f], c[v]] = [c[v], c[f]], _(i, c));
}
function _(i, o) {
  if (o.some((c) => !Object.hasOwn(i, c)))
    return i;
  const m = {};
  for (const c of o)
    m[c] = i[c];
  for (const [c, f] of Object.entries(i))
    Object.hasOwn(m, c) || (m[c] = f);
  return m;
}
function R(i, o, m, c = null) {
  const f = [];
  let v = "";
  return i.forEach(({ token: g, hash: e }, t) => {
    const l = t === 0 && c !== null ? c : o();
    t === 0 && (v = l), f.push([g, l], [e, m(l)]);
  }), { key: v, replacements: f };
}
function A(i, o) {
  return o.reduce((m, [c, f]) => m.split(c).join(f), i);
}
function F(i, o) {
  return JSON.parse(A(JSON.stringify(i), o));
}
function T(i, o) {
  return o == null || i < o;
}
function C(i) {
  return i === void 0 ? void 0 : JSON.parse(JSON.stringify(i));
}
function B(i) {
  return !i || Array.isArray(i) ? Array.isArray(i) ? { ...C(i) } : {} : C(i);
}
function W(i = globalThis.crypto) {
  if (typeof i?.randomUUID == "function")
    return i.randomUUID();
  const o = i.getRandomValues(new Uint8Array(16));
  o[6] = o[6] & 15 | 64, o[8] = o[8] & 63 | 128;
  const m = Array.from(o, (c) => c.toString(16).padStart(2, "0")).join("");
  return `${m.slice(0, 8)}-${m.slice(8, 12)}-${m.slice(12, 16)}-${m.slice(16, 20)}-${m.slice(20)}`;
}
const O = ":scope > template[data-villament-repeater-template]", S = "data-villament-repeater-action", J = ':scope > ul.fi-fo-repeater-items, :scope > ul.fi-fo-simple-repeater-items, :scope > table > tbody[x-ref="reorderItems"]', I = ":scope > .fi-fo-repeater-add, :scope > .fi-fo-simple-repeater-add, :scope > .fi-fo-table-repeater-add", K = ".fi-fo-repeater-item-header-end-actions, .fi-fo-simple-repeater-item-actions, .fi-fo-table-repeater-actions", k = "[data-reorder-direction], [x-sortable-handle]", V = ":scope > .fi-fo-repeater-item-content, :scope > .fi-fo-simple-repeater-item-content", y = "data-villament-repeater-pending", $ = ":scope > template[data-villament-repeater-slot]", z = {
  generateKey: () => W(),
  hash: (i) => typeof globalThis.jsMd5 == "function" ? globalThis.jsMd5(i) : i
}, G = {
  /**
   * @param {any} el
   * @param {any} toEl
   * @param {() => void} childrenOnly
   * @param {() => void} skip
   * @param {() => void} [skipChildren]
   */
  updating(i, o, m, c, f) {
    if (typeof i?.hasAttribute == "function") {
      if (i.__livewire_ignore === !0)
        return c();
      if (i.__livewire_ignore_self === !0 && m(), i.__livewire_ignore_children === !0)
        return f?.();
    }
  },
  /**
   * @param {any} el
   * @returns {?string|undefined}
   */
  key(i) {
    if (typeof i?.hasAttribute == "function")
      return i.hasAttribute("wire:id") ? i.getAttribute("wire:id") : i.hasAttribute("wire:key") ? i.getAttribute("wire:key") : i.id;
  },
  lookahead: !1
};
function X(i, o) {
  const m = globalThis.Alpine?.morph;
  if (typeof m == "function") {
    m(i, o, G);
    return;
  }
  i.replaceWith(o);
}
function Q(i, o = z) {
  return function(c) {
    const f = i(c), { statePath: v, message: g } = c;
    return {
      ...f,
      /** @type {?(event: MouseEvent) => void} */
      villamentClickListener: null,
      /** @type {?() => void} */
      villamentRemoveMessageHook: null,
      init() {
        f.init?.call(this), this.villamentClickListener = (e) => this.villamentHandleClick(e), this.$root.addEventListener("click", this.villamentClickListener, !0), (this.$nextTick ?? ((e) => e()))(() => this.villamentSyncRows()), this.villamentRemoveMessageHook = globalThis.Livewire?.interceptMessage?.(({ message: e, onSuccess: t }) => {
          e.component.id === this.$wire.$id && t(({ onMorphed: l }) => l(() => {
            this.$root.isConnected && this.villamentSyncRows();
          }));
        }) ?? null;
      },
      destroy() {
        f.destroy?.call(this), this.$root.removeEventListener("click", this.villamentClickListener, !0), this.villamentRemoveMessageHook?.();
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
        const t = (
          /** @type {?HTMLElement} */
          e.target instanceof Element ? e.target.closest(`[${S}]`) : null
        );
        !t || !this.villamentOwns(t) || (e.preventDefault(), e.stopPropagation(), !(t.hasAttribute("disabled") || t.getAttribute("aria-disabled") === "true") && this.villamentRun(t.getAttribute(S), t));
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
        if (!l || t && e === null || !T(Object.keys(n).length, l.maxItems))
          return;
        const { key: r, replacements: s } = R(l.tokens, o.generateKey, o.hash);
        this.villamentWrite(q(n, r, F(l.state, s), e));
        const a = this.villamentItemFromTemplate(s);
        return a && (this.villamentMarkRendered(a, r, l), this.villamentInsert(a, e)), this.villamentRefresh(), r;
      },
      /**
       * @param {string} key
       */
      villamentDelete(e) {
        this.villamentWrite(P(this.villamentRead(), e)), this.villamentItemElement(e)?.remove(), this.villamentRefresh();
      },
      /**
       * @param {string} key
       */
      villamentClone(e) {
        const t = this.villamentMeta(), l = this.villamentRead();
        if (!t || !Object.hasOwn(l, e) || !T(Object.keys(l).length, t.maxItems))
          return;
        const { key: n, replacements: r } = R(t.tokens, o.generateKey, o.hash);
        this.villamentWrite(j(l, e, n));
        const s = this.villamentItemFromTemplate(r);
        return s && (this.villamentMarkRendered(s, n, t), this.villamentInsert(s, null)), this.villamentRefresh(), n;
      },
      /**
       * @param {string} key
       * @param {'up' | 'down'} direction
       * @param {?HTMLElement} [control]
       */
      villamentMove(e, t, l = null) {
        const n = this.villamentRead(), r = D(n, e, t);
        if (r === n)
          return;
        const s = l !== null && document.activeElement === l;
        this.villamentWrite(r);
        const a = this.villamentItemElement(e), u = this.villamentList();
        if (a && u) {
          const h = this.villamentItemElements(), p = h.indexOf(a);
          t === "up" ? u.insertBefore(a, h[p - 1]) : u.insertBefore(a, h[p + 1].nextSibling);
        }
        this.villamentRefresh(), this.villamentAnnounceMove(e), s && a && this.villamentRestoreFocus(a, t);
      },
      // ---- state ---------------------------------------------------
      /** @returns {Record<string, any>} */
      villamentRead() {
        return B(this.$wire.get(v));
      },
      /**
       * Deferred: no request now. The next commit — a save, a live
       * field, a `callSchemaComponentMethod()` from a searchable
       * select in the new row — carries it before its own call.
       *
       * @param {Record<string, any>} items
       */
      villamentWrite(e) {
        this.$wire.set(v, e, !1);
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
        return this.$root.querySelector(J);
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
        return this.$root.insertBefore(n, this.villamentChromeAnchor(I)), t ? n.querySelector("tbody") : n;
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
        const l = t.length, n = !T(l, e.maxItems);
        if (l === 0) {
          const r = this.villamentList();
          (r?.closest("table") ?? r)?.remove();
        }
        this.villamentRefreshSeparators(t, n), t = this.villamentItemElements(), e.layout === "table" && e.reorderColumn && this.villamentRefreshReorderColumn(t, e), t.forEach((r, s) => {
          const a = r.getAttribute("x-sortable-item") ?? "";
          this.villamentSetDisabled(this.villamentControl(r, "moveUp"), s === 0), this.villamentSetDisabled(this.villamentControl(r, "moveDown"), s === l - 1), e.hasItemNumbers && this.villamentNumber(r, s + 1), e.actions.clone && this.villamentRefreshClone(r, a, e, n);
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
        for (const s of [...l.children])
          s.hasAttribute("x-sortable-item") || s.remove();
        const n = this.villamentNestedTemplateHtml(`template[data-villament-repeater-separator="${t ? "full" : "addable"}"]`), r = this.villamentMeta()?.token ?? "";
        n && e.slice(0, -1).forEach((s) => {
          const a = this.villamentParse(A(n, [[r, s.getAttribute("x-sortable-item") ?? ""]]));
          a && l.insertBefore(a, s.nextSibling);
        });
      },
      /**
       * @param {HTMLElement} item
       * @param {string} operation
       * @returns {?HTMLElement}
       */
      villamentControl(e, t) {
        return [...e.querySelectorAll(`[${S}="${t}"]`)].find((l) => this.villamentItemOf(l) === e) ?? null;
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
        const a = this.villamentTemplateItem()?.querySelector(`[${S}="clone"]`)?.parentElement, u = [...e.querySelectorAll(K)].filter((b) => this.villamentItemOf(b) === e && !b.querySelector(k)).at(-1);
        if (!a || !u)
          return;
        const h = this.villamentParse(A(a.outerHTML, this.villamentRowReplacements(l, t))), d = this.villamentControl(e, "delete")?.parentElement ?? null ?? u.querySelector(":scope > .fi-fo-repeater-item-header-collapsible-actions");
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
        const l = this.villamentList()?.closest("table"), n = this.villamentTemplatePart("table"), r = this.villamentTemplateItem(), s = l?.querySelector(":scope > thead > tr"), a = n?.querySelector(":scope > thead > tr");
        if (!s || !a || !r)
          return;
        const u = e.length > 1, h = s.children.length === a.children.length;
        u && !h ? s.insertBefore(a.firstElementChild.cloneNode(!0), s.firstElementChild) : !u && h && s.firstElementChild?.remove();
        const p = (d) => d?.tagName === "TD" && d.querySelector(`:scope > .fi-fo-table-repeater-actions :is(${k})`) !== null;
        for (const d of e) {
          const b = p(d.firstElementChild);
          if (u && !b) {
            const E = d.getAttribute("x-sortable-item") ?? "", w = this.villamentParse(A(r.firstElementChild.outerHTML, this.villamentRowReplacements(t, E)));
            w && d.insertBefore(w, d.firstElementChild);
          } else !u && b && d.firstElementChild.remove();
        }
      },
      /**
       * Stock omits the add button at `maxItems` (`isAddable()`).
       *
       * @param {boolean} isFull
       */
      villamentRefreshAdd(e) {
        const t = this.$root.querySelector(I);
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
        const l = [...this.$root.querySelectorAll(":scope > span[data-reorder-description]")], n = new Map(l.map((a) => [a.getAttribute("data-reorder-description"), a.getAttribute("data-reorder-label")])), s = this.villamentTemplatePart("span[data-reorder-description]")?.getAttribute("data-reorder-label") ?? "";
        l.forEach((a) => a.remove()), e.forEach((a, u) => {
          const h = a.getAttribute("x-sortable-item") ?? "", p = n.get(h) ?? s, d = document.createElement("span");
          d.className = "fi-sr-only", d.setAttribute("data-reorder-description", h), d.setAttribute("data-reorder-label", p), d.id = `${this.$root.id}-item-${o.hash(h)}`, d.textContent = t.positionMessage.replace(/:label|:position|:count/g, (b) => ({
            ":label": p,
            ":position": String(u + 1),
            ":count": String(e.length)
          })[b] ?? b), this.$root.appendChild(d);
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
        for (const s of this.villamentItemElements())
          l.includes(s.getAttribute("x-sortable-item") ?? "") || (s.remove(), n = !0);
        const r = new Set(this.villamentItemElements().map((s) => s.getAttribute("x-sortable-item")));
        for (const [s, a] of l.entries()) {
          if (r.has(a) || !e)
            continue;
          const { replacements: u } = R(e.tokens, o.generateKey, o.hash, a), h = this.villamentItemFromTemplate(u);
          h && (this.villamentMarkRendered(h, a, e), this.villamentInsert(h, s === 0 ? null : l[s - 1]), s === 0 && this.villamentList()?.insertBefore(h, this.villamentList()?.firstElementChild ?? null), n = !0);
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
        const e = this.villamentList(), t = this.villamentItemElements(), l = t.map((s) => s.getAttribute("x-sortable-item")), n = Object.keys(this.villamentRead()), r = l.length === n.length && n.every((s) => l.includes(s));
        if (!(!e || !r || l.every((s, a) => s === n[a]))) {
          for (const s of n)
            e.appendChild(t[l.indexOf(s)]);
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
            this.villamentFillContent(r, n, t), r.removeAttribute(y);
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
        return e.tagName === "TR" ? e : e.querySelector(V);
      },
      /**
       * @param {HTMLElement} content
       * @returns {boolean}
       */
      villamentIsPending(e) {
        return e.tagName === "TR" ? e.querySelector(`:scope > td[${y}]`) !== null : e.hasAttribute(y);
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
        const { replacements: s } = R(l.tokens, o.generateKey, o.hash, t);
        if (e.tagName === "TR") {
          const { start: a, count: u } = l.rendering?.cells ?? { start: 0, count: 0 }, h = [...r.children].filter((p) => p.tagName === "TD").slice(a, a + u);
          [...e.querySelectorAll(`:scope > td[${y}]`)].forEach((p, d) => {
            const b = h[d] ? this.villamentParse(A(h[d].outerHTML, s)) : null;
            b && p.replaceWith(b);
          });
        } else
          e.innerHTML = A(r.innerHTML, s);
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
        !l.rendering || !n || (n.removeAttribute(y), n.__villamentAdopted = !0, this.villamentRememberUnits(n, t, l));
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
        for (const [s, a] of Object.entries(this.villamentSlotHashes(e))) {
          const u = this.villamentUnit(t, s);
          u && (u.__villamentHash = a);
        }
        for (const s of n.rendering?.fields ?? []) {
          const a = this.villamentUnit(t, this.villamentUnitKey(n, l, s.key));
          a && (a.__villamentError = this.villamentFirstError(r, `${v}.${l}.${s.path}`, s.nested) ?? "");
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
        for (const [r, s] of Object.entries(this.villamentSlotHashes(e))) {
          const a = this.villamentUnit(t, r), u = n.find((p) => p.getAttribute("wire:partial") === r);
          if (!a || !u || a.__villamentHash === s)
            continue;
          const h = (
            /** @type {?HTMLElement} */
            this.villamentParse(u.outerHTML)
          );
          h && (h.__villamentHash = s, a.replaceWith(h));
        }
      },
      /**
       * @param {HTMLElement} item
       * @returns {Record<string, string>}
       */
      villamentSlotHashes(e) {
        const t = e.querySelector($);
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
        const r = l.rendering, s = this.villamentTemplateItem();
        for (const a of r?.fields ?? []) {
          const u = this.villamentUnit(e, this.villamentUnitKey(l, t, a.key)), h = this.villamentFirstError(n, `${v}.${t}.${a.path}`, a.nested), p = h ?? "";
          if (!u || (u.__villamentError ?? "") === p)
            continue;
          let d = h === null ? s ? this.villamentUnit(s, this.villamentUnitKey(l, l.token, a.key))?.outerHTML : null : a.invalid?.split(r.errorSentinel).join(a.html ? h : Y(h));
          if (!d)
            continue;
          d = A(d, [[l.token, t]]);
          const b = (
            /** @type {?HTMLElement} */
            this.villamentParse(d)
          );
          if (!b)
            continue;
          (o.morph ?? X)(u, b);
          const E = this.villamentUnit(e, this.villamentUnitKey(l, t, a.key));
          E && (E.__villamentError = p);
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
        const r = Object.keys(e).find((s) => s.startsWith(`${t}.`) && e[s]?.length);
        return r ? String(e[r][0]) : null;
      },
      /**
       * @param {HTMLElement} item
       * @returns {Element[]}
       */
      villamentSlotUnits(e) {
        const t = (
          /** @type {?HTMLTemplateElement} */
          e.querySelector($)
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
        [l, n].find((s) => s && !s.hasAttribute("disabled") && !s.hasAttribute("data-reorder-hidden"))?.focus({ preventScroll: !0 });
      }
    };
  };
}
function Y(i) {
  return i.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");
}
const L = /* @__PURE__ */ new WeakMap();
function M(i, o = 0) {
  const m = (
    /** @type {?HTMLTemplateElement} */
    i.querySelector(O)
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
  let v = i.parentElement?.closest("[data-reorder-owner]") ?? null;
  for (; v && v.id !== f.ancestor; )
    v = v.parentElement?.closest("[data-reorder-owner]") ?? null;
  const g = v ? M(v, o + 1) : null;
  if (!g)
    return null;
  const e = L.get(m);
  if (e?.ancestorTemplate === g)
    return e.template;
  const t = x(g);
  if (!t)
    return null;
  const l = i.id.split(f.item).join(t.token), r = (
    /** @type {?HTMLTemplateElement} */
    [...H(g)?.querySelectorAll("[data-reorder-owner]") ?? []].find((h) => h.id === l)?.querySelector(O) ?? null
  );
  if (!r)
    return null;
  const s = document.createElement("template");
  s.innerHTML = r.innerHTML.split(t.token).join(f.item);
  const a = [...s.content.children].find((h) => h.matches("script[data-villament-repeater-meta]")), u = x(s);
  return a && u && (a.textContent = JSON.stringify({ ...u, ...f.meta })), L.set(m, { ancestorTemplate: g, template: s }), s;
}
function x(i) {
  const o = [...i?.content.children ?? []].find((m) => m.matches("script[data-villament-repeater-meta]"));
  if (!o)
    return null;
  try {
    return JSON.parse(o.textContent ?? "");
  } catch {
    return null;
  }
}
function H(i) {
  for (const o of i?.content.children ?? []) {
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
const U = new URL(import.meta.url), N = U.searchParams.get("base");
if (!N)
  throw new Error("[villament] client-repeater was loaded without its ?base= Filament repeater URL.");
const { default: Z } = await import(
  /* @vite-ignore */
  N
);
if (!globalThis.__villamentClientRepeaterHandshake) {
  globalThis.__villamentClientRepeaterHandshake = !0;
  const i = U.searchParams.get("v") ?? "";
  globalThis.Livewire?.hook?.("request", ({ options: o }) => {
    o.headers["X-Villament-Client-Repeater"] = i;
  });
}
const ee = Q(Z);
export {
  ee as clientRepeaterFormComponent,
  ee as default
};
