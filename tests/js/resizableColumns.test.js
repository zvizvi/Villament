import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { attach, buildCss, kebab } from '../../resources/js/resizable-columns/index.js'
import { setResizableColumnsImporter, useResizableColumns } from '../../resources/js/support/resizableColumns.js'

/** @type {?HTMLElement} */
let root = null

/** Left edge and width of each header cell, by class - jsdom lays nothing out. */
const boxes = {
    'fi-ta-selection-cell': [0, 40],
    'fi-ta-header-cell-name': [40, 200],
    'fi-ta-header-cell-customer-email': [240, 300],
}

/**
 * @param {string} direction
 * @returns {void}
 */
function build(direction = 'ltr') {
    root = document.createElement('div')
    root.innerHTML = `
        <table dir="${direction}" style="direction: ${direction}">
            <thead><tr>
                <th class="fi-ta-cell fi-ta-selection-cell"></th>
                <th class="fi-ta-header-cell fi-ta-header-cell-name"><button class="sort">Name</button></th>
                <th class="fi-ta-header-cell fi-ta-header-cell-customer-email">Email</th>
            </tr></thead>
            <tbody><tr>
                <td></td>
                <td class="fi-ta-cell fi-ta-cell-name">Jane</td>
                <td class="fi-ta-cell fi-ta-cell-customer-email">jane@example.com</td>
            </tr></tbody>
        </table>
    `
    document.body.appendChild(root)

    root.querySelectorAll('th').forEach((cell) => {
        cell.style.direction = direction

        const [left, width] = Object.entries(boxes).find(([name]) => cell.classList.contains(name))[1]
        const x = direction === 'rtl' ? 540 - left - width : left

        cell.getBoundingClientRect = () => ({ left: x, right: x + width, width, top: 0, bottom: 30, height: 30 })
    })
}

/**
 * @param {Element} target
 * @param {string} type
 * @param {number} clientX
 * @returns {Event}
 */
function fire(target, type, clientX) {
    const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX, button: 0 })

    target.dispatchEvent(event)

    return event
}

const columns = ['name', 'customer.email']
const nameCell = () => root.querySelector('.fi-ta-header-cell-name')
const emailCell = () => root.querySelector('.fi-ta-header-cell-customer-email')
const css = () => root.querySelector('style[data-villament-resizable-styles]').textContent

beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', (callback) => {
        callback()

        return 1
    })
    vi.stubGlobal('cancelAnimationFrame', () => {})
})

afterEach(() => {
    root?.remove()
    root = null
    vi.unstubAllGlobals()
})

