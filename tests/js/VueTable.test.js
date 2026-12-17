import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import VueTable from '../../resources/js/components/VueTable.vue'
import { makeWireProxy } from './support/livewireProxyMock.js'

const ENDPOINT = 'https://host.test/admin/villament/users/data'

/**
 * @param {object} [overrides]
 * @returns {object} Island config as the Blade view embeds it.
 */
function makeConfig(overrides = {}) {
    return {
        endpoint: ENDPOINT,
        livewireId: 'lw-users',
        schemaVersion: 'v1',
        schema: {
            columns: [
                { key: 'name', label: 'Name', type: 'text', sortable: true, individuallySearchable: false, toggleable: false, hiddenByDefault: false, alignment: null },
            ],
            defaultSort: null,
            globallySearchable: true,
            hasFilters: true,
            filtersLayout: 'Dropdown',
            pagination: { mode: 'offset', pageOptions: [10, 25], defaultPerPage: 10 },
            strings: {
                filtersIndicator: 'Active filters',
                filtersRemove: 'Remove filter',
                filtersRemoveAll: 'Remove all filters',
                emptyHeading: 'No users',
            },
            icons: {
                removeFilters: '<svg data-icon="x" class="fi-icon fi-size-sm" viewBox="0 0 20 20" fill="currentColor"><path d="M6 6l8 8M14 6l-8 8" /></svg>',
            },
        },
        initialData: {
            records: [{ key: '1', cells: { name: { type: 'text', formatted: 'Jane' } }, can: {} }],
            meta: { currentPage: 1, perPage: 10, total: 1, lastPage: 1, from: 1, to: 1 },
            indicators: [],
        },
        state: {
            sort: null,
            search: '',
            columnSearches: {},
            filters: {
                status: { value: '' },
            },
            page: 1,
            perPage: 10,
        },
        ...overrides,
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
            indicators: [],
            schemaVersion: 'v1',
            ...overrides,
        }),
    }
}

