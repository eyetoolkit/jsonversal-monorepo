## A real token, decoded

The token published on jwt.io as its sample is a convenient reference because it is well known and unsigned by any real secret:

```text
eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c
```

Split on the dots and base64url-decode the first two segments and you get a header `{"alg":"HS256","typ":"JWT"}` and a payload `{"sub":"1234567890","name":"John Doe","iat":1516239022}`. The `iat` claim is a NumericDate — seconds since the Unix epoch, not milliseconds — so 1516239022 is 2018-01-18 01:30:22 UTC. The third segment is the HMAC-SHA256 signature over the first two segments. This page shows all three parts side by side, marks the token as HMAC-verifiable, and only accepts a secret if you supply one; without the secret you can read everything but prove nothing.

## The algorithm table

The `alg` header tells a verifier which algorithm produced the signature, and the receiver must support it or reject the token. The [JWA specification (RFC 7518)](https://www.rfc-editor.org/rfc/rfc7518) defines the standard names:

| `alg` | Signature algorithm | Key type | Notes |
|---|---|---|---|
| `HS256` / `HS384` / `HS512` | HMAC with SHA-256/384/512 | Shared secret | Symmetric: every party that can verify can also forge |
| `RS256` / `RS384` / `RS512` | RSASSA-PKCS1-v1_5 + SHA-2 | RSA key pair | Asymmetric: sign with private key, verify with public key |
| `PS256` / `PS384` / `PS512` | RSASSA-PSS + SHA-2 | RSA key pair | Probabilistic padding, preferred in new designs |
| `ES256` / `ES384` / `ES512` | ECDSA with P-256 / P-384 / P-521 | EC key pair | JWS uses the fixed-width `r||s` signature, 64 bytes for ES256 — not the DER encoding most libraries produce |
| `EdDSA` | Ed25519 | Ed25519 key pair | Defined in [RFC 8037](https://www.rfc-editor.org/rfc/rfc8037), compact and fast |
| `none` | No signature at all | — | Valid only in the rare "unsecured JWS" case and must never be accepted by a receiver that expects signatures |

The signature is computed over the exact ASCII string `BASE64URL(header) + "." + BASE64URL(payload)` — the encoded bytes, not the decoded JSON ([RFC 7515 §5.1](https://www.rfc-editor.org/rfc/rfc7515)). Re-serialising the header with different whitespace invalidates a signature even though the JSON is semantically identical, which is why tokens must be passed around untouched.

## Classic vulnerabilities that come from trusting the header

JWT libraries have a poor track record precisely because the token tells the verifier how to verify it. Three attacks recur:

- **`alg: none` acceptance.** Some libraries treated `none` as "no verification needed" and accepted any token with that header. The receiver must pin the accepted algorithms instead of honouring whatever the header says.
- **Algorithm confusion (RS256 → HS256).** If a service verifies RS256 tokens with an RSA public key, an attacker changes `alg` to `HS256` and signs the token using that public key as the HMAC secret. A naive verifier picks the HMAC code path, finds the key it was given, and reports success. Never let the header choose between symmetric and asymmetric verification.
- **`kid` injection and key lookup.** The `kid` (key id) header is used to pick the right key from a key set. If it is used to build a file path or a query without validation, an attacker can point verification at a key they control. Treat `kid` as an untrusted index with an allowlist, and look keys up from a fixed JWKS.

Expired tokens, tokens with no `exp` at all, and weak shared secrets (short or guessable HMAC keys) are the remaining trio. An HS256 secret should be at least 32 random bytes; a human-memorable password is not enough.

## What to check before you trust a token

In order: format (three segments, valid base64url); header `alg` is in the set your service accepts; signature verifies against the key the issuer owns; `exp` is in the future and `nbf` (if present) is in the past, allowing a small clock skew — 30 to 60 seconds is common; `iss` matches the expected issuer; `aud` contains your service identifier; and `sub` identifies a principal you know. Only then read custom claims. A useful habit is to verify with a maintained library ([`jose`](https://github.com/panva/jose) in JavaScript, `golang-jwt/jwt` in Go, `PyJWT` in Python) rather than hand-rolling HMAC and base64url, and to rotate signing keys through a JWKS endpoint so that verification can be moved away from shared secrets entirely.
