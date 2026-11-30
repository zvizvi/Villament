/**
 * Pure item-list operations for `ClientRepeater`.
 *
 * Filament keeps a repeater's items as an object keyed by UUID, and the key
 * ORDER is the item order (`array_values()` on save). Every function here
 * returns a NEW object in the order stock's matching PHP action produces,
 * so the state the browser writes is the state the server would have built.
 */

/**
 * @typedef {Record<string, any>} Items
 * @typedef {{ token: string, hash: string }} TemplateToken
 * @typedef {Array<[string, string]>} Replacements
 */

/**
 * Stock add (`$items[$newUuid] = []`) and add-between (insert after
 * `afterKey`). An unknown `afterKey` is ignored, as stock does.
 *
 * @param {Items} items
 * @param {string} key
 * @param {any} value
 * @param {?string} [afterKey]
 * @returns {Items}
 */
export function insertItem(items, key, value, afterKey = null) {
    if (afterKey === null) {
        return { ...items, [key]: value }
    }

    if (! Object.hasOwn(items, afterKey)) {
        return items
    }

    /** @type {Items} */
    const next = {}

    for (const [itemKey, item] of Object.entries(items)) {
        next[itemKey] = item

        if (itemKey === afterKey) {
            next[key] = value
        }
    }

    return next
}

/**
 * Stock delete (`unset($items[$key])`).
 *
 * @param {Items} items
 * @param {string} key
 * @returns {Items}
 */
export function removeItem(items, key) {
    const next = { ...items }

    delete next[key]

    return next
}

/**
 * Stock clone: a copy of the source item's state, APPENDED under a new key
 * (stock does `$items[$newUuid] = $items[$key]`, not an insert after it).
 *
 * @param {Items} items
 * @param {string} key
 * @param {string} newKey
 * @returns {Items}
 */
export function cloneItem(items, key, newKey) {
    if (! Object.hasOwn(items, key)) {
        return items
    }

    return { ...items, [newKey]: structuredCloneJson(items[key]) }
}

/**
 * Filament's `array_move_before()` / `array_move_after()`: swap the item
 * with its neighbour. At either end nothing moves.
 *
 * @param {Items} items
 * @param {string} key
 * @param {'up' | 'down'} direction
 * @returns {Items}
 */
export function moveItem(items, key, direction) {
    const keys = Object.keys(items)
    const index = keys.indexOf(key)
    const target = direction === 'up' ? index - 1 : index + 1

    if (index === -1 || target < 0 || target >= keys.length) {
        return items
    }

    ;[keys[index], keys[target]] = [keys[target], keys[index]]

    return reorderItems(items, keys)
}

/**
 * Stock drag reorder: `array_replace(array_flip($order), $items)`. Rejected
 * (returned unchanged) when the order names a key that is not an item.
 *
 * @param {Items} items
 * @param {string[]} order
 * @returns {Items}
 */
export function reorderItems(items, order) {
    if (order.some((key) => ! Object.hasOwn(items, key))) {
        return items
    }

    /** @type {Items} */
    const next = {}

    for (const key of order) {
        next[key] = items[key]
    }

    // `array_replace` keeps items the order left out, after the others.
    for (const [key, item] of Object.entries(items)) {
        if (! Object.hasOwn(next, key)) {
            next[key] = item
        }
    }

    return next
}

/**
 * Maps every template token (and the md5 Filament derives element ids from)
 * to a fresh key. The main token maps to `mainKey` when given.
 *
 * @param {TemplateToken[]} tokens
 * @param {() => string} generateKey
 * @param {(value: string) => string} hash
 * @param {?string} [mainKey]
 * @returns {{ key: string, replacements: Replacements }}
 */
export function mapTokens(tokens, generateKey, hash, mainKey = null) {
    /** @type {Replacements} */
    const replacements = []
    let key = ''

    tokens.forEach(({ token, hash: tokenHash }, index) => {
        const replacement = index === 0 && mainKey !== null ? mainKey : generateKey()

        if (index === 0) {
            key = replacement
        }

        replacements.push([token, replacement], [tokenHash, hash(replacement)])
    })

    return { key, replacements }
}

/**
 * Replaces every occurrence of each `from` with its `to`. Tokens are
 * fixed-width and unique, so the order of replacements does not matter.
 *
 * @param {string} value
 * @param {Replacements} replacements
 * @returns {string}
 */
export function replaceTokens(value, replacements) {
    return replacements.reduce((carry, [from, to]) => carry.split(from).join(to), value)
}

