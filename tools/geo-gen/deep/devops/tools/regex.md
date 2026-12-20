## The flags, one by one

The pattern box is fed straight into JavaScript's `new RegExp(pattern, flags)`, so the dialect is ECMAScript regular expressions as implemented by the browser running the page. The dropdown offers four combinations; here is what each flag actually changes, including the ones it does not include.

| Flag | Meaning | Effect on matching |
|---|---|---|
| `g` | Global | Finds every match, not just the first. Without it the page stops at one match |
| `i` | Ignore case | Case-insensitive for ASCII and, with Unicode mode, most scripts |
| `m` | Multiline | `^` and `$` match at every line boundary instead of only the start and end of the whole input |
| `s` | dotAll | `.` matches newlines too. Without it, `.` stops at `\n` |
| `y` | Sticky (not in the dropdown) | Next match must start exactly at `lastIndex`; useful for tokenizers |
| `u` | Unicode (not in the dropdown) | Enables `\u{1F600}` escapes, `\p{Letter}` property classes, and correct handling of astral characters |

The absence of `u` is the flag most often missed. Without it, an emoji or a CJK character outside the Basic Multilingual Plane is two surrogate halves, `.` matches one half at a time, and `\p{...}` throws a syntax error. If your pattern contains Unicode property escapes or astral characters, that is a reason to run the same pattern with `u` in your code, even though the visual tester does not expose it.

## Capture groups and what the panel shows

Parentheses do two jobs: they group a sub-expression for quantifiers and alternation, and they capture the substring they matched so you can read it back. Groups are numbered by the position of their opening parenthesis, left to right, and index 0 in `match` is always the whole match. `exec()` in a loop with `g` returns `["full match", "group 1", "group 2", …]` plus `index` and `input` on the array.

Three details decide what you actually get:

- **Unmatched optional groups are `undefined`, not `""`.** `/(a)?(b)/.exec("b")` gives `["b", undefined, "b"]`. Length checks on capture 1 fail unless you guard for `undefined`.
- **Named groups help once patterns grow past two captures.** `(?<year>\d{4})-(?<month>\d{2})` is read back as `groups.year` in `exec` and `$<year>` in `replace`, instead of counting parentheses by eye.
- **Non-capturing groups `(?:...)` exist to avoid clutter.** Quantifying alternation — `(?:cat|dog)+` — does not need a capture, and numbering stays stable when you add or remove them later.

## A worked example: pulling fields out of a log line

Take a typical access log line:

```text
2024-03-08 09:14:22 GET /api/orders/4821 200 143ms
```

and the pattern `^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}) (\w+) (\S+) (\d{3}) (\d+)ms$`. With the `gm` flag over a multi-line log, each line is matched independently by the anchors and yields six captures: the date, the time, the method, the path, the status code and the duration in milliseconds. The page renders the six captures for the first match and highlights every match in the input, which is enough to confirm a pattern against real log lines before it goes into a parser.

Two changes turn this into production code: loosen `\d` to `[0-9]` if you want to avoid Unicode digits, and replace the strictly ordered fields with named groups so downstream code reads `m.groups.status` rather than `m[5]`. If the log format can change, match leniently and validate the captures in code rather than encoding every assumption into one expression.

## Testing patterns safely

A regex can be expensive on the wrong input even when it is correct on yours. Nested quantifiers such as `(a+)+$` or `(.*a){20}` with no match force the backtracking engine to try exponentially many splits, and a 30-character input can hang a browser tab. JavaScript's engine has no execution timeout or step budget, so the defence is structural: avoid nested quantifiers over overlapping character sets, prefer `[^x]*` to `.*?` when the delimiter is definite, and cap the length of user-controlled input before matching.

Practical order of work: start from the smallest example that should match and the smallest that should not, write the pattern, run it here, then test it against a real sample of at least a few hundred lines. Regular expressions are excellent for well-defined token-level formats (dates, codes, log fields) and a poor tool for structured formats with nesting — HTML, JSON and URL query strings all have parsers in the standard library, and the regexes written to replace them tend to be the ones that fail on edge cases.
