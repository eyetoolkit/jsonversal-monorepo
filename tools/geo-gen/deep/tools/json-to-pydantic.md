## What the tool emits, and what it leaves out

The generator reads a JSON sample and writes Pydantic v2 code in one pass: a header importing `BaseModel`, `Field` and the typing names, then one `BaseModel` subclass per nested object, children above the class that references them, then the root shape. A root object becomes a class called `RootModel` (an ordinary `BaseModel` subclass, not `pydantic.RootModel`), while a scalar or array root becomes a type alias such as `RootModel = List[ItemModel]` or `RootModel = int`. An empty object yields a class whose body is `pass`.

Several things people expect are not there on purpose. There are no `Field` constraints, no `Literal` enums, no `default_factory`, no discriminated unions, no `model_validator`, no `model_config`, and no `to_dict` or `from_dict` helpers. What you get is the skeleton that makes `model.model_validate(data)` work, with types inferred from a single example. Every inference is a guess about what the sample happened to contain, not a statement about the API contract. The output imports nothing beyond `pydantic` and `typing`, so it runs unchanged on Pydantic 2.x, including the 2.14 release this page was checked against.

## The alias rule: wire keys versus Python attributes

Whenever a JSON key cannot be a Python attribute as written, the field is renamed and the original key is attached as an alias: `first-name` becomes `first_name: str = Field(alias="first-name")`. In Pydantic v2 an aliased field is populated by its alias by default, so `model_validate` expects the dict you actually receive from the wire, `{"first-name": "x"}`. Passing the Python name fails with `Field required`, and keyword arguments behave the same way.

Dumping follows the same rule. `model_dump()` returns Python names, `{"first_name": "x"}`, while `model_dump(by_alias=True)` returns the wire spelling, `{"first-name": "x"}`. To accept both spellings, add configuration to the class:

```python
from pydantic import BaseModel, Field, ConfigDict

class User(BaseModel):
    model_config = ConfigDict(populate_by_name=True)
    first_name: str = Field(alias="first-name")
```

With that in place `model_validate` accepts `{"first-name": "x"}` and `{"first_name": "y"}` alike, and constructor keywords work too. On Pydantic 2.14.4 this raises no warning; `ConfigDict(validate_by_name=True, validate_by_alias=True)` is the newer spelling for the same behavior.

## Why Optional does not mean "may be missing"

Pydantic v2 draws a line that tripped many v1 users: `Optional[int]` is still a required field, it only says the value may be `None`. A field becomes optional by having a default. When the sample contains `"age": null`, the generator writes `age: Optional[Any] = None` rather than `Optional[int]`: the default makes the key droppable, and `Any` admits that a single null says nothing about the type. A missing `age` then validates to `None`, and so does an explicit null. If a null should mean "present but empty" while a missing key should raise, replace the default or add a validator.

The same distinction bites on required fields. In the default sample, dropping `name` raises a validation error listing `name` as `Field required`, while passing `"age": 5` is accepted because `Any` accepts anything. Narrowing `age` to `Optional[int] = None` after generation is the usual first edit.

## Names that collide with Python and with Pydantic

Sanitizing is more than replacing punctuation. The generator strips leading underscores, because Pydantic v2 rejects names like `_schema` outright with `PydanticUserError: Fields must not use names with leading underscores`. It prefixes `field_` to names that start with a digit or end up empty, appends `_` to the thirty-seven Python keywords, and appends `_` to six names Pydantic reserves as configuration or validation entry points. Duplicate results get a numeric suffix, so `{"a-b": 1, "a_b": 2}` becomes two fields, `a_b` and `a_b_2`, each with its own alias instead of one silently overwriting the other.

