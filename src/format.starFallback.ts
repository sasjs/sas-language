/**
 * The formatter's lexer cannot reliably decide whether a bare star in a macro
 * argument is multiplication or starts comment-like macro text. In particular,
 * a closing parenthesis in that text can make its source slice swallow later
 * statements, including datalines. Do not attempt to print or case that buffer.
 *
 * This is deliberately a conservative lexical guard, not a SAS parser. It
 * considers nested parentheses, strings, block comments and percent-marked
 * delimiters; an unfinished argument remains open through EOF. Quoted stars
 * and block comments alone do not trigger it. Dynamic macro names are included.
 * Marked parentheses together with a semicolon inside a call are also unsafe:
 * the parser's token-based counter can mistake the marked delimiter for nesting
 * and end a raw slice before the actual close, reflowing the remaining arguments.
 * Preserve the entire buffer rather than trusting an uncertain suffix boundary.
 */
// Precompute the next end of trivia at every offset. Adjacent block comments
// cannot be matched by a backtracking regexp: their possible partitions grow
// exponentially when no opening parenthesis follows. The tables also prevent
// rescanning overlapping comments from many apparent calls inside uncertain text.
const triviaEnds = (text: string): Int32Array => {
  const ends = new Int32Array(text.length + 1)
  const closes = new Int32Array(text.length + 1)
  closes[text.length] = -1
  ends[text.length] = -1
  for (let i = text.length - 1; i >= 0; i--) {
    // A lazy comment may extend past an earlier */ if that is needed to reach
    // the opening parenthesis. Retain that conservative regexp behaviour.
    closes[i] = text[i] === '*' && text[i + 1] === '/' && ends[i + 2] !== -1 ? i : closes[i + 1]
    const close = i + 2 <= text.length ? closes[i + 2] : -1
    if (text[i] === '(') ends[i] = i
    else if (/\s/.test(text[i])) ends[i] = ends[i + 1]
    else if (text[i] === '/' && text[i + 1] === '*' && close !== -1) ends[i] = ends[close + 2]
    else ends[i] = -1
  }
  return ends
}

const nameStart = (char: string | undefined): boolean => char !== undefined && /[a-z_]/i.test(char)
const namePart = (char: string | undefined): boolean => char !== undefined && /[\w]/.test(char)

export const hasAmbiguousMacroArgument = (text: string): boolean => {
  let trivia: Int32Array | undefined
  const macroCall = (start: number): { end: number; name: string; dynamic: boolean } | null => {
    let pos = start + 1
    let dynamic = false
    if (text[pos] === '&') {
      dynamic = true
      while (text[pos] === '&') pos++
      if (!nameStart(text[pos])) return null
      while (namePart(text[pos])) pos++
      if (text[pos] === '.') pos++
    } else {
      if (!nameStart(text[pos])) return null
      while (namePart(text[pos])) pos++
    }
    const name = text.slice(start + 1, pos)
    while (text[pos] === '&') {
      let next = pos
      while (text[next] === '&') next++
      if (!nameStart(text[next])) break
      dynamic = true
      pos = next + 1
      while (namePart(text[pos])) pos++
      if (text[pos] === '.') pos++
    }
    trivia ??= triviaEnds(text)
    pos = trivia[pos]
    return pos !== -1 ? { end: pos, name, dynamic } : null
  }
  let depth = 0
  let quote = ''
  let blockComment = false
  let uncertainBlock = false
  let seenOutsideStar = false
  let macroComment = false
  let dynamicCall = false
  let markedParenthesis = false
  let semicolon = false
  let outerMask = false
  let precedingPercents = 0
  // Lookups in a long quoted argument must not rescan the remaining suffix for
  // every star. The guard only needs to know whether any later quote exists.
  let lastSingleQuote: number | undefined
  let lastDoubleQuote: number | undefined

  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    const next = text[i + 1]
    const marked = precedingPercents % 2 === 1
    precedingPercents = char === '%' ? precedingPercents + 1 : 0
    if (blockComment) {
      // This may be text inside a star comment rather than a block comment.
      // A possible invocation hidden by that ambiguity must not be formatted.
      if (uncertainBlock && char === '%' && macroCall(i)) return true
      if (char === '*' && next === '/') {
        blockComment = false
        i++
      }
      continue
    }
    if (macroComment) {
      if (char === ';') macroComment = false
      continue
    }
    if (quote) {
      // A quote may actually belong to an earlier star comment, which ends at
      // its semicolon even if the quote does not close. Any apparent macro call
      // hidden by it is uncertain, so preserve the complete source.
      // Inside an argument, macro masking can also make the quote unreliable.
      if ((seenOutsideStar || depth > 0) && char === '%' && macroCall(i)) return true
      if (depth && char === '*') {
        const last =
          quote === "'"
            ? (lastSingleQuote ??= text.lastIndexOf("'"))
            : (lastDoubleQuote ??= text.lastIndexOf('"'))
        if (last < i) return true
      }
      if (char === quote) {
        if (next === quote) i++
        else quote = ''
      }
      continue
    }
    if (char === '/' && next === '*') {
      blockComment = true
      uncertainBlock = seenOutsideStar
      i++
      continue
    }
    if (!depth && char === '%' && next === '*') {
      macroComment = true
      i++
      continue
    }
    if ((char === '"' || char === "'") && !marked) {
      quote = char
      continue
    }
    if (depth) {
      if (char === '*') return true
      if ((depth > 1 || !outerMask) && marked && (char === '(' || char === ')'))
        markedParenthesis = true
      if (char === ';') semicolon = true
      if (markedParenthesis && semicolon) return true
      if (char === '(' && !marked) depth++
      else if (char === ')' && !marked) depth--
      continue
    }
    if (char === '*' && !depth) seenOutsideStar = true
    if (char !== '%' || marked) continue
    // Include %foo&suffix. and %&name; do not mistake %if (...) control
    // expressions for invocations. Block comments may separate name and open.
    const match = macroCall(i)
    if (match && (match.dynamic || !/^(?:if|do|until|while|put)$/i.test(match.name))) {
      // Preserve the previous conservative classification of & in comments too.
      dynamicCall = text.slice(i, match.end + 1).includes('&')
      outerMask =
        !dynamicCall && /^(?:str|nrstr|quote|nrquote|bquote|nrbquote|superq)$/i.test(match.name)
      markedParenthesis = false
      semicolon = false
      i = match.end
      precedingPercents = 0
      depth = 1
    }
  }
  // The parser does not safely preserve an incomplete dynamic argument or its
  // trailing records. Returning the entire original buffer avoids a partial
  // reconstruction at an uncertain statement boundary.
  return depth > 0 && dynamicCall
}
