import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// Written independently for this formatter regression; no third-party source.
const input = readFileSync(new URL('./fixtures/macro-phrases.sas', import.meta.url), 'utf8')
const expectedFixture = readFileSync(
  new URL('./fixtures/macro-phrases.expected.sas', import.meta.url),
  'utf8'
)

export async function checkDocumentationFixture(
  formatText,
  source = input,
  expected = expectedFixture
) {
  const definitionOpener = source.indexOf('%macro describe_observation(')
  const invocationOpener = source.indexOf('%describe_observation(')
  assert.ok(definitionOpener >= 0, 'missing definition opener')
  assert.ok(invocationOpener > definitionOpener, 'missing or misplaced invocation opener')
  const definitionCloser = source.indexOf('\n);', definitionOpener)
  const invocationCloser = source.indexOf('\n);', invocationOpener)
  assert.ok(
    definitionCloser > definitionOpener && definitionCloser < invocationOpener,
    'missing definition closer'
  )
  assert.ok(invocationCloser > invocationOpener, 'missing invocation closer')
  const definition = source.slice(
    definitionOpener + '%macro describe_observation'.length,
    definitionCloser + '\n)'.length
  )
  const invocation = source.slice(
    invocationOpener + '%describe_observation'.length,
    invocationCloser + '\n)'.length
  )
  assert.ok(definition.slice(1, -1).trim(), 'empty definition arguments')
  assert.ok(invocation.slice(1, -1).trim(), 'empty invocation arguments')
  assert.match(
    definition,
    /label = a patient fox waits beside the quiet river under a pale morning sky/
  )
  assert.match(
    invocation,
    /label = several small lanterns illuminate the winding path through the garden/
  )
  const output = await formatText(source)
  assert.equal(output, expected, 'the entire fixture must match the expected formatting')
  assert.notEqual(output, source, 'the fixture must actually be formatted')
  assert.ok(output.includes(definition), 'macro definition parameters/defaults changed')
  assert.ok(output.includes(invocation), 'macro invocation arguments changed')
  assert.ok(output.includes('    %put NOTE: &label;'), 'format the macro body')
  assert.ok(output.includes('  length label $ 40;'), 'format the data step')
  assert.equal(await formatText(output), output, 'second format must be identical')
}
