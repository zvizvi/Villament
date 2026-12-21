/**
 * Real-browser suite for `ClientRepeater` and relation manager islands (Playwright, Chromium).
 *
 *   npm run build && npm run test:browser
 *
 * Boots the Testbench fixture app behind `php -S`, signs in, and drives the
 * fixture form (`tests/Fixtures/Pages/RepeaterFormPage.php`), where every
 * `ClientRepeater` has a stock `Repeater` twin with the same definition.
 *
 * What it proves, beyond the Pest and Vitest suites:
 * - structural actions on a `ClientRepeater` send NO Livewire request;
 * - one save stores every item the browser added, values typed into the new
 *   rows included (so Livewire really initialized their `wire:model`);
 * - the same operations on the client and the stock twin save the same
 *   state (parity), nested repeaters included.
 */

import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright')

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const scratch = mkdtempSync(join(tmpdir(), 'villament-browser-'))
const env = {
    ...process.env,
    VILLAMENT_BROWSER_DB: join(scratch, 'database.sqlite'),
    VILLAMENT_BROWSER_STORAGE: join(scratch, 'storage'),
}
const port = 8800 + Math.floor(Math.random() * 100)
// Not `127.0.0.1` or `localhost`: those are secure contexts, where APIs a
// plain-HTTP site lacks (`crypto.randomUUID()`) exist. The suite runs as an
// app on `http://something.test` does; the host maps to the local server.
const host = 'villament.test'
const baseUrl = `http://${host}:${port}`

const setup = spawnSync('php', ['tests/browser/setup.php'], { cwd: root, env, encoding: 'utf8' })

if (setup.status !== 0) {
    console.error(setup.stdout, setup.stderr)
    process.exit(1)
}

/**
 * The fixture server, and how it ended if it did. `php -S` has died in the
 * middle of a run (an empty response, then refused connections), and with
 * its output thrown away nothing said so: the scenario it died under timed
 * out and every later one crashed the runner. Its last lines are kept, its
 * exit is recorded, and the loop below starts a new one.
 *
 * @type {{ process: import('node:child_process').ChildProcess, exit: ?string, output: string[] }}
 */
let server = startServer()

function startServer() {
    const started = {
        process: spawn('php', ['-S', `127.0.0.1:${port}`, 'tests/browser/server.php'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] }),
        exit: null,
        output: [],
    }

    for (const stream of [started.process.stdout, started.process.stderr]) {
        stream.setEncoding('utf8')
        stream.on('data', (chunk) => {
            // The server logs every request it accepts and closes; only the
            // end of it says how it died.
            started.output.push(...chunk.split('\n').filter((line) => line.trim() !== '' && ! /\] \S+ (Accepted|Closing)$/.test(line)))
            started.output.splice(0, Math.max(0, started.output.length - 30))
        })
    }

    started.process.on('exit', (code, signal) => {
        started.exit = signal ? `signal ${signal}` : `code ${code}`
    })

    return started
}

/** @type {Array<{ name: string, run: (page: import('playwright').Page, requests: { count: number }) => Promise<void> }>} */
const scenarios = []
const test = (name, run) => scenarios.push({ name, run })

const repeater = (page, name) => page.locator(`[id="form.${name}"]`)
const items = (page, name) => repeater(page, name).locator(':scope > ul > li[x-sortable-item]')
// The item's own controls: the card layout's header, or `simple()`'s action list.
const control = (item, label) => item.locator(':scope > .fi-fo-repeater-item-header, :scope > .fi-fo-simple-repeater-item-actions').first().getByRole('button', { name: label, exact: true })
const addButton = (page, name) => repeater(page, name).locator(':scope > .fi-fo-repeater-add button, :scope > .fi-fo-simple-repeater-add button, :scope > .fi-fo-table-repeater-add button')

/**
 * Clicks once the control is out of Livewire's loading state: Filament's
 * action buttons carry `wire:loading.attr="aria-disabled"`, so in stock AND
 * here a click during any in-flight request (a FileUpload loading its files)
 * is ignored.
 */
async function press(locator, { dispatch = false } = {}) {
    await locator.page().waitForFunction((element) => element.getAttribute('aria-disabled') !== 'true', await locator.elementHandle())

    await (dispatch ? locator.dispatchEvent('click') : locator.click())
}

/**
 * Polls `count` until it equals `expected`: a live field's request and the
 * page's own background requests (a FileUpload loading its files) can land
 * in either order, so the final DOM is what is asserted, not the first one.
 */
async function eventually(count, expected, message) {
    let actual

    for (let attempt = 0; attempt < 50; attempt++) {
        actual = await count()

        if (actual === expected) {
            return
        }

        await new Promise((resolve) => setTimeout(resolve, 100))
    }

    assert.equal(actual, expected, message)
}

/**
 * Waits until no Livewire request is in flight, and none started for a
 * moment. (`waitForLoadState('networkidle')` cannot do this: it resolves at
 * once on a page that already reached that load state.)
 */
async function settle(page) {
    await page.waitForTimeout(50)

    let quietSince = Date.now()

    for (let attempt = 0; attempt < 200; attempt++) {
        if ((page.villamentInFlight ?? 0) > 0) {
            quietSince = Date.now()
        } else if (Date.now() - quietSince >= 200) {
            return
        }

        await page.waitForTimeout(25)
    }
}

/** Counts this page's in-flight Livewire requests, for `settle()`. */
function trackLivewire(page) {
    page.villamentInFlight = 0

    const isLivewire = (request) => request.method() === 'POST' && /\/livewire[^/]*\/update/.test(request.url())

    page.on('request', (request) => {
        if (isLivewire(request)) {
            page.villamentInFlight++
        }
    })

    for (const event of ['requestfinished', 'requestfailed']) {
        page.on(event, (request) => {
            if (isLivewire(request)) {
                page.villamentInFlight--
            }
        })
    }
}

async function save(page) {
    await page.click('#save-form')
    await page.waitForSelector('#saved-state')
    await settle(page)

    return JSON.parse(await page.textContent('#saved-state'))
}

test('adding three rows sends no Livewire request, and one save stores all three', async (page, requests) => {
    const before = requests.count

    for (let index = 0; index < 3; index++) {
        await addButton(page, 'client_flat').click()
    }

    await page.waitForTimeout(300)

    assert.equal(requests.count - before, 0, 'adding rows must not reach the server')
    assert.equal(await items(page, 'client_flat').count(), 5)

    await items(page, 'client_flat').nth(4).locator('input[type="text"]').fill('Typed into a new row')

    const saved = await save(page)

    assert.equal(requests.count - before, 0, 'still nothing structural reached the server')
    assert.equal(requests.saves, 1, 'one save stored them')
    assert.equal(saved.client_flat.length, 5)
    assert.equal(saved.client_flat[4].label, 'Typed into a new row')
    assert.deepEqual(saved.client_flat[2], { label: 'Row', size: 'm', enabled: false }, 'new rows carry the field defaults')
})

test('delete, clone and move up / down stay in the browser', async (page, requests) => {
    const before = requests.count
    const flat = (index) => items(page, 'client_flat').nth(index)

    await flat(0).locator('input[type="text"]').fill('First')
    await flat(1).locator('input[type="text"]').fill('Second')

    await control(flat(1), 'Clone').click()
    assert.equal(await flat(2).locator('input[type="text"]').inputValue(), 'Second', 'the clone carries the source state, appended like stock')
    await flat(2).locator('input[type="text"]').fill('Clone')

    await control(flat(2), 'Move up').click()
    await control(flat(0), 'Move down').click()
    await control(flat(2), 'Delete').click()

    await page.waitForTimeout(300)
    assert.equal(requests.count - before, 0, 'structural actions must not reach the server')

    const saved = await save(page)

    assert.deepEqual(saved.client_flat.map((item) => item.label), ['Clone', 'First'])
})

