/**
 * Anchors an island dropdown panel to its trigger against the WINDOW, not
 * against the cell it is drawn in.
 *
 * The panel used to be anchored in pure CSS (`position: absolute` inside a
 * relative wrapper, see `table.css`). That holds only while nothing between
 * the wrapper and the page clips — and a table's content box is
 * `overflow-x: auto`, so a record's action group on a table of one or two
 * rows was cut off at the table's bottom edge, its lower entries out of
 * reach. Filament avoids the same trap with floating-ui's `strategy: fixed`
 * (`dropdownTeleport()`); the island has no Alpine, so this is that, by hand:
 *
 * - placed below the trigger, aligned to its inline END (or START), in LTR
 *   and RTL alike — the same two placements the CSS anchoring mirrored;
 * - flipped above the trigger when the window has no room below for it;
 * - kept inside the window sideways;
 * - measured against the panel's real containing block, so an ancestor that
 *   makes one (a `transform`, a `scale`) does not throw it off.
 *
 * The node is never moved out of the island: it stays inside its wrapper, so
 * the outside-click test (`root.contains()`) and every inherited style hold.
 */

/** Gap between the trigger and the panel, as Filament's dropdown offset. */
const OFFSET = 8

/** Room kept between the panel and the window's edge. */
const MARGIN = 8

/**
 * @param {HTMLElement} panel The `.fi-dropdown-panel`.
 * @param {{ align?: 'end'|'start' }} [options]
 * @returns {void}
 */
export function placePanel(panel, { align = 'end' } = {}) {
    const wrapper = panel.parentElement

    if (! wrapper || ! panel.isConnected) {
        return
    }

    const trigger = wrapper.querySelector(':scope > .fi-dropdown-trigger') ?? wrapper

    Object.assign(panel.style, {
        position: 'fixed',
        top: '0px',
        left: '0px',
        right: 'auto',
        bottom: 'auto',
    })

    // Where (0, 0) actually landed: the window's corner, unless an ancestor
    // makes a containing block of its own for a fixed element.
    const origin = panel.getBoundingClientRect()
    const anchor = trigger.getBoundingClientRect()
    const width = panel.offsetWidth
    const height = panel.offsetHeight
    const viewportWidth = document.documentElement.clientWidth || window.innerWidth
    const viewportHeight = window.innerHeight

    const isRtl = getComputedStyle(trigger).direction === 'rtl'

    // The inline END is the right edge in LTR and the left edge in RTL; the
    // START the other way round.
    const alignsRight = (align === 'end') !== isRtl

    let left = alignsRight ? anchor.right - width : anchor.left
    left = Math.max(MARGIN, Math.min(left, viewportWidth - width - MARGIN))

    let top = anchor.bottom + OFFSET

    if (top + height > viewportHeight - MARGIN && anchor.top - OFFSET - height >= MARGIN) {
        top = anchor.top - OFFSET - height
    }

    panel.style.top = `${top - origin.top}px`
    panel.style.left = `${left - origin.left}px`
}

/**
 * The function ref of ONE panel: places it the moment it is drawn, again on
 * the next frame (once fonts and icons have laid out), and keeps it on its
 * trigger while anything scrolls or the window resizes. Listeners live only
 * while the panel is open.
 *
 * @param {{ align?: 'end'|'start' }} options
 * @returns {(element: ?Element) => void}
 */
function anchoredPanelRef(options) {
    /** @type {?HTMLElement} */
    let current = null
    let frame = null

    const schedule = () => {
        if (frame !== null) {
            return
        }

        frame = requestAnimationFrame(() => {
            frame = null

            if (current) {
                placePanel(current, options)
            }
        })
    }

    const detach = () => {
        window.removeEventListener('scroll', schedule, true)
        window.removeEventListener('resize', schedule)

        if (frame !== null) {
            cancelAnimationFrame(frame)
            frame = null
        }
    }

    return (element) => {
        if (element === current) {
            return
        }

        detach()
        current = element instanceof HTMLElement ? element : null

        if (! current) {
            return
        }

        placePanel(current, options)
        schedule()

        window.addEventListener('scroll', schedule, { capture: true, passive: true })
        window.addEventListener('resize', schedule, { passive: true })
    }
}

/**
 * Function refs for a component's dropdown panels, ONE PER PANEL: call it
 * with the panel's key (`:ref="anchorPanel(index)"`).
 *
 * One callback shared by every group would lose the open panel: switching
 * from one group to another, Vue attaches the new panel's ref BEFORE it
 * detaches the old one, so the old one's `null` cleared the new panel and
 * its listeners, and the panel stopped following its trigger. Each key keeps
 * its own callback, and the same one across renders, so Vue never re-binds it.
 *
 * @param {{ align?: 'end'|'start' }} [options]
 * @returns {(key: string|number) => (element: ?Element) => void}
 */
export function useAnchoredPanel(options = {}) {
    /** @type {Map<string|number, (element: ?Element) => void>} */
    const refs = new Map()

    return (key) => {
        if (! refs.has(key)) {
            refs.set(key, anchoredPanelRef(options))
        }

        return refs.get(key)
    }
}
