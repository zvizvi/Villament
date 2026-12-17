/**
 * villament island bootstrapper.
 *
 * Scans the document for `[data-villament]` mount points, parses the embedded
 * `script[data-villament-config]` JSON, and mounts one Vue app per island.
 * Survives `wire:navigate` by re-scanning on `livewire:navigated` and tearing
 * down apps whose mount point left the DOM. A page restored from Livewire's
 * back/forward snapshot carries a lifeless copy of the previous render, which
 * is cleared before the new app mounts (`support/staleRender.js`).
 *
 * Islands also arrive WITHOUT a navigation: a relation manager's table comes
 * in when its tab is opened, or when a lazy manager loads, inside a Livewire
 * morph. Those mount from Livewire's `morph.added` hook — synchronously,
 * during the morph, so their teleport slots exist before Alpine (whose
 * mutation observer runs after the morph) walks the new markup — and tear
 * down from `morph.removed` when the tab closes again.
 */

import { createApp } from 'vue'
import VueTable from './components/VueTable.vue'
import { registerCellComponent } from './support/cellRegistry.js'
import { clearStaleRender, releaseNativeSlots } from './support/staleRender.js'
import tableStyles from './styles/table.css?inline'

/** @type {Map<Element, import('vue').App>} */
const mountedIslands = new Map()

/**
 * The config each mounted island booted from, by mount element. What the
 * Livewire request handshake below reports to the server.
 *
 * @type {Map<Element, object>}
 */
const islandConfigs = new Map()

/**
 * The `.villament` wrapper each mounted island was mounted in - kept apart
 * from the element, because an island a morph replaced is out of the document
 * and no longer finds its wrapper by walking up.
 *
 * @type {WeakMap<Element, ?Element>}
 */
const islandWrappers = new WeakMap()

/**
 * Injects the package stylesheet once, so the bundle stays a single IIFE
 * (the PHP plugin only registers the JS asset).
 *
 * @returns {void}
 */
function injectStyles() {
    if (document.querySelector('style[data-villament-styles]')) {
        return
    }

    const style = document.createElement('style')
    style.setAttribute('data-villament-styles', '')
    style.textContent = tableStyles
    document.head.appendChild(style)
}

/**
 * Parses the island's embedded config JSON.
 *
 * @param {Element} element The `[data-villament]` island element.
 * @returns {?object} The config object, or null when missing/invalid.
 */
function parseConfig(element) {
    const script = element.querySelector('script[data-villament-config]')

    if (! script) {
        console.error('[villament] Missing [data-villament-config] script in island.', element)

        return null
    }

    try {
        return JSON.parse(script.textContent)
    } catch (error) {
        console.error('[villament] Invalid island config JSON.', error)

        return null
    }
}

/** @returns {void} */
function scan() {
    injectStyles()

    document.querySelectorAll('[data-villament]').forEach((element) => {
        if (mountedIslands.has(element)) {
            return
        }

        // Never mounted here, yet already holding a render: a copy that came
        // back inside a Livewire navigate snapshot. Its config is the one the
        // page was first served with, older than whatever was done since.
        const isRestored = clearStaleRender(element)

        // A new island in the place of one still mounted (a tab whose table
        // differs: the morph keys the island by its schema) - the old one
        // hands back the native slots it adopted, or this one finds the
        // holders empty and draws no filters, no column manager.
        releaseSlotsOfReplacedIslands(element)

        const config = parseConfig(element)

        if (! config) {
            return
        }

        // Mount into a dedicated child so the config <script> tag survives
        // (the island element itself is wire:ignore'd by Livewire).
        const mountPoint = document.createElement('div')
        mountPoint.setAttribute('data-villament-mount', '')
        element.appendChild(mountPoint)

        const app = createApp(VueTable, { config, rootElement: element, isRestored })
        app.mount(mountPoint)

        mountedIslands.set(element, app)
        islandConfigs.set(element, config)
        islandWrappers.set(element, element.closest('.villament'))
    })
}

/**
 * Hands the native slots of every island the given one replaces back to the
 * wrapper's holder: an island of the same wrapper (a morph adds the new one
 * before it removes the old), or one already out of the document.
 *
 * @param {Element} element The island about to mount.
 * @returns {void}
 */
function releaseSlotsOfReplacedIslands(element) {
    const wrapper = element.closest('.villament')

    for (const other of mountedIslands.keys()) {
        if (other === element) {
            continue
        }

        const otherWrapper = islandWrappers.get(other) ?? null

        if (other.isConnected && (wrapper === null || otherWrapper !== wrapper)) {
            continue
        }

        const holder = (otherWrapper ?? wrapper)?.querySelector('[data-villament-slots]') ?? null

        if (holder?.isConnected) {
            releaseNativeSlots(other, holder)
        }
    }
}