test('the first and last move buttons follow the order, and maxItems hides add and clone', async (page) => {
    const root = repeater(page, 'client_flat')

    for (let index = 0; index < 3; index++) {
        await addButton(page, 'client_flat').click()
    }

    assert.equal(await items(page, 'client_flat').count(), 5)
    assert.equal(await root.locator(':scope > .fi-fo-repeater-add').count(), 0, 'stock omits the add button at maxItems')
    assert.equal(await root.locator('[data-villament-repeater-action="clone"]').count(), 0, 'stock omits clone at maxItems')

    assert.equal(await control(items(page, 'client_flat').first(), 'Move up').isDisabled(), true)
    assert.equal(await control(items(page, 'client_flat').last(), 'Move down').isDisabled(), true)
    assert.equal(await control(items(page, 'client_flat').nth(2), 'Move up').isDisabled(), false)

    await control(items(page, 'client_flat').first(), 'Delete').click()

    assert.equal(await root.locator(':scope > .fi-fo-repeater-add').count(), 1, 'the add button comes back under maxItems')
    assert.equal(await root.locator('[data-villament-repeater-action="clone"]').count(), 4)

    const labels = await root.locator(':scope > ul > li[x-sortable-item] .fi-fo-repeater-item-header-label').allTextContents()

    assert.deepEqual(labels.map((label) => label.trim()), ['Row 1', 'Row 2', 'Row 3', 'Row 4'], 'itemNumbers() renumber')
})

test('the same operations on the client and the stock repeater save the same state', async (page) => {
    for (const name of ['client_items', 'stock_items']) {
        await addButton(page, name).click()
        await settle(page)
        await addButton(page, name).click()
        await settle(page)

        await items(page, name).nth(1).locator('input[type="text"]').first().fill(`Second of ${name}`)
        await press(repeater(page, name).locator(':scope > ul > li.fi-fo-repeater-add-between-items-ctn button').first())
        await settle(page)
        // Without `reorderableWithButtons()` the move buttons are stock's
        // visually hidden keyboard controls: press them, don't aim at them.
        await press(control(items(page, name).nth(2), 'Move up'), { dispatch: true })
        await settle(page)
        await press(control(items(page, name).first(), 'Delete'))
        await settle(page)

        // A nested repeater inside a row the browser added.
        const nested = items(page, name).first().locator('[id$=".tasks"]').first()

        await press(nested.locator(':scope > .fi-fo-repeater-add button'))
        await settle(page)
        await nested.locator(':scope > ul > li[x-sortable-item]').nth(1).locator('input[type="text"]').fill(`Task of ${name}`)
    }

    const saved = await save(page)
    const normalize = (state) => JSON.parse(JSON.stringify(state).replaceAll('client_items', 'X').replaceAll('stock_items', 'X'))

    assert.equal(saved.client_items.length, 3)
    assert.deepEqual(normalize(saved.client_items), normalize(saved.stock_items), JSON.stringify({ client: saved.client_items, stock: saved.stock_items }))
})

test('simple(): add, clone, move and delete in the browser save like stock', async (page, requests) => {
    for (const name of ['client_simple', 'stock_simple']) {
        const before = requests.count

        await addButton(page, name).click()
        await settle(page)
        await items(page, name).first().locator('input').fill(`first@${name}`)
        await control(items(page, name).first(), 'Clone').click()
        await settle(page)
        await control(items(page, name).last(), 'Move up').click()
        await settle(page)
        await control(items(page, name).nth(1), 'Delete').click()
        await settle(page)

        if (name === 'client_simple') {
            assert.equal(requests.count - before, 0, 'simple() structure changes must not reach the server')
        }
    }

    const saved = await save(page)
    const normalize = (list) => list.map((value) => (value ?? '').replace(/@(client|stock)_simple/, '@x'))

    assert.equal(saved.client_simple.length, 3)
    assert.deepEqual(normalize(saved.client_simple), normalize(saved.stock_simple))
})

test('a searchable select in a browser-added row searches the server for the new row', async (page) => {
    await addButton(page, 'client_items').click()
    // The new row's FileUpload asks the server for its files on init, as in
    // stock; the deferred item list rides along with that very request.
    await settle(page)

    const row = items(page, 'client_items').nth(1)

    await row.locator('.fi-fo-select:not(.fi-fo-select-native) .fi-select-input-btn').click()
    // The dropdown focuses its own search input.
    await page.keyboard.type('Ja')
    await page.getByRole('option', { name: 'Jane' }).click()
    await settle(page)

    const saved = await save(page)

    assert.equal(saved.client_items[1].owner, 'u1')
})

