import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import VueTable from '../../resources/js/components/VueTable.vue'

const LOADING_HTML = '<div role="status" aria-busy="true" aria-live="polite" class="fi-ta-table-loading-ctn">\n  <span class="fi-sr-only">\n Loading... </span>\n\n <div aria-hidden="true" class="fi-loading-placeholder-content"><svg class="fi-loading-indicator"></svg> <span>Loading...</span></div>\n</div>'

/** @type {?import('@vue/test-utils').VueWrapper} */
let wrapper = null

/** @type {?HTMLElement} */
let rootElement = null

/** @type {?(response: object) => void} */
let resolveFetch = null

/**
 * A lazily loaded table: no first page, a skeleton, and a header filter.
 */
function mountLazyTable() {
    document.body.innerHTML = `
        <div class="villament">
            <div data-villament></div>
            <div data-villament-slots style="display: none">
                <div data-villament-column-filter-slot="name" data-villament-owner="lw-users"><input id="name-filter"></div>
                <div data-villament-empty-state-slot="empty-state" data-villament-owner="lw-users">Nothing here</div>
            </div>
        </div>
    `
    rootElement = document.querySelector('[data-villament]')

    wrapper = mount(VueTable, {
        attachTo: rootElement,
        props: {
            rootElement,
            config: {
                endpoint: 'https://host.test/admin/villament/users/data',
                livewireId: 'lw-users',
                schemaVersion: 'v1',
                columnFilterSlots: { name: ['fi-ta-header-filter-cell'] },
                schema: {
                    columns: [{ key: 'name', label: 'Name', type: 'text', sortable: true }],
                    pagination: { mode: 'offset', pageOptions: [10], defaultPerPage: 10 },
                    loadingSkeleton: true,
                    loadingDelayMs: 0,
                    strings: {},
                    icons: {},
                },
                initialData: null,
                loadingStateHtml: LOADING_HTML,
                state: { sort: null, search: '', columnSearches: {}, filters: {}, page: 1, perPage: 10 },
            },
        },
    })
}

/** @returns {Promise<void>} */
async function finishFetch() {
    resolveFetch({
        ok: true,
        json: async () => ({
            records: [{ key: '1', cells: { name: { type: 'text', formatted: 'Jane' } }, can: {} }],
            meta: { currentPage: 1, perPage: 10, total: 1, lastPage: 1, from: 1, to: 1 },
            indicators: [],
            schemaVersion: 'v1',
        }),
    })
    await vi.runAllTimersAsync()
    await nextTick()
}

describe('the first page of a lazily loaded table', () => {
    beforeEach(() => {
        vi.useFakeTimers()
        vi.stubGlobal('fetch', vi.fn(() => new Promise((resolve) => {
            resolveFetch = resolve
        })))
    })

    afterEach(() => {
        wrapper?.unmount()
        wrapper = null
        document.body.innerHTML = ''
        vi.unstubAllGlobals()
        vi.useRealTimers()
    })

    it("draws stock's loading element, unchanged, as the only child of the content container", async () => {
        mountLazyTable()
        await nextTick()
        await vi.advanceTimersByTimeAsync(1000)

        const content = wrapper.get('.fi-ta-content-ctn')
        expect(content.element.innerHTML).toBe(LOADING_HTML)
        expect(content.attributes('class')).toBe('fi-ta-content-ctn fi-fixed-positioning-context')
        expect(content.attributes('aria-busy')).toBeUndefined()

        // Stock marks the root, and has no header row, footer or empty state.
        expect(wrapper.get('.fi-ta').classes()).toContain('fi-loading')
        expect(wrapper.get('.fi-ta-ctn').attributes('class')).toBe('fi-ta-ctn')
        expect(wrapper.find('table').exists()).toBe(false)
        expect(wrapper.find('[data-villament-empty-state-outlet]').exists()).toBe(false)
    })

    it('swaps it for the table once the page arrives, header filters in their cells', async () => {
        mountLazyTable()
        const input = document.querySelector('#name-filter')
        await nextTick()
        await finishFetch()

        expect(wrapper.find('.fi-ta-table-loading-ctn').exists()).toBe(false)
        expect(wrapper.get('.fi-ta').classes()).not.toContain('fi-loading')
        expect(wrapper.get('.fi-ta-ctn').classes()).toContain('fi-ta-ctn-with-footer')
        expect(wrapper.get('.fi-ta-records').text()).toContain('Jane')
        expect(wrapper.get('td.fi-ta-header-filter-cell #name-filter').element).toBe(input)
        expect(wrapper.find('[data-villament-empty-state-outlet]').isVisible()).toBe(false)
    })
})
