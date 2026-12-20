## A worked example

For this sample:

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

the page emits:

```ts
const AddressSchema = z.object({
  city: z.string(),
  zip: z.null().nullable(),
});

const RootSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  email: z.string().email(),
  created: z.string().date(),
  roles: z.array(z.string()),
  address: AddressSchema,
});
```

Three decisions in that output are worth noticing. `id` became `z.number().int()` because JSON has no integer type and the generator restores the integer constraint from the value's shape. `email` and `created` became format-checked strings through the heuristics described below. `zip` became `z.null().nullable()`, which is still a required key whose only accepted value is `null` — needed if the API sends `"zip": null`, but if the field may be omitted entirely you want `.nullable().optional()`.

## The string heuristics, exactly as implemented

Strings are all `string` in JSON, so the generator sniffs four common shapes. The checks run in this order, and the first match wins:

| Check | Emitted | Matches | Example |
|---|---|---|---|
| `YYYY-MM-DD` | `z.string().date()` | Four-digit year, two-digit month and day, nothing else | `2024-01-15` |
| ISO date-time prefix | `z.string().datetime({ offset: true })` | `YYYY-MM-DD` then `T`, `t` or a space, then `HH:MM` | `2024-01-15T10:30:00Z` |
| Simple email shape | `z.string().email()` | No whitespace or `@` before the `@`, then a dot in the domain | `alice@example.com` |
| HTTP(S) URL | `z.string().url()` | Starts with `http://` or `https://` | `https://example.com/a` |
| anything else | `z.string()` | — | `"A-1042"` |

These are convenient, not authoritative. A product code that happens to look like `2024-01-15` gets a date constraint it may not deserve; an email regex that only checks shape says nothing about deliverability; `.datetime({ offset: true })` accepts an explicit offset or `Z` but, depending on the Zod version, requires a full time part. Treat every promoted format as a guess to confirm.

## What the schema checks at runtime — and what it lets through

`z.object()` is not strict by default: unknown keys are **stripped** from the parsed result rather than rejected. `z.parse` returns a clean object containing only the declared keys, while `z.safeParse` returns `{ success, data }` or `{ success: false, error }` without throwing. Only the Make strict toggle appends `.strict()` to the outermost object, which turns unknown keys into errors.

Required and optional are inferred poorly from a single sample, the same limitation as the TypeScript generator: every property is required unless the value is `null`. The null handling is itself conservative — `z.null().nullable()` accepts only `null`. Numbers carry no range checks, strings no length limits, and there are no enums. If you need any of that, or cross-field rules such as "end date after start date", add them by hand with `.min()`, `.max()`, `.refine()` or `.superRefine()`.

Version note: the emitted syntax targets Zod 3.23 and later, where `z.string().date()`, `z.string().datetime()` and `z.string().email()` exist as string format checks. Zod 4 moved these to top-level validators (`z.email()`, `z.iso.date()`, `z.iso.datetime()`), so if your project is on Zod 4, run a find-and-replace before pasting the output into a build.

## Using the schema without letting it drift

The usual pattern is to keep one schema per boundary and derive the TypeScript type from it, so the runtime check and the type cannot disagree:

```ts
const user = RootSchema.parse(await res.json());
type User = z.infer<typeof RootSchema>;
```

For form fields and query strings the input is a string, so wrap the leaves in `z.coerce.number()` and `z.coerce.boolean()` rather than loosening the shape. For arrays of mixed objects, the generator emits `z.union([...])`; if the objects share a tag key, replacing that with `z.discriminatedUnion('type', [...])` gives better error messages and faster checks. Finally, `error.issues` is an array of paths and messages, which is what you want to surface field-level errors in a form without writing your own error strings.