test('client rendering: Livewire responses carry no row content, and the rows keep theirs', async (page) => {
    const responses = []

    page.on('response', async (response) => {
        if (response.request().method() === 'POST' && /\/livewire[^/]*\/update/.test(response.url())) {
            responses.push(await response.text())
        }
    })

    await items(page, 'client_flat').first().locator('input[type="text"]').fill('Kept across morphs')
    await addButton(page, 'client_flat').click()
    await save(page)

    const html = JSON.parse(responses.at(-1)).components[0].effects.html
    const root = html.slice(html.indexOf('id="form.client_flat"'), html.indexOf('id="form.stock_flat"'))
    const stockRoot = html.slice(html.indexOf('id="form.stock_flat"'), html.indexOf('id="form.client_simple"'))

    assert.equal((root.match(/data-villament-repeater-pending/g) ?? []).length, 3, 'every row is a shell')
    // (The one `label` field in there is the template's, under its placeholder key.)
    assert.equal((root.match(/wire:model="data\.client_flat\.[0-9a-f]{8}-[0-9a-f-]{27}\.label"/g) ?? []).length, 0, 'no row content in the response')
    assert.equal((stockRoot.match(/wire:model="data\.stock_flat\.[^"]+\.label"/g) ?? []).length, 2, 'the stock twin renders its fields')

    assert.equal(await items(page, 'client_flat').first().locator('input[type="text"]').inputValue(), 'Kept across morphs')
    assert.equal(await items(page, 'client_flat').count(), 3)
    assert.equal(await items(page, 'client_flat').nth(2).locator('input[type="text"]').inputValue(), 'Row')
})

test('client rendering: validation errors come from $wire.$errors, in stock markup', async (page) => {
    for (const name of ['client_flat', 'stock_flat']) {
        await items(page, name).nth(1).locator('input[type="text"]').fill('bad')
    }

    await page.click('#save-form')
    await settle(page)

    const fieldOf = (name) => items(page, name).nth(1).locator('[data-field-wrapper]').first()
    const normalize = (html) => html
        .replace(/(client|stock)_flat/g, 'X')
        .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, 'KEY')
        .replace(/\s+/g, ' ')

    const clientError = fieldOf('client_flat').locator('[data-validation-error]')

    assert.equal(await clientError.count(), 1, 'the client row shows the error')
    assert.match(await clientError.textContent(), /invalid/i)
    assert.equal(await fieldOf('client_flat').locator('input').getAttribute('aria-invalid'), 'true')
    assert.equal(normalize(await clientError.evaluate((element) => element.outerHTML)), normalize(await fieldOf('stock_flat').locator('[data-validation-error]').evaluate((element) => element.outerHTML)))
    assert.equal(
        await fieldOf('client_flat').locator('.fi-input-wrp').getAttribute('class'),
        await fieldOf('stock_flat').locator('.fi-input-wrp').getAttribute('class'),
    )

    for (const name of ['client_flat', 'stock_flat']) {
        await items(page, name).nth(1).locator('input[type="text"]').fill('Fixed')
    }

    const saved = await save(page)

    assert.equal(await fieldOf('client_flat').locator('[data-validation-error]').count(), 0, 'the error goes once the field is valid')
    assert.equal(await fieldOf('client_flat').locator('input').getAttribute('aria-invalid'), null)
    assert.equal(saved.client_flat[1].label, 'Fixed')
})

test('client rendering: an error coming and going leaves the focused input in place, as stock\'s morph does', async (page) => {
    const input = () => items(page, 'client_flat').nth(1).locator('[data-field-wrapper] input').first()
    // Submits without moving the focus off the field, the way a `live()`
    // field's own request does while the user is still typing in it.
    const submitInPlace = async () => {
        await page.evaluate(() => document.getElementById('save-form').closest('form').requestSubmit())
        await settle(page)
    }

    await input().fill('bad')
    await input().evaluate((element) => {
        element.__villamentProbe = true
        element.focus()
    })

    await submitInPlace()

    assert.equal(await items(page, 'client_flat').nth(1).locator('[data-validation-error]').count(), 1, 'the error is drawn')
    assert.equal(await input().evaluate((element) => element.__villamentProbe === true && document.activeElement === element), true, 'the same input keeps the focus when the error appears')

    await input().evaluate((element) => {
        element.value = 'Fixed'
        element.dispatchEvent(new Event('input', { bubbles: true }))
    })

    await submitInPlace()

    assert.equal(await items(page, 'client_flat').nth(1).locator('[data-validation-error]').count(), 0, 'the error goes')
    assert.equal(await input().evaluate((element) => element.__villamentProbe === true && document.activeElement === element), true, 'the same input keeps the focus when the error goes')
})

test('client rendering: a server unit (visible(fn) on the row) follows the row from its slot', async (page) => {
    for (const name of ['client_items', 'stock_items']) {
        const row = items(page, name).first()

        assert.equal(await row.locator('[id$=".vip_note"]').count(), 1, `${name}: visible while active`)

        await row.locator('button[role="switch"]').first().click()
        await settle(page)

        await eventually(() => row.locator('[id$=".vip_note"]').count(), 0, `${name}: hidden once inactive`)
    }

    // And in a row the browser added: the template's provisional unit, then
    // the server's from the row's slot.
    await addButton(page, 'client_items').click()
    await settle(page)

    const added = items(page, 'client_items').last()

    assert.equal(await added.locator('[id$=".vip_note"]').count(), 1)

    await added.locator('button[role="switch"]').first().click()
    await settle(page)

    await eventually(() => added.locator('[id$=".vip_note"]').count(), 0, 'the added row: hidden once inactive')
})

test('a nested repeater in a server-rendered row works from the reference to its ancestor\'s template', async (page, requests) => {
    const nestedOf = (name) => items(page, name).first().locator('[id$=".tasks"]').first()
    const nestedItems = (name) => nestedOf(name).locator(':scope > ul > li[x-sortable-item]')

    // Rendered on the page load: the nested repeater ships a reference, not
    // a template of its own.
    assert.equal(await nestedOf('client_items').locator(':scope > template[data-villament-repeater-template-ref]').count(), 1)
    assert.equal(await nestedOf('client_items').locator(':scope > template[data-villament-repeater-template]:not([data-villament-repeater-template-ref])').count(), 0)

    for (const name of ['client_items', 'stock_items']) {
        const before = requests.count

        await press(nestedOf(name).locator(':scope > .fi-fo-repeater-add button'))
        await settle(page)
        await nestedItems(name).nth(1).locator('input[type="text"]').fill(`From the page load (${name})`)

        if (name === 'client_items') {
            assert.equal(requests.count - before, 0, 'the nested add stays in the browser')
        }
    }

    // A Livewire request: the outer row's slot now delivers the nested
    // repeater, with its reference, and it still adds rows.
    await save(page)

    for (const name of ['client_items', 'stock_items']) {
        await press(nestedOf(name).locator(':scope > .fi-fo-repeater-add button'))
        await settle(page)
        await nestedItems(name).nth(2).locator('input[type="text"]').fill(`From the slot (${name})`)
    }

    const saved = await save(page)
    const titles = (name) => saved[name][0].tasks.map((task) => task.title.replace(/ \((client|stock)_items\)$/, ''))

    assert.deepEqual(titles('client_items'), ['Task', 'From the page load', 'From the slot'])
    assert.deepEqual(titles('client_items'), titles('stock_items'))
})

test('table(): rows, the reorder column and the empty table follow the browser\'s operations like stock', async (page, requests) => {
    const rows = (name) => repeater(page, name).locator(':scope > table > tbody > tr[x-sortable-item]')
    const headCells = (name) => repeater(page, name).locator(':scope > table > thead > tr > th')
    const cellControl = (row, label) => row.getByRole('button', { name: label, exact: true })
    const normalize = (html) => html
        // Icons are compared as Filament's output on both sides, not here:
        // a stock button has a `wire:click`, so Filament adds a loading
        // spinner targeting that request (ours make none) and renders its
        // icon through that path.
        .replace(/<svg[\s\S]*?<\/svg>/g, '')
        .replace(/(client|stock)_table/g, 'X')
        .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, 'KEY')
        .replace(/[0-9a-f]{32}/g, 'MD5')
        .replace(/ data-villament-repeater-action="[^"]*"/g, '')
        .replace(/ wire:click="[^"]*"/g, '')
        .replace(/ data-reorder-action="[^"]*"/g, '')
        .replace(/ wire:key="[^"]*"/g, '')
        // The cells the browser owns are marked so (and keyed, above).
        .replace(/ wire:ignore=""/g, '')
        .replace(/<([a-z]+) +>/g, '<$1>')
        .replace(/>\s+</g, '><')
        .replace(/\s+/g, ' ')

    for (const name of ['client_table', 'stock_table']) {
        const before = requests.count

        // One row: no reorder column.
        assert.equal(await headCells(name).count(), 4, `${name}: three columns and the actions`)

        await press(addButton(page, name))
        await settle(page)

        assert.equal(await headCells(name).count(), 5, `${name}: two rows bring the reorder column`)

        await rows(name).nth(1).locator('input[type="text"]').fill(`Second ${name}`)
        await press(cellControl(rows(name).nth(0), 'Clone'))
        await settle(page)
        await press(cellControl(rows(name).nth(1), 'Move up'))
        await settle(page)
        await press(addButton(page, name))
        await settle(page)

        assert.equal(await rows(name).count(), 4)
        assert.equal(await repeater(page, name).locator(':scope > .fi-fo-table-repeater-add').count(), 0, `${name}: maxItems drops the add button`)
        assert.equal(await repeater(page, name).locator('button[aria-label="Clone"]').count(), 0, `${name}: … and every clone button`)

        if (name === 'client_table') {
            assert.equal(requests.count - before, 0, 'table() structure changes stay in the browser')
        }
    }

    // Serialized with sorted attributes: the browser toggles `disabled` /
    // `aria-disabled` at runtime, which appends them; `data-has-alpine-state`
    // is Livewire's runtime marker, not markup.
    const serialize = (element) => element.evaluate((root) => {
        const walk = (node) => {
            if (node.nodeType === Node.TEXT_NODE) {
                return node.textContent
            }

            if (node.nodeType !== Node.ELEMENT_NODE) {
                return ''
            }

            const attributes = [...node.attributes]
                .filter((attribute) => attribute.name !== 'data-has-alpine-state')
                .map((attribute) => `${attribute.name}="${attribute.value}"`)
                .sort()
                .join(' ')

            return `<${node.localName} ${attributes}>${[...node.childNodes].map(walk).join('')}</${node.localName}>`
        }

        return walk(root)
    })

    assert.equal(
        normalize(await serialize(repeater(page, 'client_table').locator(':scope > table'))),
        normalize(await serialize(repeater(page, 'stock_table').locator(':scope > table'))),
        'the same table markup as stock',
    )

    const saved = await save(page)

    assert.deepEqual(saved.client_table.map((row) => row.sku), saved.stock_table.map((row) => row.sku.replace('stock_table', 'client_table')))

    // Back to one row: the reorder column goes; to none: the table goes.
    for (let index = 0; index < 3; index++) {
        await press(cellControl(rows('client_table').first(), 'Delete'))
    }

    assert.equal(await headCells('client_table').count(), 4)

    await press(cellControl(rows('client_table').first(), 'Delete'))

    assert.equal(await repeater(page, 'client_table').locator(':scope > table').count(), 0)

    await press(addButton(page, 'client_table'))

    assert.equal(await rows('client_table').count(), 1)
    assert.equal(await headCells('client_table').count(), 4)
    assert.equal((await save(page)).client_table.length, 1)
})

