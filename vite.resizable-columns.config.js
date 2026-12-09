import { defineConfig } from 'vite'
import { resolve } from 'path'

// Resizable columns: an ES module the island imports on demand, only where
// `VillamentPlugin::resizableColumns()` is on. Built next to the island
// bundle, without emptying `dist/`.
export default defineConfig({
    build: {
        outDir: 'dist/components',
        emptyOutDir: false,
        target: 'es2022',
        minify: true,
        lib: {
            entry: resolve(__dirname, 'resources/js/resizable-columns/index.js'),
            formats: ['es'],
            fileName: () => 'resizable-columns.js',
        },
    },
})
