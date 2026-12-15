import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { parsePollingInterval, usePolling } from '../../resources/js/composables/usePolling.js'

describe('parsePollingInterval', () => {
    it.each([
        ['10s', 10000, false, false],
        ['750ms', 750, false, false],
        ['5s.keep-alive', 5000, true, false],
        ['visible.5s', 5000, false, true],
        ['visible', 2000, false, true],
    ])('reads %s', (interval, ms, keepAlive, visibleOnly) => {
        expect(parsePollingInterval(interval)).toEqual({ ms, keepAlive, visibleOnly })
    })

    it.each([null, undefined, '', '0s'])('does not poll for %s', (interval) => {
        expect(parsePollingInterval(interval)).toBeNull()
    })
})

describe('usePolling', () => {
    let hidden = false
    let polling = null

    beforeEach(() => {
        vi.useFakeTimers()
        hidden = false
        vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden)
    })

    afterEach(() => {
        polling?.destroy()
        vi.restoreAllMocks()
        vi.useRealTimers()
    })

    it('polls every interval, follows a new one, stops on null and on destroy', async () => {
        const interval = ref('10s')
        const poll = vi.fn()
        polling = usePolling({ interval, poll, element: () => null })

        vi.advanceTimersByTime(20000)
        expect(poll).toHaveBeenCalledTimes(2)

        interval.value = null
        await nextTick()
        vi.advanceTimersByTime(60000)
        expect(poll).toHaveBeenCalledTimes(2)

        interval.value = '5s'
        await nextTick()
        vi.advanceTimersByTime(5000)
        expect(poll).toHaveBeenCalledTimes(3)

        polling.destroy()
        vi.advanceTimersByTime(60000)
        expect(poll).toHaveBeenCalledTimes(3)
    })

    it('rests in a background tab and catches up once when it is shown', () => {
        const poll = vi.fn()
        polling = usePolling({ interval: ref('10s'), poll, element: () => null })

        hidden = true
        vi.advanceTimersByTime(60000)
        expect(poll).not.toHaveBeenCalled()

        hidden = false
        document.dispatchEvent(new Event('visibilitychange'))
        document.dispatchEvent(new Event('visibilitychange'))
        expect(poll).toHaveBeenCalledTimes(1)
    })

    it('keeps polling a background tab with keep-alive', () => {
        const poll = vi.fn()
        polling = usePolling({ interval: ref('10s.keep-alive'), poll, element: () => null })

        hidden = true
        vi.advanceTimersByTime(10000)
        expect(poll).toHaveBeenCalledTimes(1)
    })

    it('does not poll an island that is not shown', () => {
        const poll = vi.fn()
        polling = usePolling({ interval: ref('10s'), poll, element: () => ({ isConnected: true, checkVisibility: () => false }) })

        vi.advanceTimersByTime(30000)
        expect(poll).not.toHaveBeenCalled()
    })
})
