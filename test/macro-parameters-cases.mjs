import assert from 'node:assert/strict'

export async function checkMacroParameters(formatText) {
  const cases = [
    '%macro m(x=one  two, y=three   four);\n%let z= 1;\n%mend m;\n',
    '%macro m(x=%str(one; two), y=three   four);\n%let z= 1;\n%mend m;\n',
    '%macro /* note */ m(x=one  two, y=DATA  two);\n%let z= 1;\n%mend m;\n',
    '%macro /*;*/ m(x=one  two);\n%put &x;\n%mend;\n',
    '%macro m(x=one;  two, y=three   four);\n%let z= 1;\n%mend m;\n'
  ]
  for (const input of cases) {
    const params = input.slice(input.indexOf('('), input.indexOf(');') + 1)
    for (const keywordCase of ['preserve', 'upper', 'lower']) {
      const output = await formatText(input, { keywordCase })
      assert.ok(output.includes(params), `${keywordCase}: ${JSON.stringify(output)}`)
      assert.equal(await formatText(output, { keywordCase }), output)
    }
  }
}
