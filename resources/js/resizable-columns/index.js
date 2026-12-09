/**
 * Resizable columns for a villament island - an ES module of its own, built
 * to `dist/components/resizable-columns.js` and imported by the island ONLY
 * where the feature is on (`VillamentPlugin::resizableColumns()`).
 *
 * It owns no markup. The island's table is Vue's, so nothing is inserted
 * into it and no class of its cells is touched:
 *
 * - the widths are a `<style>` element of rules keyed by the per-column
 *   classes every header and body cell already carries
 *   (`fi-ta-header-cell-{column}` / `fi-ta-cell-{column}`, and the header
 *   filter row's `data-villament-column`), scoped to this island by an
 *   attribute on its root - so they survive any re-render;
 * - the "handle" is a zone, not an element: the few pixels either side of
 *   the border between two header cells, found from the pointer's position.
 *
 * Only a column somebody dragged gets a rule. Every other column, and a
 * table nobody resized, is laid out exactly as without this module.
 */

/** How close to a header cell's edge, in pixels, the pointer grabs it. */
const GRAB_ZONE = 6

let nextId = 0

/**
 * The class suffix the island gives a column's cells - the same conversion
 * `VueTable` / `TableHeader` make.
 *
 * @param {string} key
 * @returns {string}
 */
export function kebab(key) {
    return key
        .replace(/([a-z\d])([A-Z])/g, '$1-$2')
        .replace(/[_\s.]+/g, '-')
        .toLowerCase()
}

/**
 * @param {string} value
 * @returns {string}
 */
function escapeCss(value) {
    return typeof window.CSS?.escape === 'function'
        ? window.CSS.escape(value)
        : value.replace(/[^a-zA-Z0-9_-]/g, (character) => `\\${character}`)
}

/**
 * The stylesheet for the given widths.
 *
 * `max-width` is what holds a column NARROWER than its content in an
 * automatic table layout, and it needs the cell to clip; `min-width` holds
 * it wider. The table itself keeps its own layout and width.
 *
 * @param {string} scope The island's `data-villament-resizable` value.
 * @param {Record<string, number>} widths Pixels by column key.
 * @returns {string}
 */
export function buildCss(scope, widths) {
    const root = `[data-villament-resizable="${scope}"]`

    const rules = [
        // The zone under the pointer: the cursor, and a line on the border
        // that would move (the side is physical - the module works it out
        // from the cell's own direction).
        `${root} th[data-villament-resize-edge], ${root} th[data-villament-resize-edge] * { cursor: col-resize !important; }`,
        `${root} th[data-villament-resize-edge="right"] { box-shadow: inset -2px 0 0 0 var(--primary-500); }`,
        `${root} th[data-villament-resize-edge="left"] { box-shadow: inset 2px 0 0 0 var(--primary-500); }`,
    ]

    for (const [key, width] of Object.entries(widths)) {
        const suffix = escapeCss(kebab(key))
        const size = `${width}px`

        rules.push(
            `${root} th.fi-ta-header-cell-${suffix}, ${root} td.fi-ta-cell-${suffix}, `
            // The header filter row's cell (a column search field, a header
            // filter): its classes are the caller's, so it is named by key.
            + `${root} td[data-villament-column="${escapeCss(key)}"] { `
            + `width: ${size} !important; min-width: ${size} !important; max-width: ${size} !important; `
            + 'overflow: hidden; text-overflow: ellipsis; }',
        )
    }

    return rules.join('\n')
}

/**
 * @typedef {object} ResizableColumnsOptions
 * @property {string[]} columns The keys of the table's columns.
 * @property {Record<string, number>} [widths] The stored widths.
 * @property {number} [minWidth]
 * @property {number} [maxWidth]
 * @property {(widths: Record<string, number>) => void} [onChange] Called once
 *     when a drag ends or a width is reset, with the full list.
 */

/**
 * Makes the columns of the island under `root` resizable.
 *
 * @param {Element} root The island element (stable for the island's life).
 * @param {ResizableColumnsOptions} options
 * @returns {{ destroy: () => void, widths: () => Record<string, number> }}
 */
