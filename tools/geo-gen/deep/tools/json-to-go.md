## A worked example

Feed the generator this response:

```json
{
  "id": 42,
  "name": "Alice",
  "email": "alice@example.com",
  "active": true,
  "roles": ["admin", "editor"],
  "address": { "city": "Paris", "zip": null },
  "orders": [{ "orderId": "A-1", "total": 19.5 }]
}
```

and it produces four declarations, nested types first and the root struct last:

```go
type Address struct {
	City string `json:"city"`
	Zip interface{} `json:"zip"`
}

type OrdersItem struct {
	OrderId string `json:"orderId"`
	Total float64 `json:"total"`
}

type Root struct {
	Id int64 `json:"id"`
	Name string `json:"name"`
	Email string `json:"email"`
	Active bool `json:"active"`
	Roles []string `json:"roles"`
	Address Address `json:"address"`
	Orders []OrdersItem `json:"orders"`
}
```

Notice how `null` is represented: there is no nullable type in Go, so the generator falls back to `interface{}`, which accepts any value including `null`. In production you would replace that with `*string` or a concrete type plus a pointer if the field can be absent, and `omitempty` in the tag if it should be omitted when empty.

## How encoding/json actually treats those structs

The generated tags encode exactly what the standard library does when unmarshalling:

- **Field matching.** The decoder prefers an exact match on the `json` tag (or field name), then falls back to a case-insensitive match. Tags are still worth keeping: without them, `orderId` would have to match a field whose Go name cannot start lowercase, and the clean mapping is explicit.
- **Unknown fields are ignored by default.** A response that grows a new key does not fail. If you want strict contracts, decode with `dec := json.NewDecoder(r); dec.DisallowUnknownFields()`.
- **`null` is a no-op for value fields.** Unmarshalling `{"name": null}` into a `string` leaves the field at its zero value ("") and reports no error, which silently merges "missing" and "null". Use pointers (`*string`) when the difference matters, or `json.RawMessage` to inspect before deciding.
- **Numbers are exact where JavaScript is not.** A JSON integer up to 2⁶³ − 1 lands exactly in `int64`; there is no 2⁵³ ceiling like the browser's Number. The one trap is `interface{}` / `map[string]any`: decoding into those turns every number into `float64`, losing precision past 2⁵³ unless you enable `dec.UseNumber()` and read `json.Number`.
- **Decimals become `float64`.** That is binary floating point with the usual caveat: 19.5 is exact in binary, 19.99 is not. For money, decode into an integer number of cents or a dedicated decimal type (the generator cannot know that).

## From generated struct to production struct

Run the output through `gofmt -w`: Go's formatting convention aligns struct fields and tags in columns, and gofmt is the compiler of style in Go. Then make a few semantic adjustments that the generator intentionally leaves to you:

1. **Initialisms.** Go style writes `ID`, `URL`, `API`, `JSON`, so rename `Id` to `ID` and `OrderId` to `OrderID`; linters such as `staticcheck` and `revive` flag these. Struct tags keep the wire name, so renaming does not change the JSON contract.
2. **Optional fields.** Add `omitempty` for fields you do not always want to send; pair it with a pointer (`*string`) when zero is a valid value you need to distinguish from absent.
3. **Time.** A timeline field typed as `time.Time` expects RFC 3339 strings (`2024-01-15T10:30:00Z`). Other date formats fail to unmarshal unless you write a custom `UnmarshalJSON` or use a separate string field.
4. **Large or dynamic payloads.** For a field whose shape varies by status, `json.RawMessage` defers decoding so you can switch on a type tag first. For free-form maps, `map[string]any` is the right type and the generator will never infer it from a sample.

## Validating what the decoder accepts

Struct types describe shape, not rules: a decoded struct with `Email string` accepts `"not an email"` and an empty string alike. Validation in Go is a separate step. Either write explicit checks after decoding (`if user.Email == "" { … }`), or attach struct tags read by a validator library such as `go-playground/validator` (`validate:"required,email,min=1"`) and call it explicitly. A useful habit is a table test that unmarshals two fixtures — one minimal response and one with every optional field filled — and asserts the fields you care about, because that catches tag typos and field renames before production does.
