import { computed, ref, watch } from 'vue'
import { appendFilterParams } from '../support/filterParams.js'

/**
 * @typedef {object} TableMeta
 * @property {number} currentPage
 * @property {number} perPage
 * @property {?number} total Null for simple/cursor pagination (future).
 * @property {?number} lastPage
 * @property {?number} from
 * @property {?number} to
 */

/**
 * @typedef {object} TableRecord
 * @property {string} key
 * @property {Object<string, object>} cells Pre-formatted cell payloads, keyed by column key.
 * @property {Object<string, boolean>} [can] Per-record permissions.
 */

/**
 * @typedef {object} FilterIndicator
 * @property {string} filter Filter name.
 * @property {?string} field Form field to clear on removal (fallback filters), or null.
 * @property {string} label Chip label, e.g. `"Status: Archived"`.
 * @property {boolean} removable
 */

/**
 * @typedef {object} TableData
 * @property {import('vue').Ref<TableRecord[]>} records
 * @property {import('vue').Ref<?TableMeta>} meta
 * @property {import('vue').Ref<FilterIndicator[]>} indicators Active-filter chips, always from the latest server response.
 * @property {import('vue').Ref<Object<string, object>>} actionDefaults Per-response action fields that came out identical across every record; each record carries only its differences.
 * @property {import('vue').Ref<boolean>} isLoading
 * @property {import('vue').Ref<boolean>} isQuietFetch The fetch in flight was asked to stay quiet: the rows are replaced when it lands and nothing shows it meanwhile.
 * @property {import('vue').Ref<number>} fetchCount Increments as each fetch starts, a replacing one included.
 * @property {import('vue').Ref<?Error>} error
 * @property {() => Promise<void>} retry Re-runs the last request immediately.
 * @property {import('vue').Ref<?string>} pollingInterval `Table::poll()`'s interval, as the last response gave it.
 * @property {() => Promise<void>} poll One turn of the polling: a quiet refetch that gives way to the person's own.
 * @property {(options?: { quiet?: boolean, background?: boolean }) => Promise<void>} fetchNow Fetches immediately, cancelling any pending debounce.
 * @property {() => void} destroy Stops watchers, clears timers, aborts any in-flight request.
 * @property {import('vue').Ref<boolean>} isLoadingMore An infinite list is fetching its next batch.
 * @property {import('vue').ComputedRef<boolean>} hasMore An infinite list has records it has not loaded yet.
 * @property {() => Promise<void>} loadMore Appends the next batch of an infinite list.
 */

/**
 * A record whose actions are complete in themselves: the response-level
 * defaults its actions were compacted against, put back. An infinite list
 * holds records from several responses, each compacted against defaults of
 * its own, so no single set of defaults can stand beside all of them.
 *
 * @param {TableRecord} record
 * @param {Object<string, object>} defaults
 * @returns {TableRecord}
 */
function withActionDefaults(record, defaults) {
    if (! record?.actions || ! defaults || Object.keys(defaults).length === 0) {
        return record
    }

    const actions = {}

    for (const [name, delta] of Object.entries(record.actions)) {
        actions[name] = { ...(defaults[name] ?? {}), ...(delta ?? {}) }
    }

    return { ...record, actions }
}

const DRIFT_RELOAD_KEY = 'villament:drift-reload'

/**
 * Reload the page for a schema drift — once per pair of versions.
 *
 * A deploy changes the version the endpoint answers with, and a reload brings
 * the page up to it, after which the two agree. A drift that SURVIVES the
 * reload is not a deploy: the page and the endpoint disagree about the table
 * for good, and reloading again would send the person back to the first page
 * on every page change and sort, for ever. So the second time the same pair
 * comes back the data is shown as it is and the disagreement is reported in
 * the console, where it can be found.
 *
 * @returns {boolean} Whether the page is reloading.
 */
