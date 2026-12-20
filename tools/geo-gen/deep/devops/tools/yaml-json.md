## Where YAML 1.2 and JSON genuinely diverge

YAML 1.2 was designed as a strict superset of JSON, so every valid JSON document should parse as YAML. The reverse direction is where the practical surprises live, because YAML has features JSON cannot represent and older YAML 1.1 rules that differ from what people expect.

| YAML input | JSON result | Why |
|---|---|---|
| Tabs used for indentation | Parse error | YAML forbids tab indentation; use spaces |
| Duplicate key in one mapping | Error: keys must be unique | The `yaml` parser rejects it; JSON also has no defined behaviour for duplicates |
| `# comment` | Dropped | JSON has no comment syntax |
| `d: 2024-01-01` | `"d": "2024-01-01"` | Under the YAML 1.2 core schema a bare date is a string, not a timestamp |
| `yes`, `no`, `on`, `off` | Strings `"yes"`, `"no"`, … | In YAML 1.1 these were booleans (the famous "Norway problem"); 1.2 core keeps them as strings |
| `num: 0123` | `"num": 123` | No octal in the core schema: leading zeros are read as decimal |
| `sex: 1:30` | `"sex": "1:30"` | YAML 1.1 read `1:30` as sexagesimal (90); 1.2 core keeps it a string |
| `x: .inf` / `x: .nan` | Not valid JSON | YAML has infinity and NaN; JSON has no such numbers |
| `&a` / `*a` | Value copied in | Anchors and aliases are resolved into duplicated JSON values |

## What the bundled parser does

The page loads the `yaml` library (v2.5.0, served from the site itself rather than a CDN) lazily on first use and parses with its default **YAML 1.2 core schema**. That is the behaviour the table above describes; if you rely on the more permissive YAML 1.1 rules — `yes` as boolean, sexagesimal numbers, timestamps converted to date objects — you will find them deliberately not applied. Most modern tooling (GitHub Actions, Kubernetes, Docker Compose, OpenAPI) is written against 1.2 for exactly this reason.

On the JSON → YAML side, the converter produces a plain block-style document. Strings that could be misread as another type are quoted, because `yes`, `true`, `null`, `123`, `1.0`, `2024-01-01` and strings containing `: ` or starting with `- `, `? `, `*`, `&`, `!` or `#` all change meaning unquoted. Round-tripping means accepting that formatting, comments, anchors and key order may not survive the trip — the data does, the file does not.

## Anchors, aliases and the merge key

YAML's anchor (`&name`) and alias (`*name`) let one node be referenced elsewhere, which keeps configuration files DRY. JSON has no reference or identity mechanism, so an alias is expanded: a document that reuses one anchor ten times produces ten copies of the value in JSON. That is normally what you want for an API payload, but it has a cost and a risk. The cost is size growth. The risk is a "billion laughs" style document, where anchors nested inside aliases expand exponentially and a small file consumes gigabytes of memory when expanded to JSON — never convert a YAML file from an untrusted source without a size or alias limit.

The merge key `<<: *defaults` is a separate YAML 1.1 extension (the `!!merge` tag) that many 1.1 parsers implement. Under the 1.2 core schema it is not special: `<<` stays a literal key whose value is the referenced mapping. The converted JSON makes that visible as a literal `"<<"` key holding the referenced object — technically the correct 1.2 result, but almost never what the author intended. If you see a literal `<<` key in converted JSON, the source relied on merge keys and has to be rewritten or parsed with a 1.1-compatible schema.

## A worked example

```yaml
# deploy config
service: api
replicas: 3
debug: false
flags:
  - fast-mode
  - verbose
env:
  name: "123"        # quoted: must stay a string
  date: 2024-01-01   # unquoted: string under 1.2 core
  timeout: 1:30      # string, not 90 seconds
```

converts to:

```json
{
  "service": "api",
  "replicas": 3,
  "debug": false,
  "flags": ["fast-mode", "verbose"],
  "env": {
    "name": "123",
    "date": "2024-01-01",
    "timeout": "1:30"
  }
}
```

Use this view as a check on Kubernetes manifests and CI files: if a value you expected to be a number arrives as a string (or a quoted string turns into a number because the quotes were dropped), the conversion makes it obvious before the manifest reaches a cluster.
