## The nine fixed patterns

Every named rule on this page is a regular expression applied to the raw text you paste. There is no parser, no tokeniser and no attempt to work out what the surrounding code does — which is what makes the scan instant and predictable, and also what defines exactly where it stops working. Here is the full list, with the literal shape each rule expects:

| Label | Shape it matches | What the rule relies on |
|---|---|---|
| AWS Access Key ID | `AKIA` followed by 16 of `[0-9A-Z]` | Vendor prefix plus a fixed 20-character length |
| GitHub PAT | `ghp_` plus 36 alphanumerics, or `github_pat_` plus 82 of `[0-9A-Za-z_]` | Two token generations, both with a literal prefix |
| GitLab PAT | `glpat-` plus 20 of `[0-9A-Za-z_-]` | Prefix |
| Stripe API Key | `sk_live_` or `sk_test_` plus 24 alphanumerics | Prefix, and the live/test split |
| Slack Token | `xoxb-`, `xoxa-`, `xoxp-`, `xoxr-` or `xoxs-` plus 10 or more | Five token kinds share one shape |
| OpenAI API Key | `sk-` plus 20 or more alphanumerics | Loose prefix, no length ceiling |
| Google API Key | `AIza` plus 35 of `[0-9A-Za-z_-]` | Prefix plus fixed length |
| Private Key | PEM header and footer with a body of up to 4,000 characters | Block delimiters; RSA, EC, OPENSSH, DSA or generic |
| JWT | Three base64url segments, the first two starting `eyJ` | `{"` in base64url is always `eyJ` |

The bet behind the table is that vendor-issued prefixes are stable. `AKIA` has marked AWS access key IDs for years, `ghp_` has marked GitHub personal access tokens since the token format was introduced, and a JWT's first bytes are the JSON header, whose opening brace and quote encode to `eyJ` in every base64url variant. A pattern that keys on those markers costs almost nothing to run and does not need to know anything about the file it is reading.

The trade-off shows up in the loose rules. `sk-` plus 20 alphanumerics will match anything that looks like an OpenAI key, including an identifier that happens to start that way, and the Slack rule accepts any 10 characters after the prefix, so a redacted sample like `xoxb-1234567890` in documentation is reported as a finding. The tight rules (`AIza` plus exactly 35, `AKIA` plus exactly 16) produce far fewer false positives but also miss any format change.

Two things are deliberately outside the fixed list, and it is worth knowing that before you rely on a clean result: there is no rule for connection strings such as `postgres://user:password@host`, no rule for Discord webhook URLs or Firebase URLs, and no rule for the generic `api_key = "..."` assignment. Those only surface if you turn on the optional high-entropy pass and the value happens to be long and random enough, which a database URL is not.

## Why the AWS secret key needs context instead of shape

AWS secret access keys are 40 characters drawn from the base64 alphabet and carry no prefix at all, so a shape-only rule would fire on every 40-character base64 string in the text — every certificate fragment, every content hash, every minified constant. The scanner therefore uses a two-step rule: find a run matching `[A-Za-z0-9+/]{40}=?` whose neighbours are not part of the same alphabet, then look at the 160 characters on either side and require a keyword match for `aws`, `secret access` or `access key` (case-insensitive).

Both steps can fail in ways that matter. A secret key pasted on its own — no variable name, no surrounding comment — is not reported, because nothing within 160 characters says AWS. Conversely, a 40-character hexadecimal string sitting near the word "aws" in a design document is reported, because hex digits are a subset of the base64 alphabet and the length is exactly right; a git commit SHA-1 is 40 hex characters, so commit hashes in a document that mentions AWS do trip the rule. And because the alphabet excludes `-` and `_`, a base64url-encoded value of the same length will not match at all.

That is the honest cost of detecting a prefix-less credential: precision and recall trade against each other, and the rule sits at the recall end because a missed live key is worse than a false positive you dismiss in two seconds. When you are hunting specifically for AWS secret keys, search for the variable names (`AWS_SECRET_ACCESS_KEY`, `aws_secret_access_key`) rather than trusting the pattern alone.

