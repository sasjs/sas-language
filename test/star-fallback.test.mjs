import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { hasAmbiguousMacroArgument } from '../dist/format.starFallback.js'

const check = (text, expected) =>
  assert.equal(hasAmbiguousMacroArgument(text), expected, JSON.stringify(text))

// A child process is essential: a test-runner timeout cannot interrupt a synchronous regex.
const hostileInputs = {
  normal: `'%foo' + '/**/'.repeat(1000) + 'x'`,
  quote: `"* '" + '%foo' + '/**/'.repeat(1000) + 'x'`,
  block: `'* /*' + '%foo' + '/**/'.repeat(1000) + 'x'`,
  overlapping: `'* /*' + ('%foo/*'.repeat(20000)) + '*/x'`,
  percents: `'%' .repeat(100000) + 'x'`,
  quotedStars: `'%foo(x="' + '*'.repeat(100000) + '")'`
}

for (const [name, expression] of Object.entries(hostileInputs)) {
  test(`macro-call guard finishes on hostile ${name} input`, () => {
    const script = `
      import { hasAmbiguousMacroArgument as check } from './dist/format.starFallback.js'
      if (check(${expression})) throw new Error('unexpected ambiguous call')
    `
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
      cwd: new URL('..', import.meta.url),
      encoding: 'utf8',
      timeout: 5000
    })
    assert.equal(result.error?.code, undefined, `guard did not finish: ${result.error}`)
    assert.equal(result.status, 0, result.stderr)
  })
}

test('macro-call guard preserves dynamic and comment-separated calls but not controls', () => {
  for (const name of ['foo', 'foo&suffix.', '&name', '&&name', 'if&suffix.']) {
    for (const trivia of ['', ' \n', '/**//**/', ' /* x */ \n/**/']) {
      check(`%${name}${trivia}(x=1*2)`, true)
      check(`%${name}${trivia}(x=1)`, false)
    }
  }
  for (const name of ['if', 'do', 'until', 'while', 'put']) {
    check(`%${name}/**/ (x=1*2)`, false)
    check(`* unmatched ' ; %${name}/**/ (x)`, true)
    check(`* /* %${name}/**/ (x)`, true)
  }
  check('%foo' + '/**/'.repeat(1000) + '(x=1*2)', true)
  check('%foo&suffix.' + '/**/'.repeat(1000) + '(unfinished', true)
  check('%foo&suffix.(unfinished', true)
  check('%foo(unfinished', false)
  check('%foo/* unterminated (x=1*2)', false)
  // The former lazy regexp could extend the first comment past an earlier close.
  check('%foo/* closed */ not trivia */(x=1*2)', true)
  check('%foo/* & */(unfinished', true)
  check('"%foo(x=1*2)"', false)
  check('%foo(x="**%foo/**/(x)")', true)
  check('%foo(x="**")', false)
  check('%%foo(x=1*2)', false)
  check('%%%foo(x=1*2)', true)
})
