# @jsonversal/mcp-server

50 deterministic developer, data and security tools exposed over the [Model Context Protocol](https://modelcontextprotocol.io/) (stdio) — plus an optional self-hosted HTTP REST mode. Built for AI coding agents such as Claude Desktop, Cursor and other MCP clients.

All tool logic runs **locally as pure, stateless functions** inside the server process: formatting, validation, hashing, JWT signing/decoding, cron/CIDR math and code generation. The tools make no external network requests of their own.

> **Privacy model (stdio mode):** when run via `npx` or `node dist/stdio.js` on your own machine, the MCP server reads requests from its stdin and writes responses to its stdout — your tool inputs and results are not uploaded to a JSONversal server by this package. Note that your MCP client (Claude Desktop, Cursor, etc.) still sees tool arguments and results and may send them to its configured LLM provider under that client's privacy policy. Do not paste production secrets into any AI client session.

## Quick start (`npx` stdio)

Requires Node.js **18 or newer** (`node -v`). Once published to npm, no global install is needed.

### Claude Desktop

Edit `claude_desktop_config.json` (Settings → Developer → Edit Config):

```json
{
  "mcpServers": {
    "jsonversal": {
      "command": "npx",
      "args": ["-y", "@jsonversal/mcp-server"]
    }
  }
}
```

Restart Claude Desktop and confirm `jsonversal` appears under connected MCP servers.

### Cursor

Add to `.cursor/mcp.json` in a project (or `~/.cursor/mcp.json` globally):

```json
{
  "mcpServers": {
    "jsonversal": {
      "command": "npx",
      "args": ["-y", "@jsonversal/mcp-server"]
    }
  }
}
```

**Windows note:** if your client cannot spawn `npx` directly (`ENOENT` or spawn failure on Windows), wrap it through `cmd`:

```json
{
  "mcpServers": {
    "jsonversal": {
      "command": "cmd",
      "args": ["/c", "npx", "-y", "@jsonversal/mcp-server"]
    }
  }
}
```

### Running from a local clone (before npm publication)

Build once and point your MCP client directly at `dist/stdio.js`:

```bash
cd packages/jsonversal-mcp-server
npm install
npm run build
```

```json
{
  "mcpServers": {
    "jsonversal": {
      "command": "node",
      "args": ["/absolute/path/to/jsonversal-monorepo/packages/jsonversal-mcp-server/dist/stdio.js"]
    }
  }
}
```

The `jsonversal-mcp` bin (`dist/stdio.js`) always speaks MCP JSON-RPC on stdin/stdout. It deliberately ignores `STDOUT_MODE`/`STDIO_MODE` so an environment variable left over from an HTTP deployment cannot break stdio connections.

## The 50 tools

### JSON core
| Tool | MCP name | What it does |
|------|----------|--------------|
| JSON format | `json_format` | Pretty-print JSON with indent (0–8) |
| JSON validate | `json_validate` | Syntax check plus JSON Schema validation |
| JSON minify | `json_minify` | Strip whitespace |
| JSON diff | `json_diff` | Structural diff between two JSON values |
| JSON → Zod | `json_to_zod` | Generate a Zod schema |
| JSON → TypeScript | `json_to_typescript` | Generate TS interfaces/types (union for heterogeneous arrays) |
| JSON → Python | `json_to_python` | Generate a Python dict literal |
| JSON → Pydantic | `json_to_pydantic` | Generate Pydantic v2 models (nested objects and arrays) |
| Token estimate | `json_token_count` | Rough LLM token count (labelled as an estimate) |
| JSONPath query | `jsonpath_query` | Subset: `$.a.b`, `[n]`, `[*]`, `..` recursive, `[?(@.k>1)]` filters |
| JSON repair | `json_repair` | Comments, single quotes, unquoted keys, trailing commas, Python literals, unclosed brackets |
| JSON sort keys | `json_sort_keys` | Recursive key sort (asc / desc) |
| JSON stats | `json_stats` | Node count, depth, max array/object size, unique keys, bytes |
| JSON escape | `json_escape` | Escape / unescape string literals |
| JSONL format | `jsonl_format` | Line-by-line validation and formatting, optional drop of bad lines |
| JSON Schema infer | `json_schema_generate` | Draft-07 schema inference, merging object shapes inside arrays |

### Code generation & conversion
| Tool | MCP name | What it does |
|------|----------|--------------|
| JSON → Go | `json_to_go` | Structs with `json` tags, nested slices, Root last |
| JSON → Java | `json_to_java` | Public fields plus static inner classes |
| JSON → C# | `json_to_csharp` | `[JsonPropertyName]` attributes for `System.Text.Json` |
| JSON → Rust | `json_to_rust` | serde derive with snake_case renames |
| JSON → Kotlin | `json_to_kotlin` | Data classes with Gson `@SerializedName` |
| JSON → YAML | `json_to_yaml` | Block-style YAML, quotes only when needed |
| XML → JSON | `xml_to_json` | `@attr` / `#text` convention, repeated tags become arrays |
| JSON → XML | `json_to_xml` | Inverse of `xml_to_json` |
| XML format | `xml_format` | Indent XML and validate tag nesting |
| SQL format | `sql_format` | Keyword casing, clause breaks, SELECT column lines |
| HTML escape | `html_escape` | Named and numeric entities |
| Text diff | `text_diff` | Line-level LCS plus unified diff output |
| Case convert | `case_convert` | camel / pascal / snake / kebab / constant / dot / title |

### Encoding & conversion
| Tool | MCP name | What it does |
|------|----------|--------------|
| Base64 encode | `base64_encode` | UTF-8 safe |
| Base64 decode | `base64_decode` | Standard and URL-safe input |
| URL encode | `url_encode` | `encodeURIComponent` |
| URL decode | `url_decode` | `decodeURIComponent` |
| Number base | `number_base` | Bases 2–36 using BigInt (no precision loss) |
| Timestamp convert | `timestamp_convert` | Unix seconds / milliseconds ↔ ISO / UTC |
| CSV → JSON | `csv_to_json` | Handles quotes, escapes and embedded newlines |
| JSON → CSV | `json_to_csv` | Array of objects to header CSV |

### DevOps & security
| Tool | MCP name | What it does |
|------|----------|--------------|
| Cron parse | `cron_parse` | 5-field validation, next run times (UTC) and English description |
| CIDR calculate | `cidr_calc` | IPv4 network / broadcast / mask / host range / containment |
| Basic Auth | `basic_auth` | RFC 7617 `Authorization` header |
| HMAC | `hmac_generate` | sha256 / sha1 / sha384 / sha512 / md5, hex + base64 |
| Hash identify | `hash_identify` | Guess hash family from length, charset or crypt prefix |
| JWT sign | `jwt_sign` | HS256 / HS384 / HS512 signing, optional `expiresIn` |
| Regex test | `regex_test` | Pattern matching and capture groups |
| JWT decode | `jwt_decode` | Decode header/payload and check `exp` (does not verify signature) |
| BCrypt verify | `bcrypt_verify` | Password comparison against a bcrypt hash |
| Hash generate | `hash_generate` | MD5 / SHA family / BCrypt digests |
| UUID generate | `uuid_generate` | UUID v4 and v7 |
| Random token | `random_token` | Hex, base64 or base64url tokens |
| Password generate | `password_generate` | Strong random password with at least one char of each selected class |

Related web tools (client-side, browser): https://jsonversal.com/ — MCP overview page: https://jsonversal.com/mcp/

## Self-hosted HTTP (REST) mode

HTTP mode is opt-in and intended for self-hosting on Render, Railway or Docker. It is **not** started when invoked as `jsonversal-mcp` or through `start:mcp`.

```bash
STDOUT_MODE=http PORT=3000 node dist/index.js
# or: npm start   (then set STDOUT_MODE=http in the environment)
```

Endpoints:

```bash
curl http://localhost:3000/health
curl http://localhost:3000/tools
curl -X POST http://localhost:3000/json_format \
  -H "Content-Type: application/json" \
  -d '{"json":"{\"ok\":true}","indent":2}'
```

Deploy configs included: `Dockerfile` (`ENV STDOUT_MODE=http`), `render.yaml` and `railway.json`. HTTP mode binds `0.0.0.0` on `PORT` and sets permissive CORS headers; put an authenticated reverse proxy or private network boundary in front of it if exposed beyond localhost, since endpoints such as `hash_generate` and `jwt_sign` are unauthenticated compute endpoints.

## Development and tests

```bash
npm install
npm run build        # tsc -> dist/index.js and dist/stdio.js
npm test             # handler suites (all exit non-zero on failure)
npm run test:mcp     # full MCP stdio JSON-RPC integration test
```

## Maintainer release checklist

- Package name `@jsonversal/mcp-server` (`publishConfig.access: "public"`). `npm pack` runs `tsc` automatically via `prepack` and ships only `dist/` and `README.md`.
- This package is **not published on npm yet** (registry returned 404 on 2026-12-29). Until it is published, clients must use the local `node /abs/path/dist/stdio.js` configuration above.
- Before publishing: run `npm login` with the account that owns or creates the `@jsonversal` npm scope, add a root `LICENSE` file if you want an explicit open-source license (none is bundled in the repository today), then run `npm publish` from this directory.
- Note that pushes to the monorepo's `main` branch touching `packages/jsonversal-mcp-server/**` also trigger `.github/workflows/mcp-server-deploy.yml` (Railway/Render). Keep that in mind before merging packaging-only PRs.