test('table() client rendering: cells come from the browser, errors from $wire.$errors', async (page) => {
    const responses = []

    page.on('response', async (response) => {
        if (response.request().method() === 'POST' && /\/livewire[^/]*\/update/.test(response.url())) {
            responses.push(await response.text())
        }
    })

    const rows = (name) => repeater(page, name).locator(':scope > table > tbody > tr[x-sortable-item]')

    for (const name of ['client_table', 'stock_table']) {
        await press(addButton(page, name))
        await settle(page)
        await rows(name).nth(0).locator('input[type="text"]').fill('Kept')
        await rows(name).nth(1).locator('input[type="text"]').fill('bad')
    }

    await page.click('#save-form')
    await settle(page)

    const html = JSON.parse(responses.at(-1)).components[0].effects.html
    const client = html.slice(html.indexOf('id="form.client_table"'), html.indexOf('id="form.stock_table"'))

    // Each row: three pending placeholders, no field.
    assert.equal((client.match(/<td wire:ignore wire:key="villament-repeater-cell\.[^"]+" data-villament-repeater-pending><\/td>/g) ?? []).length, 6)
    assert.equal((client.match(/wire:model="data\.client_table\.[0-9a-f]{8}-[0-9a-f-]{27}\.sku"/g) ?? []).length, 0)

    assert.equal(await rows('client_table').nth(0).locator('input[type="text"]').inputValue(), 'Kept')
    assert.equal(await rows('client_table').locator('td[data-villament-repeater-pending]').count(), 0, 'every placeholder was filled')

    const errorOf = (name) => rows(name).nth(1).locator('[data-validation-error]')

    assert.equal(await errorOf('client_table').count(), 1)
    assert.equal(await errorOf('client_table').textContent(), await errorOf('stock_table').textContent())
    assert.equal(
        await rows('client_table').nth(1).locator('.fi-input-wrp').first().getAttribute('class'),
        await rows('stock_table').nth(1).locator('.fi-input-wrp').first().getAttribute('class'),
    )

    for (const name of ['client_table', 'stock_table']) {
        await rows(name).nth(1).locator('input[type="text"]').fill('Fine')
    }

    const saved = await save(page)

    assert.equal(await errorOf('client_table').count(), 0)
    assert.deepEqual(saved.client_table.map((row) => row.sku), ['Kept', 'Fine'])
    assert.deepEqual(saved.client_table, saved.stock_table)
})

test('a browser clone shows what stock\'s clone shows, for every field type the browser renders', async (page) => {
    for (const name of ['client_fields', 'stock_fields']) {
        await press(control(items(page, name).first(), 'Clone'))
        await settle(page)
    }

    // The clone's live DOM, field by field: sorted attributes, form control
    // values as the browser holds them, keys and ids factored out.
    const fieldsOf = (name) => items(page, name).nth(1).evaluate((row) => {
        const walk = (node) => {
            if (node.nodeType === Node.TEXT_NODE) {
                return node.textContent.replace(/\s+/g, ' ')
            }

            if (node.nodeType !== Node.ELEMENT_NODE || node.localName === 'template') {
                return ''
            }

            const attributes = [...node.attributes]
                .filter((attribute) => ! ['data-has-alpine-state', 'style'].includes(attribute.name))
                .map((attribute) => `${attribute.name}="${attribute.value}"`)
                .sort()
            const value = ['input', 'select', 'textarea'].includes(node.localName) ? ` value=${JSON.stringify(node.value)} checked=${node.checked}` : ''

            return `<${node.localName} ${attributes.join(' ')}${value}>${[...node.childNodes].map(walk).join('')}</${node.localName}>`
        }

        return Object.fromEntries([...row.querySelectorAll('[wire\\:partial]')].map((unit) => [unit.getAttribute('wire:partial').split('.').pop(), walk(unit)]))
    })
    const normalize = (html) => html
        .replace(/(client|stock)_fields/g, 'X')
        .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, 'KEY')
        .replace(/[0-9a-f]{32}/g, 'MD5')
        .replace(/ wire:key="[^"]*"/g, '')
        .replace(/\s+/g, ' ')

    const client = await fieldsOf('client_fields')
    const stock = await fieldsOf('stock_fields')

    assert.deepEqual(Object.keys(client), Object.keys(stock))
    assert.equal(Object.keys(client).length, 16)

    const differing = Object.keys(stock).filter((field) => normalize(client[field]) !== normalize(stock[field]))

    assert.deepEqual(differing, [], `fields whose clone differs from stock's: ${differing.join(', ')}`)

    const saved = await save(page)

    assert.deepEqual(saved.client_fields, saved.stock_fields)
})

test('without the browser module (not published, failed), a Livewire response still renders every row', async (page) => {
    // The page again, with the client-repeater module unable to load: no
    // Alpine component, hence no handshake header.
    const fresh = page

    await fresh.route(/client-repeater\.js/, (route) => route.abort())
    await fresh.reload()
    await settle(fresh)

    // Without its Alpine component the repeater stays `x-ignore`d — its
    // fields unbound, as a stock repeater whose `repeater.js` failed — so
    // the form itself cannot be submitted. What must not happen is the next
    // Livewire response emptying the rows.
    await fresh.evaluate(() => window.Livewire.all()[0].$wire.$refresh())
    await settle(fresh)

    const rows = fresh.locator('[id="form.client_flat"] > ul > li[x-sortable-item]')

    assert.equal(await rows.count(), 2)
    assert.equal(await fresh.locator('[id="form.client_flat"] [data-villament-repeater-pending]').count(), 0, 'no shell left for nobody to fill')
    assert.equal(await rows.first().locator('input[wire\\:model$=".label"]').count(), 1, 'the row still has its fields')
})

test('relationship(): records added, edited, moved and deleted in the browser save like stock', async (page, requests) => {
    await page.goto(`${baseUrl}/admin/relationship-repeater`)
    await settle(page)

    for (const name of ['clientNotes', 'stockNotes']) {
        const before = requests.count
        const rows = items(page, name)

        assert.equal(await rows.count(), 2, `${name}: the two existing records`)
        assert.match(await rows.first().getAttribute('x-sortable-item'), /^record-\d+$/)

        await press(addButton(page, name))
        await settle(page)
        await rows.nth(2).locator('input[type="text"]').fill('Third')
        await rows.nth(0).locator('input[type="text"]').fill('First, edited')
        await press(control(rows.nth(2), 'Move up'))
        await settle(page)
        await press(control(rows.nth(0), 'Clone'))
        await settle(page)
        await press(control(rows.nth(2), 'Delete'))
        await settle(page)

        if (name === 'clientNotes') {
            assert.equal(requests.count - before, 0, 'relationship() structure changes stay in the browser')
        }
    }

    await page.click('#save-form')
    await page.waitForSelector('#stored-notes')
    await settle(page)

    const stored = JSON.parse(await page.textContent('#stored-notes'))

    assert.deepEqual(stored.client.map((note) => note.body), ['First, edited', 'Third', 'First, edited'])
    assert.deepEqual(stored.client, stored.stock)
})

test('wire:navigate: a ClientRepeater works after an SPA visit, and after the back button', async (page, requests) => {
    const errors = []

    page.on('pageerror', (error) => errors.push(error.message))

    // Repeater form → (wire:navigate) → relationship page.
    await page.click('#go-relationship-repeater')
    await page.waitForURL(/relationship-repeater/)
    await settle(page)

    // The suite's scenarios share one database: count from what is there.
    const existing = await items(page, 'clientNotes').count()
    let before = requests.count

    await press(addButton(page, 'clientNotes'))
    await settle(page)

    assert.equal(await items(page, 'clientNotes').count(), existing + 1, 'the add works on a navigated-to page')
    assert.equal(requests.count - before, 0)

    await items(page, 'clientNotes').last().locator('input[type="text"]').fill('Before navigating away')

    // → (wire:navigate) → back to the repeater form.
    await page.click('#go-repeater-form')
    await page.waitForURL(/repeater-form/)
    await settle(page)

    before = requests.count

    await press(addButton(page, 'client_flat'))
    await settle(page)

    assert.equal(await items(page, 'client_flat').count(), 3)
    assert.equal(requests.count - before, 0)

    // Back: Livewire restores the DOM as it was left (the browser's added
    // row included) but the component's state from its last server
    // snapshot, where that deferred add never arrived. The rows must follow
    // the state: no ghost row without an item behind it.
    await page.goBack()
    await page.waitForURL(/relationship-repeater/)
    await settle(page)

    const restored = await items(page, 'clientNotes').count()

    assert.equal(restored, existing, 'the rows are the restored state\'s items, no ghost row')

    before = requests.count

    await press(addButton(page, 'clientNotes'))
    await settle(page)

    assert.equal(await items(page, 'clientNotes').count(), restored + 1, 'and the add still works')
    assert.equal(requests.count - before, 0)

    const saved = await items(page, 'clientNotes').last().locator('input[type="text"]')

    await saved.fill('After back')
    await page.click('#save-form')
    await page.waitForSelector('#stored-notes')
    await settle(page)

    assert.ok(JSON.parse(await page.textContent('#stored-notes')).client.some((note) => note.body === 'After back'))
    assert.deepEqual(errors.filter((message) => ! message.startsWith('Failed to fetch dynamically imported module')), [])
})

const islandRows = (page) => page.locator('[data-villament] tbody tr.fi-ta-row:not(.fi-ta-row-not-reorderable):not(.fi-ta-summary-row):not(.fi-ta-group-header-row)')

/** The record rows' text, once the island has painted (and finished a refetch). */
async function islandTexts(page) {
    await page.waitForSelector('[data-villament] [data-villament-mount] table')
    await page.waitForFunction(() => ! document.querySelector('[data-villament] .fi-ta-content-loading'))

    return islandRows(page).allInnerTexts()
}

test('relation manager: the island lists the owner\'s members, and deletes one through the actions bridge', async (page) => {
    await page.goto(`${baseUrl}/admin/team-relations/1/edit`)
    await settle(page)

    const before = await islandTexts(page)

    assert.equal(before.length, 5, `the first page, five per page: ${JSON.stringify(before)}`)
    assert.ok(before[0].includes('Member Ada'), `formatStateUsing() ran server-side: ${before[0]}`)

    const url = page.url()
    await page.locator('[data-villament] .fi-ta-search-field input[type="search"]').first().fill('Bea')
    await page.waitForFunction(() => document.querySelectorAll('[data-villament] tbody tr.fi-ta-row:not(.fi-ta-row-not-reorderable)').length === 1)
    assert.equal(page.url(), url, 'a relation manager keeps its state out of the URL, as stock does')

    await page.locator('[data-villament] .fi-ta-search-field input[type="search"]').first().fill('')
    await page.waitForFunction(() => document.querySelectorAll('[data-villament] tbody tr.fi-ta-row:not(.fi-ta-row-not-reorderable)').length === 5)

    await press(islandRows(page).first().getByRole('button', { name: 'Delete', exact: true }))
    await page.locator('.fi-modal-window').getByRole('button', { name: 'Delete', exact: true }).click()
    await settle(page)
    await page.waitForFunction(() => ! [...document.querySelectorAll('[data-villament] tbody tr.fi-ta-row:not(.fi-ta-row-not-reorderable)')].some((row) => row.innerText.includes('Member Ada')))

    const after = await islandTexts(page)

    assert.equal(after.length, 5, 'the next member moved up into the page')
    assert.ok(! after.some((text) => text.includes('Member Ada')), 'the deleted member is gone after the refetch')
})

test('relation manager: an island mounts when its tab opens (lazily loaded) and again when its tab comes back', async (page) => {
    await page.goto(`${baseUrl}/admin/team-relations/1/edit`)
    await settle(page)
    await islandTexts(page)

    await page.getByRole('tab', { name: 'Notes' }).click()
    await settle(page)
    await page.waitForFunction(() => [...document.querySelectorAll('[data-villament] tbody tr.fi-ta-row:not(.fi-ta-row-not-reorderable)')].some((row) => row.innerText.includes('charlie')))

    assert.deepEqual((await islandTexts(page)).map((text) => text.split('\t')[0].trim()), ['alpha', 'charlie', 'delta'], 'the lazy notes manager, sorted by its default sort')

    await page.getByRole('tab', { name: 'Members', exact: true }).click()
    await settle(page)
    await page.waitForFunction(() => [...document.querySelectorAll('[data-villament] tbody tr.fi-ta-row:not(.fi-ta-row-not-reorderable)')].some((row) => row.innerText.includes('Member')))

    assert.equal(await page.locator('[data-villament] [data-villament-mount]').count(), 1, 'one island: the closed tab\'s app was torn down')
})

test('relation manager with URL state: a sort survives a reload under its own key, and leaves the URL with its tab', async (page) => {
    const notes = async () => (await islandTexts(page)).map((text) => text.split('\t')[0].trim())
    const ownParams = () => [...new URL(page.url()).searchParams.keys()].filter((key) => key.startsWith('notes['))
    const openNotes = async () => {
        await settle(page)
        await page.waitForFunction(() => [...document.querySelectorAll('[data-villament] tbody tr.fi-ta-row:not(.fi-ta-row-not-reorderable)')].some((row) => row.innerText.includes('charlie')))
    }

    await page.goto(`${baseUrl}/admin/team-relations/1/edit`)
    await settle(page)
    await page.getByRole('tab', { name: 'Notes' }).click()
    await openNotes()

    assert.deepEqual(ownParams(), [], 'opening the tab writes nothing')

    const sortButton = () => page.locator('[data-villament] .fi-ta-header-cell-sort-btn').first()

    // The default sort is body ascending; two clicks make it descending.
    await press(sortButton())
    await page.waitForFunction(() => new URL(window.location.href).searchParams.get('notes[sort]') === 'body:asc')
    await islandTexts(page)
    await press(sortButton())
    await page.waitForFunction(() => new URL(window.location.href).searchParams.get('notes[sort]') === 'body:desc')

    await page.waitForFunction(() => document.querySelector('[data-villament] tbody tr.fi-ta-row:not(.fi-ta-row-not-reorderable)')?.innerText.includes('delta'))

    assert.deepEqual(await notes(), ['delta', 'charlie', 'alpha'], 'sorted descending')
    assert.ok(new URL(page.url()).searchParams.has('relation'), 'the host page\'s own tab parameter is still there')

    // The manager is lazy: it mounts in a Livewire request and reads the
    // page's query string off the referer.
    await page.reload()
    await openNotes()

    assert.deepEqual(await notes(), ['delta', 'charlie', 'alpha'], 'the reload paints the sorted page')
    assert.equal(new URL(page.url()).searchParams.get('notes[sort]'), 'body:desc')

    await page.getByRole('tab', { name: 'Members', exact: true }).click()
    await settle(page)
    await page.waitForFunction(() => [...document.querySelectorAll('[data-villament] tbody tr.fi-ta-row:not(.fi-ta-row-not-reorderable)')].some((row) => row.innerText.includes('Member')))

    assert.deepEqual(ownParams(), [], 'leaving the tab takes its parameters out of the URL')

    await page.getByRole('tab', { name: 'Notes' }).click()
    await openNotes()

    assert.deepEqual(await notes(), ['alpha', 'charlie', 'delta'], 'and the tab starts over when it comes back')
})

test('relation manager with URL state: the back button after wire:navigate returns to the sorted rows', async (page) => {
    const firstRow = (text) => page.waitForFunction((expected) => document.querySelector('[data-villament] tbody tr.fi-ta-row:not(.fi-ta-row-not-reorderable)')?.innerText.includes(expected), text)

    await page.goto(`${baseUrl}/admin/team-relations/1/edit`)
    await settle(page)
    await page.getByRole('tab', { name: 'Notes' }).click()
    await settle(page)
    await firstRow('alpha')

    const sortButton = () => page.locator('[data-villament] .fi-ta-header-cell-sort-btn').first()

    await press(sortButton())
    await page.waitForFunction(() => new URL(window.location.href).searchParams.get('notes[sort]') === 'body:asc')
    await islandTexts(page)
    await press(sortButton())
    await firstRow('delta')

    // Away without a page load, and back: Livewire paints its snapshot of
    // the page, whose island config is the first render's.
    await page.evaluate((url) => window.Livewire.navigate(url), `${baseUrl}/admin/team-relations`)
    await page.waitForURL(/team-relations$/)
    await settle(page)
    await page.goBack()
    await page.waitForURL(/edit/)
    await settle(page)
    await firstRow('delta')

    assert.equal(new URL(page.url()).searchParams.get('notes[sort]'), 'body:desc', 'the key is still in the URL')
    assert.deepEqual((await islandTexts(page)).map((text) => text.split('\t')[0].trim()), ['delta', 'charlie', 'alpha'])
    assert.equal(await page.locator('[data-villament] [data-villament-mount]').count(), 1, 'one island, no stale copy')
})

test('a row link follows the panel\'s spa(): through wire:navigate when on, a page load when off', async (page) => {
    const opensWithoutPageLoad = async () => {
        await page.goto(`${baseUrl}/admin/tabbed-users`)
        await settle(page)
        await islandTexts(page)
        await page.evaluate(() => { window.villamentSamePage = true })
        await page.locator('[data-villament] tbody a.fi-ta-col').first().click()
        await page.waitForURL(/team-relations$/)
        await page.waitForLoadState()

        return page.evaluate(() => window.villamentSamePage === true)
    }

    assert.equal(await opensWithoutPageLoad(), false)

    // `tests/browser/app.php` turns the panel's `spa()` on for this cookie.
    await page.context().addCookies([{ name: 'villament_spa', value: '1', url: baseUrl }])

    try {
        assert.equal(await opensWithoutPageLoad(), true)
    } finally {
        await page.context().clearCookies({ name: 'villament_spa' })
    }
})

test('a List page: the back button after wire:navigate returns to the sorted rows and keeps the sort in the URL', async (page) => {
    const names = async () => (await islandTexts(page)).map((text) => text.split('\t')[0].trim())

    await page.goto(`${baseUrl}/admin/tabbed-users`)
    await settle(page)

    const ascending = await names()
    const sortButton = () => page.locator('[data-villament] .fi-ta-header-cell-sort-btn').first()

    await press(sortButton())
    await page.waitForFunction(() => new URL(window.location.href).searchParams.get('sort') === 'name:asc')
    await islandTexts(page)
    await press(sortButton())
    await page.waitForFunction(() => new URL(window.location.href).searchParams.get('sort') === 'name:desc')
    await page.waitForFunction((first) => ! document.querySelector('[data-villament] tbody tr.fi-ta-row:not(.fi-ta-row-not-reorderable)')?.innerText.startsWith(first), ascending[0])

    const descending = await names()

    assert.deepEqual(descending, [...ascending].reverse())

    // Away without a page load, and back: Livewire paints its snapshot of the
    // page and re-initializes its component, whose `tableSort` never moved.
    await page.evaluate((url) => window.Livewire.navigate(url), `${baseUrl}/admin/team-relations`)
    await page.waitForURL(/team-relations$/)
    await settle(page)
    await page.goBack()
    await page.waitForURL(/tabbed-users/)
    await settle(page)
    await page.waitForFunction((first) => document.querySelector('[data-villament] tbody tr.fi-ta-row:not(.fi-ta-row-not-reorderable)')?.innerText.startsWith(first), descending[0])
    await page.waitForTimeout(300)

    assert.deepEqual(await names(), descending, 'the sorted rows, not the first render\'s')
    assert.equal(new URL(page.url()).searchParams.get('sort'), 'name:desc', 'the sort is still in the URL')
    assert.equal(await page.locator('[data-villament] [data-villament-mount]').count(), 1, 'one island, no stale copy')
})

test('ManageRelatedRecords: the island lists the owner\'s notes and keeps its state in the URL', async (page) => {
    await page.goto(`${baseUrl}/admin/team-relations/1/notes`)
    await settle(page)

    assert.equal((await islandTexts(page)).length, 3)

    await page.locator('[data-villament] .fi-ta-search-field input[type="search"]').first().fill('alpha')
    await page.waitForFunction(() => document.querySelectorAll('[data-villament] tbody tr.fi-ta-row:not(.fi-ta-row-not-reorderable)').length === 1)
    await page.waitForURL(/search=alpha/)
})

test('a tab that changes the table swaps the island in place, never reloading the page', async (page) => {
    await page.goto(`${baseUrl}/admin/tabbed-users`)
    await settle(page)
    await islandTexts(page)

    let loads = 0
    page.on('load', () => loads++)

    const headers = () => page.locator('[data-villament] thead th').allInnerTexts()

    assert.ok(! (await headers()).some((text) => text.includes('Email')), 'the all tab draws no email column')

    await page.locator('.fi-tabs').getByText('Pending', { exact: true }).click()
    await settle(page)
    await page.waitForFunction(() => [...document.querySelectorAll('[data-villament] thead th')].some((th) => th.innerText.includes('Email')))

    assert.deepEqual((await islandTexts(page)).map((text) => text.split('\t')[0].trim()), ['Pia', 'Quin', 'Rex'], 'the pending tab\'s records, inlined with its schema')

    await page.locator('.fi-tabs').getByText('All', { exact: true }).click()
    await settle(page)
    await page.waitForFunction(() => ! [...document.querySelectorAll('[data-villament] thead th')].some((th) => th.innerText.includes('Email')))

    await page.waitForTimeout(500)
    assert.equal(loads, 0, 'no full page reload on either tab change')
    assert.equal(await page.locator('[data-villament] [data-villament-mount]').count(), 1, 'one island: the replaced app was torn down')
})

test('a commit that keeps the table carries no records; one that changes it inlines them', async (page) => {
    /** @type {Array<{ islands: ?string, config: ?object }>} */
    const commits = []

    page.on('response', async (response) => {
        const request = response.request()

        if (request.method() !== 'POST' || ! /\/livewire[^/]*\/update/.test(response.url())) {
            return
        }

        const html = JSON.parse(await response.text()).components
            .map((component) => component.effects?.html ?? '')
            .find((rendered) => rendered.includes('data-villament-config')) ?? ''
        const script = html.match(/<script type="application\/json" data-villament-config>(.*?)<\/script>/s)

        commits.push({
            islands: request.headers()['x-villament-islands'] ?? null,
            config: script ? JSON.parse(script[1]) : null,
        })
    })

    await page.goto(`${baseUrl}/admin/tabbed-users`)
    await settle(page)
    await islandTexts(page)

    const mounted = () => page.evaluate(() => {
        const config = JSON.parse(document.querySelector('[data-villament] script[data-villament-config]').textContent)

        return { id: config.livewireId, pair: `${config.livewireId}:${config.schemaVersion}`, records: config.initialData?.records.length ?? null }
    })
    const all = await mounted()

    assert.ok(all.records > 0, 'the page load inlines the first page')

    // The pending tab draws another table: the island named in the request
    // is not the one this response mounts, so its records come with it.
    await page.locator('.fi-tabs').getByText('Pending', { exact: true }).click()
    await settle(page)
    await page.waitForFunction(() => [...document.querySelectorAll('[data-villament] thead th')].some((th) => th.innerText.includes('Email')))

    const swap = commits.findLast((commit) => commit.config !== null)

    assert.equal(swap.islands, all.pair, 'the request named the island mounted when it left')
    assert.equal(swap.config.initialData.records.length, 3, 'a changed schema still inlines its first page')

    const pending = await mounted()

    assert.notEqual(pending.pair, all.pair)
    assert.equal(pending.records, 3, 'the new island booted from the inlined config')

    // A commit that changes nothing about the table: the mounted island is
    // kept, and the config rendered for it is sent without records.
    commits.length = 0
    await page.evaluate((id) => window.Livewire.find(id).$refresh(), pending.id)
    await settle(page)

    const kept = commits.findLast((commit) => commit.config !== null)

    assert.equal(kept.islands, pending.pair)
    assert.equal(kept.config.schemaVersion, swap.config.schemaVersion)
    assert.equal(kept.config.initialData, null, 'no records for a config the morph discards')

    assert.deepEqual((await islandTexts(page)).map((text) => text.split('\t')[0].trim()), ['Pia', 'Quin', 'Rex'], 'the island kept its rows')
    assert.equal(await page.locator('[data-villament] [data-villament-mount]').count(), 1)
    assert.deepEqual(await mounted(), pending, 'and the config it booted from')
})

test('typing into a live(onBlur) field and pressing add adds a row on every press, the first included', async (page) => {
    const rows = (name) => repeater(page, name).locator(':scope > table > tbody > tr[x-sortable-item]')

    // The blur's request must still be in flight when the click lands, as
    // on a real server: Livewire marks every action button busy
    // (`wire:loading.attr="aria-disabled"`) until it answers.
    await page.route(/\/livewire[^/]*\/update/, async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 400))
        await route.continue()
    })

    // Where the button is BEFORE the field loses focus: a raw mouse press,
    // as a person makes it. (`locator.click()` would wait for the button to
    // stop being busy, which is exactly what a person does not do.)
    await addButton(page, 'client_blur').scrollIntoViewIfNeeded()
    const box = await addButton(page, 'client_blur').boundingBox()

    await rows('client_blur').nth(0).locator('input').nth(1).click()
    await page.keyboard.type('Sarah')
    // A person holds the button down for a moment: long enough for the
    // blur's request to leave before the click lands.
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { delay: 150 })

    await eventually(() => rows('client_blur').count(), 2, 'the first press added the row')

    // And every press after it, while the same request is still in flight:
    // the button now takes no pointer at all (`fi-disabled` is
    // `pointer-events: none`), so even the press lands beside it. It moved
    // down by a row, so it is found again each time.
    for (const expected of [3, 4]) {
        const next = await addButton(page, 'client_blur').boundingBox()

        await page.mouse.click(next.x + next.width / 2, next.y + next.height / 2, { delay: 30 })
        assert.equal(await rows('client_blur').count(), expected, `press number ${expected - 1} added a row at once`)
    }

    await settle(page)
    await page.unroute(/\/livewire[^/]*\/update/)

    assert.equal(await rows('client_blur').count(), 4, 'the blur\'s answer kept the added rows')

    const saved = await save(page)

    assert.equal(saved.client_blur.length, 4)
    assert.equal(saved.client_blur[0].mother, 'Sarah')
})