| JSON key | Generated field | What Pydantic does |
|---|---|---|
| `class` | `class_: int = Field(alias="class")` | valid, alias keeps the wire key |
| `model_config` | `model_config_: int = Field(alias="model_config")` | the bare name is a `PydanticUserError`; renamed version imports |
| `model_dump` | `model_dump_: int = Field(alias="model_dump")` | imports with a protected-namespace warning; `model_dump()` stays callable |
| `$schema` | `schema: str = Field(alias="$schema")` | valid, but shadows the deprecated `BaseModel.schema` and warns |
| `a-b` and `a_b` | `a_b` and `a_b_2` | both survive, aliases `"a-b"` and `"a_b"` |
| `1abc` | `field_1abc: int = Field(alias="1abc")` | valid identifier |
| `""` | `field_2: int = Field(alias="")` | empty-string alias is honoured, `{"": 2}` parses |

The warning cases are worth knowing. In Pydantic 2.14.4 a field named `model_copy` or `schema` still imports and validates; Pydantic only emits a `UserWarning` that the name shadows an attribute in the parent class. `model_dump_` and `model_validate_json_` produce a different warning about the protected namespace, suggesting a change to `protected_namespaces`. Silence either by adding `model_config = ConfigDict(protected_namespaces=())` to the generated class, or by renaming the JSON keys at the source.

## Numbers, unions and arrays: what the sample decides

Numbers are typed from how JavaScript parsed them. A JSON literal `87` is an integer, so it becomes `int`; `98.5` becomes `float`; but `1.0` is indistinguishable from `1` after parsing, so a field sampled as `1.0` is annotated `int`. Pydantic's default lax mode hides this in practice: `int` accepts `1.0`, the string `"2"` and even booleans, while rejecting `"2.5"` and `2.5`. If your API actually returns fractional values there, change that annotation to `float` by hand. Very large numbers are a separate limit: JavaScript parses every JSON number into a double, so precision is lost above 2^53 (9007199254740992), and a scientific-notation value such as `1e21` is still annotated `int` yet rejected by Pydantic with `int_parsing_size` (Python receives the float `1e+21`). Use `float` or a string for such values.

Arrays with mixed content collapse their element types into `Union[...]` in first-seen order, for instance `List[Union[float, int]]` for `[98.5, 87, 95]`. In Pydantic v2 smart-union mode this behaves sensibly: validating `[1, 2.5]` keeps the `1` as an `int` and the `2.5` as a `float` instead of coercing everything to the first member. An array of objects emits a dedicated element class, and objects within one array are merged key by key: the first object that defines a key decides its type, and keys appearing only in later objects are added as required fields. That last outcome is a common surprise. For `[{"id": 1}, {"id": 2, "note": "x"}]` the element model gets `note: str` with no default, so the first record alone no longer validates. An empty array says nothing about its element type, so it becomes `List[Any]`. The merge is shallow: if a shared key is itself an object, the first element's nested object defines its class and extra keys in later elements' nested objects are ignored. Also, because inferred `None` defaults are included in `model_dump()`, an array of objects merged from several samples can gain keys with `None` in records that originally omitted them; pass `exclude_unset=True` when dumping if you must preserve the exact input shape.

## Where to draw the line

A model inferred from one sample is a starting point, not a contract. If you want a portable description of the shape rather than Python classes, the [JSON to Zod converter](/tools/json-to-zod/) and the [JSON to TypeScript converter](/tools/json-to-typescript/) emit schemas and interfaces that other tooling can read. You can check a document against a hand-written schema with the [JSON Schema validator](/tools/json-schema-validator/), or read it cleanly first in the [JSON formatter](/tools/json-formatter/). Go projects have an equivalent in the [JSON to Go converter](/tools/json-to-go/).

In Python, the natural next steps after generation are to pin the loose `Optional[Any]` fields, add `Field(ge=..., max_length=...)` constraints, add `model_config = ConfigDict(populate_by_name=True)` if callers will use Python names, and write validators for rules a sample cannot show. Then feed one real payload and one deliberately broken payload into `model_validate`: that pair tells you more than staring at inferred annotations.
