import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { placePanel } from '../../resources/js/support/anchorPanel.js'
import RecordActions from '../../resources/js/components/RecordActions.vue'

/**
 * jsdom lays nothing out, so every box is stubbed: a 1000×600 window, a
 * 224×80 panel and a trigger wherever the test puts it.
 */
const PANEL = { width: 224, height: 80 }

/** @type {?HTMLElement} */
let wrapper = null

beforeEach(() => {
    Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: 1000 })
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 600 })
})

afterEach(() => {
    wrapper?.remove()
    wrapper = null
})

/**
 * @param {{ left: number, top: number, width?: number, height?: number }} box
 * @returns {DOMRect}
 */
function rect({ left, top, width = 0, height = 0 }) {
    return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top }
}

/**
 * @param {HTMLElement} element
 * @param {() => DOMRect} box
 * @returns {void}
 */
function stubBox(element, box) {
    element.getBoundingClientRect = box
}

/**
 * Builds `.fi-dropdown > [.fi-dropdown-trigger, .fi-dropdown-panel]` with the
 * trigger at `triggerBox`. The panel's own box follows the top/left written
 * on it, offset by `origin` (a containing block that is not the window).
 *
 * @param {{ left: number, top: number, width?: number, height?: number }} triggerBox
 * @param {{ left: number, top: number }} [origin]
 * @returns {HTMLElement} The panel.
 */
function build(triggerBox, origin = { left: 0, top: 0 }) {
    wrapper = document.createElement('div')
    wrapper.className = 'fi-dropdown villament-dropdown'

    const trigger = document.createElement('div')
    trigger.className = 'fi-dropdown-trigger'
    stubBox(trigger, () => rect(triggerBox))

    const panel = document.createElement('div')
    panel.className = 'fi-dropdown-panel'
    Object.defineProperty(panel, 'offsetWidth', { value: PANEL.width })
    Object.defineProperty(panel, 'offsetHeight', { value: PANEL.height })
    stubBox(panel, () => rect({
        left: parseFloat(panel.style.left || '0') + origin.left,
        top: parseFloat(panel.style.top || '0') + origin.top,
        ...PANEL,
    }))

    wrapper.append(trigger, panel)
    document.body.append(wrapper)

    return panel
}

describe('placePanel', () => {
    it('takes the panel out of the scroll box: fixed, against the window', () => {
        const panel = build({ left: 700, top: 100, width: 32, height: 32 })

        placePanel(panel)

        expect(panel.style.position).toBe('fixed')
        expect(panel.style.right).toBe('auto')
        expect(panel.style.bottom).toBe('auto')
    })

    it('opens below the trigger, aligned to its inline end (right, in LTR)', () => {
        const panel = build({ left: 700, top: 100, width: 32, height: 32 })

        placePanel(panel)

        expect(panel.style.top).toBe(`${132 + 8}px`)
        expect(panel.style.left).toBe(`${732 - PANEL.width}px`)
    })

    it('aligns to the LEFT edge in RTL, where the inline end is', () => {
        const panel = build({ left: 100, top: 100, width: 32, height: 32 })
        panel.previousElementSibling.style.direction = 'rtl'

        placePanel(panel)

        expect(panel.style.left).toBe('100px')
    })

    it('the start variant opens toward the inline end instead', () => {
        const panel = build({ left: 100, top: 100, width: 32, height: 32 })

        placePanel(panel, { align: 'start' })

        expect(panel.style.left).toBe('100px')
    })

    it('flips above the trigger when the window has no room below', () => {
        const panel = build({ left: 700, top: 540, width: 32, height: 32 })

        placePanel(panel)

        expect(panel.style.top).toBe(`${540 - 8 - PANEL.height}px`)
    })

    it('stays inside the window sideways', () => {
        const panel = build({ left: 20, top: 100, width: 32, height: 32 })

        placePanel(panel)

        expect(panel.style.left).toBe('8px')
    })

    it('corrects for an ancestor that makes its own containing block', () => {
        const panel = build({ left: 700, top: 100, width: 32, height: 32 }, { left: 50, top: 30 })

        placePanel(panel)

        expect(panel.style.top).toBe(`${140 - 30}px`)
        expect(panel.style.left).toBe(`${508 - 50}px`)
    })
})

describe('record action group', () => {
    it('places its open panel against the window', async () => {
        const component = mount(RecordActions, {
            attachTo: document.body,
            props: {
                structure: [
                    { type: 'group', label: 'More', iconHtml: '<svg></svg>', actions: ['receipt'] },
                ],
                names: ['receipt'],
                defaults: {
                    receipt: { name: 'receipt', label: 'Receipt', view: 'grouped', tag: 'button', class: 'fi-dropdown-list-item', extraAttributes: {} },
                },
            },
        })

        await component.get('.fi-dropdown-trigger button').trigger('click')
        await nextTick()

        expect(component.get('.fi-dropdown-panel').element.style.position).toBe('fixed')

        component.unmount()
    })
})
