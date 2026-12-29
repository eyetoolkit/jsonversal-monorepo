## What the signer hashes, byte for byte

An HMAC JWT is three base64url segments joined by dots, but the signature only covers the first two. This page builds the signing input as `base64url(headerRaw) + "." + base64url(payloadRaw)`, where `headerRaw` and `payloadRaw` are the textarea strings after JavaScript `trim()` has removed leading and trailing whitespace. Nothing inside the JSON is re-serialised: spaces after colons, newlines, indentation and object key order all survive into the signed bytes. Only the outer ends are stripped, which is the one detail most summaries of JWT signing get wrong when they say "verbatim".

Encoding uses UTF-8 bytes. The page converts the text with `unescape(encodeURIComponent(s))` before `btoa`, strips trailing `=` characters, and maps `+` to `-` and `/` to `_` so the token survives URLs, cookies and HTTP headers unchanged. Your secret is encoded with `new TextEncoder().encode(secret)`, which is also UTF-8, and imported into Web Crypto as a raw HMAC key. The HMAC is computed over the ASCII bytes of the signing input, not over the decoded JSON and not over the raw secret text with base64 applied.

The compact header `{"alg":"HS256","typ":"JWT"}` is 27 UTF-8 bytes and encodes to 36 base64url characters, `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9`. The compact payload `{"sub":"1234567890","name":"John Doe","iat":1516239022}` is 55 bytes and encodes to 74 characters. Together the signing input is 111 ASCII bytes. Adding a single space after each colon changes the header segment from 27 to 30 bytes and its encoding to 40 characters — and the signature changes completely.

## Verified HMAC test vectors you can reproduce

Every value in the table below was computed offline with Node's `crypto.createHmac` and cross-checked in a DOM test that clicked the page's own Sign button. Click **Load test vector** and then **Sign JWT** to reproduce the first row on this page without typing anything. All three use the payload `{"sub":"1234567890","name":"John Doe","iat":1516239022}` (`iat` 1516239022 is 2018-01-18T01:30:22Z), with headers of the form `{"alg":"<alg>","typ":"JWT"}` and ASCII secret strings of exact RFC-recommended length.

| Algorithm | Header `alg` | Secret string (UTF-8 bytes) | Expected signature segment | Full token suffix (`.signature`) |
| --- | --- | --- | --- | --- |
| HS256 | `HS256` | `0123456789abcdef0123456789abcdef` (32 bytes) | `FO08B83KharVEIjci1WakjzVdRNtQsmpsC7B7L8IkIU` | `.FO08B83KharVEIjci1WakjzVdRNtQsmpsC7B7L8IkIU` |
| HS384 | `HS384` | `0123456789abcdef0123456789abcdef0123456789abcdef` (48 bytes) | `48u9ANZYF9dHYOq51UGYFtiPYDTgXUdbP1aB6_3IZ6NxNa-SoWRwAXKCMcsmSlJm` | `.48u9ANZYF9dHYOq51UGYFtiPYDTgXUdbP1aB6_3IZ6NxNa-SoWRwAXKCMcsmSlJm` |
| HS512 | `HS512` | `0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef` (64 bytes) | `OEBPc0-BTyTm_MM8HaFwqb-IKTGdt_00R16c5eJqkAUgNYMJGYqwToO15oq6zCN5m_RMWNhgJZ5RKrN6oAWyUw` | `.OEBPc0-BTyTm_MM8HaFwqb-IKTGdt_00R16c5eJqkAUgNYMJGYqwToO15oq6zCN5m_RMWNhgJZ5RKrN6oAWyUw` |

The widely copied tutorial vector from jwt.io also works unchanged. With compact header `{"alg":"HS256","typ":"JWT"}`, the payload above and secret `your-256-bit-secret` (19 UTF-8 bytes, despite its name), the full token is:

```
eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c
```

Because that secret is only 19 bytes, the signer will show the short-key note under the token while still returning the expected signature — it warns rather than blocks so published fixtures remain reproducible. To verify any row offline in Node, run:

```
node -e "const c=require('crypto');const b=s=>Buffer.from(s).toString('base64url');const d=b('{\"alg\":\"HS256\",\"typ\":\"JWT\"}')+'.'+b('{\"sub\":\"1234567890\",\"name\":\"John Doe\",\"iat\":1516239022}');console.log(d+'.'+c.createHmac('sha256',Buffer.from('0123456789abcdef0123456789abcdef','utf8')).update(d).digest('base64url'))"
```

## Why reformatting or Insert exp breaks a signature

Two JSON texts that parse to the exact same JavaScript object are not the same signing input. The page's own default header, `{"alg": "HS256", "typ": "JWT"}` (spaces after colons), encodes to `eyJhbGciOiAiSFMyNTYiLCAidHlwIjogIkpXVCJ9` — 40 characters instead of 36 — even though its parsed meaning is identical to the compact header. If you pretty-print a payload, hand a token to a colleague who minifies it, or re-save it through a JSON formatter, a verifier checking the raw compact segments will reject it. That is why a verifier always splits the token on dots and hashes the received substrings directly rather than decoding, reformatting and re-encoding them.

The **Insert now** and **Insert exp (now + 1h)** buttons modify the payload through `JSON.parse` and `JSON.stringify(p, null, 2)`. That collapses whatever compact text you had into two-space-indented lines and preserves the key order JavaScript parsed, inserting the new claim at the end if it was absent. `iat` is set to `Math.floor(Date.now() / 1000)` (integer seconds since 1970 UTC, a NumericDate) and `exp` to that value plus 3600. Neither button signs anything: the token in the output box still signs the previous payload text, and the page displays the stale-input notice until you click **Sign JWT** again.