function reloadForDrift(pageVersion, endpointVersion) {
    const pair = `${pageVersion}->${endpointVersion}`

    try {
        if (window.sessionStorage.getItem(DRIFT_RELOAD_KEY) === pair) {
            console.warn(
                `Villament: the table schema still differs after a reload (page ${pageVersion}, endpoint ${endpointVersion}); not reloading again.`,
            )

            return false
        }

        window.sessionStorage.setItem(DRIFT_RELOAD_KEY, pair)
    } catch {
        // No session storage (a private window, blocked site data): reload as
        // before, since nothing could remember the first reload anyway.
    }

    window.location.reload()

    return true
}

/**
 * Server-driven table data fetching.
 *
 * - Search / per-column search changes are debounced (default 300ms) and reset the page to 1.
 * - Filter changes reset the page to 1 and fetch immediately (no debounce).
 * - Per-page changes reset the page to 1 and fetch immediately.
 * - Sort / page changes fetch immediately.
 * - Every request sends the COMPLETE filters map (blank values included), so
 *   the server's merge-over-defaults semantics clear filters deterministically.
 * - Every request uses a fresh AbortController and aborts the in-flight one.
 * - Current rows stay visible during a fetch; `isLoading` is exposed so the UI can dim them.
 * - A `schemaVersion` mismatch in the response triggers a full page reload (schema drift),
 *   once per pair of versions (see `reloadForDrift()`).
 *
 * @param {string} endpoint Absolute URL of the table data endpoint.
 * @param {import('./useTableState.js').TableState} state Reactive state refs from `useTableState()`.
 * Infinite mode (`options.infinite`): the page stays at 1 and `loadMore()`
 * APPENDS the next page's records instead of replacing them. A fetch that
 * changes what the list is (a filter, a sort, a search) starts it again from
 * the top; a quiet refetch (after an action) re-reads every batch already
 * loaded, so the person keeps their place.
 *
 * @param {string} endpoint Absolute URL of the table data endpoint.
 * @param {import('./useTableState.js').TableState} state Reactive state refs from `useTableState()`.
 * @param {{ initialData?: { records: TableRecord[], meta: TableMeta, indicators?: FilterIndicator[] }, schemaVersion?: string, debounceMs?: number, infinite?: boolean }} [options]
 * @returns {TableData}
 */
