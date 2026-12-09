/**
 * Bridge between the Vue island and the host Livewire page component: filter
 * state sync and the actions bridge.
 *
 * The filters UI itself is fully Filament-native (stock trigger + dropdown /
 * modal, teleported into a Vue slot from the Blade partial — Alpine owns its
 * open/close). This composable:
 *
 * - watches Livewire commits for `tableFilters` changes and forwards them to
 *   Vue (`onFiltersChanged`) so the island refetches with the new state;
 * - removes/resets filters through Filament's own Livewire methods
 *   (`removeTableFilter` / `removeTableFilters`) — Livewire is the single
 *   source of truth for filter state; no filter UI exists in Vue.
 *
 * Loop guard: `lastKnownFiltersJson` snapshots the last seen filter state, so
 * a change echoed back through a later commit never re-triggers
 * `onFiltersChanged`.
 *
 * Verified against livewire/livewire v4 `dist/livewire.esm.js`:
 * - `Livewire.hook('commit', ({ component, commit, respond, succeed, fail }) => ...)`,
 *   where `commit` is `{ snapshot, updates, calls: [{ method, params, metadata }] }`.
 *   We use `respond(callback)` (fires on the request's onFinish, after the new
 *   snapshot is applied) rather than `succeed` — `succeed` only fires when the
 *   component re-renders (onSuccess → onRender), which a `wire:ignore` island
 *   page usually doesn't. `Livewire.hook()` returns an unregister function.
 * - `component.$wire.get(property)` reads reactive state.
 * - `component.$wire.set(property, value, live = true)`: `live = false`
 *   defers the update without triggering a network request.
 *
 * Phase 3 additions:
 *
 * - `mountRecordAction()` / `mountTableAction()` / `mountBulkAction()` mount
 *   table actions on the host component, all three replicating Filament's own
 *   `table.js` `mountAction()` exactly: three silent `$wire.set(..., false)`
 *   pushes of the selection state, then `$wire.mountAction(...)`. Stock wraps
 *   EVERY action mount that way, not just bulk ones — that is what makes
 *   `accessSelectedRecords()` work on a record or toolbar action.
 * - `applyColumnManager()` / `resetColumnManager()` / `getTableColumns()`
 *   drive Filament's column manager Livewire API.
 * - The commit watcher also follows `activeTab`: a tab click commits a new
 *   value and `onTabChanged(tab)` fires, so the island refetches that tab.
 * - The commit watcher notifies `onActionCompleted(methods)` after a
 *   SUCCEEDED commit whose calls include an action/column-manager method —
 *   unless the same commit also changed `tableFilters` (the filters watcher
 *   already refetches then; double-fetch guard).
 * - Subscribes to the component's `deselectAllTableRecords` event
 *   (`$wire.$on`, as `table.js` does in `init()`) → `onDeselectAll`.
 *
 * @typedef {object} LivewireBridge
 * @property {(name: string, recordKey: string) => Promise<void>} mountRecordAction
 * @property {(columnName: string, recordKey: string) => Promise<void>} callColumnAction
 * @property {(method: string, recordKey: string) => Promise<void>} callRecordMethod
 * @property {(name: string, selection?: ?TableSelection) => Promise<void>} mountBulkAction
 * @property {(name: string) => Promise<void>} mountTableAction
 * @property {(filterName: string, field?: ?string) => Promise<void>} removeFilter
 * @property {() => Promise<void>} removeAllFilters
 * @property {() => Promise<string[]>} getAllSelectableRecordKeys
 * @property {(columns: object[]) => void} applyColumnManager
 * @property {() => void} resetColumnManager
 * @property {() => *} getTableColumns
 * @property {() => void} destroy
 */

/**
 * Host-component methods whose successful commit means the table data may
 * have changed (an action ran, the column manager was applied/reset, or the
 * stock table finished reordering the records) —
 * the island refetches records+meta+indicators afterwards.
 */