describe('VueTable filters (native Livewire panel) + indicators', () => {
    /** @type {import('vitest').Mock} */
    let fetchMock

    /** @type {Array<(payload: object) => void>} */
    let commitHandlers

    /** @type {object} */
    let component

    /** @type {Array<[string, *[]]>} */
    let wireCalls

    /** @type {?import('@vue/test-utils').VueWrapper} */
    let wrapper = null

    beforeEach(() => {
        window.history.replaceState(null, '', '/admin/users')
        fetchMock = vi.fn().mockResolvedValue(jsonResponse())
        vi.stubGlobal('fetch', fetchMock)

        commitHandlers = []
        wireCalls = []
        component = {
            id: 'lw-users',
            $wire: {
                get: (property) => (property === 'tableFilters' ? {} : undefined),
                set: (...args) => wireCalls.push(['set', args]),
                removeTableFilter: (...args) => wireCalls.push(['removeTableFilter', args]),
                resetTableFiltersForm: (...args) => wireCalls.push(['resetTableFiltersForm', args]),
                removeTableFilters: (...args) => wireCalls.push(['removeTableFilters', args]),
                $on: () => {},
            },
        }
        globalThis.Livewire = {
            hook: (name, callback) => {
                if (name === 'commit') {
                    commitHandlers.push(callback)
                }

                return () => {}
            },
            find: (id) => (id === 'lw-users' ? makeWireProxy(component.$wire, (name) => wireCalls.push(['phantom', name])) : null),
        }
    })

    afterEach(() => {
        wrapper?.unmount()
        wrapper = null
        delete globalThis.Livewire
        document.body.innerHTML = ''
        vi.unstubAllGlobals()
    })

    /**
     * @param {object} [configOverrides]
     * @returns {import('@vue/test-utils').VueWrapper}
     */
    function mountTable(configOverrides = {}) {
        wrapper = mount(VueTable, {
            props: { config: makeConfig(configOverrides) },
            attachTo: document.body,
        })

        return wrapper
    }

    it('renders indicator chips from the latest server data', async () => {
        const wrapper = mountTable({
            initialData: {
                ...makeConfig().initialData,
                indicators: [
                    { filter: 'status', field: null, label: 'Status: Archived', removable: true },
                    { filter: 'is_admin', field: null, label: 'Administrator: Yes', removable: false },
                ],
            },
        })

        const chips = wrapper.findAll('.fi-ta-filter-indicators .fi-badge')
        expect(chips).toHaveLength(2)
        expect(chips[0].text()).toContain('Status: Archived')
        expect(chips[1].text()).toContain('Administrator: Yes')

        expect(wrapper.get('.fi-ta-filter-indicators-label').text()).toBe('Active filters')

        // Only the removable chip gets a delete button. Its icon is stock's
        // CSS-masked span, not an SVG.
        expect(chips[0].find('.fi-badge-delete-btn > span.fi-badge-delete-btn-icon[aria-hidden="true"]').exists()).toBe(true)
        expect(chips[0].find('.fi-badge-delete-btn svg').exists()).toBe(false)
        expect(chips[1].find('.fi-badge-delete-btn').exists()).toBe(false)
    })

    it('renders NO filter UI — only the toolbar teleport slot for the native Filament dialog', () => {
        wrapper = mountTable()

        // The Blade partial teleports the STOCK trigger + dropdown/modal into
        // this slot; Vue itself renders no filter controls at all.
        expect(wrapper.find('[data-villament-filters-outlet="toolbar"]').exists()).toBe(true)
        expect(wrapper.find('.villament-filters-trigger').exists()).toBe(false)
        expect(wrapper.find('.fi-ta-filters-dropdown').exists()).toBe(false)
    })

    it('adopts the server-rendered slot (with its teleported content) into the outlet', () => {
        document.body.innerHTML = `
            <div class="villament">
                <div data-villament></div>
                <div wire:ignore data-villament-slots style="display: none">
                    <div data-villament-filters-slot="toolbar" data-villament-owner="lw-users"><span id="native-filters">native</span></div>
                </div>
            </div>`
        const island = document.querySelector('[data-villament]')

        wrapper = mount(VueTable, {
            props: { config: makeConfig(), rootElement: island },
            attachTo: island,
        })

        // The Blade slot (containing the Alpine clone) moved into the outlet.
        const outlet = island.querySelector('[data-villament-filters-outlet="toolbar"]')
        expect(outlet.querySelector('[data-villament-filters-slot="toolbar"] #native-filters')).not.toBeNull()
        expect(document.querySelector('[data-villament-slots] [data-villament-filters-slot]')).toBeNull()
    })

    it('renders the positional slot for inline filter layouts', () => {
        const config = makeConfig()
        config.schema.filtersLayout = 'AboveContent'

        wrapper = mount(VueTable, { props: { config }, attachTo: document.body })

        expect(wrapper.find('[data-villament-filters-outlet="above"]').exists()).toBe(true)
        expect(wrapper.find('[data-villament-filters-outlet="toolbar"]').exists()).toBe(false)
    })

    it('Before/AfterContent render BOTH the positional slot and the toolbar slot (stock trigger)', () => {
        const config = makeConfig()
        config.schema.filtersLayout = 'BeforeContent'

        wrapper = mount(VueTable, { props: { config }, attachTo: document.body })

        // Stock puts the before/after content OUTSIDE the toolbar and its
        // trigger IN the toolbar (mobile-only for non-collapsible).
        expect(wrapper.find('[data-villament-filters-outlet="before"]').exists()).toBe(true)
        expect(wrapper.find('[data-villament-filters-outlet="toolbar"]').exists()).toBe(true)
    })

    it('renders no filters slot when the table defines no filters (or layout Hidden)', () => {
        const config = makeConfig()
        config.schema.hasFilters = false

        wrapper = mount(VueTable, { props: { config }, attachTo: document.body })

        expect(wrapper.find('[data-villament-filters-outlet]').exists()).toBe(false)

        const hidden = makeConfig()
        hidden.schema.filtersLayout = 'Hidden'
        const second = mount(VueTable, { props: { config: hidden }, attachTo: document.body })
        expect(second.find('[data-villament-filters-outlet]').exists()).toBe(false)
        second.unmount()
    })

    it('removes a filter indicator through Livewire (removeTableFilter), not Vue state', async () => {
        const wrapper = mountTable({
            initialData: {
                ...makeConfig().initialData,
                indicators: [{ type: 'filter', filter: 'status', field: null, label: 'Status: Active', removable: true, colorClasses: '' }],
            },
        })

        await wrapper.get('.fi-ta-filter-indicators-badges-ctn .fi-badge-delete-btn').trigger('click')

        expect(wireCalls).toContainEqual(['removeTableFilter', ['status', null]])
    })

    it('remove-all clears every filter incl. defaults through Livewire (removeTableFilters)', async () => {
        const wrapper = mountTable({
            initialData: {
                ...makeConfig().initialData,
                indicators: [{ type: 'filter', filter: 'status', field: null, label: 'Status: Active', removable: true, colorClasses: '' }],
            },
        })

        const removeAll = wrapper.get('.villament-remove-all-filters-btn')

        // Mirrors the stock remove-all action icon-button (no fi-color-gray).
        expect(removeAll.classes()).toContain('fi-ac-icon-btn-action')
        expect(removeAll.classes()).not.toContain('fi-color-gray')

        await removeAll.trigger('click')

        expect(wireCalls).toContainEqual(['removeTableFilters', []])
    })

    it('renders a group-header row wherever the group changes, plus the settings trigger', () => {
        const config = makeConfig()
        config.schema.grouping = {
            groups: [{ id: 'status', label: 'Status' }],
            default: null,
            directionSettingHidden: false,
        }
        config.schema.strings.groupTrigger = 'Group'
        config.schema.icons.group = '<svg data-icon="group" class="fi-icon"></svg>'
        config.schema.striped = true
        config.state.grouping = 'status'
        config.initialData = {
            records: [
                { key: '1', cells: { name: { type: 'text', formatted: 'Jane' } }, can: {}, group: { key: 'active', title: 'active', label: 'Status', description: 'Active users' } },
                { key: '2', cells: { name: { type: 'text', formatted: 'Bob' } }, can: {}, group: { key: 'active', title: 'active', label: 'Status', description: 'Active users' } },
                { key: '3', cells: { name: { type: 'text', formatted: 'Sue' } }, can: {}, group: { key: 'archived', title: 'archived', label: 'Status', description: 'Archived users' } },
            ],
            meta: { currentPage: 1, perPage: 10, total: 3, lastPage: 1, from: 1, to: 3 },
            indicators: [],
        }

        wrapper = mount(VueTable, { props: { config }, attachTo: document.body })

        // One header per group boundary (active, then archived) — not per record.
        const headers = wrapper.findAll('.fi-ta-group-header-row')
        expect(headers).toHaveLength(2)
        expect(headers[0].get('.fi-ta-group-heading').text()).toBe('Status: active')
        expect(headers[0].get('.fi-ta-group-description').text()).toBe('Active users')
        expect(headers[1].get('.fi-ta-group-heading').text()).toBe('Status: archived')

        // The grouping settings live inside the leading actions row (stock parity).
        expect(wrapper.find('.fi-ta-actions.fi-align-start.fi-wrapped .villament-grouping .fi-icon-btn').exists()).toBe(true)

        // Striping restarts at each group: within "active" the 2nd row is
        // striped; "archived" starts fresh (its 1st row is NOT striped).
        const recordRows = wrapper.findAll('tbody .fi-ta-row:not(.fi-ta-group-header-row)')
        expect(recordRows).toHaveLength(3)
        expect(recordRows[0].classes()).not.toContain('fi-striped')
        expect(recordRows[1].classes()).toContain('fi-striped')
        expect(recordRows[2].classes()).not.toContain('fi-striped')
    })

    it('collapses a group (hiding its records) when the collapsible header is clicked', async () => {
        const config = makeConfig()
        config.schema.grouping = { groups: [{ id: 'status', label: 'Status' }], default: null, directionSettingHidden: false, collapsedByDefault: false }
        config.schema.icons.group = '<svg data-icon="group"></svg>'
        config.schema.icons.groupCollapse = '<svg data-icon="chevron"></svg>'
        config.state.grouping = 'status'
        const group = (title) => ({ key: title, title, label: 'Status', description: null, collapsible: true })
        config.initialData.records = [
            { key: '1', cells: { name: { type: 'text', formatted: 'Jane' } }, actions: {}, can: {}, url: null, urlNewTab: false, action: null, group: group('active') },
            { key: '2', cells: { name: { type: 'text', formatted: 'John' } }, actions: {}, can: {}, url: null, urlNewTab: false, action: null, group: group('active') },
            { key: '3', cells: { name: { type: 'text', formatted: 'Sue' } }, actions: {}, can: {}, url: null, urlNewTab: false, action: null, group: group('archived') },
        ]

        wrapper = mount(VueTable, { props: { config }, attachTo: document.body })

        const activeHeader = wrapper.findAll('.fi-ta-group-header')[0]
        expect(activeHeader.classes()).toContain('fi-collapsible')
        expect(activeHeader.classes()).not.toContain('fi-collapsed')
        expect(activeHeader.get('button.fi-icon-btn').attributes('aria-expanded')).toBe('true')

        await activeHeader.trigger('click')

        // The "active" header + its two records are now marked collapsed; the
        // "archived" group is untouched.
        expect(wrapper.findAll('.fi-ta-group-header')[0].classes()).toContain('fi-collapsed')
        const recordRows = wrapper.findAll('tbody .fi-ta-row:not(.fi-ta-group-header-row)')
        expect(recordRows[0].classes()).toContain('fi-collapsed')
        expect(recordRows[1].classes()).toContain('fi-collapsed')
        expect(recordRows[2].classes()).not.toContain('fi-collapsed')
    })

    it('renders the server-rendered grouping trigger and toggles the panel from its wrapper', async () => {
        const config = makeConfig()
        config.schema.grouping = {
            groups: [{ id: 'status', label: 'Status' }],
            default: null,
            directionSettingHidden: false,
            // A customized `groupRecordsTriggerAction()`: Filament rendered it
            // as a labeled button, so the island must use it verbatim rather
            // than substituting its own icon button.
            triggerHtml: '<button type="button" class="fi-btn fi-size-sm fi-color-danger" data-custom-trigger>Group by records</button>',
        }
        config.state.grouping = 'status'

        wrapper = mount(VueTable, { props: { config }, attachTo: document.body })

        const trigger = wrapper.get('.villament-grouping .fi-dropdown-trigger')
        const button = trigger.get('[data-custom-trigger]')

        expect(button.text()).toBe('Group by records')
        expect(button.classes()).toContain('fi-color-danger')
        // The island's own fallback icon button is NOT rendered alongside it.
        expect(trigger.find('.fi-icon-btn').exists()).toBe(false)

        // Stock binds the toggle to the wrapper (the action's own click handler
        // is disabled server-side), so clicking the button bubbles and opens it.
        expect(wrapper.find('.fi-ta-grouping-settings .fi-dropdown-panel').exists()).toBe(false)

        await button.trigger('click')

        expect(wrapper.find('.fi-dropdown-panel').exists()).toBe(true)
    })

    it('hides the settings selector when groupingSettingsHidden, but still renders group headers', () => {
        const config = makeConfig()
        config.schema.grouping = { groups: [{ id: 'status', label: 'Status' }], default: 'status', directionSettingHidden: false, settingsHidden: true }
        config.state.grouping = 'status'
        config.initialData.records = [
            { key: '1', cells: { name: { type: 'text', formatted: 'Jane' } }, can: {}, group: { key: 'active', title: 'active', label: 'Status', description: null } },
        ]

        wrapper = mount(VueTable, { props: { config }, attachTo: document.body })

        // No selector UI...
        expect(wrapper.find('.villament-grouping').exists()).toBe(false)
        // ...but the (default) grouping still renders its header.
        expect(wrapper.find('.fi-ta-group-header-row').exists()).toBe(true)
    })

    it('renders no group-header rows and no settings trigger without grouping', () => {
        wrapper = mountTable()

        expect(wrapper.find('.fi-ta-group-header-row').exists()).toBe(false)
        expect(wrapper.find('.villament-grouping').exists()).toBe(false)
    })

    it('renders one summary row per group (no record rows) in groupsOnly mode', () => {
        const config = makeConfig()
        config.schema.columns = [
            { key: 'status', label: 'Status', type: 'text', sortable: false, individuallySearchable: false, toggleable: false, hiddenByDefault: false, alignment: null },
            { key: 'logins', label: 'Logins', type: 'text', sortable: false, individuallySearchable: false, toggleable: false, hiddenByDefault: false, alignment: 'end' },
        ]
        config.schema.grouping = { groups: [{ id: 'status', label: 'Status' }], default: null, directionSettingHidden: false }
        config.state.grouping = 'status'
        config.initialData = {
            records: [
                { key: '1', cells: { status: { type: 'text', formatted: 'active' }, logins: { type: 'text', formatted: '5' } }, can: {} },
            ],
            meta: { currentPage: 1, perPage: 10, total: 3, lastPage: 1, from: 1, to: 3 },
            indicators: [],
            summaries: {
                page: null,
                all: null,
                groupsOnly: true,
                groupColumn: 'status',
                groups: [
                    { key: 'active', heading: 'active', cells: { logins: '<span>Sum 40</span>' } },
                    { key: 'archived', heading: 'archived', cells: { logins: '<span>Sum 70</span>' } },
                ],
            },
        }

        wrapper = mount(VueTable, { props: { config }, attachTo: document.body })

        // One summary row per group; no ordinary record rows. Stock gives the
        // per-group rows the SAME classes as the page/all rows (there is no
        // dedicated group-summary class), and this fixture sends no page/all
        // rows — so every summary row in the body is a group row.
        const groupRows = wrapper.findAll('tbody tr.fi-ta-summary-row')
        expect(groupRows).toHaveLength(2)
        expect(wrapper.find('tbody .fi-ta-row:not(.fi-ta-summary-row)').exists()).toBe(false)

        // Heading = group title; the group column ('status') is dropped, the
        // summarized 'logins' column carries the server-rendered aggregate.
        expect(groupRows[0].get('.fi-ta-summary-row-heading-cell').text()).toBe('active')
        expect(groupRows[0].html()).toContain('Sum 40')
        expect(groupRows[1].html()).toContain('Sum 70')
        // heading cell + one cell for the non-group 'logins' column = 2 cells.
        expect(groupRows[0].findAll('td')).toHaveLength(2)
    })

    it('interleaves per-group summary subheadings after each group\'s records', () => {
        const config = makeConfig()
        config.schema.grouping = { groups: [{ id: 'status', label: 'Status' }], default: null, directionSettingHidden: false }
        config.state.grouping = 'status'
        const group = (title) => ({ key: title, title, label: 'Status', description: null })
        config.initialData.records = [
            { key: '1', cells: { name: { type: 'text', formatted: 'Jane' } }, can: {}, group: group('active') },
            { key: '2', cells: { name: { type: 'text', formatted: 'John' } }, can: {}, group: group('active') },
            { key: '3', cells: { name: { type: 'text', formatted: 'Sue' } }, can: {}, group: group('archived') },
        ]
        config.initialData.summaries = {
            page: null,
            all: null,
            groupsOnly: false,
            groupColumn: null,
            groups: [
                { key: 'active', heading: 'active summary', cells: { name: '<span>Sum 40</span>' } },
                // 'archived' intentionally absent — e.g. the server deferred it
                // because the group continues onto the next page.
                { key: 'ghost', heading: 'ghost summary', cells: {} },
            ],
        }

        wrapper = mount(VueTable, { props: { config }, attachTo: document.body })

        // Row order: header(active), rec, rec, SUMMARY(active), header(archived), rec.
        const rows = wrapper.findAll('tbody tr')
        const kind = (row) => {
            if (row.classes().includes('fi-ta-group-header-row')) {
                return 'header'
            }

            return row.classes().includes('fi-ta-summary-row') ? 'summary' : 'record'
        }

        expect(rows.map(kind)).toEqual(['header', 'record', 'record', 'summary', 'header', 'record'])
        expect(rows[3].text()).toContain('active summary')

        // A group with no server row gets none, and a server row for a group
        // that isn't on the page is never rendered.
        expect(wrapper.text()).not.toContain('ghost summary')
    })

    it('shows group rows (not the empty state) in groupsOnly, where no records are sent', () => {
        const config = makeConfig()
        config.schema.columns = [
            { key: 'status', label: 'Status', type: 'text', sortable: false, individuallySearchable: false, toggleable: false, hiddenByDefault: false, alignment: null },
            { key: 'logins', label: 'Logins', type: 'text', sortable: false, individuallySearchable: false, toggleable: false, hiddenByDefault: false, alignment: null },
        ]
        config.schema.grouping = { groups: [{ id: 'status', label: 'Status' }], default: null, directionSettingHidden: false }
        config.state.grouping = 'status'
        config.initialData = {
            // The server sends NO records in groupsOnly — their cells are never
            // rendered, so it never serializes them.
            records: [],
            meta: { paginated: false, currentPage: 1, perPage: 3, total: 3, lastPage: 1, from: 1, to: 3 },
            indicators: [],
            summaries: {
                page: null,
                all: null,
                groupsOnly: true,
                groupColumn: 'status',
                groups: [{ key: 'active', heading: 'active', cells: { logins: '<span>Sum 40</span>' } }],
            },
        }

        wrapper = mount(VueTable, { props: { config }, attachTo: document.body })

        // The empty state must NOT show just because `records` is empty. It is
        // Filament-native now, so the island governs only its VISIBILITY —
        // the outlet stays in the DOM (visibility is `v-show`, not `v-if`).
        expect(wrapper.get('[data-villament-empty-state-outlet]').isVisible()).toBe(false)
        expect(wrapper.findAll('tbody tr.fi-ta-summary-row')).toHaveLength(1)

        wrapper.unmount()

        // With no groups either, the empty state is correct.
        const empty = JSON.parse(JSON.stringify(config))
        empty.initialData.summaries.groups = []

        wrapper = mount(VueTable, { props: { config: empty }, attachTo: document.body })

        expect(wrapper.get('[data-villament-empty-state-outlet]').isVisible()).toBe(true)
    })

    it('renders the pagination bar only when the records are actually paginated', () => {
        const paginated = makeConfig()
        paginated.initialData.meta = { paginated: true, currentPage: 1, perPage: 10, total: 40, lastPage: 4, from: 1, to: 10 }

        wrapper = mount(VueTable, { props: { config: paginated }, attachTo: document.body })
        expect(wrapper.find('.fi-pagination').exists()).toBe(true)
        wrapper.unmount()

        // `paginated(false)` tables and groupsOnly mode return a plain
        // Collection server-side, so stock renders no pagination bar at all —
        // even though records (and a fabricated meta) are present.
        const unpaginated = makeConfig()
        unpaginated.initialData.meta = { paginated: false, currentPage: 1, perPage: 1, total: 1, lastPage: 1, from: 1, to: 1 }

        wrapper = mount(VueTable, { props: { config: unpaginated }, attachTo: document.body })
        expect(wrapper.find('.fi-pagination').exists()).toBe(false)
    })

    it('replaces the page links with a scroll sentinel in infinite mode, and loads the next batch when it shows', async () => {
        let observed = null
        let trigger = null

        vi.stubGlobal('IntersectionObserver', class {
            constructor(callback) {
                trigger = callback
            }

            observe(element) {
                observed = element
            }

            unobserve() {}

            disconnect() {}
        })

        fetchMock.mockResolvedValueOnce(jsonResponse({
            records: [{ key: '2', cells: { name: { type: 'text', formatted: 'John' } }, can: {} }],
            meta: { paginated: true, currentPage: 2, perPage: 1, total: 2, lastPage: 2, from: 2, to: 2 },
        }))

        const config = makeConfig({ infiniteScroll: true })
        config.state.page = 3
        config.initialData.meta = { paginated: true, currentPage: 1, perPage: 1, total: 2, lastPage: 2, from: 1, to: 1 }

        wrapper = mount(VueTable, { props: { config }, attachTo: document.body })
        await vi.waitFor(() => expect(observed).not.toBeNull())

        expect(wrapper.find('.fi-pagination').exists()).toBe(false)
        expect(wrapper.find('[data-villament-infinite-sentinel]').exists()).toBe(true)

        trigger([{ isIntersecting: true }])
        await vi.waitFor(() => expect(wrapper.text()).toContain('John'))

        expect(new URL(fetchMock.mock.calls[0][0]).searchParams.get('page')).toBe('2')
        expect(wrapper.text()).toContain('Jane')
        expect(wrapper.find('[data-villament-infinite-sentinel]').exists()).toBe(false)
    })

    it('renders the summary header + page + all rows inside the tbody, striped like stock', () => {
        const config = makeConfig()
        config.schema.columns = [
            { key: 'name', label: 'Name', type: 'text', sortable: true, individuallySearchable: false, toggleable: false, hiddenByDefault: false, alignment: null },
            { key: 'logins', label: 'Logins', type: 'text', sortable: false, individuallySearchable: false, toggleable: false, hiddenByDefault: false, alignment: 'end' },
        ]
        config.initialData.records = [
            { key: '1', cells: { name: { type: 'text', formatted: 'Jane' }, logins: { type: 'text', formatted: '5' } }, can: {} },
        ]
        config.initialData.summaries = {
            header: { heading: 'Summary', labels: { logins: 'Logins' } },
            page: { heading: 'This page', striped: false, cells: { logins: '<span>5</span>' } },
            all: { heading: 'All users', striped: false, cells: { logins: '<span>40</span>' } },
            groupsOnly: false,
            groupColumn: null,
            groups: null,
        }

        wrapper = mount(VueTable, { props: { config }, attachTo: document.body })

        // Filament's CSS scopes its row/cell rules to `& > tbody > tr` and
        // paints `& > tfoot` gray for content footers — so summaries belong to
        // the tbody, and there must be no tfoot at all.
        expect(wrapper.find('tfoot').exists()).toBe(false)

        const header = wrapper.get('tbody tr.fi-ta-summary-header-row')
        expect(header.classes()).toContain('fi-striped')

        // First cell is the heading, never a column label; only summarized
        // columns are labelled, and only they carry the alignment class.
        const headerCells = header.findAll('td')
        expect(headerCells.map((cell) => cell.text())).toEqual(['Summary', 'Logins'])
        expect(headerCells[0].classes()).not.toContain('fi-align-end')
        expect(headerCells[1].classes()).toContain('fi-align-end')

        const rows = wrapper.findAll('tbody tr.fi-ta-summary-row')
        expect(rows.map((row) => row.get('.fi-ta-summary-row-heading-cell').text())).toEqual(['This page', 'All users'])
        // Stock stripes the header row, so neither row below it is striped.
        expect(rows.some((row) => row.classes().includes('fi-striped'))).toBe(false)
        expect(rows[1].html()).toContain('40')
    })

    it('stripes a lone all-records summary row and renders no header row', () => {
        const config = makeConfig()
        config.initialData.summaries = {
            header: null,
            page: null,
            all: { heading: 'Summary', striped: true, cells: { name: '<span>1</span>' } },
            groupsOnly: false,
            groupColumn: null,
            groups: null,
        }

        wrapper = mount(VueTable, { props: { config }, attachTo: document.body })

        expect(wrapper.find('tbody tr.fi-ta-summary-header-row').exists()).toBe(false)

        const rows = wrapper.findAll('tbody tr.fi-ta-summary-row')
        expect(rows).toHaveLength(1)
        expect(rows[0].classes()).toContain('fi-striped')
    })

    it('pairs the responsive visibility classes across the header and record cells', () => {
        const config = makeConfig()
        config.schema.columns = [
            { key: 'name', label: 'Name', type: 'text', sortable: false, individuallySearchable: false, toggleable: false, hiddenByDefault: false, alignment: 'end', verticalAlignment: 'start', hiddenFrom: 'md', visibleFrom: 'xl' },
        ]

        wrapper = mount(VueTable, { props: { config }, attachTo: document.body })

        // Unpaired, the column would vanish from one row band but not the
        // other at that breakpoint, shifting every cell after it.
        const responsive = ['md:fi-hidden', 'xl:fi-visible']

        expect(wrapper.get('th.fi-ta-header-cell-name').classes()).toEqual(expect.arrayContaining(responsive))

        const cell = wrapper.get('tbody td.fi-ta-cell-name')
        expect(cell.classes()).toEqual(expect.arrayContaining(responsive))
        // Vertical alignment is a cell-only modifier — stock never emits it on
        // the header.
        expect(cell.classes()).toContain('fi-vertical-align-start')
        expect(wrapper.get('th.fi-ta-header-cell-name').classes()).not.toContain('fi-vertical-align-start')
    })

    it('spans a column group over exactly its visible columns, and drops it when empty', () => {
        const column = (key, label) => ({ key, label, type: 'text', sortable: false, individuallySearchable: false, toggleable: true, hiddenByDefault: false, alignment: null })
        const entry = (name, isToggled = true) => ({ type: 'column', name, label: name, isHidden: false, isToggled, isToggleable: true })

        const config = makeConfig()
        config.schema.columns = [column('name', 'Name'), column('is_admin', 'Admin'), column('avatar_url', 'Avatar')]
        config.schema.columnGroups = {
            'Profile &amp; Access': { label: 'Profile & Access', wrapHeader: false, alignment: null, hiddenFrom: null, visibleFrom: null },
        }
        config.state.columns = [
            entry('name'),
            { type: 'group', name: 'Profile &amp; Access', label: 'Profile &amp; Access', isHidden: false, isToggled: true, isToggleable: true, columns: [entry('is_admin'), entry('avatar_url')] },
        ]
        config.initialData.records = [
            { key: '1', cells: { name: { type: 'text', formatted: 'Jane' }, is_admin: { type: 'text', formatted: 'yes' }, avatar_url: { type: 'text', formatted: 'a.png' } }, can: {} },
        ]

        wrapper = mount(VueTable, { props: { config }, attachTo: document.body })

        const groupCell = () => wrapper.find('.fi-ta-table-head-groups-row .fi-ta-header-group-cell')

        expect(groupCell().attributes('colspan')).toBe('2')
        // The manager's key is the ESCAPED label; the raw one is rendered.
        expect(groupCell().text()).toBe('Profile & Access')
        wrapper.unmount()

        // Toggling one member off shrinks the span rather than misaligning the
        // cells below it.
        const partial = JSON.parse(JSON.stringify(config))
        partial.state.columns[1].columns[1].isToggled = false

        wrapper = mount(VueTable, { props: { config: partial }, attachTo: document.body })
        expect(groupCell().attributes('colspan')).toBe('1')
        expect(wrapper.findAll('thead tr')[1].findAll('th')).toHaveLength(2)
        wrapper.unmount()

        // With no member left, stock renders no group cell — and with no group
        // left, no row at all.
        const empty = JSON.parse(JSON.stringify(config))
        empty.state.columns[1].columns.forEach((groupColumn) => { groupColumn.isToggled = false })

        wrapper = mount(VueTable, { props: { config: empty }, attachTo: document.body })
        expect(wrapper.find('.fi-ta-table-head-groups-row').exists()).toBe(false)
    })

    it('reveals the native empty-state slot only when there are no records', async () => {
        // The whole empty state (icon, heading, description, actions) is
        // Filament-rendered and teleported in; the island owns visibility only.
        const withRecords = mount(VueTable, { props: { config: makeConfig() }, attachTo: document.body })

        expect(withRecords.get('[data-villament-empty-state-outlet="empty-state"]').isVisible()).toBe(false)

        withRecords.unmount()

        const config = makeConfig({
            initialData: {
                records: [],
                meta: { currentPage: 1, perPage: 10, total: 0, lastPage: 1, from: null, to: null },
                indicators: [],
            },
        })

        const localWrapper = mount(VueTable, { props: { config }, attachTo: document.body })

        expect(localWrapper.get('[data-villament-empty-state-outlet="empty-state"]').isVisible()).toBe(true)

        localWrapper.unmount()
    })

    it('keeps the native empty-state slot through a fetch error and a successful retry', async () => {
        document.body.innerHTML = `
            <div class="villament">
                <div data-villament></div>
                <div wire:ignore data-villament-slots style="display: none">
                    <div data-villament-empty-state-slot="empty-state" data-villament-owner="lw-users"><div id="native-empty-state">No users yet</div></div>
                </div>
            </div>`
        const island = document.querySelector('[data-villament]')

        wrapper = mount(VueTable, {
            props: { config: makeConfig(), rootElement: island },
            attachTo: island,
        })

        // Adopted on mount, hidden while the table has records. Marking the
        // live node proves it is MOVED through the error, never recreated:
        // a recreated Alpine teleport clone would lose its state.
        const nativeEmptyState = island.querySelector('[data-villament-empty-state-outlet="empty-state"] #native-empty-state')
        expect(nativeEmptyState).not.toBeNull()
        nativeEmptyState.dataset.marked = 'yes'

        // A fetch fails: the error block replaces the table, outlet included.
        fetchMock.mockRejectedValueOnce(new Error('Network down'))
        await wrapper.get('.fi-ta-header-cell-sort-btn').trigger('click')
        await vi.waitFor(() => expect(wrapper.find('.villament-error').exists()).toBe(true))

        // The slot survived the outlet's unmount, back in its holder.
        expect(document.querySelector('[data-villament-slots] #native-empty-state')).toBe(nativeEmptyState)

        // The retry succeeds with no records: the fresh outlet re-adopts the
        // very same node and reveals it.
        await wrapper.get('.villament-error button').trigger('click')
        await vi.waitFor(() => expect(wrapper.find('.villament-error').exists()).toBe(false))

        const outlet = wrapper.get('[data-villament-empty-state-outlet="empty-state"]')
        expect(outlet.isVisible()).toBe(true)
        expect(outlet.find('#native-empty-state').element).toBe(nativeEmptyState)
        expect(nativeEmptyState.dataset.marked).toBe('yes')
        expect(document.querySelector('[data-villament-slots] [data-villament-empty-state-slot]')).toBeNull()
    })
})

describe('VueTable polling', () => {
    it('refreshes the rows by itself, shows no loading state, and stops when it is gone', async () => {
        vi.useFakeTimers()
        const rows = (name) => [{ key: '1', cells: { name: { type: 'text', formatted: name } }, can: {} }]
        let land
        const fetchMock = vi.fn(() => new Promise((resolve) => { land = resolve }))
        vi.stubGlobal('fetch', fetchMock)

        const config = makeConfig()
        config.initialData.pollingInterval = '10s'
        const wrapper = mount(VueTable, { props: { config } })

        await vi.advanceTimersByTimeAsync(10000)
        expect(fetchMock).toHaveBeenCalledTimes(1)
        expect(wrapper.text()).toContain('Jane')
        expect(wrapper.find('.fi-ta-content-loading').exists()).toBe(false)

        land(jsonResponse({ records: rows('Ruth'), pollingInterval: '10s' }))
        await vi.advanceTimersByTimeAsync(0)
        expect(wrapper.text()).toContain('Ruth')

        wrapper.unmount()
        await vi.advanceTimersByTimeAsync(60000)
        expect(fetchMock).toHaveBeenCalledTimes(1)

        vi.unstubAllGlobals()
        vi.useRealTimers()
    })
})