export function attach(root, options) {
    const minWidth = options.minWidth ?? 40
    const maxWidth = options.maxWidth ?? 1200
    const scope = `v${++nextId}`

    /** @type {Record<string, number>} */
    const widths = { ...(options.widths ?? {}) }

    /** Header cell class -> column key. */
    const keyByClass = new Map()

    for (const key of options.columns ?? []) {
        const className = `fi-ta-header-cell-${kebab(key)}`

        if (! keyByClass.has(className)) {
            keyByClass.set(className, key)
        }
    }

    const style = document.createElement('style')
    style.setAttribute('data-villament-resizable-styles', '')
    root.setAttribute('data-villament-resizable', scope)
    root.appendChild(style)

    /** @returns {void} */
    function render() {
        style.textContent = buildCss(scope, widths)
    }

    render()

    /**
     * @param {?Element} cell
     * @returns {?string} The column a header cell belongs to, or null for
     *     the selection, actions and group cells.
     */
    function keyOf(cell) {
        if (! cell) {
            return null
        }

        for (const className of cell.classList) {
            const key = keyByClass.get(className)

            if (key !== undefined) {
                return key
            }
        }

        return null
    }

    /**
     * The border the pointer is on, if any: the header cell whose width it
     * would change, and which of that cell's own edges is under the pointer.
     *
     * @param {Event} event
     * @returns {?{ cell: Element, key: string, hovered: Element, side: 'left'|'right' }}
     */
    function zoneAt(event) {
        const target = event.target instanceof Element ? event.target : null
        const hovered = target?.closest('th') ?? null

        if (! hovered || ! root.contains(hovered) || ! hovered.closest('thead')) {
            return null
        }

        const rect = hovered.getBoundingClientRect()
        const isRtl = getComputedStyle(hovered).direction === 'rtl'
        const fromLeft = event.clientX - rect.left
        const fromRight = rect.right - event.clientX
        const fromEnd = isRtl ? fromLeft : fromRight
        const fromStart = isRtl ? fromRight : fromLeft

        if (fromEnd <= GRAB_ZONE) {
            const key = keyOf(hovered)

            return key === null ? null : { cell: hovered, key, hovered, side: isRtl ? 'left' : 'right' }
        }

        if (fromStart <= GRAB_ZONE) {
            // The same border, seen from the next cell: it resizes the
            // column before it.
            const previous = hovered.previousElementSibling
            const key = keyOf(previous)

            return key === null ? null : { cell: previous, key, hovered, side: isRtl ? 'right' : 'left' }
        }

        return null
    }

    /** @type {?Element} */
    let marked = null

    /**
     * @param {?Element} cell
     * @param {'left'|'right'} [side]
     * @returns {void}
     */
    function mark(cell, side) {
        if (marked && marked !== cell) {
            marked.removeAttribute('data-villament-resize-edge')
        }

        marked = cell
        cell?.setAttribute('data-villament-resize-edge', side)
    }

    /** @type {?{ key: string, startX: number, startWidth: number, direction: number, moved: boolean }} */
    let drag = null

    let frame = 0

    /** True from the end of a drag until the click that ends it has passed. */
    let swallowsNextClick = false

    /** @returns {void} */
    function emitChange() {
        options.onChange?.({ ...widths })
    }

    /**
     * @param {PointerEvent} event
     * @returns {void}
     */
    function onPointerMove(event) {
        if (drag) {
            const delta = (event.clientX - drag.startX) * drag.direction
            const width = Math.round(Math.min(maxWidth, Math.max(minWidth, drag.startWidth + delta)))

            if (width !== widths[drag.key]) {
                drag.moved = true
                widths[drag.key] = width

                cancelAnimationFrame(frame)
                frame = requestAnimationFrame(render)
            }

            return
        }

        const zone = zoneAt(event)

        mark(zone?.hovered ?? null, zone?.side)
    }

    /**
     * @param {PointerEvent} event
     * @returns {void}
     */
    function onPointerDown(event) {
        if (event.button !== 0) {
            return
        }

        swallowsNextClick = false

        const zone = zoneAt(event)

        if (! zone) {
            return
        }

        // The header cell is also the sort button: the press belongs to the
        // resize alone.
        event.preventDefault()
        event.stopPropagation()

        drag = {
            key: zone.key,
            startX: event.clientX,
            startWidth: zone.cell.getBoundingClientRect().width,
            direction: getComputedStyle(zone.cell).direction === 'rtl' ? -1 : 1,
            moved: false,
        }

        document.documentElement.style.setProperty('user-select', 'none')
        document.documentElement.style.setProperty('cursor', 'col-resize')
        document.addEventListener('pointermove', onPointerMove, true)
        document.addEventListener('pointerup', onPointerUp, true)
        document.addEventListener('pointercancel', onPointerUp, true)
    }

    /** @returns {void} */
    function endDrag() {
        document.documentElement.style.removeProperty('user-select')
        document.documentElement.style.removeProperty('cursor')
        document.removeEventListener('pointermove', onPointerMove, true)
        document.removeEventListener('pointerup', onPointerUp, true)
        document.removeEventListener('pointercancel', onPointerUp, true)
    }

    /** @returns {void} */
    function onPointerUp() {
        const finished = drag

        drag = null
        endDrag()
        cancelAnimationFrame(frame)
        render()

        if (finished) {
            // The release may land inside the cell, on its sort button.
            swallowsNextClick = true
            setTimeout(() => {
                swallowsNextClick = false
            }, 50)
        }

        if (finished?.moved) {
            emitChange()
        }
    }

    /**
     * A click on the border never sorts - neither the one that ends a drag
     * nor the two of a double click.
     *
     * @param {MouseEvent} event
     * @returns {void}
     */
    function onClick(event) {
        if (swallowsNextClick || zoneAt(event)) {
            swallowsNextClick = false
            event.preventDefault()
            event.stopPropagation()
        }
    }

    /**
     * A double click on the border hands the column back to its natural
     * width.
     *
     * @param {MouseEvent} event
     * @returns {void}
     */
    function onDoubleClick(event) {
        const zone = zoneAt(event)

        if (! zone) {
            return
        }

        event.preventDefault()
        event.stopPropagation()

        if (zone.key in widths) {
            delete widths[zone.key]
            render()
            emitChange()
        }
    }

    /** @returns {void} */
    function onPointerLeave() {
        if (! drag) {
            mark(null)
        }
    }

    root.addEventListener('pointermove', onPointerMove)
    root.addEventListener('pointerleave', onPointerLeave)
    root.addEventListener('pointerdown', onPointerDown, true)
    root.addEventListener('click', onClick, true)
    root.addEventListener('dblclick', onDoubleClick, true)

    return {
        widths: () => ({ ...widths }),
        destroy() {
            drag = null
            endDrag()
            cancelAnimationFrame(frame)
            mark(null)
            root.removeEventListener('pointermove', onPointerMove)
            root.removeEventListener('pointerleave', onPointerLeave)
            root.removeEventListener('pointerdown', onPointerDown, true)
            root.removeEventListener('click', onClick, true)
            root.removeEventListener('dblclick', onDoubleClick, true)
            root.removeAttribute('data-villament-resizable')
            style.remove()
        },
    }
}