/**
 * The template item's state with every token swapped.
 *
 * @param {any} state
 * @param {Replacements} replacements
 * @returns {any}
 */
export function replaceStateTokens(state, replacements) {
    return JSON.parse(replaceTokens(JSON.stringify(state), replacements))
}

/**
 * Whether one more item fits under `maxItems`.
 *
 * @param {number} count
 * @param {?number} maxItems
 * @returns {boolean}
 */
export function canAdd(count, maxItems) {
    return maxItems === null || maxItems === undefined || count < maxItems
}

/**
 * Livewire state values are JSON: a JSON round trip is a faithful deep copy
 * and strips Alpine's reactive proxies.
 *
 * @param {any} value
 * @returns {any}
 */
export function structuredCloneJson(value) {
    return value === undefined ? undefined : JSON.parse(JSON.stringify(value))
}

/**
 * Normalizes what `$wire.get()` returns for a repeater: PHP's empty array
 * arrives as `[]`, and `null` before the state is filled.
 *
 * @param {any} value
 * @returns {Items}
 */
export function normalizeItems(value) {
    if (! value || Array.isArray(value)) {
        return Array.isArray(value) ? { ...structuredCloneJson(value) } : {}
    }

    return structuredCloneJson(value)
}

/**
 * A v4 UUID, the shape of key Filament gives a new item. `randomUUID()` only
 * exists in a secure context (HTTPS or `localhost`), so a site on plain HTTP
 * (`http://app.test`) falls back to `getRandomValues()`, which exists in every
 * context.
 *
 * @param {Crypto} [cryptoApi]
 * @returns {string}
 */
export function uuid(cryptoApi = globalThis.crypto) {
    if (typeof cryptoApi?.randomUUID === 'function') {
        return cryptoApi.randomUUID()
    }

    const bytes = cryptoApi.getRandomValues(new Uint8Array(16))

    bytes[6] = (bytes[6] & 0x0f) | 0x40
    bytes[8] = (bytes[8] & 0x3f) | 0x80

    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')

    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/**
 * RFC 1321 md5 of the UTF-8 bytes of `value`, as PHP's `md5()` returns it
 * (lowercase hex). Filament's `support` bundle exposes the same function as
 * `window.jsMd5`, which is what the component uses; this is the fallback,
 * so an id the browser derives never differs from the one the server did.
 *
 * @param {string} value
 * @returns {string}
 */
export function md5(value) {
    const bytes = new TextEncoder().encode(value)
    const length = bytes.length
    const words = new Uint32Array((((length + 8) >>> 6) + 1) * 16)

    for (let index = 0; index < length; index++) {
        words[index >> 2] |= bytes[index] << ((index % 4) * 8)
    }

    words[length >> 2] |= 0x80 << ((length % 4) * 8)
    words[words.length - 2] = (length * 8) >>> 0
    words[words.length - 1] = Math.floor(length / 0x20000000)

    const shifts = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21]
    const constants = Array.from({ length: 64 }, (_, index) => Math.floor(Math.abs(Math.sin(index + 1)) * 0x100000000) >>> 0)

    let a0 = 0x67452301
    let b0 = 0xefcdab89
    let c0 = 0x98badcfe
    let d0 = 0x10325476

    for (let block = 0; block < words.length; block += 16) {
        let a = a0
        let b = b0
        let c = c0
        let d = d0

        for (let step = 0; step < 64; step++) {
            const round = step >> 4
            let f
            let g

            if (round === 0) {
                f = (b & c) | (~b & d)
                g = step
            } else if (round === 1) {
                f = (d & b) | (~d & c)
                g = (5 * step + 1) % 16
            } else if (round === 2) {
                f = b ^ c ^ d
                g = (3 * step + 5) % 16
            } else {
                f = c ^ (b | ~d)
                g = (7 * step) % 16
            }

            const sum = (a + f + constants[step] + words[block + g]) >>> 0
            const shift = shifts[round * 4 + (step % 4)]

            a = d
            d = c
            c = b
            b = (b + ((sum << shift) | (sum >>> (32 - shift)))) >>> 0
        }

        a0 = (a0 + a) >>> 0
        b0 = (b0 + b) >>> 0
        c0 = (c0 + c) >>> 0
        d0 = (d0 + d) >>> 0
    }

    return [a0, b0, c0, d0]
        .map((word) => Array.from({ length: 4 }, (_, index) => ((word >>> (index * 8)) & 0xff).toString(16).padStart(2, '0')).join(''))
        .join('')
}