## Entropy, and the two thresholds

The optional pass ranks candidate strings by Shannon entropy per character, `H = −Σ p log2 p`, where `p` is the frequency of each character inside the candidate. It answers one narrow question: does this string look randomly generated? A string that draws uniformly from 16 hex symbols tops out at 4 bits per character; one drawn from 64 base64 symbols tops out at 6. Real samples fall short of the ceiling because a 32-character draw does not contain every symbol, which is why the thresholds sit where they do.

Measured on random strings of the sizes the pass looks at, the empirical entropy per character comes out at about 3.61 for 32 hex characters and 3.69 for 40, against thresholds of 3.5 for hex runs of 32 or more. That margin is thinner than it looks: in a simulation of 20,000 random 32-character hex strings, roughly one in five scored below 3.5 and would not be flagged. The base64 rule is safer, needing 4.0 bits per character for a 32-character-or-longer run, while random 32-character base64 strings average around 4.56 — practically all of them clear it. Pure-hex matches are excluded from the base64 pass so the same token is not reported twice under two labels.

The boundary check is what keeps the pass usable: a candidate is rejected if the character before or after it belongs to the same alphabet, so a random-looking stretch inside a longer identifier is left alone. The remaining noise is structural, not accidental. A git SHA-1 (40 hex characters, about 3.68 bits per character) passes the hex rule; an un-hyphenated UUID version 4 (32 hex characters, about 3.25) does not, which is convenient because a UUID is an identifier rather than a credential; a repeated word scores around 2.95 and is ignored. The deeper limit is that a content hash and a random API key are indistinguishable by entropy alone — both are designed to look random. Only context tells them apart, and a regex has no context.

## Reading a finding without leaking it

The summary line reports the number of lines scanned and the number of findings, and each row carries a line and column position plus the label of the rule that matched. Overlaps are resolved before display: findings are sorted by position, the longest match at any starting offset wins, and anything that starts inside an already-accepted match is dropped. That is why a JWT is listed once rather than as three separate base64 fragments, and why a PEM block is one row instead of one per line.

The mask checkbox changes the display only. Values of 12 characters or fewer are shown in full even when masking is on; longer ones are shown as their first four and last four characters with `****` between them. With masking off, a value longer than 40 characters is truncated to its first 18 and last 18 characters with an ellipsis in the middle. Clicking any row copies the complete, unmasked value to your clipboard regardless of the checkbox — that is deliberate, because a truncated or masked value cannot confirm whether a finding is real.

Which means the mask protects your screenshots, not your clipboard. If you are pasting a screenshot into a ticket, leave it on; if you clicked a row to verify a key, clear the clipboard afterwards, since the full credential now sits in whatever the clipboard history on your machine keeps. The Redact button is the other path: it replaces every finding with `[REDACTED:Label]`, splicing from the end of the string backwards so that earlier offsets stay valid as the text shrinks, and puts the result in a textarea with its own copy button. The redacted text is safe to attach to a ticket in the sense that the secret values are gone, but it still records how many secrets there were, what kind, and exactly where they sat — keep that in mind before posting it publicly.

## After a hit, rotate before you investigate

The order matters more than the individual steps, and the reason is that only revocation stops the exposure. A credential that is still valid is still valid while you read logs, so the sequence runs like this:

