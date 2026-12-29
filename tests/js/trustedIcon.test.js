import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import TrustedIcon from '../../resources/js/components/TrustedIcon.js'

const LOADING = '<svg class="fi-icon fi-loading-indicator"></svg>'
const ARROW = '<svg class="fi-icon"><path d="M0 0" /></svg>'

describe('TrustedIcon', () => {
    it('replaces the element when the icon changes, so no CSS transition runs between the two', async () => {
        const wrapper = mount({
            components: { TrustedIcon },
            props: ['html', 'label'],
            template: '<button><TrustedIcon :html="html" :aria-label="label" /></button>',
        }, { props: { html: LOADING, label: 'a' } })
        const indicator = wrapper.get('svg').element

        await wrapper.setProps({ label: 'b' })
        expect(wrapper.get('svg').element).toBe(indicator)

        await wrapper.setProps({ html: ARROW })
        expect(wrapper.findAll('svg')).toHaveLength(1)
        expect(wrapper.get('svg').element).not.toBe(indicator)
        expect(wrapper.get('svg').classes()).toEqual(['fi-icon'])
    })
})
