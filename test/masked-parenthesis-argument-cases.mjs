import assert from 'node:assert/strict'

export async function checkMaskedParenthesisArgument(formatText) {
  const inputs = [
    '%foo(x=%str(%();),y=one  two);\n%put done;\n',
    '%foo(x=%); y  z);\n%put done;\n',
    '%str&suffix(x=%); y  z);\n%put done;\n',
    '%foo(x=%nrstr(; %(),y=one  two);\n%put   done;\n',
    '%foo(x=%str(%(),y=one;  two);\n%put done;\n',
    '%outer(x=%inner(a=%str(%();),b=one  two));\n%put done;\n',
    '%foo(x=%str(%();),y=one  two);\r\n%put done;\r\n'
  ]
  for (const input of inputs) {
    for (const keywordCase of ['preserve', 'upper', 'lower']) {
      const output = await formatText(input, { keywordCase })
      assert.equal(output, input, `${keywordCase}: ${JSON.stringify(input)}`)
      assert.equal(await formatText(output, { keywordCase }), output)
    }
  }
  const safe = '%foo(x=%str(%(),y=one  two);\n%let z= 1;\n'
  const expected = '%foo(x=%str(%(),y=one  two);\n%let z=1;\n'
  assert.equal(await formatText(safe), expected)
  assert.equal(await formatText(expected), expected)
}
