## The encoding, bit by bit

Base64 reads the input as a stream of bytes, takes them three at a time (24 bits), and splits each 24-bit group into four 6-bit numbers. Each 6-bit number is looked up in a fixed 64-character alphabet: `A`–`Z` are 0–25, `a`–`z` are 26–51, `0`–`9` are 52–61, `+` is 62 and `/` is 63. Every group of three bytes therefore becomes exactly four characters, which is where the 4/3 size ratio comes from.

When the input length is not a multiple of three, the final group is padded with zero bits and marked with `=`. One leftover byte (8 bits) gives two six-bit values plus two pad characters (`==`); two leftover bytes (16 bits) give three values plus one pad character (`=`). [RFC 4648 §10](https://www.rfc-editor.org/rfc/rfc4648#section-10) publishes test vectors that any correct encoder must reproduce:

| Input (ASCII) | Bytes | Base64 | Padding |
|---|---|---|---|
| `f` | 66 | `Zg==` | one byte → `==` |
| `fo` | 66 6F | `Zm8=` | two bytes → `=` |
| `foo` | 66 6F 6F | `Zm9v` | exact multiple of three |
| `foob` | 66 6F 6F 62 | `Zm9vYg==` | one byte |
| `fooba` | 66 6F 6F 62 61 | `Zm9vYmE=` | two bytes |
| `foobar` | 66 6F 6F 62 61 72 | `Zm9vYmFy` | exact multiple of three |
| `Man` | 4D 61 6E | `TWFu` | exact |
| `Ma` | 4D 61 | `TWE=` | two bytes |
| `M` | 4D | `TQ==` | one byte |

## UTF-8 first, then bytes

A JavaScript string is a sequence of UTF-16 code units, while Base64 operates on bytes. The browser's built-in `btoa()` only accepts code points up to U+00FF (Latin-1); hand it `é` and it throws `InvalidCharacterError`. This page converts the text to UTF-8 bytes before encoding, so any Unicode input works and the output matches what a UTF-8 encoder on any other platform would produce.

| Text | UTF-8 bytes | Base64 |
|---|---|---|
| `é` | `C3 A9` | `w6k=` |
| `中` | `E4 B8 AD` | `5Lit` |
| `😀` | `F0 9F 98 80` | `8J+YgA==` |
| `John Doe` | seven ASCII bytes | `Sm9obiBEb2U=` |

The same distinction matters on the way back. Decoding returns bytes; interpreting those bytes as text requires knowing the character set. UTF-8 is the safe default and the one this page uses, but data from older systems may be Latin-1 or Windows-1252, and decoding it as UTF-8 will produce replacement characters. If you are decoding base64 that is supposed to hold an image, a PDF or a compressed blob, do not treat the result as text at all — decode it to bytes and let the file type decide.

## Padding, line breaks and the three usual failures

Self-check the three ways decoding usually breaks:

- **Missing padding or embedded whitespace.** Standard decoders are strict about the length being a multiple of four and the `=` characters being present. Data copied out of a MIME email or a certificate tool often contains newlines every 76 characters ([RFC 2045](https://www.rfc-editor.org/rfc/rfc2045) wraps base64 this way) and sometimes spaces. Strip whitespace before decoding, and pad back with `=` until the length divides by four. The URL-safe variant described above may legitimately omit padding; add it back when decoding with a strict library.
- **Wrong alphabet.** A payload encoded with the URL-safe alphabet and decoded with the standard one fails only if it actually contains `-` or `_`; if it does not, the two alphabets coincide and it decodes fine by accident. That is why the advice is to try standard first and switch on failure rather than guessing.
- **Double encoding.** Encoding the already-encoded string produces output that decodes to the previous encoding, not to the original text. This happens routinely with config values and environment variables that pass through a templating layer. If the decoded result still looks like base64 (alphabet-only, length divisible by four), decode once more.

## Where you will meet base64 in the wild

The format shows up in more places than people expect, and each has its own wrapping convention: data URIs (`data:image/png;base64,…`) embed small images in CSS and HTML; HTTP Basic authentication sends `username:password` base64-encoded in the `Authorization` header (which is why it must be combined with TLS, never with a secret alone); JWTs use the URL-safe alphabet without padding for header and payload; S/MIME and MIME email encode attachments this way; some Kubernetes `Secret` values and API keys are base64-wrapped configuration. Knowing which convention applies — padding or no padding, standard or URL-safe, wrapped at 76 columns or a single line — is usually the difference between a clean decode and an hour of debugging.