1. Revoke at the provider. In AWS IAM that means deactivate and then delete the access key; on GitHub, revoke the classic or fine-grained token; at Stripe, roll the key; on Slack, revoke the token and reinstall the app; at OpenAI or Google, delete the key and issue a replacement. Deactivating first is useful on AWS because it stops use while leaving the key visible for the audit step.
2. Check whether it was used. AWS CloudTrail event history will show calls made with that key ID; GitHub's audit and security logs show token use; most providers expose a usage or request log. You are looking for activity you cannot account for, not for proof of a breach.
3. Replace it with something narrower and shorter-lived. A key scoped to one bucket or one API and stored in a secret manager beats a broad key in a `.env` file, and temporary credentials remove the long-lived secret entirely.
4. Purge it from history only after the key is dead. Rewriting commits with `git filter-repo` or BFG and force-pushing does not un-expose a key that was already cloned, cached by a CI runner or mirrored by a fork — which is why the rewrite is cleanup, never remediation. Treat any credential that reached a public repository as known.
5. Fix the path that put it there. Move the value into an environment variable or secret store, add the file to `.gitignore`, mask it in CI logs, and enable a pre-commit hook or the provider's push protection so the next one is blocked before it is committed.

## Where a pattern scan stops

Encoded and split secrets are the largest blind spot. A key that has been base64-encoded, hex-encoded, URL-encoded or broken across two adjacent string literals in a config file no longer matches any shape, and the scanner only ever sees the text you gave it. If you suspect an encoded blob, decode it first with the [Base64 encoder and decoder](/devops/tools/base64/) and scan the output.

Format drift is the second. The OpenAI rule expects an `sk-` prefix followed by 20 or more alphanumerics, but keys issued under project and service accounts carry `sk-proj-` or `sk-svcacct-` prefixes with hyphens and underscores inside, so the alphanumeric run stops at the first hyphen and the key is not reported. The GitHub rule covers `ghp_` and `github_pat_` but not the `gho_`, `ghu_`, `ghs_` or `ghr_` prefixes; the AWS rule covers `AKIA` long-lived keys but not `ASIA` temporary ones. The PEM rule caps the body at 4,000 characters, which comfortably holds a 2,048-bit or 4,096-bit RSA key in PKCS#8 form (roughly 1.7 and 3.2 thousand characters) but not an 8,192-bit key at around 6,000 characters, and not a bundle of several keys in one file.

Then there are the matches that are not leaks. Vendor documentation is full of example credentials — AWS's own docs use an access key ID and a matching 40-character secret that are designed to look real, and both are reported here, as they should be. Test fixtures, tutorials and redacted samples behave the same way. At the other end, minified JavaScript and source maps produce long base64-looking runs that the entropy pass will flag in bulk, which is why the pass is off by default and best used on a filtered excerpt rather than a whole bundle.

Finally, a reference is not a value. `${{ secrets.API_KEY }}`, `os.environ["STRIPE_KEY"]` and a Kubernetes `secretKeyRef` all point at a secret without containing one, and none of them is a finding. If you need to know what a leaked JWT actually asserts, the [JWT decoder](/sec/tools/jwt-decoder/) reads its header and claims locally; if you need to reproduce a token for a test fixture, the [JWT generator](/sec/tools/jwt-generator/) signs one with a throwaway HS256 secret — never with a production key. And for credentials you are about to create as replacements, the [password generator](/sec/tools/password-generator/) and [random token generator](/sec/tools/random-token/) produce them in the same tab, while the [hash generator](/sec/tools/hash-generator/) fingerprints a file so you can compare it without sharing its contents.

## Why the scan runs in your browser

Pasting a live credential into a remote "checker" uploads that credential to a third party, where it lands in request bodies, access logs and whatever error tracking the operator uses. The act of checking becomes the leak, which is the one outcome a secret scanner must not produce. This page's scan is plain string matching in JavaScript: it needs no Web Crypto, no File API and no network call, and there is nothing in the page that sends your text anywhere. The same holds for the redaction step — the rewritten text never leaves the textarea until you copy it yourself.

That design choice also sets the boundary of what this page is for. It is a spot-check tool: you have one log excerpt, one `.env` file or one suspicious config dump and you want to know what is in it without handing it over. For whole repositories, the job belongs to a scanner that runs in your pipeline — gitleaks, trufflehog or detect-secrets as a pre-commit hook and a CI step, plus the hosting provider's own push protection — because those see every commit, including the ones written before you started looking.