const REFRESH_COMMIT_METHODS = [
    'mountAction',
    'callMountedAction',
    'unmountAction',
    'mountTableAction',
    'callTableColumnAction',
    'applyTableColumnManager',
    'resetTableColumnManager',
    // Leaving the stock table's reordering mode: the island is shown again
    // and must read the order that was just saved.
    'toggleTableReordering',
]

/**
 * @returns {?object} The Livewire global, when loaded on the page.
 */
function livewire() {
    return typeof globalThis.Livewire !== 'undefined' ? globalThis.Livewire : null
}

/**
 * @param {string} livewireId
 * @returns {?object} The `$wire` proxy of the host page component.
 */
function wireFor(livewireId) {
    try {
        const found = livewire()?.find(livewireId) ?? null

        if (! found) {
            return null
        }

        // Livewire v4's `Livewire.find()` returns the $wire proxy itself. On
        // that proxy ANY unknown property (including `$wire`) resolves to a
        // phantom server-method caller FUNCTION — so only unwrap `.$wire`
        // when it is a real object (a component instance from hook payloads
        // or older APIs), never a function.
        const wire = found.$wire

        return (wire && typeof wire === 'object') ? wire : found
    } catch {
        return null
    }
}

/**
 * What the host component holds right now of the state Livewire owns - the
 * filters, the active tab and the page's own query-shaping properties - or
 * null when the component cannot be read.
 *
 * An island restored from a `wire:navigate` snapshot needs it: its inlined
 * state is the first render's, while Livewire keeps `wire:snapshot` current,
 * so the cached component holds these as they were left.
 *
 * @param {string} livewireId
 * @param {string[]} [propertyNames]
 * @returns {?{ filters: Object<string, *>, tab: ?string, properties: Object<string, *> }}
 */
export function readLivewireOwnedState(livewireId, propertyNames = []) {
    const wire = wireFor(livewireId)

    if (! wire || typeof wire.get !== 'function') {
        return null
    }

    try {
        const filters = wire.get('tableFilters')

        if (filters === undefined) {
            return null
        }

        const tab = wire.get('activeTab')
        const properties = {}

        for (const name of propertyNames) {
            properties[name] = wire.get(name) ?? null
        }

        return {
            filters: JSON.parse(JSON.stringify(filters ?? {})),
            tab: tab === null || tab === undefined || tab === '' ? null : String(tab),
            properties: JSON.parse(JSON.stringify(properties)),
        }
    } catch {
        return null
    }
}

/**
 * @typedef {{ isTracking: boolean, selected: Iterable<string>, deselected: Iterable<string> }} TableSelection
 */

/**
 * @param {{
 *     livewireId: string,
 *     initialFilters?: Object<string, *>,
 *     initialTab?: ?string,
 *     onFiltersChanged?: (filters: Object<string, *>) => void,
 *     onTabChanged?: (tab: ?string) => void,
 *     onActionCompleted?: (methods: string[]) => void,
 *     onDeselectAll?: () => void,
 *     getSelection?: () => TableSelection,
 *     isConnected?: () => boolean,
 * }} options
 * @returns {LivewireBridge}
 */
/**
 * Runs a Livewire call and hands back a promise that settles with it and
 * never rejects, so the island can follow a call's lifetime (stock's
 * `wire:target`) without a failed request breaking it. A call that throws
 * synchronously, or a mock that returns nothing, settles at once.
 *
 * @param {() => unknown} call
 * @returns {Promise<void>}
 */
function settled(call) {
    try {
        return Promise.resolve(call()).then(() => {}, () => {})
    } catch {
        // Never break the island on a mid-teardown component.
        return Promise.resolve()
    }
}

