// Run explicitly with SASJS_LINT_BUILD pointing to a built @sasjs/lint checkout.
// This exercises the real lint reprint-then-rules pipeline with both formatter bundles.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const build = process.env.SASJS_LINT_BUILD
if (!build) throw new Error('Set SASJS_LINT_BUILD to the built @sasjs/lint directory')
const require = createRequire(import.meta.url)
const { formatText: lintFormat } = require(path.join(build, 'format/formatText.js'))
const { LintConfig } = require(path.join(build, 'types/LintConfig.js'))
const node = await import('../dist/format.bundle.js')
const browser = await import('../dist/format.browser.bundle.js')
const dataRoot = path.resolve('server/node')
globalThis.fetch = async (url) => {
  const relative = String(url).replace(/^.*?\/(?=pubsdata\/|data\/)/, '')
  return {
    ok: true,
    status: 200,
    json: async () => JSON.parse(readFileSync(path.join(dataRoot, relative), 'utf8'))
  }
}
const config = new LintConfig({
  maxLineLength: 30,
  hasDoxygenHeader: false,
  noUndeclaredMacros: false,
  noUnusedMacros: false
})
const prefixes = [
  "%foo(x=%bquote('),y=1*2)",
  "%foo(x=%nrbquote('),y=1*2)",
  '%foo(x=%bquote("),y=1*2)',
  "%* comment '; ignored; %foo(x=1*2)",
  "%&name(x=%bquote('),y=1*2)",
  "%foo&suffix.(x=%bquote('),y=1*2)"
]
for (const [name, reprint] of [
  ['node', node.formatText],
  ['browser', browser.formatText]
]) {
  for (const prefix of prefixes) {
    for (const record of [
      'Hello  World',
      'one  two three four five six seven eight nine ten eleven twelve'
    ]) {
      const input = `${prefix}; data x; input a $; datalines;\n${record}\n;\nrun;\n`
      const output = await lintFormat(input, config, { reprint })
      assert.ok(
        output.includes(`\n${record}\n;\n`),
        `${name}: ${JSON.stringify({ input, output })}`
      )
      assert.equal(await lintFormat(output, config, { reprint }), output, `${name}: second pass`)
    }
  }
  const guarded =
    '%foo(x=1*2,description=one two three four five six seven eight nine ten eleven);\n%let x= 1;\n'
  assert.equal(await reprint(guarded), guarded, `${name}: printer fallback`)
  const guardedOutput = await lintFormat(guarded, config, { reprint })
  assert.ok(
    guardedOutput.includes(
      '%foo(x=1*2,description=one two three four five six seven eight nine ten eleven)'
    ),
    `${name}: lint must not rewrap protected arguments`
  )
  assert.equal(
    await lintFormat(guardedOutput, config, { reprint }),
    guardedOutput,
    `${name}: guarded second pass`
  )
  const fixture = readFileSync('test/fixtures/macro-phrases.sas', 'utf8')
  const output = await lintFormat(fixture, config, { reprint })
  assert.notEqual(output, fixture, `${name}: original fixture must format`)
  assert.ok(
    output.includes(
      'label = several small lanterns illuminate the winding path through the garden,\n'
    ),
    `${name}: original fixture argument`
  )
  assert.equal(
    await lintFormat(output, config, { reprint }),
    output,
    `${name}: original fixture second pass`
  )
}
console.log('Node and browser reprint + lint pipeline: all cases pass')
