import assert from 'node:assert/strict'

export async function checkMacroAmbiguity(formatText) {
  const cases = [
    '%macro /*;*/ m(x=one  two);\n%put &x;\n%mend;\n',
    '%&name(a=one  two);\n',
    '%foo&suffix.(a=one  two);\n',
    '%foo(a=one * comment ) ;  more   text);\n',
    '%foo(a=one\n * comment ) ;  more   text);\n'
  ]
  for (const fragment of cases) {
    const input = `%let before= 1;\n${fragment}%let after= 2;\n`
    const protectedText = (fragment.startsWith('%macro') ? '(x=one  two)' : fragment).trimEnd()
    for (const keywordCase of ['preserve', 'upper', 'lower']) {
      const output = await formatText(input, { keywordCase })
      if (fragment.startsWith('%foo(a=one')) {
        assert.equal(output, input, 'ambiguous star: entire buffer remains unchanged')
        assert.equal(await formatText(output, { keywordCase }), output)
        continue
      }
      assert.ok(output.includes(protectedText), `${keywordCase}: ${JSON.stringify(output)}`)
      assert.ok(
        output.startsWith(keywordCase === 'upper' ? '%LET before=1;\n' : '%let before=1;\n'),
        output
      )
      assert.equal(await formatText(output, { keywordCase }), output)
    }
  }
  const arg = '(a=one\r\n  two)'
  const input = `%let before= 1;\r\n%foo${arg};\r\n`
  const output = await formatText(input)
  assert.ok(output.includes(arg), JSON.stringify(output))
  assert.ok(output.endsWith('\n'), JSON.stringify(output))
  assert.equal(await formatText(output), output)
}
