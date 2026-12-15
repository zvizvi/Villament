import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { useTableData } from '../../resources/js/composables/useTableData.js'

const ENDPOINT = 'https://host.test/admin/villament/users/data'

/**
 * @returns {import('../../resources/js/composables/useTableState.js').TableState}
 */
function makeState() {
    return {
        sort: ref(null),
        search: ref(''),
        columnSearches: ref({}),
        filters: ref({}),
        page: ref(1),
        perPage: ref(10),
        cursor: ref(null),
        tab: ref(null),
        properties: ref({}),
        destroy: () => {},
    }
}

/**
 * @param {object} [overrides]
 * @returns {{ ok: boolean, json: () => Promise<object> }}
 */
function jsonResponse(overrides = {}) {
    return {
        ok: true,
        json: async () => ({
            records: [],
            meta: { currentPage: 1, perPage: 10, total: 0, lastPage: 1, from: null, to: null },
            schemaVersion: 'v1',
            ...overrides,
        }),
    }
}

describe('useTableData', () => {
    /** @type {import('vitest').Mock} */
    let fetchMock

    beforeEach(() => {
        vi.useFakeTimers()
        fetchMock = vi.fn()
        vi.stubGlobal('fetch', fetchMock)
        window.sessionStorage.clear()
    })

    afterEach(() => {
        vi.unstubAllGlobals()
        vi.useRealTimers()
    })

    it('debounces rapid search changes into a single fetch after 300ms', async () => {
        fetchMock.mockResolvedValue(jsonResponse())

        const state = makeState()
        const data = useTableData(ENDPOINT, state, { schemaVersion: 'v1' })

        state.search.value = 'j'
        state.search.value = 'ja'
        state.search.value = 'jane'

        expect(fetchMock).not.toHaveBeenCalled()

        await vi.advanceTimersByTimeAsync(299)
        expect(fetchMock).not.toHaveBeenCalled()

        await vi.advanceTimersByTimeAsync(1)
        expect(fetchMock).toHaveBeenCalledTimes(1)

        const requestedUrl = new URL(fetchMock.mock.calls[0][0])
        expect(requestedUrl.searchParams.get('search')).toBe('jane')

        data.destroy()
    })

    it('resets the page to 1 when the search changes', async () => {
        fetchMock.mockResolvedValue(jsonResponse())

        const state = makeState()
        state.page.value = 5

        const data = useTableData(ENDPOINT, state, { schemaVersion: 'v1' })

        state.search.value = 'jane'
        expect(state.page.value).toBe(1)

        await vi.advanceTimersByTimeAsync(300)

        expect(fetchMock).toHaveBeenCalledTimes(1)

        const requestedUrl = new URL(fetchMock.mock.calls[0][0])
        expect(requestedUrl.searchParams.has('page')).toBe(false)
        expect(requestedUrl.searchParams.get('search')).toBe('jane')

        data.destroy()
    })

    it('fetches immediately (no debounce) on filter changes, sending the complete filters map', async () => {
        fetchMock.mockResolvedValue(jsonResponse())

        const state = makeState()
        state.page.value = 4
        state.filters.value = {
            status: { value: '' },
            statuses: { values: [] },
        }

        const data = useTableData(ENDPOINT, state, { schemaVersion: 'v1' })

        state.filters.value = {
            status: { value: 'archived' },
            statuses: { values: [] },
        }

        // No debounce: the fetch happens synchronously with the change.
        expect(fetchMock).toHaveBeenCalledTimes(1)

        const params = new URL(fetchMock.mock.calls[0][0]).searchParams
        expect(params.get('filters[status][value]')).toBe('archived')

        // Complete map: the cleared multi-select is sent explicitly.
        expect(params.get('filters[statuses][values]')).toBe('')

        // Filter changes reset the page to 1.
        expect(state.page.value).toBe(1)
        expect(params.has('page')).toBe(false)

        data.destroy()
    })

    it("sends the page's own properties on every request, and a change refetches from page 1", async () => {
        fetchMock.mockResolvedValue(jsonResponse())

        const state = makeState()
        state.properties.value = { selectedCampaign: null, campaigns: ['a', 'b'] }
        state.page.value = 3

        const data = useTableData(ENDPOINT, state, { schemaVersion: 'v1' })

        state.page.value = 4
        let params = new URL(fetchMock.mock.calls[0][0]).searchParams
        expect(params.get('properties[selectedCampaign]')).toBe('')
        expect(params.getAll('properties[campaigns][]')).toEqual(['a', 'b'])

        state.properties.value = { selectedCampaign: 'c-1', campaigns: [] }

        expect(fetchMock).toHaveBeenCalledTimes(2)
        expect(state.page.value).toBe(1)

        params = new URL(fetchMock.mock.calls[1][0]).searchParams
        expect(params.get('properties[selectedCampaign]')).toBe('c-1')
        // An emptied list still says so: one empty value, read as [] server-side.
        expect(params.get('properties[campaigns]')).toBe('')
        expect(params.has('properties[campaigns][]')).toBe(false)
        expect(params.has('page')).toBe(false)

        data.destroy()
    })

    it('sends the active tab on every request, and a tab change resets the page', async () => {
        fetchMock.mockResolvedValue(jsonResponse())

        const state = makeState()
        state.tab.value = 'todo'
        state.page.value = 3

        const data = useTableData(ENDPOINT, state, { schemaVersion: 'v1' })

        state.page.value = 4
        expect(new URL(fetchMock.mock.calls[0][0]).searchParams.get('tab')).toBe('todo')

        state.tab.value = 'done'

        expect(fetchMock).toHaveBeenCalledTimes(2)
        expect(state.page.value).toBe(1)

        const params = new URL(fetchMock.mock.calls[1][0]).searchParams
        expect(params.get('tab')).toBe('done')
        expect(params.has('page')).toBe(false)

        data.destroy()
    })

    it('exposes indicators from the initial data and every response', async () => {
        const responseIndicators = [{ filter: 'status', field: null, label: 'Status: Archived', removable: true }]
        fetchMock.mockResolvedValue(jsonResponse({ indicators: responseIndicators }))

        const state = makeState()
        const data = useTableData(ENDPOINT, state, {
            initialData: {
                records: [],
                meta: { currentPage: 1, perPage: 10, total: 0, lastPage: 1, from: null, to: null },
                indicators: [{ filter: 'status', field: null, label: 'Status: Active', removable: true }],
            },
            schemaVersion: 'v1',
        })

        expect(data.indicators.value).toEqual([
            { filter: 'status', field: null, label: 'Status: Active', removable: true },
        ])

        state.filters.value = { status: { value: 'archived' } }
        await vi.runAllTimersAsync()

        expect(data.indicators.value).toEqual(responseIndicators)

        data.destroy()
    })

    it('aborts the in-flight request when a second fetch starts', async () => {
        /** @type {AbortSignal[]} */
        const signals = []

        fetchMock.mockImplementation((url, { signal }) => {
            signals.push(signal)

            // Never-resolving request that rejects on abort, like real fetch.
            return new Promise((resolve, reject) => {
                signal.addEventListener('abort', () => {
                    const abortError = new Error('The operation was aborted.')
                    abortError.name = 'AbortError'
                    reject(abortError)
                })
            })
        })

        const state = makeState()
        const data = useTableData(ENDPOINT, state, { schemaVersion: 'v1' })

        state.sort.value = 'name:asc'
        expect(fetchMock).toHaveBeenCalledTimes(1)
        expect(signals[0].aborted).toBe(false)

        state.sort.value = 'name:desc'
        expect(fetchMock).toHaveBeenCalledTimes(2)
        expect(signals[0].aborted).toBe(true)
        expect(signals[1].aborted).toBe(false)

        // The aborted request must not surface as an error.
        await vi.runAllTimersAsync()
        expect(data.error.value).toBeNull()

        data.destroy()
    })

    it('exposes the error and recovers via retry()', async () => {
        fetchMock.mockRejectedValueOnce(new Error('Network down'))

        const state = makeState()
        const data = useTableData(ENDPOINT, state, { schemaVersion: 'v1' })

        state.sort.value = 'name:asc'
        await vi.runAllTimersAsync()

        expect(data.error.value).toBeInstanceOf(Error)
        expect(data.error.value.message).toBe('Network down')
        expect(data.isLoading.value).toBe(false)

        const records = [{ key: '1', cells: {}, can: {} }]
        fetchMock.mockResolvedValueOnce(jsonResponse({ records }))

        await data.retry()

        expect(data.error.value).toBeNull()
        expect(data.records.value).toEqual(records)

        data.destroy()
    })

    it('keeps current rows visible while loading', async () => {
        const initialRecords = [{ key: '1', cells: {}, can: {} }]

        fetchMock.mockImplementation(() => new Promise(() => {}))

        const state = makeState()
        const data = useTableData(ENDPOINT, state, {
            initialData: {
                records: initialRecords,
                meta: { currentPage: 1, perPage: 10, total: 1, lastPage: 1, from: 1, to: 1 },
            },
            schemaVersion: 'v1',
        })

        state.sort.value = 'name:asc'

        expect(data.isLoading.value).toBe(true)
        expect(data.records.value).toEqual(initialRecords)

        data.destroy()
    })

    it('reloads the page on schema version drift', async () => {
        fetchMock.mockResolvedValue(jsonResponse({ schemaVersion: 'v2-after-deploy' }))

        const reload = vi.fn()
        const originalLocation = window.location
        vi.stubGlobal('location', { ...originalLocation, reload })

        const state = makeState()
        const data = useTableData(ENDPOINT, state, { schemaVersion: 'v1' })

        state.sort.value = 'name:asc'
        await vi.runAllTimersAsync()

        expect(reload).toHaveBeenCalledTimes(1)

        data.destroy()
    })

    it('does not reload again when the same drift survives the reload', async () => {
        fetchMock.mockResolvedValue(jsonResponse({
            schemaVersion: 'v2-endpoint',
            records: [{ key: 1, cells: {} }],
        }))

        const reload = vi.fn()
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
        vi.stubGlobal('location', { ...window.location, reload })

        // The page already reloaded once for exactly this pair.
        window.sessionStorage.setItem('villament:drift-reload', 'v1->v2-endpoint')

        const state = makeState()
        const data = useTableData(ENDPOINT, state, { schemaVersion: 'v1' })

        state.page.value = 2
        await vi.runAllTimersAsync()

        expect(reload).not.toHaveBeenCalled()
        expect(data.records.value).toEqual([{ key: 1, cells: {} }])
        expect(warn).toHaveBeenCalledOnce()

        warn.mockRestore()
        data.destroy()
    })

    it('reloads for a new pair even after reloading for an older one', async () => {
        fetchMock.mockResolvedValue(jsonResponse({ schemaVersion: 'v3-next-deploy' }))

        const reload = vi.fn()
        vi.stubGlobal('location', { ...window.location, reload })
        window.sessionStorage.setItem('villament:drift-reload', 'v1->v2-endpoint')

        const state = makeState()
        const data = useTableData(ENDPOINT, state, { schemaVersion: 'v1' })

        state.sort.value = 'name:asc'
        await vi.runAllTimersAsync()

        expect(reload).toHaveBeenCalledTimes(1)
        expect(window.sessionStorage.getItem('villament:drift-reload')).toBe('v1->v3-next-deploy')

        data.destroy()
    })

    it('moves a page past the last one back to the last page', async () => {
        fetchMock.mockResolvedValue(jsonResponse({
            meta: { currentPage: 1, perPage: 10, total: 2, lastPage: 1, from: 1, to: 2 },
        }))

        const state = makeState()
        state.page.value = 5

        const data = useTableData(ENDPOINT, state, {
            initialData: {
                records: [],
                meta: { currentPage: 5, perPage: 10, total: 2, lastPage: 1, from: null, to: null },
            },
            schemaVersion: 'v1',
        })

        await vi.runAllTimersAsync()

        expect(state.page.value).toBe(1)
        expect(fetchMock).toHaveBeenCalledTimes(1)
        expect(fetchMock.mock.calls[0][0]).not.toContain('page=5')

        data.destroy()
    })

    it('leaves a cursor-paginated table alone (it has no last page)', async () => {
        const state = makeState()

        const data = useTableData(ENDPOINT, state, {
            initialData: {
                records: [],
                meta: { currentPage: null, perPage: 10, total: null, lastPage: null, from: null, to: null },
            },
            schemaVersion: 'v1',
        })

        await vi.runAllTimersAsync()

        expect(state.page.value).toBe(1)
        expect(fetchMock).not.toHaveBeenCalled()

        data.destroy()
    })

    it('sends the cursor instead of the page, and search changes clear it', async () => {
        const state = makeState()

        const data = useTableData(ENDPOINT, state, {
            initialData: {
                records: [],
                meta: { currentPage: null, perPage: 10, total: null, lastPage: null, from: null, to: null },
                indicators: [],
            },
            schemaVersion: 'v1',
        })

        // Cursor change fetches immediately with the cursor param (no page).
        state.cursor.value = 'CURSOR1'
        await vi.runAllTimersAsync()
        const cursorCall = fetchMock.mock.calls.at(-1)[0]
        expect(cursorCall).toContain('cursor=CURSOR1')
        expect(cursorCall).not.toContain('page=')

        // A search change resets the cursor and fetches without it.
        state.search.value = 'needle'
        await vi.advanceTimersByTimeAsync(300)

        expect(state.cursor.value).toBeNull()
        expect(fetchMock.mock.calls.at(-1)[0]).not.toContain('cursor=')

        data.destroy()
    })

    describe('infinite mode', () => {
        /**
         * @param {number} page
         * @param {number} lastPage
         * @param {object} [extra]
         */
        function pageResponse(page, lastPage, extra = {}) {
            return jsonResponse({
                records: [{ key: `r${page}a`, cells: {}, actions: { edit: {} } }, { key: `r${page}b`, cells: {}, actions: { edit: { label: 'Own' } } }],
                actionDefaults: { edit: { label: `Edit ${page}`, color: 'gray' } },
                meta: { paginated: true, currentPage: page, perPage: 2, total: lastPage * 2, lastPage, from: 1, to: 2 },
                ...extra,
            })
        }

        function initialPage(lastPage = 3) {
            return {
                records: [{ key: 'r1a', cells: {}, actions: { edit: {} } }, { key: 'r1b', cells: {}, actions: { edit: {} } }],
                actionDefaults: { edit: { label: 'Edit 1' } },
                meta: { paginated: true, currentPage: 1, perPage: 2, total: lastPage * 2, lastPage, from: 1, to: 2 },
            }
        }

        it('appends the next page, with each record carrying its own actions whole', async () => {
            fetchMock.mockResolvedValueOnce(pageResponse(2, 3))

            const state = makeState()
            const data = useTableData(ENDPOINT, state, { schemaVersion: 'v1', infinite: true, initialData: initialPage() })

            expect(data.actionDefaults.value).toEqual({})
            expect(data.records.value[0].actions.edit.label).toBe('Edit 1')
            expect(data.hasMore.value).toBe(true)

            await data.loadMore()

            expect(new URL(fetchMock.mock.calls[0][0]).searchParams.get('page')).toBe('2')
            expect(state.page.value).toBe(1)
            expect(data.records.value.map((record) => record.key)).toEqual(['r1a', 'r1b', 'r2a', 'r2b'])
            expect(data.records.value[2].actions.edit).toEqual({ label: 'Edit 2', color: 'gray' })
            expect(data.records.value[3].actions.edit).toEqual({ label: 'Own', color: 'gray' })

            data.destroy()
        })

        it('stops asking once the last page is in', async () => {
            fetchMock.mockResolvedValueOnce(pageResponse(2, 2))

            const data = useTableData(ENDPOINT, makeState(), { schemaVersion: 'v1', infinite: true, initialData: initialPage(2) })

            await data.loadMore()
            expect(data.hasMore.value).toBe(false)

            await data.loadMore()
            expect(fetchMock).toHaveBeenCalledTimes(1)

            data.destroy()
        })

        it('re-reads every loaded page on a quiet refetch, so the place is kept', async () => {
            fetchMock
                .mockResolvedValueOnce(pageResponse(2, 3))
                .mockResolvedValueOnce(pageResponse(1, 3))
                .mockResolvedValueOnce(pageResponse(2, 3))

            const data = useTableData(ENDPOINT, makeState(), { schemaVersion: 'v1', infinite: true, initialData: initialPage() })

            await data.loadMore()
            await data.fetchNow({ quiet: true })

            const pages = fetchMock.mock.calls.slice(1).map(([url]) => new URL(url).searchParams.get('page'))
            expect(pages).toEqual([null, '2'])
            expect(data.records.value).toHaveLength(4)
            expect(data.hasMore.value).toBe(true)

            data.destroy()
        })

        it('starts again from the top when a filter changes', async () => {
            fetchMock
                .mockResolvedValueOnce(pageResponse(2, 3))
                .mockResolvedValueOnce(pageResponse(1, 3))

            const state = makeState()
            const data = useTableData(ENDPOINT, state, { schemaVersion: 'v1', infinite: true, initialData: initialPage() })

            await data.loadMore()

            state.filters.value = { status: { value: 'open' } }
            await vi.waitFor(() => expect(data.isLoading.value).toBe(false))

            expect(fetchMock).toHaveBeenCalledTimes(2)
            expect(new URL(fetchMock.mock.calls[1][0]).searchParams.get('page')).toBeNull()
            expect(data.records.value.map((record) => record.key)).toEqual(['r1a', 'r1b'])

            data.destroy()
        })

        it('keeps a record that slid into the next page once', async () => {
            fetchMock.mockResolvedValueOnce(jsonResponse({
                records: [{ key: 'r1b', cells: {} }, { key: 'r2a', cells: {} }],
                meta: { paginated: true, currentPage: 2, perPage: 2, total: 6, lastPage: 3 },
            }))

            const data = useTableData(ENDPOINT, makeState(), { schemaVersion: 'v1', infinite: true, initialData: initialPage() })

            await data.loadMore()

            expect(data.records.value.map((record) => record.key)).toEqual(['r1a', 'r1b', 'r2a'])

            data.destroy()
        })

        it('replaces rows as before outside infinite mode', async () => {
            fetchMock.mockResolvedValueOnce(pageResponse(2, 3))

            const state = makeState()
            const data = useTableData(ENDPOINT, state, { schemaVersion: 'v1', initialData: initialPage() })

            expect(data.hasMore.value).toBe(false)

            state.page.value = 2
            await vi.waitFor(() => expect(data.isLoading.value).toBe(false))

            expect(data.records.value.map((record) => record.key)).toEqual(['r2a', 'r2b'])
            expect(data.actionDefaults.value).toEqual({ edit: { label: 'Edit 2', color: 'gray' } })

            data.destroy()
        })
    })

    describe('poll()', () => {
        const row = (name) => ({ key: '1', cells: { name: { type: 'text', formatted: name } } })
        const initialData = { records: [row('before')], meta: { currentPage: 2, perPage: 10, lastPage: 3 }, pollingInterval: '10s' }

        it('re-reads the rows quietly, on the page the person is on, and follows the interval', async () => {
            const state = makeState()
            state.page.value = 2
            const data = useTableData(ENDPOINT, state, { schemaVersion: 'v1', initialData })
            expect(data.pollingInterval.value).toBe('10s')

            fetchMock.mockResolvedValue(jsonResponse({ records: [row('after')], meta: { currentPage: 2, perPage: 10, lastPage: 3 }, pollingInterval: null }))

            const polled = data.poll()
            expect(data.isQuietFetch.value).toBe(true)
            await polled

            expect(new URL(fetchMock.mock.calls[0][0]).searchParams.get('page')).toBe('2')
            expect(data.records.value[0].cells.name.formatted).toBe('after')
            expect(data.pollingInterval.value).toBeNull()

            data.destroy()
        })

        it('gives way to a fetch in flight and to a search still being typed', async () => {
            const state = makeState()
            const data = useTableData(ENDPOINT, state, { schemaVersion: 'v1', initialData: { ...initialData, meta: null } })
            let land
            fetchMock.mockReturnValueOnce(new Promise((resolve) => { land = resolve }))

            state.sort.value = 'name:asc'
            await data.poll()
            expect(fetchMock).toHaveBeenCalledTimes(1)
            expect(data.isQuietFetch.value).toBe(false)

            land(jsonResponse())
            await vi.advanceTimersByTimeAsync(0)

            state.search.value = 'ja'
            await data.poll()
            expect(fetchMock).toHaveBeenCalledTimes(1)

            data.destroy()
        })

        it('keeps the rows and shows no error when a turn fails', async () => {
            const state = makeState()
            state.page.value = 2
            const data = useTableData(ENDPOINT, state, { schemaVersion: 'v1', initialData })
            fetchMock.mockResolvedValue({ ok: false, status: 503 })

            await data.poll()

            expect(data.error.value).toBeNull()
            expect(data.isLoading.value).toBe(false)
            expect(data.records.value[0].cells.name.formatted).toBe('before')
            expect(data.pollingInterval.value).toBe('10s')

            data.destroy()
        })

        it('stops on a schema drift, leaving the rows and the page alone', async () => {
            const state = makeState()
            state.page.value = 2
            const data = useTableData(ENDPOINT, state, { schemaVersion: 'v1', initialData })
            fetchMock.mockResolvedValue(jsonResponse({ records: [row('after')], schemaVersion: 'v2' }))

            await data.poll()

            expect(window.sessionStorage.length).toBe(0)
            expect(data.records.value[0].cells.name.formatted).toBe('before')
            expect(data.pollingInterval.value).toBeNull()

            data.destroy()
        })
    })
})
