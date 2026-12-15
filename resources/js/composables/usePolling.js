import { watch } from 'vue'

/**
 * Parses Filament's `poll()` interval, which stock prints as
 * `wire:poll.{interval}`: a duration (`10s`, `750ms`) and, like any Livewire
 * directive, optional modifiers after it (`10s.keep-alive`, `10s.visible`).
 *
 * @param {?string} interval
 * @returns {?{ ms: number, keepAlive: boolean, visibleOnly: boolean }} Null when the table does not poll.
 */
export function parsePollingInterval(interval) {
    if (typeof interval !== 'string' || interval.trim() === '') {
        return null
    }

    const modifiers = interval.trim().split('.')
    const duration = modifiers.map((modifier) => modifier.match(/^(\d+)(ms|s)$/)).find(Boolean)

    // Livewire's own default for a `wire:poll` that names no duration.
    const ms = duration ? Number(duration[1]) * (duration[2] === 's' ? 1000 : 1) : 2000

    if (ms <= 0) {
        return null
    }

    return {
        ms,
        keepAlive: modifiers.includes('keep-alive'),
        visibleOnly: modifiers.includes('visible'),
    }
}

/**
 * Filament's `poll()`: asks for the rows again every interval.
 *
 * The interval is the one the LAST response carried, so a closure that stops
 * answering one stops the polling, as a stock re-render without `wire:poll`
 * does.
 *
 * A browser tab in the background does not poll (unless `keep-alive`); when
 * it comes back after missing a turn it asks at once. Neither does an island
 * that is not shown (the stock table standing in for it while reordering), or
 * a browser that is offline.
 *
 * @param {{ interval: import('vue').Ref<?string>, poll: () => void, element: () => ?Element }} options
 * @returns {{ destroy: () => void }}
 */
export function usePolling({ interval, poll, element }) {
    /** @type {?ReturnType<typeof setInterval>} */
    let timer = null
    let config = null

    let hasMissedTurn = false

    /** @returns {boolean} */
    function isShown() {
        const el = element()

        if (! el) {
            return true
        }

        if (! el.isConnected || el.checkVisibility?.() === false) {
            return false
        }

        if (! config.visibleOnly) {
            return true
        }

        const { top, bottom } = el.getBoundingClientRect()

        return bottom > 0 && top < window.innerHeight
    }

    /** @returns {void} */
    function turn() {
        if (document.hidden && ! config.keepAlive) {
            hasMissedTurn = true

            return
        }

        hasMissedTurn = false

        if (navigator.onLine === false || ! isShown()) {
            return
        }

        poll()
    }

    /** @returns {void} */
    function onVisibilityChange() {
        if (timer !== null && ! document.hidden && hasMissedTurn) {
            turn()
        }
    }

    /** @returns {void} */
    function stop() {
        clearInterval(timer)
        timer = null
        hasMissedTurn = false
    }

    const stopWatching = watch(interval, (value) => {
        stop()
        config = parsePollingInterval(value)

        if (config) {
            timer = setInterval(turn, config.ms)
        }
    }, { immediate: true })

    document.addEventListener('visibilitychange', onVisibilityChange)

    return {
        destroy: () => {
            stopWatching()
            stop()
            document.removeEventListener('visibilitychange', onVisibilityChange)
        },
    }
}
