import assert from 'node:assert/strict'

async function exact(formatText, input, expected, options = {}) {
  const output = await formatText(input, options)
  assert.equal(output, expected)
  assert.equal(await formatText(output, options), output, 'idempotency')
}

export async function macroHeader(formatText) {
  const params = Array.from({ length: 16 }, (_, i) => `p${i}=${i}`).join(',')
  const input = `%macro m(${params});\n%let x= 1;\n%mend m;\n`
  await exact(formatText, input, `%macro m(${params});\n  %let x=1;\n%mend m;\n`)
  await exact(
    formatText,
    `%macro /* note */ m(${params});\n%mend;\n`,
    `%macro /* note */ m(${params});\n%mend;\n`
  )
}

export async function macroConditions(formatText) {
  await exact(formatText, '%if ( a  =  b ) %then %put;\n', '%if ( a=b ) %then %put;\n')
  await exact(
    formatText,
    '%macro m();\n%do %until (a  b);\n%put ( a  b );\n%end;\n%mend m;\n',
    '%macro m();\n  %do %until (a b);\n    %put ( a b );\n  %end;\n%mend m;\n'
  )
  await exact(
    formatText,
    '%macro m();\n%do %while (a  b);\n%end;\n%mend m;\n',
    '%macro m();\n  %do %while (a b);\n  %end;\n%mend m;\n'
  )
}

export async function datasetOptions(formatText) {
  await exact(
    formatText,
    'data _null_;\n set &dset.(keep=x  y);\n run;\n',
    'DATA _NULL_;\n  SET &dset.(KEEP=x y);\nRUN;\n',
    { keywordCase: 'upper' }
  )
  await exact(
    formatText,
    'data _null_;\n SET &DSET.(KEEP=x  y);\n RUN;\n',
    'data _null_;\n  set &DSET.(keep=x y);\nrun;\n',
    { keywordCase: 'lower' }
  )
  await exact(
    formatText,
    'proc print data=&mydata(obs=10  20);\n run;\n',
    'PROC PRINT DATA=&mydata(obs=10 20);\nRUN;\n',
    { keywordCase: 'upper' }
  )
}

export async function dynamicNested(formatText) {
  for (const input of ['%let z=%foo&suffix.(a=one  two);\n', '%let z=%&name(a=one  two);\n']) {
    await exact(formatText, input, input)
  }
}

export async function starMaskBypassDatalines(formatText) {
  const prefixes = [
    "%foo(x=%bquote('),y=1*2)",
    "%foo(x=%nrbquote('),y=1*2)",
    '%foo(x=%bquote("),y=1*2)',
    "%* comment '; ignored; %foo(x=1*2)",
    "%&name(x=%bquote('),y=1*2)",
    "%foo&suffix.(x=%bquote('),y=1*2)"
  ]
  for (const prefix of prefixes) {
    const input = `${prefix}; data x; input a $; datalines;\nHello  World\n;\nrun;\n`
    for (const keywordCase of ['preserve', 'upper', 'lower']) {
      const output = await formatText(input, { keywordCase })
      assert.ok(output.includes('\nHello  World\n;\n'), JSON.stringify({ input, output }))
      if (keywordCase === 'preserve')
        assert.ok(output.includes(prefix), JSON.stringify({ input, output }))
      assert.equal(await formatText(output, { keywordCase }), output, 'second pass')
    }
  }
}

export async function starDatalinesBoundary(formatText) {
  const input = '%foo(x=1*2); data x; input a $; datalines;\nHello  World\n;\nrun;\n'
  for (const keywordCase of ['preserve', 'upper', 'lower']) {
    await exact(formatText, input, input, { keywordCase })
  }
}

export async function starStandaloneBoundary(formatText) {
  const input = '%foo(x=1*2)\n%let b= 2;\n'
  await exact(formatText, input, input)
}

export async function starTrailingCommentBoundary(formatText) {
  const input = '%foo(x=1*2); /* keep */\n%let b= 2;\n'
  await exact(formatText, input, input)
}