describe('resizable columns module', () => {
    it('names a column by the class its cells already carry', () => {
        expect(kebab('customer.email')).toBe('customer-email')
        expect(kebab('createdAt')).toBe('created-at')
    })

    it('writes no width rule for a table nobody resized', () => {
        expect(buildCss('v1', {})).not.toContain('width:')
    })

    it('applies the stored widths to the header and the body cells of that column alone', () => {
        build()
        attach(root, { columns, widths: { 'customer.email': 180 } })

        expect(css()).toContain('th.fi-ta-header-cell-customer-email')
        expect(css()).toContain('td.fi-ta-cell-customer-email')
        expect(css()).toContain('max-width: 180px')
        expect(css()).toContain('td[data-villament-column="customer\\.email"]')
        expect(css()).not.toContain('fi-ta-header-cell-name')
        expect(root.querySelector('table').getAttribute('style')).toBe('direction: ltr')
    })

    it('drags the end edge of a header cell and reports the widths once, on release', () => {
        build()
        const onChange = vi.fn()
        attach(root, { columns, onChange })

        fire(nameCell(), 'pointerdown', 238)
        fire(document, 'pointermove', 288)
        fire(document, 'pointermove', 298)

        expect(onChange).not.toHaveBeenCalled()
        expect(css()).toContain('width: 260px')

        fire(document, 'pointerup', 298)

        expect(onChange).toHaveBeenCalledTimes(1)
        expect(onChange).toHaveBeenCalledWith({ name: 260 })
    })

    it('resizes the column before it when the border is grabbed from the next cell', () => {
        build()
        const onChange = vi.fn()
        attach(root, { columns, onChange })

        fire(emailCell(), 'pointerdown', 242)
        fire(document, 'pointermove', 222)
        fire(document, 'pointerup', 222)

        expect(onChange).toHaveBeenCalledWith({ name: 180 })
    })

    it('mirrors the edge and the direction of the drag under RTL', () => {
        build('rtl')
        const onChange = vi.fn()
        attach(root, { columns, onChange })

        // The name column spans 300..500; its END edge is the left one.
        fire(nameCell(), 'pointerdown', 302)
        fire(document, 'pointermove', 262)
        fire(document, 'pointerup', 262)

        expect(onChange).toHaveBeenCalledWith({ name: 240 })
    })

    it('holds a width inside the limits', () => {
        build()
        const onChange = vi.fn()
        attach(root, { columns, minWidth: 60, maxWidth: 400, onChange })

        fire(nameCell(), 'pointerdown', 238)
        fire(document, 'pointermove', -500)
        fire(document, 'pointerup', -500)

        expect(onChange).toHaveBeenLastCalledWith({ name: 60 })
    })

    it('never resizes from the selection cell, nor from the middle of a cell', () => {
        build()
        const onChange = vi.fn()
        attach(root, { columns, onChange })

        const selection = fire(root.querySelector('.fi-ta-selection-cell'), 'pointerdown', 38)
        const middle = fire(nameCell(), 'pointerdown', 140)

        fire(document, 'pointermove', 300)
        fire(document, 'pointerup', 300)

        expect(selection.defaultPrevented).toBe(false)
        expect(middle.defaultPrevented).toBe(false)
        expect(onChange).not.toHaveBeenCalled()
    })

    it('keeps a press on the border from sorting, during the drag and after it', () => {
        build()
        attach(root, { columns })

        const sorted = vi.fn()
        root.querySelector('.sort').addEventListener('click', sorted)

        fire(root.querySelector('.sort'), 'click', 238)
        expect(sorted).not.toHaveBeenCalled()

        fire(nameCell(), 'pointerdown', 238)
        fire(document, 'pointermove', 150)
        fire(document, 'pointerup', 150)
        fire(root.querySelector('.sort'), 'click', 150)
        expect(sorted).not.toHaveBeenCalled()

        fire(root.querySelector('.sort'), 'click', 140)
        expect(sorted).toHaveBeenCalledTimes(1)
    })

    it('hands a column back to its natural width on a double click on its border', () => {
        build()
        const onChange = vi.fn()
        attach(root, { columns, widths: { name: 320, 'customer.email': 180 }, onChange })

        fire(nameCell(), 'dblclick', 238)

        expect(onChange).toHaveBeenCalledWith({ 'customer.email': 180 })
        expect(css()).not.toContain('fi-ta-header-cell-name')
    })

    it('marks the border under the pointer and lets go of it', () => {
        build()
        attach(root, { columns })

        fire(nameCell(), 'pointermove', 238)
        expect(nameCell().getAttribute('data-villament-resize-edge')).toBe('right')

        fire(nameCell(), 'pointermove', 140)
        expect(nameCell().hasAttribute('data-villament-resize-edge')).toBe(false)
    })

    it('leaves nothing behind once destroyed', () => {
        build()
        const onChange = vi.fn()
        const handle = attach(root, { columns, widths: { name: 320 }, onChange })

        handle.destroy()

        expect(root.querySelector('style')).toBeNull()
        expect(root.hasAttribute('data-villament-resizable')).toBe(false)

        fire(nameCell(), 'pointerdown', 238)
        fire(document, 'pointermove', 300)
        fire(document, 'pointerup', 300)
        expect(onChange).not.toHaveBeenCalled()
    })
})

describe('the island’s share of resizable columns', () => {
    afterEach(() => {
        setResizableColumnsImporter((src) => import(/* @vite-ignore */ src))
    })

    it('imports nothing where the config does not opt in', () => {
        const importer = vi.fn()
        setResizableColumnsImporter(importer)

        const destroy = useResizableColumns({ config: null, rootElement: document.body, columns, onChange: () => {} })

        expect(importer).not.toHaveBeenCalled()
        expect(() => destroy()).not.toThrow()
    })

    it('imports the module from the configured address and attaches it', async () => {
        build()
        const destroyHandle = vi.fn()
        const attachSpy = vi.fn(() => ({ destroy: destroyHandle }))
        setResizableColumnsImporter(vi.fn(async () => ({ attach: attachSpy })))

        const destroy = useResizableColumns({
            config: { src: '/js/resizable-columns.js', widths: { name: 120 }, minWidth: 40, maxWidth: 900 },
            rootElement: root,
            columns,
            onChange: () => {},
        })

        await Promise.resolve()
        await Promise.resolve()

        expect(attachSpy).toHaveBeenCalledWith(root, expect.objectContaining({ columns, widths: { name: 120 }, maxWidth: 900 }))

        destroy()
        expect(destroyHandle).toHaveBeenCalled()
    })

    it('never attaches to an island torn down before the module arrived', async () => {
        build()
        const attachSpy = vi.fn()
        setResizableColumnsImporter(async () => ({ attach: attachSpy }))

        useResizableColumns({ config: { src: '/x.js' }, rootElement: root, columns, onChange: () => {} })()

        await Promise.resolve()
        await Promise.resolve()

        expect(attachSpy).not.toHaveBeenCalled()
    })
})
