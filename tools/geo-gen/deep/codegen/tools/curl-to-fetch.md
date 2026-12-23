## What the converter reads, and what it ignores

The tokenizer walks the command character by character, honouring single and double quotes, backslash escapes inside double quotes, and shell line continuations: a trailing `\` is dropped rather than emitted as a token. `parseCurl` then looks for the URL and a small set of flags. The method comes from `-X` / `--request`; if that is absent, `-d` (or any `--data-*` variant) implies `POST` and everything else defaults to `GET`. That matches curl's own rule, and it matters because `fetch()` rejects a `GET` or `HEAD` request that carries a body.

Silent and transport flags such as `-s`, `-S`, `-L`, `-k` and `--compressed` are skipped. So are the separate arguments of value-taking flags that the converter does not model — `--max-time`, `-m`, `--connect-timeout`, `--retry`, `--cacert`, `--proxy`, `-o`, `-A`, `-e`, `-F` and others — so that `curl --max-time 10 https://api.example.com/slow` still resolves to the real URL instead of `fetch("10")`. Two inputs are rejected with an explicit error rather than producing broken code: a URL containing `{` (shell brace templates such as `{id}`) and a data payload starting with `@` (reading from a file). Note that `-I` / `--head` is not modelled, so it produces a `GET` ending in `await response.json()`, which will fail on a bodyless HEAD response.

## Flag-by-flag mapping

| curl input | Generated fetch | Caveat |
|---|---|---|
| `-X POST` | `method: "POST"` | casing is preserved as typed (`-X post` emits `"post"`) |
| `-d '{"a":1}'` | `body: JSON.stringify({"a":1})` | `POST` implied; `Content-Type: application/json` added only if absent |
| `-d 'a=1&b=2'` | `body: "a=1&b=2"` | no `Content-Type` emitted, where curl sends form-urlencoded |
| `-d a=1 -d b=2` | `body: "a=1&b=2"` | repeated `-d` options joined with `&`, as curl does |
| `-H 'X-A: v'` | `"X-A": "v"` | split on the first colon; exact header casing kept |
| `-b 'sid=abc'` | `"Cookie": "sid=abc"` | appended to an existing `Cookie` header with `; ` if present |
| `-u 'user:pass'` | `"Authorization": "Basic ..."` | skipped when any `Authorization` header already exists |
| `-A '...'` | nothing | forbidden header name in a browser; skipped with its argument |
| `-F 'file=@a.txt'` | nothing | multipart form data is not supported; URL is still found |
| `--max-time 10` | nothing | no timeout equivalent; argument consumed, not treated as URL |

## Headers a browser refuses to set

The Fetch specification marks a set of names as forbidden header names; a script cannot set them and the browser silently drops them before the request leaves. `User-Agent` is the practical case, which is why `-A` / `--user-agent` is skipped completely: there is no client-side equivalent, and the browser sends its own value. `Cookie` is on the same list. The converter still emits a `Cookie` header when you supply `-b` or `-H 'Cookie: ...'`, merging `-b` into an existing `Cookie` header with `; `, but in a page that line is documentation of what curl would have sent rather than a header that actually arrives.

Credentials are governed separately from headers. `credentials` defaults to `same-origin` in `fetch`, so a cross-origin call drops cookies and any session implied by `Authorization` unless you add `credentials: 'include'` and the server responds with `Access-Control-Allow-Credentials: true` plus a specific `Access-Control-Allow-Origin` (a wildcard is not allowed for credentialed requests). The generated code never sets `credentials`, so treat it as same-origin by default.

Basic auth is computed rather than copied. `-u user:pass` is encoded from the UTF-8 bytes of the credential and emitted as `Authorization: Basic <base64>`: for `-u 'user:päss'` the header value is `Basic dXNlcjpww6Rzcw==`. If the command already contains an `Authorization` header — a Bearer token, for example — `-u` is skipped so the explicit header is not overwritten. Bearer tokens, API keys in custom headers and all other `-H` values are copied verbatim, with their original casing; HTTP header names are case-insensitive, so casing does not change the request on the wire.

## JSON body inference and the content-type trap

curl sends `Content-Type: application/x-www-form-urlencoded` by default for `-d` payloads, while `fetch()` attaches no content type unless you set one. The converter bridges only the JSON case. If the trimmed payload begins with `{` or `[` and parses as JSON, the body becomes `JSON.stringify(parsed)` and `Content-Type: application/json` is added only when you did not supply a `Content-Type` header; a comment in the output marks that decision. Because the payload goes through a JSON parse and stringify round trip, key order and numeric formatting come from that round trip rather than from your original text — for example `1.00` becomes `1`.

Everything else is emitted as a quoted string with no content type. `-d 'a=1&b=2'` produces `body: "a=1&b=2"`, which the server will not parse as a form unless you add `Content-Type: application/x-www-form-urlencoded` yourself. `--data-urlencode 'q=hello world'` is treated the same way: the value is not percent-encoded, so the output body is `"q=hello world"`. A malformed JSON-looking payload such as `-d '{not json'` also falls back to a plain string with no content type. Only `@file` payloads raise an error, because `fetch()` cannot read a local file as a body; inline the content or use `Blob` / `FormData` in your own code.

## CORS, timeouts and status codes are still your job

Nothing in the generated call can bypass CORS. A `POST` with `Content-Type: application/json` is not a simple request, so the browser sends an `OPTIONS` preflight first and the server must answer with the right `Access-Control-Allow-Origin`, `Access-Control-Allow-Methods` and `Access-Control-Allow-Headers` values. `-L` / `--location` is silently skipped, but `fetch` follows redirects on its own subject to CORS; `-k`, `--cacert` and other TLS options have no client-side equivalent because the browser owns certificate validation.

There is no timeout: `fetch` has no timeout option, so a hung request hangs until the network gives up. Replace curl's `--max-time` with `AbortSignal.timeout(10000)` passed as a `signal` option, or an `AbortController` if you need to cancel manually. There is also no `try`/`catch`, so a network failure or abort surfaces as an unhandled rejection. The output always ends with:

```js
const data = await response.json();
console.log(data);
```

That call is unconditional. It throws on a `204 No Content`, an empty body, or an HTML error page where curl would simply print whatever came back. Check `response.ok` and branch on `response.status` before parsing, or use `response.text()` when the response is not guaranteed to be JSON. In Node 18 and later the same generated snippet behaves considerably closer to curl: there is no CORS enforcement and no forbidden-header filtering, so the emitted `Cookie` header and `Authorization` header actually go out on the wire.

## Where to go next

If your target language is Python rather than JavaScript, the [cURL to Python converter](/codegen/tools/curl-to-python/) covers the same flag-parsing idea with a different output. To inspect a JSON payload before pasting it into a `-d` argument, run it through the [JSON formatter](/tools/json-formatter/); to understand the `Basic` value produced from `-u`, see the [Base64 encoder](/devops/tools/base64/). For splitting a curl command or a query string into tokens with regular expressions, the [regex tester](/devops/tools/regex/) is useful, and the [codegen hub](/codegen/) lists the other converters.

Before shipping generated code, run through four checks: confirm the method (`-d` without `-X` means POST), add the content type for form-encoded bodies, add `credentials: 'include'` and CORS headers for cross-origin authenticated calls, and handle timeouts and non-JSON responses explicitly. A converter gets you the shape of the call; those four decisions are what make it hold up in production.