test('the page is not a secure context, as on a plain-HTTP site, and adding a row still works', async (page, requests) => {
    assert.equal(await page.evaluate(() => globalThis.isSecureContext), false, 'the suite must run outside a secure context')
    assert.equal(await page.evaluate(() => typeof globalThis.crypto.randomUUID), 'undefined')

    const before = requests.count

    await addButton(page, 'client_flat').click()
    await page.waitForTimeout(300)
    assert.equal(await items(page, 'client_flat').count(), 3, 'the add ran in the browser')
    assert.equal(requests.count - before, 0)

    const saved = await save(page)

    assert.equal(saved.client_flat.length, 3)
})

test('a BulkActionGroup opens with its actions showing, once records are selected', async (page) => {
    const warnings = []

    page.on('console', (message) => /getSelectedRecordsCount/.test(message.text()) && warnings.push(message.text()))

    await page.goto(`${baseUrl}/admin/users/vue`)
    await settle(page)

    await page.locator('[data-villament] .fi-ta-record-checkbox').first().check()
    await page.getByRole('button', { name: 'Bulk actions' }).first().click()

    const remove = page.locator('[data-villament] .fi-dropdown-list-item').filter({ hasText: 'Delete selected' })

    await remove.waitFor({ state: 'visible' })
    assert.equal(await remove.getAttribute('x-show'), null, 'stock\'s x-show is not carried into the island')
    assert.deepEqual(warnings, [], 'Alpine evaluated nothing it does not have')
})

