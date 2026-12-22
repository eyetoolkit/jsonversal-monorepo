## What the validator actually checks

The page walks the document and the schema together, applying each keyword it recognises at the value's schema node. That list is finite and worth reading before you trust a green tick:

| Keyword | Behaviour on this page | Detail |
|---|---|---|
| `type` | string or array of strings, `integer` via `Number.isInteger` | on mismatch the node is reported and no further keywords are checked there |
| `enum`, `const` | compared through `JSON.stringify` equality | key order counts, see below |
| `required` | `"key" in value` on an object | inherited object members count as present |
| `properties` | descends only into keys the schema declares | undeclared keys are not inspected |
| `additionalProperties` | `false` rejects undeclared keys, an object schema is applied to them | works with or without `properties` |
| `items` | a single schema applied to every element | the tuple form (array of schemas) is not handled |
| `minItems`, `maxItems`, `uniqueItems` | length, and duplicates via serialised strings | |
| `minLength`, `maxLength`, `pattern` | JavaScript string length and an unanchored `RegExp` | an invalid `pattern` is caught and ignored |
| `minimum`, `maximum`, `multipleOf` | numeric comparisons, 1e-10 tolerance on the quotient | inclusive bounds only |
| `allOf`, `anyOf`, `oneOf`, `not` | recursive sub-validations | `oneOf` counts how many branches matched |
| `if`, `then`, `else` | condition evaluated first, one branch applied | failures inside `if` are never reported |

Four behaviours in that table surprise people often enough to be worth spelling out. `enum`, `const` and `uniqueItems` compare serialised strings, so two objects with identical members in a different key order are treated as different values — an enum listing `{"a":1,"b":2}` rejects `{"b":2,"a":1}`, and an array holding both is not seen as containing a duplicate, whereas the specification defines equality independently of member order. `minLength` and `maxLength` use JavaScript's `.length`, which counts UTF-16 code units: `"😀".length` is 2, so a one-emoji string passes `minLength: 2` and fails `maxLength: 1`. `required` tests `"key" in value`, and `in` also finds inherited members, which is why a schema requiring a field named `constructor` or `toString` is satisfied by an object that does not have it. And `type` accepts any of the six names the JSON data model defines, but an unrecognised name such as `"strng"` falls through as valid rather than as a schema error.

## Where anyOf, oneOf and if hide their reasons

When `anyOf` fails, the page reports a single error at the node saying the value does not match any branch. The per-branch errors are computed to decide pass or fail and then discarded, so the report does not tell you which branch came closest. The way to find out is mechanical: temporarily replace the `anyOf` with each branch in turn and validate again — the specific `required` or `type` error that appears identifies the branch that nearly matched. `oneOf` is more forthcoming because it counts matches, so its message distinguishes zero matches from two or more; when it says the value matched two schemas, the branches overlap and you are looking for the shared member that makes both pass. `not` reports a single error when its sub-schema unexpectedly succeeds.

`if` follows the specification strictly: the condition itself never produces a report, only the `then` or `else` branch that was selected after it. That is correct behaviour and still a common source of confusion, because a document can fail the condition, skip `then`, and return valid with no hint that the condition was evaluated at all.

## The keywords that are ignored, and why that matters

Everything outside the table above is skipped, and in JSON Schema that is the dangerous direction. The specification treats keywords a validator does not recognise as annotations, so an unimplemented constraint does not error — it simply stops constraining:

| Ignored keyword | Where it turns up | What you lose here |
|---|---|---|
| `format` | `email`, `date-time`, `uri`, `uuid` | not checked at all; `"format": "email"` accepts `not-an-email` |
| `$ref`, `$defs`, `definitions` | every schema that shares sub-schemas | not resolved; a property whose schema is only a `$ref` is validated as unconstrained |
| `patternProperties`, `dependentRequired`, `dependentSchemas` | objects with dynamic or conditional keys | ignored |
| `exclusiveMinimum`, `exclusiveMaximum` | open numeric ranges | ignored; bounds behave as inclusive `minimum` and `maximum` |
| `contains`, `prefixItems`, `additionalItems`, `unevaluatedItems` | tuple-shaped or non-empty arrays | ignored |
| `unevaluatedProperties` | schemas built from composition | ignored |
| boolean schemas (`true`, `false`) | 2020-12 shorthand | not evaluated; `items: false` accepts anything |

The practical consequence is that this validator **fails open**: a document can show as valid here and still be rejected by Ajv, Python's `jsonschema`, or the API you are about to send it to. That is true of any browser validator that does not ship a complete implementation, including this one, and it is the main reason to treat the result as a fast first pass rather than a gate. The defence is a negative test: keep a document that your schema is supposed to reject — a missing required field, an extra key, a bad enum value — and confirm the validator actually reports it. If your schema relies on `format`, `$ref` or `patternProperties`, expand or check those elsewhere; [JSON to Zod](/tools/json-to-zod/) produces runtime checks that do enforce formats, and a full validator in your test suite covers the rest.

## Checking an LLM response against its schema

The most common use today is verifying structured output. Paste the schema you send as `response_format` or use for a tool definition on the left, paste the model's reply on the right, and validate. Two of the mistakes that strict-mode structured output punishes hardest are checked here directly: a property missing from `required`, and an extra property when `additionalProperties` is `false`. Because `format` is ignored, an email or date constraint in the schema is not verified on this page — validate those in code, and remember that in draft 2020-12 `format` is an annotation by default, so a compliant validator may not enforce it either unless configured to.

If the reply does not parse as JSON at all, the page reports the parser's own message rather than a validation result; that is the point to run it through [JSON repair](/tools/json-repair/) and retry, then check the repaired text, since a repair that guesses a missing bracket can also change the value. When the schema itself is the problem — generated from one happy-path sample, usually — the [JSON schema generator](/tools/json-schema-generator/) gives a starting point, the [JSON Schema Builder](/tools/json-schema-builder/) lets you tighten it field by field, and [JSON formatter](/tools/json-formatter/) is the quickest way to make a one-line schema readable before you edit it.

## Why the check runs in your browser

A schema is often an internal API contract, and the document is often a real payload or a model's unfiltered output; uploading either to a "validator" site hands production structure to a third party. This page parses both texts with `JSON.parse` and walks them in memory, with no network call in the code path and nothing stored between visits. The same local constraint applies to the companion conversions: [JSON to TypeScript](/tools/json-to-typescript/) and [JSON to Zod](/tools/json-to-zod/) read your sample in the tab as well, and [LLM token calculator](/tools/llm-token-calculator/) counts tokens without sending your prompt anywhere. The trade is explicit: you get a fast, private check of the core keywords, and you keep a spec-complete validator in CI for the keywords this page deliberately does not implement.
