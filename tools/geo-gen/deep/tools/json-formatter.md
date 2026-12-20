## What the JSON grammar actually permits

JSON is defined by [RFC 8259](https://www.rfc-editor.org/rfc/rfc8259) (and, with identical grammar, ECMA-404). There are exactly six kinds of value: object, array, string, number, `true`, `false` and `null`. Objects are `{` string `:` value `,` … `}`, arrays are `[` value `,` … `]`, and a string key must be double-quoted. That is the whole language — which is why a formatter can be exact rather than heuristic.

The rule most people get wrong is whitespace. RFC 8259 permits four whitespace characters, and only between tokens: space (U+0020), tab (U+0009), line feed (U+000A) and carriage return (U+000D). Whitespace inside a string is data and is never touched. A parameter named `allowComments` does not exist in the standard, and neither does a trailing comma.

| Construct | Valid JSON? | Why |
|---|---|---|
| `{"a": 1,}` | No | A comma must be followed by another member |
| `{'a': 1}` | No | Keys and strings require double quotes |
| `// comment` | No | No comment syntax in RFC 8259 |
| `{"a": NaN}` | No | Numbers follow the decimal grammar; `NaN` and `Infinity` are not values |
| `{"a": 007}` | No | Leading zeros are forbidden; `0.7` and `7` are fine |
| `{"a": "line\nbreak"}` | Yes, escaped | A raw control character U+0000–U+001F inside a string is invalid; `\n` is the escape |
| `42` (as the whole document) | Yes | RFC 8259 allows any value at the top level, not only objects and arrays |

## Indentation changes layout, not meaning — with three exceptions

Formatting never changes the parsed value, because the output is re-serialised from the parsed data structure rather than rewritten textually. Three things do change in the text, and each is worth knowing before you commit the result.

- Escapes are normalised. `"\u0041"` is the string `A`, and JSON.stringify writes the readable form `A`; control characters are re-escaped (`\u0007`, not a raw bell byte). The value is identical, the literal is not.
- Numbers are rewritten from their double-precision value. `1.0` becomes `1`, `1e3` becomes `1000`, and anything at or above 1×10²¹ prints in exponent form — `1e21`, not `1000000000000000000000`.
- Integer-like keys are reordered. JavaScript enumerates array-index keys first in ascending numeric order and only then other keys in insertion order, so `{"b":1,"2":2,"1":1}` formats as `{"1":1,"2":2,"b":1}`. Strings such as `"01"` or `"-1"` are not array indices and keep their position.

None of these changes what a parser will read back, but a diff between your source file and the formatted output can look larger than expected. Format first, then diff — not the other way around.

## Numbers are doubles, not decimals

JSON has a single number type, and in the browser that number becomes an IEEE-754 binary64 value. Integers are exact up to 2⁵³ − 1 = 9,007,199,254,740,991; past that, rounding starts silently. Paste `{"id": 9007199254740993}` and the formatted output says `{"id": 9007199254740992}`. That is not a bug in the formatter — it is what `JSON.parse` already produced before the formatter ever saw it.

This bites hardest with 64-bit identifiers: Snowflake-style database keys, some OAuth `sub` claims, Twitter/X numeric ids and 128-bit integers serialised as JSON numbers. The same input is exact in Go (`int64`), Python (`int`) and Java (`long`), so a service can be correct and the browser showing it wrong. The fix is at the producer: send ids above 2⁵³ as strings, or hand them to the browser in quoted form. The same precision limit is why money should be transmitted as integer cents or as decimal strings rather than as floats.

## Reading a parse error

The parser stops at the first byte it cannot accept and reports the position. In Chrome and Node (V8) the message also names the position in the text, and this page converts that offset into a line and column so you can jump straight to it.

| Input | Typical V8 message | Where it points |
|---|---|---|
| `{"a":1,}` | Expected double-quoted property name in JSON at position 7 | The closing brace, after the trailing comma |
| `{"a":1 "b":2}` | Expected `,` or `}` after property value in JSON at position 7 | The quote opening `"b"` |
| `{'a':1}` | Expected property name or `}` in JSON at position 1 | The single quote |
| `{"a":1} trailing` | Unexpected non-whitespace character after JSON at position 8 | The first character after the closing brace |

Exact wording differs between engines (Safari, Firefox and V8 all phrase these differently), so treat the text as a hint and the position as the fact. Two causes that produce misleading positions: a JSON document saved as UTF-8 with a byte-order mark (three bytes before the first `{`) and a hidden trailing newline when you paste from a terminal — both fail at position 0 or at the end rather than where the visible mistake is.

## Standards to check against

The specification links, if you need to settle an argument: [RFC 8259](https://www.rfc-editor.org/rfc/rfc8259) for the grammar and encodings, [RFC 6901](https://www.rfc-editor.org/rfc/rfc6901) for JSON Pointer paths, [RFC 6902](https://www.rfc-editor.org/rfc/rfc6902) for JSON Patch and [JSON Schema 2020-12](https://json-schema.org/specification) for validation contracts. Checking whether a document is well-formed JSON (this formatter) is a different question from checking whether it satisfies a schema — use the schema validator on this site for the latter.