/** @returns {void} */
function teardownOrphans() {
    for (const [element, app] of mountedIslands) {
        if (! element.isConnected) {
            // Whatever adopted slot is still inside goes home first, then the
            // Alpine components the morph never destroyed (it reported the
            // replacement as an add only) are destroyed with the app.
            const holder = islandWrappers.get(element)?.querySelector('[data-villament-slots]') ?? null

            if (holder?.isConnected) {
                releaseNativeSlots(element, holder)
            }

            app.unmount()
            window.Alpine?.destroyTree?.(element)
            mountedIslands.delete(element)
            islandConfigs.delete(element)
        }
    }
}

// Public extension API — host apps register custom cell components (paired
// with PHP ColumnSerializers) before or after islands mount (reactive).
window.Villament = Object.assign(window.Villament ?? {}, {
    registerCellComponent,
})

// Mount during `alpine:init` when possible: Alpine dispatches it synchronously
// inside Alpine.start() BEFORE walking the DOM, so the island's teleport slots
// (e.g. the native filters dropdown target) exist by the time Alpine processes
// the Blade `<template x-teleport>` elements. `scan()` is idempotent, so the
// DOMContentLoaded fallback below is harmless when both fire.
document.addEventListener('alpine:init', scan)

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scan)
} else {
    scan()
}

/**
 * Clears stale renders out of a page just swapped in by `wire:navigate`,
 * BEFORE Alpine initializes it: Alpine teleports into the native slots by
 * selector, and a slot left inside a stale copy would be found first.
 *
 * @returns {void}
 */
function clearStaleRendersOnSwap() {
    document.querySelectorAll('[data-villament]').forEach((element) => {
        if (! mountedIslands.has(element)) {
            clearStaleRender(element)
        }
    })
}

document.addEventListener('livewire:navigating', (event) => {
    event.detail?.onSwap?.(clearStaleRendersOnSwap)
})

document.addEventListener('livewire:navigated', () => {
    teardownOrphans()
    scan()
})

/**
 * Whether a node a morph added or removed is, or holds, an island.
 *
 * @param {Node} node
 * @returns {boolean}
 */
function holdsIsland(node) {
    return node instanceof Element
        && (node.matches('[data-villament]') || node.querySelector('[data-villament]') !== null)
}

let isLivewireHooked = false

/**
 * Registers the morph hooks once Livewire is there; called right away and
 * again on `livewire:init`, whichever comes first wins.
 *
 * @returns {void}
 */
function hookLivewire() {
    const livewire = window.Livewire

    if (isLivewireHooked || typeof livewire?.hook !== 'function') {
        return
    }

    isLivewireHooked = true

    /*
     * The handshake: every Livewire request names the islands already
     * mounted here, as `{livewireId}:{schemaVersion}` pairs. The island's
     * config sits inside `wire:ignore` under a `wire:key` of its schema
     * version, so a commit that leaves the table as it was discards the
     * config the server rendered - records inlined and all. Told which
     * islands it already runs, the server leaves the records out of such a
     * config; a changed schema (a tab that draws another table) is not the
     * pair it mounted with, so that config still inlines its first page
     * for the remount. Without the header - this asset missing or stale -
     * the server sends every config whole, as it always did.
     */
    livewire.hook('request', ({ options }) => {
        const mounted = [...islandConfigs.values()]
            .filter((config) => config.livewireId && config.schemaVersion)
            .map((config) => `${config.livewireId}:${config.schemaVersion}`)

        if (mounted.length > 0) {
            options.headers['X-Villament-Islands'] = mounted.join(',')
        }
    })

    livewire.hook('morph.added', ({ el }) => {
        if (holdsIsland(el)) {
            scan()

            // An island REPLACED by the morph (a new `wire:key`: the schema
            // changed) is reported as an add only - `morph.removed` never
            // fires for the one it displaced - so its app is torn down here,
            // once the morph has taken it out of the document.
            queueMicrotask(teardownOrphans)
        }
    })

    livewire.hook('morph.removed', ({ el }) => {
        if (holdsIsland(el)) {
            // After the morph: a node Livewire only moves is removed and
            // re-added within it, and must keep its app.
            queueMicrotask(teardownOrphans)
        }
    })
}

hookLivewire()
document.addEventListener('livewire:init', hookLivewire)

export { scan, teardownOrphans, hookLivewire }
