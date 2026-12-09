/**
 * The island's whole share of resizable columns
 * (`VillamentPlugin::resizableColumns()`): import the module where the config
 * asks for it, and nothing at all where it does not. The dragging and the
 * styles live in `resources/js/resizable-columns`, a file of its own that a
 * panel that never opted in never downloads.
 */

/**
 * @param {string} src
 * @returns {Promise<{ attach: Function }>}
 */
let importModule = (src) => import(/* @vite-ignore */ src)

/**
 * Replaces the importer - for tests, which have no URL to import from.
 *
 * @param {(src: string) => Promise<{ attach: Function }>} importer
 * @returns {void}
 */
export function setResizableColumnsImporter(importer) {
    importModule = importer
}

/**
 * @param {object} options
 * @param {?object} options.config The island's `resizableColumns` config, or
 *     null where the feature is off.
 * @param {Element} options.rootElement
 * @param {string[]} options.columns The table's column keys.
 * @param {(widths: Record<string, number>) => void} options.onChange
 * @returns {() => void} Tears it down; safe before the module has loaded.
 */
export function useResizableColumns({ config, rootElement, columns, onChange }) {
    if (! config?.src || ! rootElement) {
        return () => {}
    }

    let isDestroyed = false

    /** @type {?{ destroy: () => void }} */
    let handle = null

    importModule(config.src)
        .then((module) => {
            if (isDestroyed) {
                return
            }

            handle = module.attach(rootElement, {
                columns,
                widths: config.widths ?? {},
                minWidth: config.minWidth,
                maxWidth: config.maxWidth,
                onChange,
            })
        })
        .catch((error) => {
            // The table works without it.
            console.error('[villament] Could not load resizable columns.', error)
        })

    return () => {
        isDestroyed = true
        handle?.destroy()
        handle = null
    }
}