export async function starFollowingMacroText(formatText) {
  const input = '%foo(x=1*2); %put hello);\n'
  await exact(formatText, input, input)
}

export async function priorStarCommentQuote(formatText) {
  for (const prefix of ["* unbalanced ';", '* comment /* ;', 'x=2*3;', '* closed;']) {
    for (const call of ['%foo', '%foo&suffix.', '%&name', '%if&suffix.']) {
      const input = `${prefix}\n${call}(a=one * comment ) ;  more   text);\n`
      for (const keywordCase of ['preserve', 'upper', 'lower']) {
        await exact(formatText, input, input, { keywordCase })
      }
    }
  }
}

export async function dynamicIncomplete(formatText) {
  for (const input of [
    "* unmatched ' ;\n%foo&suffix.(a=one, b=two  three;",
    '%foo&&suffix.(a=one, b=two  three;',
    '%foo&suffix.(a=one, b=two  three;',
    '%&name(a=one, b=two  three;',
    '%let z=%foo&suffix.(a=one, b=two  three;\n\n'
  ]) {
    await exact(formatText, input, input)
  }
}

export async function ambiguousStar(formatText) {
  for (const prefix of ['', 'x=']) {
    const input = `${prefix}%foo(a=one * comment ) ;  more   text);\n%let x= 1;\n`
    await exact(formatText, input, input)
  }
}

export async function starMixedDelimitersAndRecords(formatText) {
  const inputs = [
    '%let z=%foo(a=(1 +\r\n  2)*3, b=%str(%))); data x; datalines4;\r\n  leading  spaces\r\n;\r\n;;;;\r\nrun;\r\n\r\n',
    '%foo(a=one\n * comment ) ; more text);\ndata x; datalines;\nDATA  x;\n;\nrun;',
    '%foo&suffix.(x=1*2);\ndata x; datalines;\na  b\n;\nrun;\n'
  ]
  for (const input of inputs) {
    for (const keywordCase of ['preserve', 'upper', 'lower']) {
      await exact(formatText, input, input, { keywordCase })
    }
  }
}

export async function quotedMacroLiteralStillFormats(formatText) {
  for (const literal of ['"%foo(x)"', "'%foo(x)'", '"%foo(x*y)"', '"a ""%foo(x)"" z"']) {
    const input = `data x;\n  value=${literal};\nrun;\n%let x= 1;\n`
    const expected = `data x;\n  value=${literal};\nrun;\n%let x=1;\n`
    await exact(formatText, input, expected)
  }
  for (const prefix of ['x=2*3;', '* closed;']) {
    const input = `${prefix}\ndata x; value="%foo(x)"; run;\n%let x= 1;\n`
    await exact(formatText, input, input)
  }
  // An apparent quote inside macro arguments may itself be masked or unfinished.
  const input = '%foo(a="%bar(x)");\n%let x= 1;\n'
  await exact(formatText, input, input)
}

export async function commentSeparatedMacroCalls(formatText) {
  for (const call of ['%foo', '%foo&suffix.', '%&name']) {
    const input = `${call}/**/ /* note */ (x=1*2);\n%let x= 1;\n`
    await exact(formatText, input, input)
  }
  for (const control of ['%if', '%do', '%until', '%while', '%put']) {
    const input = `* unmatched ' ;\n${control}/**/ (x);\n%let x= 1;\n`
    await exact(formatText, input, input)
  }
}

export async function starOutsideArgumentsStillFormats(formatText) {
  await exact(formatText, '/* * comment */\n%let x= 1;\n', '/* * comment */\n%let x=1;\n')
  await exact(formatText, '%foo(x="*");\n%let x= 1;\n', '%foo(x="*");\n%let x=1;\n')
  await exact(formatText, '%foo(x=/* * */ 1);\n%let x= 1;\n', '%foo(x=/* * */ 1);\n%let x=1;\n')
}
