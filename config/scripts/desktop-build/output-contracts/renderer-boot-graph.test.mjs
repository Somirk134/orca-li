import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildSync } from 'esbuild'
import { afterEach, expect, it } from 'vitest'
import { verifyRendererBootGraph } from './renderer-boot-graph.mjs'

const roots = []

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true })
  }
})

it('accepts inline English defaults and rejects the same catalog property in bundled JSON', () => {
  for (const value of [
    'Trust this folder before running its agent hooks and settings in this workspace.',
    'Trust "this folder", its agent\'s hooks, `commands`, ${placeholders}, \\paths, and settings.\n中文'
  ]) {
    const root = mkdtempSync(join(tmpdir(), 'orca-boot-catalog-'))
    roots.push(root)
    const i18n = join(root, 'src/renderer/src/i18n')
    const output = join(root, 'out/renderer')
    mkdirSync(join(i18n, 'locales'), { recursive: true })
    mkdirSync(join(output, 'assets'), { recursive: true })
    writeFileSync(join(i18n, 'locales/en.json'), JSON.stringify({ trust: { description: value } }))
    writeFileSync(join(i18n, 'en-runtime-required.json'), '{}')
    writeFileSync(
      join(output, 'index.html'),
      '<script type="module" src="./assets/index.js"></script>'
    )

    for (const minify of [false, true]) {
      for (const imported of [false, true]) {
        buildSync({
          stdin: {
            contents: imported
              ? 'import catalog from "./locales/en.json"; globalThis.catalog = catalog'
              : `globalThis.translate("trust.description", ${JSON.stringify(value)})`,
            resolveDir: i18n
          },
          bundle: true,
          format: 'esm',
          charset: 'ascii',
          minify,
          outfile: join(output, 'assets/index.js')
        })
        expect(verifyRendererBootGraph(root)).toBe(imported ? 1 : 0)
      }
    }
  }
})
