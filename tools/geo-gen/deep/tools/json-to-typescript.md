## A worked example

Given this sample:

```json
{
  "id": 42,
  "name": "Alice",
  "email": "alice@example.com",
  "created": "2024-01-15",
  "roles": ["admin", "editor"],
  "address": { "city": "Paris", "zip": null }
}
```

the generator produces two declarations, deepest first, so every name is defined before it is referenced:

```ts
interface Address {
  city: string;
  zip?: null;
}

interface RootObject {
  id: number;
  name: string;
  email: string;
  created: string;
  roles: string[];
  address: Address;
}
```

Read the output critically for a moment. `id` is a `number` because JSON numbers have no integer type, even though this value is clearly an identifier. `created` is a `string`, because the generator does not promote date-like strings. `zip?: null` is the honest translation of a null sample: the property may be absent, and if present it can only be `null`. Each of those is something a human should tighten by hand—`id: string` or a branded type, `created: string` with a runtime date check, `zip?: string`—but the mechanical structure is already right.

## Where inference from one sample stops

A single document proves nothing about optionality. Every key present in the sample is emitted as required, because the generator has no information that it could be missing. To mark a field optional you either send a second sample, add `null` to fields that may be null (which is what turns them optional here), or use the Make all optional option, which rewrites every property to `name?:` across the whole output—handy for loosely-typed API payloads, wrong for strict contracts.

Other things the generator cannot know:

- Discriminated unions. A `status` string plus a `data` object whose shape depends on status is generated as plain `string` and a merged object, not as a union of tagged types.
- Formats and domains. UUIDs, emails, dates and enums all collapse to `string`; no `enum` or literal union is produced.
- Numeric intent. Integers and floats are both `number`; ranges and constraints are invisible.
- Depth limits. Very deep nesting produces one interface per level, which is accurate but noisy; consider flattening the type by hand.

## Why the output should not be your runtime validator

Two facts about TypeScript explain the panel label above. First, interfaces are **erased**: after compilation there is no `Address` at runtime, so nothing rejects a response that arrives with `address: 42`. A JSON.parse result is `any`, and the annotation `const user: RootObject = JSON.parse(text)` is a promise the compiler cannot check.

Second, interfaces are **structural**: if the shape matches, TypeScript accepts the object, regardless of where it came from. That is what makes them pleasant to use and useless as validation. At a trust boundary—data from a network, a file, or localStorage—parse into `unknown`, then validate. Either write a type guard by hand (`function isUser(x: unknown): x is User`), or convert the same sample to a Zod schema on the same site and derive the type from it with `z.infer<typeof UserSchema>`. That way the runtime check and the compile-time type cannot drift apart.

## Practical conventions for generated types

A few adjustments make generated output fit a real codebase: set the root interface name to the domain noun (`User`, `Order`) rather than `RootObject`; replace `zip?: null` with the real type or `string | null`; extract shared shapes (`Address`) into a types module; and add `readonly` to fields you never mutate. Arrays of objects are merged into one interface with first-value-wins semantics, which is what you want for a uniform list—but if the list genuinely contains variants, model it as a union by hand. For the runtime half of the pair, see the JSON to Zod page, and for the JSON Schema flavour of the same sample, use the JSON Schema Generator.