export function useLivewireBridge(options) {
    const {
        livewireId,
        onFiltersChanged = null,
        onTabChanged = null,
        onPropertiesChanged = null,
        onActionCompleted = null,
        onDeselectAll = null,
        getSelection = null,
        isConnected = null,
    } = options

    let lastKnownFiltersJson = JSON.stringify(options.initialFilters ?? {})
    let lastKnownTab = options.initialTab ?? null
    const propertyNames = Object.keys(options.initialProperties ?? {})
    let lastKnownPropertiesJson = JSON.stringify(options.initialProperties ?? {})

    /**
     * Removes one active filter via Filament's own `removeTableFilter`. The
     * resulting commit is caught by the filters watcher, which refetches —
     * so removal, indicators and data stay in sync.
     *
     * @param {string} filterName
     * @param {?string} [field] Indicator-scoped form field, when applicable.
     * @returns {Promise<void>} Settles when the Livewire call does (never rejects).
     */
    function removeFilter(filterName, field = null) {
        const wire = wireFor(livewireId)

        if (! wire) {
            return Promise.resolve()
        }

        return settled(() => wire.removeTableFilter(filterName, field ?? null))
    }

    /**
     * Clears EVERY removable filter via Filament's own `removeTableFilters` —
     * the "remove all filters" action. Unlike `resetTableFiltersForm` (which
     * refills the form with each filter's `->default()`), this empties filters
     * to their reset state, so filters configured with a default are removed
     * too, matching stock. The resulting commit drives the Vue refetch.
     *
     * @returns {Promise<void>} Settles when the Livewire call does (never rejects).
     */
    function removeAllFilters() {
        const wire = wireFor(livewireId)

        if (! wire) {
            return Promise.resolve()
        }

        return settled(() => wire.removeTableFilters())
    }

    /**
     * Pushes the island's selection onto the host component, silently (no
     * network request), exactly as `table.js`'s `mountAction()` wrapper does
     * before EVERY mount — record, toolbar and bulk alike. A record action
     * with `accessSelectedRecords()` reads these three properties, so skipping
     * the push on the non-bulk paths would hand it a stale selection.
     *
     * @param {object} wire
     * @param {?TableSelection} [selection] Explicit snapshot; defaults to `getSelection()`.
     * @returns {void}
     */
    function pushSelection(wire, selection = null) {
        const current = selection ?? getSelection?.() ?? null

        if (! current) {
            return
        }

        wire.set('isTrackingDeselectedTableRecords', current.isTracking, false)
        wire.set('selectedTableRecords', [...current.selected], false)
        wire.set('deselectedTableRecords', [...current.deselected], false)
    }

    /**
     * Mounts a record (row) action on the host component. `{ table: true,
     * recordKey }` is the exact context Filament's own record-action buttons
     * pass to `mountAction()`.
     *
     * @param {string} name
     * @param {string} recordKey
     * @returns {Promise<void>} Settles when the Livewire call does (never rejects).
     */
    function mountRecordAction(name, recordKey) {
        const wire = wireFor(livewireId)

        if (! wire) {
            return Promise.resolve()
        }

        return settled(() => {
            pushSelection(wire)

            return wire.mountAction(name, {}, { table: true, recordKey })
        })
    }

    /**
     * Invokes a column `action()` that is a bare closure rather than an
     * `Action` object — stock's `callTableColumnAction()`. No modal, no
     * mounting: the closure runs and the component re-renders.
     *
     * @param {string} columnName
     * @param {string} recordKey
     * @returns {Promise<void>} Settles when the Livewire call does (never rejects).
     */
    function callColumnAction(columnName, recordKey) {
        const wire = wireFor(livewireId)

        if (! wire) {
            return Promise.resolve()
        }

        return settled(() => wire.callTableColumnAction(columnName, recordKey))
    }

    /**
     * Calls a method of the page component by name with the record key — the
     * shape `recordAction('methodName')` takes when the name is NOT a table
     * action (stock: `{$recordAction}('{$recordKey}')`).
     *
     * @param {string} method
     * @param {string} recordKey
     * @returns {Promise<void>} Settles when the Livewire call does (never rejects).
     */
    function callRecordMethod(method, recordKey) {
        const wire = wireFor(livewireId)

        if (! wire || typeof wire[method] !== 'function') {
            return Promise.resolve()
        }

        return settled(() => wire[method](recordKey))
    }

    /**
     * Mounts a bulk action, replicating Filament's `table.js` `mountAction()`
     * verbatim: the full selection state is pushed silently first, then the
     * action mounts with `{ table: true, bulk: true }`.
     *
     * @param {string} name
     * @param {?TableSelection} [selection] Explicit snapshot; defaults to `getSelection()`.
     * @returns {Promise<void>} Settles when the Livewire call does (never rejects).
     */
    function mountBulkAction(name, selection = null) {
        const wire = wireFor(livewireId)

        if (! wire) {
            return Promise.resolve()
        }

        return settled(() => {
            pushSelection(wire, selection)

            return wire.mountAction(name, {}, { table: true, bulk: true })
        })
    }

    /**
     * Mounts a TOOLBAR (non-bulk, non-record) table action.
     *
     * @param {string} name
     * @returns {Promise<void>} Settles when the Livewire call does (never rejects).
     */
    function mountTableAction(name) {
        const wire = wireFor(livewireId)

        if (! wire) {
            return Promise.resolve()
        }

        return settled(() => {
            pushSelection(wire)

            return wire.mountAction(name, {}, { table: true })
        })
    }

    /**
     * @param {object[]} columns The FULL updated column manager state array.
     * @param {boolean} [wasReordered] Whether the change includes a reorder —
     *     Filament persists the has-reordered flag separately in the session.
     * @returns {void}
     */
    function applyColumnManager(columns, wasReordered = false) {
        const wire = wireFor(livewireId)

        if (! wire) {
            return
        }

        try {
            // Direct magic-method invocation — the same pattern Filament's
            // own table.js uses ($wire.mountAction(...)). `$wire.call(...)`
            // is NOT safe: `call` is no special key on the proxy, so it
            // resolves to Function.prototype.call of a phantom method.
            wire.applyTableColumnManager(columns, wasReordered)
        } catch {
            // Never break the island on a mid-teardown component.
        }
    }

    /**
     * Keeps the widths the columns were dragged to (resizable columns). A
     * renderless call: nothing morphs and the island does not refetch.
     *
     * @param {Record<string, number>} widths The FULL list, by column key.
     * @returns {void}
     */
    function saveColumnWidths(widths) {
        const wire = wireFor(livewireId)

        if (! wire) {
            return
        }

        try {
            wire.updateVillamentColumnWidths(widths)
        } catch {
            // Never break the island on a mid-teardown component.
        }
    }

    /**
     * Every selectable record key for the current filter/search state, from
     * Filament's own `getAllSelectableTableRecordKeys()`. Stock calls exactly
     * this when "select all" cannot use inversion tracking (`selectCurrentPageOnly()`
     * or `trackDeselectedRecords(false)`), so the island never re-derives the
     * list — `checkIfRecordIsSelectableUsing()` is applied server-side.
     *
     * @returns {Promise<string[]>}
     */
    async function getAllSelectableRecordKeys() {
        const wire = wireFor(livewireId)

        if (! wire) {
            return []
        }

        try {
            const keys = await wire.getAllSelectableTableRecordKeys()

            return Array.isArray(keys) ? keys : []
        } catch {
            return []
        }
    }

    /** @returns {void} */
    function resetColumnManager() {
        const wire = wireFor(livewireId)

        if (! wire) {
            return
        }

        try {
            wire.resetTableColumnManager()
        } catch {
            // Never break the island on a mid-teardown component.
        }
    }

    /**
     * @returns {*} The component's authoritative `tableColumns` state, or null.
     */
    function getTableColumns() {
        const wire = wireFor(livewireId)

        if (! wire) {
            return null
        }

        try {
            return wire.get('tableColumns') ?? null
        } catch {
            return null
        }
    }

    let hasDeselectAllListener = false

    /**
     * Subscribes to the host component's `deselectAllTableRecords` Livewire
     * event (dispatched by bulk actions that deselect after running), exactly
     * like `table.js` does in `init()`. The component may not exist yet at
     * bridge construction time, so this retries on every commit until bound.
     *
     * @returns {void}
     */
    function subscribeToDeselectAllEvent() {
        if (hasDeselectAllListener || ! onDeselectAll) {
            return
        }

        const wire = wireFor(livewireId)

        if (! wire || typeof wire.$on !== 'function') {
            return
        }

        try {
            wire.$on('deselectAllTableRecords', () => onDeselectAll())
            hasDeselectAllListener = true
        } catch {
            // Retry on the next commit.
        }
    }

    subscribeToDeselectAllEvent()

    /** @type {?() => void} */
    let forgetCommitHook = null

    if (livewire() && typeof livewire().hook === 'function') {
        // `respond` (fires on the request's onFinish), NOT `succeed`. In
        // Livewire v4 `succeed` only fires via onSuccess → onRender, i.e. when
        // the component actually re-renders. This page's table is a
        // `wire:ignore` Vue island and the filters panel is `wire:ignore.self`,
        // so filter/search/column-manager commits usually morph nothing and
        // never reach onRender — `succeed` would never fire and the island
        // would never sync. `respond` fires after every finished request, with
        // the new snapshot already applied to `$wire`.
        forgetCommitHook = livewire().hook('commit', ({ component, commit, respond }) => {
            respond(() => {
                if (component.id !== livewireId) {
                    return
                }

                // An island the commit's own morph replaced (its schema
                // changed: a tab that shows other columns) is already out of
                // the document by the time `respond` fires - and Livewire
                // reports the replacement as an ADD only, so nothing has torn
                // it down yet. Following the commit from here would refetch
                // with the old schema and reload the page over the new island.
                if (isConnected && ! isConnected()) {
                    return
                }

                subscribeToDeselectAllEvent()

                let filters

                try {
                    filters = component.$wire.get('tableFilters')
                } catch {
                    return
                }

                const json = JSON.stringify(filters ?? {})
                const haveFiltersChanged = json !== lastKnownFiltersJson

                if (haveFiltersChanged) {
                    lastKnownFiltersJson = json
                    onFiltersChanged?.(JSON.parse(json))
                }

                // A tab click commits `activeTab` (Filament's tabs component
                // `$wire.set()`s it); stock re-renders the table, the island
                // has to refetch with the new tab itself.
                let tab = lastKnownTab

                try {
                    tab = component.$wire.get('activeTab') ?? null
                } catch {
                    // A host page without tabs: nothing to follow.
                }

                const tabValue = tab === null || tab === undefined || tab === '' ? null : String(tab)
                const hasTabChanged = tabValue !== lastKnownTab

                if (hasTabChanged) {
                    lastKnownTab = tabValue
                    onTabChanged?.(tabValue)
                }

                // The page's own query-shaping properties: a toolbar component
                // (a campaign picker) dispatches an event, the page sets the
                // property, and the island has to refetch with the new value.
                let havePropertiesChanged = false

                if (propertyNames.length > 0) {
                    const properties = {}

                    for (const name of propertyNames) {
                        try {
                            properties[name] = component.$wire.get(name) ?? null
                        } catch {
                            properties[name] = null
                        }
                    }

                    const json = JSON.stringify(properties)

                    if (json !== lastKnownPropertiesJson) {
                        lastKnownPropertiesJson = json
                        havePropertiesChanged = true
                        onPropertiesChanged?.(JSON.parse(json))
                    }
                }

                const calls = Array.isArray(commit?.calls) ? commit.calls : []

                const refreshMethods = calls
                    .map((call) => call?.method)
                    .filter((method) => REFRESH_COMMIT_METHODS.includes(method))

                // Double-fetch guard: a filters change already refetches via
                // the island's filters watcher.
                if (refreshMethods.length > 0 && ! haveFiltersChanged && ! hasTabChanged && ! havePropertiesChanged) {
                    onActionCompleted?.(refreshMethods)
                }
            })
        })
    }

    /** @returns {void} */
    function destroy() {
        forgetCommitHook?.()
        forgetCommitHook = null
    }

    return {
        removeFilter,
        removeAllFilters,
        mountRecordAction,
        callColumnAction,
        callRecordMethod,
        mountBulkAction,
        mountTableAction,
        getAllSelectableRecordKeys,
        applyColumnManager,
        saveColumnWidths,
        resetColumnManager,
        getTableColumns,
        destroy,
    }
}