export function useTableData(endpoint, state, options = {}) {
    const debounceMs = options.debounceMs ?? 300
    const isInfinite = options.infinite === true

    const records = ref(isInfinite
        ? (options.initialData?.records ?? []).map((record) => withActionDefaults(record, options.initialData?.actionDefaults))
        : (options.initialData?.records ?? []))
    const meta = ref(options.initialData?.meta ?? null)
    const indicators = ref(options.initialData?.indicators ?? [])
    // Rides WITH the records, not in `schema`: the defaults are derived from
    // the records of THIS response and can legitimately differ page to page
    // (a `label` closure keyed on record state).
    const actionDefaults = ref(isInfinite ? {} : (options.initialData?.actionDefaults ?? {}))
    const summaries = ref(options.initialData?.summaries ?? null)
    // Rides with the records too: `poll()` may be a closure, asked again for
    // every response.
    const pollingInterval = ref(options.initialData?.pollingInterval ?? null)
    const isLoading = ref(false)
    const isQuietFetch = ref(false)
    const fetchCount = ref(0)
    const error = ref(null)
    const isLoadingMore = ref(false)

    /**
     * How many pages an infinite list holds, and - in cursor mode - where the
     * next one starts.
     */
    let loadedPages = options.initialData ? 1 : 0
    let nextCursor = options.initialData?.meta?.nextCursor ?? null

    const hasMore = computed(() => {
        if (! isInfinite || ! meta.value?.paginated) {
            return false
        }

        if (meta.value.currentPage === null) {
            return Boolean(nextCursor)
        }

        if (Number.isInteger(meta.value.lastPage)) {
            return loadedPages < meta.value.lastPage
        }

        // Simple pagination: no total, so a full last batch means more.
        const perPage = Number(meta.value.perPage)

        return perPage > 0 && records.value.length >= loadedPages * perPage
    })

    /** @type {?AbortController} */
    let abortController = null

    /** @type {?ReturnType<typeof setTimeout>} */
    let debounceTimer = null

    let latestRequestId = 0
    let isResettingPage = false

    /**
     * @param {{ page?: number, cursor?: ?string }} [override] The page (or cursor) to ask for in place of the state's.
     * @returns {string}
     */
    function buildUrl(override = null) {
        const url = new URL(endpoint, window.location.origin)
        const params = url.searchParams

        if (state.sort.value) {
            params.set('sort', state.sort.value)
        }

        if (state.tab?.value) {
            params.set('tab', state.tab.value)
        }

        // Always sent, an empty value included: the endpoint never ran the
        // page's mount(), so a property left out would be at its class default
        // there rather than at what the page holds.
        for (const [name, value] of Object.entries(state.properties?.value ?? {})) {
            if (Array.isArray(value) && value.length === 0) {
                // A list with no items leaves no trace in a query string: one
                // empty value says "emptied", which the endpoint reads as [].
                params.set(`properties[${name}]`, '')
            } else if (Array.isArray(value)) {
                for (const item of value) {
                    params.append(`properties[${name}][]`, item ?? '')
                }
            } else {
                params.set(`properties[${name}]`, value ?? '')
            }
        }

        if (state.grouping?.value) {
            params.set('grouping', state.grouping.value)
        }

        if (state.search.value) {
            params.set('search', state.search.value)
        }

        for (const [key, value] of Object.entries(state.columnSearches.value ?? {})) {
            if (value !== '' && value !== null && value !== undefined) {
                params.set(`columnSearches[${key}]`, value)
            }
        }

        appendFilterParams(params, state.filters.value ?? {}, { includeBlank: true })

        if (override) {
            if (override.cursor) {
                params.set('cursor', override.cursor)
            } else if (override.page && override.page !== 1) {
                params.set('page', String(override.page))
            }
        } else if (state.cursor?.value) {
            params.set('cursor', state.cursor.value)
        } else if (state.page.value && state.page.value !== 1) {
            params.set('page', String(state.page.value))
        }

        if (state.perPage.value) {
            params.set('perPage', String(state.perPage.value))
        }

        return url.toString()
    }

    /**
     * A quiet fetch replaces the rows when it lands and shows nothing while
     * it runs. One that replaces a fetch the table is already showing stays
     * shown: the person is waiting on that one.
     *
     * A background fetch (`poll()`) is one nobody asked for: it never takes
     * the rows away for an error, and never reloads the page.
     *
     * @param {{ quiet?: boolean, background?: boolean }} [fetchOptions]
     * @returns {Promise<void>}
     */
    async function fetchNow(fetchOptions = {}) {
        const isQuiet = fetchOptions?.quiet === true && (! isLoading.value || isQuietFetch.value)
        const isBackground = fetchOptions?.background === true

        if (debounceTimer !== null) {
            clearTimeout(debounceTimer)
            debounceTimer = null
        }

        abortController?.abort()
        isLoadingMore.value = false

        const controller = new AbortController()
        abortController = controller

        const requestId = ++latestRequestId
        fetchCount.value++
        isQuietFetch.value = isQuiet
        isLoading.value = true

        try {
            // An infinite list re-reads what it already holds on a quiet
            // refetch, batch by batch; anything else starts from the top.
            const pagesToRead = (isInfinite && isQuiet && loadedPages > 1) ? loadedPages : 1
            const isCursorList = isInfinite && meta.value?.currentPage === null
            const collected = []
            const shown = new Set()
            let payload = null
            let cursor = null
            let pagesRead = 0

            for (let page = 1; page <= pagesToRead; page++) {
                const override = isInfinite ? (isCursorList ? { cursor } : { page }) : null

                payload = await fetchPayload(buildUrl(override), controller.signal)

                if (requestId !== latestRequestId) {
                    return
                }

                // A deploy changed the table. The rows no longer fit the
                // columns on screen, and a reload could cost somebody the
                // form they are filling: it waits for their next fetch.
                if (
                    isBackground
                    && options.schemaVersion
                    && payload.schemaVersion
                    && payload.schemaVersion !== options.schemaVersion
                ) {
                    pollingInterval.value = null

                    return
                }

                if (
                    options.schemaVersion
                    && payload.schemaVersion
                    && payload.schemaVersion !== options.schemaVersion
                    && reloadForDrift(options.schemaVersion, payload.schemaVersion)
                ) {
                    return
                }

                pagesRead = page

                if (isInfinite) {
                    // A record that slid from one batch into the next while
                    // they were read one after the other is kept once.
                    for (const record of payload.records ?? []) {
                        if (! shown.has(record.key)) {
                            shown.add(record.key)
                            collected.push(withActionDefaults(record, payload.actionDefaults))
                        }
                    }
                } else {
                    collected.push(...(payload.records ?? []))
                }

                cursor = payload.meta?.nextCursor ?? null

                const lastPage = payload.meta?.lastPage

                if ((Number.isInteger(lastPage) && page >= lastPage) || (isCursorList && ! cursor)) {
                    break
                }
            }

            records.value = collected
            actionDefaults.value = isInfinite ? {} : (payload.actionDefaults ?? {})
            meta.value = payload.meta ?? null
            indicators.value = payload.indicators ?? []
            summaries.value = payload.summaries ?? null
            pollingInterval.value = payload.pollingInterval ?? null
            error.value = null

            if (isInfinite) {
                loadedPages = Math.max(1, pagesRead)
                nextCursor = cursor
            }
        } catch (caught) {
            if (caught?.name === 'AbortError') {
                return
            }

            if (requestId !== latestRequestId || isBackground) {
                return
            }

            error.value = caught instanceof Error ? caught : new Error(String(caught))
        } finally {
            if (requestId === latestRequestId) {
                isLoading.value = false
                isQuietFetch.value = false
            }
        }
    }

    /**
     * One turn of `Table::poll()`: a quiet re-read of what is on screen. It
     * gives way to anything the person started - a fetch in flight, a batch
     * being appended, a search still waiting for its debounce.
     *
     * @returns {Promise<void>}
     */
    async function poll() {
        if (isLoading.value || isLoadingMore.value || debounceTimer !== null) {
            return
        }

        await fetchNow({ quiet: true, background: true })
    }

    /**
     * @param {string} url
     * @param {AbortSignal} signal
     * @returns {Promise<object>}
     */
    async function fetchPayload(url, signal) {
        const response = await fetch(url, {
            headers: {
                'Accept': 'application/json',
                'X-Requested-With': 'XMLHttpRequest',
            },
            credentials: 'same-origin',
            signal,
        })

        if (! response.ok) {
            throw new Error(`Table data request failed with status ${response.status}.`)
        }

        return response.json()
    }

    /**
     * Appends the next batch of an infinite list. Never cancels a fetch the
     * table is already running - that one replaces the rows anyway - and is
     * itself dropped the moment another fetch starts.
     *
     * @returns {Promise<void>}
     */
    async function loadMore() {
        if (! isInfinite || ! hasMore.value || isLoading.value || isLoadingMore.value) {
            return
        }

        const controller = new AbortController()
        abortController = controller

        const requestId = ++latestRequestId
        const isCursorList = meta.value?.currentPage === null
        const page = loadedPages + 1

        isLoadingMore.value = true

        try {
            const payload = await fetchPayload(
                buildUrl(isCursorList ? { cursor: nextCursor } : { page }),
                controller.signal,
            )

            if (requestId !== latestRequestId) {
                return
            }

            if (
                options.schemaVersion
                && payload.schemaVersion
                && payload.schemaVersion !== options.schemaVersion
                && reloadForDrift(options.schemaVersion, payload.schemaVersion)
            ) {
                return
            }

            // A record that moved onto this page since the last batch was
            // read (one created, one deleted above it) is already shown.
            const shown = new Set(records.value.map((record) => record.key))

            records.value = [
                ...records.value,
                ...(payload.records ?? [])
                    .filter((record) => ! shown.has(record.key))
                    .map((record) => withActionDefaults(record, payload.actionDefaults)),
            ]
            meta.value = payload.meta ?? meta.value
            indicators.value = payload.indicators ?? indicators.value
            summaries.value = payload.summaries ?? summaries.value
            loadedPages = page
            nextCursor = payload.meta?.nextCursor ?? null
            error.value = null
        } catch (caught) {
            if (caught?.name === 'AbortError' || requestId !== latestRequestId) {
                return
            }

            error.value = caught instanceof Error ? caught : new Error(String(caught))
        } finally {
            if (requestId === latestRequestId) {
                isLoadingMore.value = false
            }
        }
    }

    /** @returns {void} */
    function scheduleDebouncedFetch() {
        if (debounceTimer !== null) {
            clearTimeout(debounceTimer)
        }

        debounceTimer = setTimeout(() => {
            debounceTimer = null
            fetchNow()
        }, debounceMs)
    }

    /**
     * Resets to page 1 without triggering the page watcher's fetch.
     *
     * @returns {void}
     */
    function resetPageSilently() {
        if (state.page.value === 1 && ! state.cursor?.value) {
            return
        }

        isResettingPage = true

        try {
            state.page.value = 1

            if (state.cursor) {
                state.cursor.value = null
            }
        } finally {
            isResettingPage = false
        }
    }

    const stopWatchers = [
        watch(state.search, () => {
            resetPageSilently()
            scheduleDebouncedFetch()
        }, { flush: 'sync' }),

        watch(state.columnSearches, () => {
            resetPageSilently()
            scheduleDebouncedFetch()
        }, { deep: true, flush: 'sync' }),

        watch(state.filters, () => {
            resetPageSilently()
            fetchNow()
        }, { deep: true, flush: 'sync' }),

        watch(state.perPage, () => {
            resetPageSilently()
            fetchNow()
        }, { flush: 'sync' }),

        watch(state.sort, () => {
            // A cursor encodes a position under the PREVIOUS ordering — it
            // must never survive a sort change (stock resets the page too).
            resetPageSilently()
            fetchNow()
        }, { flush: 'sync' }),

        watch(() => state.grouping?.value, () => {
            // Grouping reorders records (and thus repaginates); stock's
            // `updatedTableGroupColumn()` resets the page for the same reason.
            resetPageSilently()
            fetchNow()
        }, { flush: 'sync' }),

        watch(() => state.properties?.value, () => {
            // A page property narrows the query like a filter does.
            resetPageSilently()
            fetchNow()
        }, { deep: true, flush: 'sync' }),

        watch(() => state.tab?.value, () => {
            // A tab narrows the query (`modifyQueryWithActiveTab()`); stock's
            // `updatedActiveTab()` resets the page for the same reason.
            resetPageSilently()
            fetchNow()
        }, { flush: 'sync' }),

        watch(state.page, () => {
            if (! isResettingPage) {
                fetchNow()
            }
        }, { flush: 'sync' }),

        watch(() => state.cursor?.value, () => {
            if (! isResettingPage) {
                fetchNow()
            }
        }, { flush: 'sync' }),

        // A page past the last one - a stale `?page=` in a URL, or the last
        // row of the last page deleted - shows no rows and "0 - 0 of N".
        // Stock does the same; here the URL keeps the page, so it is moved
        // back to the last page that has rows, which then fetches it.
        watch(meta, (current) => {
            const lastPage = current?.lastPage

            if (Number.isInteger(lastPage) && lastPage >= 1 && Number.isInteger(current?.currentPage) && current.currentPage > lastPage) {
                state.page.value = lastPage
            }
        }, { immediate: true }),
    ]

    /** @returns {void} */
    function destroy() {
        for (const stop of stopWatchers) {
            stop()
        }

        if (debounceTimer !== null) {
            clearTimeout(debounceTimer)
            debounceTimer = null
        }

        abortController?.abort()
        abortController = null
    }

    return {
        records,
        actionDefaults,
        meta,
        indicators,
        summaries,
        isLoading,
        isQuietFetch,
        fetchCount,
        error,
        retry: () => fetchNow(),
        fetchNow,
        poll,
        pollingInterval,
        destroy,
        isLoadingMore,
        hasMore,
        loadMore,
    }
}