test('deferLoading(): the page comes without records, the island fetches them, and no empty state shows meanwhile', async (page) => {
    // (That the page load carries no records is `LazyLoadedTableTest`'s.)
    // The first page is held back, so the time before it arrives is seen.
    await page.route(/\/villament\/.*\/data/, async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 600))
        await route.continue()
    })

    await page.goto(`${baseUrl}/admin/users/lazy`)
    await page.waitForSelector('[data-villament] table')

    assert.equal(await page.locator('[data-villament] tbody tr.fi-ta-row:not(.fi-ta-row-not-reorderable)').count(), 0, 'no records before the fetch')
    assert.equal(await page.locator('[data-villament-empty-state-outlet]').isVisible(), false, 'not empty: loading')

    await page.waitForSelector('[data-villament] tbody tr.fi-ta-row:not(.fi-ta-row-not-reorderable)')
    await page.unroute(/\/villament\/.*\/data/)

    assert.ok(await page.locator('[data-villament] tbody tr.fi-ta-row:not(.fi-ta-row-not-reorderable)').count() > 0, 'the island fetched the first page')
})

test('resizable columns: off, nothing is loaded; on, a dragged width holds, survives a reload and resets on a double click', async (page) => {
    const moduleRequests = []
    page.on('request', (request) => {
        if (request.url().includes('resizable-columns')) {
            moduleRequests.push(request.url())
        }
    })

    const box = (selector) => page.locator(`[data-villament] ${selector}`).first().evaluate((element) => {
        const rect = element.getBoundingClientRect()

        return { left: rect.left, right: rect.right, width: rect.width, y: rect.top + rect.height / 2 }
    })
    const header = 'th.fi-ta-header-cell-name'
    const cell = 'td.fi-ta-cell-name'

    // A page that did not opt in: no module, no attribute, no style.
    await page.goto(`${baseUrl}/admin/users/vue`)
    await settle(page)
    await page.waitForSelector(`[data-villament] ${header}`)
    await page.waitForTimeout(300)

    assert.deepEqual(moduleRequests, [], 'the module is never requested')
    assert.equal(await page.locator('[data-villament-resizable]').count(), 0)
    assert.equal(await page.locator('style[data-villament-resizable-styles]').count(), 0)

    const natural = await box(header)

    // The same table, opted in: untouched until somebody drags.
    await page.goto(`${baseUrl}/admin/users/resizable`)
    await settle(page)
    await page.waitForSelector('[data-villament-resizable]')

    assert.equal(moduleRequests.length, 1, 'the module is requested once')
    assert.equal(Math.round((await box(header)).width), Math.round(natural.width), 'the default width is the same as without the feature')

    const drag = async (by) => {
        const start = await box(header)

        await page.mouse.move(start.right - 2, start.y)
        await page.mouse.down()
        await page.mouse.move(start.right - 2 + by / 2, start.y, { steps: 4 })
        await page.mouse.move(start.right - 2 + by, start.y, { steps: 4 })
        await page.mouse.up()
        await page.waitForTimeout(150)

        return start
    }

    const before = await drag(90)
    const wider = await box(header)

    assert.ok(Math.abs(wider.width - (before.width + 90)) <= 2, `wider by the drag: ${before.width} -> ${wider.width}`)
    assert.ok(Math.abs((await box(cell)).width - wider.width) <= 1, 'the body cells follow the header')
    assert.equal(new URL(page.url()).searchParams.get('sort'), null, 'the drag did not sort')

    // Narrower than its content: the column gives way and clips.
    await drag(-(wider.width - 60))
    const narrow = await box(header)

    assert.ok(Math.abs(narrow.width - 60) <= 2, `held at 60px: ${narrow.width}`)
    assert.ok(Math.abs((await box(cell)).width - 60) <= 2, 'the body cells are held too')

    // Stored: the next load starts from it.
    await page.waitForTimeout(400)
    await page.reload()
    await settle(page)
    await page.waitForSelector('[data-villament-resizable]')

    assert.ok(Math.abs((await box(header)).width - 60) <= 2, 'the width survived the reload')

    // A double click on the border hands the column back.
    const stored = await box(header)

    await page.mouse.dblclick(stored.right - 2, stored.y)
    await page.waitForTimeout(200)

    assert.ok(Math.abs((await box(header)).width - natural.width) <= 2, 'back to the natural width')
    assert.equal(new URL(page.url()).searchParams.get('sort'), null, 'the double click did not sort')

    await page.waitForTimeout(400)
    await page.reload()
    await settle(page)
    await page.waitForSelector('[data-villament-resizable]')

    assert.ok(Math.abs((await box(header)).width - natural.width) <= 2, 'and stays there after a reload')
})

