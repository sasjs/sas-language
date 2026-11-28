import assert from 'node:assert/strict'

// The base formatter introduced a newline inside the first argument. That is
// not input to preserve: assert both single-line and pre-existing multiline
// source, including an actually unfinished call and nested arguments.
export const checkUnfinishedCallSource = async (formatText) => {
  const cases = [
    [
      '%macro f();\n%do;\n%other(a=foo %end; bar)\n%end;\n%mend f;\n',
      '%macro f();\n  %do;\n    %other(a=foo %end; bar)\n  %end;\n%mend f;\n'
    ],
    [
      '%macro f();\n%do;\n%other(a=foo %end;\n  bar) %end;\n%mend f;\n',
      '%macro f();\n  %do;\n    %other(a=foo %end;\n  bar)\n  %end;\n%mend f;\n'
    ],
    [
      '%macro f();\n%do;\n%outer(x=%other(a=foo %end;\n  bar), y=  z)\n%end;\n%mend f;\n',
      '%macro f();\n  %do;\n    %outer(x=%other(a=foo %end;\n  bar), y=  z)\n  %end;\n%mend f;\n'
    ],
    [
      '%macro f();\n%do;\n%other(a=foo %end;\n  bar\n',
      '%macro f();\n  %do;\n%other(a=foo %end;\n  bar\n'
    ],
    [
      '%macro f();\n%do;\n%outer(x=%other(a=foo %end;\n  bar\n',
      '%macro f();\n  %do;\n%outer(x=%other(a=foo %end;\n  bar\n'
    ],
    [
      '%foo(a=foo %end;\n  bar);\ndata x; input a $; datalines;\nhello  world\n;\nrun;\n',
      '%foo(a=foo %end;\n  bar);\n\ndata x;\n  input a $;\ndatalines;\nhello  world\n;\nrun;\n'
    ]
  ]
  for (const [input, expected] of cases) {
    const output = await formatText(input)
    assert.equal(output, expected, JSON.stringify(input))
    assert.equal(await formatText(output), output, 'second pass: ' + JSON.stringify(input))
  }
}
