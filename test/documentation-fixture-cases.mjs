import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// Exact copy of the reported Studio file, not a reduced example.
const input = readFileSync(
  new URL('./fixtures/run_functs_documentation.sas', import.meta.url),
  'utf8'
)
const expectedFixture = readFileSync(
  new URL('./fixtures/run_functs_documentation.expected.sas', import.meta.url),
  'utf8'
)

export async function checkDocumentationFixture(
  formatText,
  source = input,
  expected = expectedFixture
) {
  const definitionOpener = source.indexOf('%macro run_functs_documentation(')
  const invocationOpener = source.indexOf('%run_functs_documentation(')
  assert.ok(definitionOpener >= 0, 'missing definition opener')
  assert.ok(invocationOpener > definitionOpener, 'missing or misplaced invocation opener')
  const definitionCloser = source.indexOf('\n   );', definitionOpener)
  const invocationCloser = source.indexOf('\n   );', invocationOpener)
  assert.ok(
    definitionCloser > definitionOpener && definitionCloser < invocationOpener,
    'missing definition closer'
  )
  assert.ok(invocationCloser > invocationOpener, 'missing invocation closer')
  const definition = source.slice(
    definitionOpener + '%macro run_functs_documentation'.length,
    definitionCloser + '\n   )'.length
  )
  const invocation = source.slice(
    invocationOpener + '%run_functs_documentation'.length,
    invocationCloser + '\n   )'.length
  )
  assert.ok(definition.slice(1, -1).trim(), 'empty definition arguments')
  assert.ok(invocation.slice(1, -1).trim(), 'empty invocation arguments')
  const output = await formatText(source)
  assert.equal(output, expected, 'the entire reported file must match the expected formatting')
  assert.notEqual(output, source, 'the reported file must actually be formatted')
  assert.ok(output.includes(definition), 'macro definition parameters/defaults changed')
  assert.ok(output.includes(invocation), 'macro invocation arguments changed')
  assert.match(output, /doc_author  = Paul Alexander Canals y Trocha\n/)
  assert.ok(
    output.includes('%let token=%m_utl_unique_number(debug=&debug.);'),
    'format the macro body'
  )
  assert.equal(await formatText(output), output, 'second format must be identical')
}