const browser = await chromium.launch({ args: [`--host-resolver-rules=MAP ${host} 127.0.0.1`] })
let failures = 0
let serverRestarts = 0

try {
    await waitForServer()

    /**
     * One run of a scenario on a page of its own.
     *
     * @returns {Promise<?string>} What failed, or null.
     */
    async function attempt(run) {
        const page = await browser.newPage()
        const requests = { count: 0, saves: 0, log: [] }
        const errors = []

        page.on('pageerror', (error) => errors.push(error.message))
        trackLivewire(page)

        try {
            await page.goto(`${baseUrl}/__browser/login`)
            await settle(page)
        } catch (error) {
            await page.close()

            return error.message.split('\n').slice(0, 4).join('\n    ')
        }

        // What the assertions mean by "reached the server": any request to
        // the page's component except the two kinds that are not structural — a field's own
        // `callSchemaComponentMethod()` (a FileUpload loading its files once
        // its `x-load` module arrives, whenever that is; it carries the
        // repeater's deferred state along, as it is meant to) and the save.
        // A `mountAction`, a `$set`, a bare commit all count. (Checked: with
        // `villamentWrite()` made live, the no-request scenarios fail.)
        // The exclusion is by method name, so a `callSchemaComponentMethod()`
        // the repeater itself drove would be skipped too. That is safe today
        // because no structural operation uses it: stock's add, delete,
        // clone, move and reorder all go through `mountAction`. If one ever
        // does, filter that method by the component key it names instead.
        page.on('request', (request) => {
            if (request.method() !== 'POST' || ! /\/livewire[^/]*\/update/.test(request.url())) {
                return
            }

            // Only the fixture page's component, the one holding the
            // repeaters: Filament's own notifications component pulls on
            // its own schedule (and on every `wire:navigate`).
            const components = (JSON.parse(request.postData() ?? '{}').components ?? [])
                .filter((component) => JSON.parse(component.snapshot ?? '{}').memo?.name?.includes('Tests\\Fixtures\\Pages'))
            const calls = components.flatMap((component) => component.calls ?? [])

            if (components.length === 0) {
                return
            }

            if (calls.some((call) => call.method === 'save')) {
                requests.saves++
            }

            if ((calls.length === 0) || calls.some((call) => ! ['callSchemaComponentMethod', 'save'].includes(call.method))) {
                requests.count++
                requests.log.push(calls.length ? calls.map((call) => `${call.method}(${JSON.stringify(call.params).slice(0, 80)})`).join(', ') : `commit ${JSON.stringify(components.map((component) => Object.keys(component.updates ?? {}))).slice(0, 120)}`)
            }
        })

        try {
            await run(page, requests)
            // The missing-module scenario aborts that module on purpose.
            const unexpected = errors.filter((message) => ! message.startsWith('Failed to fetch dynamically imported module'))

            assert.deepEqual(unexpected, [], `no page errors: ${unexpected.join(' | ')}`)

            return null
        } catch (error) {
            return `${error.message.split('\n').slice(0, 4).join('\n    ')}${requests.log.length ? `\n    counted requests: ${requests.log.join(' | ')}` : ''}`
        } finally {
            await page.close()
        }
    }

    for (const { name, run } of scenarios) {
        let failure = await attempt(run)

        if (failure !== null) {
            // A server that just died reports its exit a moment later.
            await new Promise((resolve) => setTimeout(resolve, 300))
        }

        // Only a dead server earns a second run, never a failed assertion:
        // the scenario was cut short, it did not fail. It is said out loud,
        // with what the server last printed, so the crash can be chased.
        if (failure !== null && server.exit !== null) {
            console.log(`  ! the fixture server exited (${server.exit}) during "${name}"; restarted, running the scenario again\n    ${failure}${server.output.length ? `\n    server output:\n      ${server.output.join('\n      ')}` : ''}`)
            serverRestarts++
            server = startServer()
            await waitForServer()
            failure = await attempt(run)
        }

        if (failure === null) {
            console.log(`  ✓ ${name}`)
        } else {
            failures++
            console.log(`  ✗ ${name}\n    ${failure}`)
        }
    }
} finally {
    await browser.close()
    server.process.kill()
}

console.log(`\n${scenarios.length - failures} passed, ${failures} failed${serverRestarts ? `, ${serverRestarts} fixture server restart(s)` : ''}`)
process.exit(failures ? 1 : 0)

async function waitForServer() {
    for (let attempt = 0; attempt < 50; attempt++) {
        try {
            await fetch(`http://127.0.0.1:${port}/__browser/login`, { redirect: 'manual' })

            return
        } catch {
            await new Promise((resolve) => setTimeout(resolve, 100))
        }
    }

    throw new Error('The fixture server did not start.')
}