Be aware of the pre-filled sample payload's lifetime. Its `iat` of 1788800000 is 2026-09-07T16:53:20Z and its `exp` of 1810000000 is 2027-05-11T01:46:40Z — a window of about 245.4 days. Convenient for offline demos that never expire during a project, but far longer than a production access token, which typically lives 5 to 60 minutes.

## Key length, offline brute force and trust boundaries

RFC 7518 section 3.2 states that a key of the same size as the hash output or larger MUST be used with HS256, HS384 and HS512. HMAC accepts shorter keys, which is why this tool signs with them and shows a warning instead of refusing. The risk is offline brute force: once an attacker intercepts or reads any token, they already have a known message and a valid HMAC digest. They can test billions of candidate passwords locally on GPUs without ever sending a request to your server or triggering a rate limit.

| Algorithm | HMAC primitive | Minimum key length (RFC 7518) | Raw signature size | Base64url signature length |
| --- | --- | --- | --- | --- |
| HS256 | HMAC-SHA-256 | 32 bytes (256 bits) | 32 bytes | 43 characters |
| HS384 | HMAC-SHA-384 | 48 bytes (384 bits) | 48 bytes | 64 characters |
| HS512 | HMAC-SHA-512 | 64 bytes (512 bits) | 64 bytes | 86 characters |

Generate keys with a CSPRNG rather than memorable phrases: for example `crypto.randomBytes(32).toString('base64url')` in Node produces a 43-character key with 256 bits of entropy. A long English passphrase has far less entropy than its character count suggests. Keep production keys in server secret stores and only sign test tokens with non-production secrets in a browser. If your browser session itself is shared or untrusted, do not paste real credentials into any web tool, however local its processing is.

Finally, HMAC is symmetric: every service that verifies a token can also mint one for any user or role. That makes HS* appropriate for one backend or a tightly controlled microservice family sharing a single trust domain. The moment a third party needs to verify tokens without being trusted to issue them, switch to an asymmetric algorithm such as RS256 or ES256, where verifiers hold only the public key.

## Algorithm confusion, kid, jku and x5u

Restricting the signer to HS256, HS384 and HS512 blocks `alg: none` and asymmetric algorithms from being signed here, but the verification side is where most JWT attacks happen. An attacker's favourite target is a verifier that reads `header.alg` from the token and dispatches to a generic verify function. If the server expects RS256 but accepts HS256, an attacker can sign a forged token with HS256 using the server's **public** RSA key — which is public by definition — as the HMAC secret. Defence in depth means pinning the accepted algorithm in server configuration, never reading it from untrusted token headers.

Three header parameters exist to locate verification keys, and all three are dangerous when trusted blindly:

- **`kid` (key ID)**: if a server maps `kid` directly into a file path or SQL query to fetch a key, values such as `../../dev/null` or injected SQL can steer verification toward a file or row the attacker controls, or an empty key. Allowlist known key IDs or look them up in a fixed map.
- **`jku` (JWK Set URL)**: tells a verifier where to download keys. Fetching an attacker-supplied URL exposes the verifier to SSRF against internal metadata services or internal APIs, and lets the attacker serve their own public key. Only allow pre-configured issuer URLs.
- **`x5u` (X.509 URL)**: same SSRF problem for certificate URLs, with the added burden of validating that the fetched certificate chain actually chains to a trusted CA rather than a self-signed certificate supplied by the attacker.

This tool signs those header fields literally if you type them, because crafting security test fixtures is a legitimate reason to build unusual headers. To inspect what a token's header and claims contain, paste the result into the [JWT decoder](/sec/tools/jwt-decoder/); remember it decodes structure without vouching for trust, just as this page signs structure without checking claim semantics.

## Errors, edge cases and how to diagnose them

The signer validates inputs before calling Web Crypto and reports failures in the red Error card, except an empty secret field which shows a toast and leaves previous output untouched. Use the table below to match a symptom to its cause.

| Symptom or message | Real cause | Fix |
| --- | --- | --- |
| Toast `Enter a secret to sign with.` | Secret input is an empty string (a single space is non-empty and signs) | Enter a non-empty secret key |
| `Only HS256, HS384, HS512 are supported in-browser.` | `header.alg` is missing, spelled differently (`hs256`), or set to `none`, `RS256`, `ES256` | Set `alg` to exactly one of `HS256`, `HS384`, `HS512` |
| `Header must be a JSON object...` | Header text is valid JSON but is `null`, `[]` or `123` | Supply a JSON object such as `{"alg":"HS256","typ":"JWT"}` |
| `Payload must be a JSON object...` | Payload parses to `null`, an array or a primitive (previously crashed at `Object.keys` after signing) | Wrap claims in a JSON object `{ ... }` |
| Browser JSON error such as `Unexpected token ...` | Unquoted property names, trailing commas, single quotes or comments in header/payload | Use strict JSON; double quotes only, no trailing commas |
| Toast `Payload must be a JSON object to insert ...` | Clicked Insert now/exp on valid JSON that is `null` or an array | Make payload an object before inserting timestamps |
| Token still signed, but API rejects it | Expired `exp`, future `nbf`, wrong `aud`/`iss`, or wrong secret on server | Decode claims locally and check server's expected issuer/audience |

Non-ASCII claims work correctly: text is encoded to UTF-8 before base64url, so characters outside ASCII round-trip as long as the verifier decodes UTF-8 rather than Latin-1. There is no claim-size limit enforced by this page beyond browser memory, but large tokens inflate cookie and header sizes past common 8 KB proxy limits. To cross-check an HMAC digest byte by byte or experiment with key encodings, use the [HMAC generator](/sec/tools/hmac/); for more local security utilities browse [Security tools](/sec/).
