// Bundle the ESA edge entry + shared release-feed code into one self-contained ESM file.
// ESA Pages' `entry` (esa.jsonc) points at the generated server/esa-entry.bundle.js.
import { build } from 'esbuild'

await build({
  entryPoints: ['server/esa-entry.mjs'],
  outfile: 'server/esa-entry.bundle.js',
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  minify: false,
  legalComments: 'none',
  logLevel: 'warning',
})
console.log('ESA edge bundle ready: server/esa-entry.bundle.js')
