import { afterEach, describe, expect, it } from 'vitest'
import {
    appendFilterParams,
    deleteFilterParams,
    readFilterParams,
} from '../../resources/js/support/filterParams.js'

describe('appendFilterParams', () => {
    it('serializes the complete map in Filament nested format, blanks included', () => {
        const params = new URLSearchParams()

        appendFilterParams(params, {
            status: { value: 'active' },
            statuses: { values: ['active', 'pending'] },
            is_admin: { value: '' },
            cleared_multi: { values: [] },
        }, { includeBlank: true })

        expect(params.toString()).toBe(new URLSearchParams([
            ['filters[status][value]', 'active'],
            ['filters[statuses][values][0]', 'active'],
            ['filters[statuses][values][1]', 'pending'],
            ['filters[is_admin][value]', ''],
            ['filters[cleared_multi][values]', ''],
        ]).toString())
    })

    it('omits blank leaves and empty arrays when includeBlank is false', () => {
        const params = new URLSearchParams()

        appendFilterParams(params, {
            status: { value: '' },
            statuses: { values: [] },
            is_admin: { value: '0' },
        }, { includeBlank: false })

        expect([...params.keys()]).toEqual(['filters[is_admin][value]'])
        expect(params.get('filters[is_admin][value]')).toBe('0')
    })

    it('serializes arbitrarily nested livewire-fallback state', () => {
        const params = new URLSearchParams()

        appendFilterParams(params, {
            custom: { range: { from: '2026-01-01', to: null }, flags: [true, false] },
        }, { includeBlank: true })

        expect(params.get('filters[custom][range][from]')).toBe('2026-01-01')
        expect(params.get('filters[custom][range][to]')).toBe('')
        expect(params.get('filters[custom][flags][0]')).toBe('1')
        expect(params.get('filters[custom][flags][1]')).toBe('0')
    })
})

describe('readFilterParams', () => {
    it('parses nested filters back into a map (numeric segments become arrays)', () => {
        const params = new URLSearchParams(
            'filters[status][value]=active'
            + '&filters[statuses][values][0]=active&filters[statuses][values][1]=pending'
            + '&filters[custom][range][from]=2026-01-01',
        )

        expect(readFilterParams(params)).toEqual({
            status: { value: 'active' },
            statuses: { values: ['active', 'pending'] },
            custom: { range: { from: '2026-01-01' } },
        })
    })

    it('returns null when no filter params are present', () => {
        expect(readFilterParams(new URLSearchParams('sort=name:asc&page=2'))).toBeNull()
    })

    describe('prototype pollution', () => {
        afterEach(() => {
            // If a regression lets a payload through, do not let it poison
            // the rest of the suite.
            delete Object.prototype.polluted
        })

        it('drops a top-level __proto__ segment instead of polluting Object.prototype', () => {
            const params = new URLSearchParams('filters[__proto__][polluted]=yes')

            expect(readFilterParams(params)).toBeNull()
            expect({}.polluted).toBeUndefined()
            expect(Object.prototype.polluted).toBeUndefined()
        })

        it('drops a nested __proto__ segment and keeps the legitimate params around it', () => {
            const params = new URLSearchParams(
                'filters[status][value]=active'
                + '&filters[status][__proto__][polluted]=yes'
                + '&filters[statuses][values][__proto__][polluted]=yes'
                + '&filters[statuses][values][0]=pending',
            )

            expect(readFilterParams(params)).toEqual({
                status: { value: 'active' },
                statuses: { values: ['pending'] },
            })
            expect({}.polluted).toBeUndefined()
        })

        it('drops constructor/prototype segments at any depth, leaf included', () => {
            const params = new URLSearchParams(
                'filters[constructor][prototype][polluted]=yes'
                + '&filters[status][constructor][prototype][polluted]=yes'
                + '&filters[prototype]=yes'
                + '&filters[__proto__]=yes'
                + '&filters[status][value]=active',
            )

            const filters = readFilterParams(params)

            expect(filters).toEqual({ status: { value: 'active' } })
            expect(Object.hasOwn(filters, 'constructor')).toBe(false)
            expect(Object.hasOwn(filters, 'prototype')).toBe(false)
            expect({}.polluted).toBeUndefined()
        })

        it('still parses names that merely contain a dangerous word', () => {
            const params = new URLSearchParams(
                'filters[prototype_status][value]=active'
                + '&filters[custom][constructors][0]=a&filters[custom][constructors][1]=b',
            )

            expect(readFilterParams(params)).toEqual({
                prototype_status: { value: 'active' },
                custom: { constructors: ['a', 'b'] },
            })
        })
    })
})

describe('deleteFilterParams', () => {
    it('removes only filters[...] params', () => {
        const params = new URLSearchParams('sort=name:asc&filters[status][value]=active&filters[a][b][0]=1&page=2')

        deleteFilterParams(params)

        expect(params.toString()).toBe('sort=name%3Aasc&page=2')
    })
})
