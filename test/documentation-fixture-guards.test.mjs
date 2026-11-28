import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { checkDocumentationFixture } from './documentation-fixture-cases.mjs'

const input = readFileSync(
  new URL('./fixtures/run_functs_documentation.sas', import.meta.url),
  'utf8'
)
const expected = readFileSync(
  new URL('./fixtures/run_functs_documentation.expected.sas', import.meta.url),
  'utf8'
)

for (const [name, mutate] of [
  [
    'definition opener',
    (text) => text.replace('%macro run_functs_documentation(', '%macro renamed(')
  ],
  ['invocation opener', (text) => text.replace('%run_functs_documentation(', '%renamed(')],
  ['definition closer', (text) => text.replace('\n   );', '\n   ) ;')],
  [
    'invocation closer',
    (text) => {
      const index = text.lastIndexOf('\n   );')
      return text.slice(0, index) + text.slice(index).replace('\n   );', '\n   ) ;')
    }
  ],
  [
    'empty definition arguments',
    (text) => text.replace(/(%macro run_functs_documentation\()\n[\s\S]*?\n   \);/, '$1\n   );')
  ],
  [
    'empty invocation arguments',
    (text) => text.replace(/(%run_functs_documentation\()\n[\s\S]*?\n   \);/, '$1\n   );')
  ]
]) {
  test(`fixture rejects ${name}`, async () => {
    const source = mutate(input)
    const result = mutate(expected)
    await assert.rejects(() => checkDocumentationFixture(async () => result, source, result), {
      message: new RegExp(name)
    })
  })
}
