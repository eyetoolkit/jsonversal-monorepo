# @jsonversal/mcp-server

JSON / 编码 / 转换 / 生成 / 运维 全家桶 — 50 个确定性工具，专为 AI Agent 设计。MCP Server（stdio）+ REST API（HTTP）双模版。

> 所有工具均为纯函数、服务端运行、零外部依赖、无网络请求、无状态。Agent 可安全调用。

## 工具清单（50）

### JSON 核心
| 工具 | MCP name | 说明 |
|------|----------|------|
| JSON 格式化 | `json_format` | 缩进美化 |
| JSON 验证 | `json_validate` | 语法 + JSON Schema |
| JSON 压缩 | `json_minify` | 去空格 |
| JSON 差异 | `json_diff` | 两 JSON 对比 |
| JSON → Zod | `json_to_zod` | 生成 Zod Schema |
| JSON → TypeScript | `json_to_typescript` | 生成 TS 类型（数组含对象用 union，保证可编译） |
| JSON → Python | `json_to_python` | 生成合法 Python dict |
| JSON → Pydantic | `json_to_pydantic` | 生成 Pydantic v2 模型（支持嵌套/数组） |
| Token 估算 | `json_token_count` | LLM token 粗估（标注为估算值） |
| JSONPath 查询 | `jsonpath_query` | 子集：$.a.b / [n] / [*] / ..递归 / [?(@.k>1)] 过滤 |
| JSON 修复 | `json_repair` | 注释 / 单引号 / 裸键 / 尾逗号 / Python 字面量 / 未闭合括号 |
| JSON 键排序 | `json_sort_keys` | 递归排序（asc / desc） |
| JSON 统计 | `json_stats` | 节点数、深度、最大数组/对象、唯一键、字节数 |
| JSON 转义 | `json_escape` | 字符串字面量转义 / 反转义 |
| JSONL 校验 | `jsonl_format` | 逐行报错，可选丢弃非法行 |
| JSON Schema 推断 | `json_schema_generate` | draft-07，数组内对象形状合并 |

### 代码生成 / 格式转换
| 工具 | MCP name | 说明 |
|------|----------|------|
| JSON → Go | `json_to_go` | struct + json tag，嵌套/切片/Root 最后 |
| JSON → Java | `json_to_java` | public 字段 + 静态内部类 |
| JSON → C# | `json_to_csharp` | `[JsonPropertyName]`，System.Text.Json |
| JSON → Rust | `json_to_rust` | serde derive + rename，snake_case |
| JSON → Kotlin | `json_to_kotlin` | data class + Gson @SerializedName |
| JSON → YAML | `json_to_yaml` | block 风格，按需加引号 |
| XML → JSON | `xml_to_json` | @属性 / #text / 重复标签变数组 |
| JSON → XML | `json_to_xml` | 与 xml_to_json 互逆 |
| XML 格式化 | `xml_format` | 缩进 + 标签闭合校验 |
| SQL 格式化 | `sql_format` | 关键字大写、子句换行、SELECT 列分行 |
| HTML 转义 | `html_escape` | 命名/数字实体 |
| 文本差异 | `text_diff` | 行级 LCS + unified diff |
| 大小写转换 | `case_convert` | camel/pascal/snake/kebab/constant/dot/title… |

### 编码 / 转换
| 工具 | MCP name | 说明 |
|------|----------|------|
| Base64 编码 | `base64_encode` | UTF-8 安全 |
| Base64 解码 | `base64_decode` | 支持 URL-safe |
| URL 编码 | `url_encode` | encodeURIComponent |
| URL 解码 | `url_decode` | decodeURIComponent |
| 进制转换 | `number_base` | 2..36 进制（BigInt 无精度损失） |
| 时间戳转换 | `timestamp_convert` | Unix 秒/毫秒 ↔ ISO/UTC |
| CSV → JSON | `csv_to_json` | 支持引号/转义/换行 |
| JSON → CSV | `json_to_csv` | 数组对象 → 表头 CSV |

### 运维 / 安全
| 工具 | MCP name | 说明 |
|------|----------|------|
| Cron 解析 | `cron_parse` | 5 字段校验 + 下次执行时间（UTC）+ 英文描述 |
| CIDR 计算 | `cidr_calc` | IPv4 网络/广播/掩码/可用主机/包含判断 |
| Basic Auth | `basic_auth` | RFC 7617 Authorization 头 |
| HMAC | `hmac_generate` | sha256/sha1/sha384/sha512/md5，hex + base64 |
| 哈希识别 | `hash_identify` | 长度/字符集/crypt 前缀识别算法 |
| JWT 签发 | `jwt_sign` | HS256/HS384/HS512，可选 expiresIn |

### 生成 / 安全
| 工具 | MCP name | 说明 |
|------|----------|------|
| 正则测试 | `regex_test` | pattern 测试 + 捕获组 |
| JWT 解码 | `jwt_decode` | header/payload/过期 |
| BCrypt 验证 | `bcrypt_verify` | 密码比对 |
| 哈希生成 | `hash_generate` | MD5/SHA/BCrypt |
| UUID 生成 | `uuid_generate` | v4 / v7 |
| 随机 Token | `random_token` | hex / base64 / base64url |
| 密码生成 | `password_generate` | 强随机，每类字符至少一个 |

## 部署

### Render（推荐）

```bash
# 1. Fork 或上传到 GitHub

# 2. Connect GitHub repo on Render
#    - Build command: npm install && npm run build
#    - Start command: STDOUT_MODE=http npm start
#    - Environment: Node
#    - Health check: /health

# 3. 环境变量
STDOUT_MODE=http   # HTTP 模式
PORT=10000         # Render 分配端口
NODE_ENV=production
```

或直接用 `render.yaml` 推送到 Render：

```bash
# Install Render CLI
npm install -g @render/comploy

# Deploy
render deploy
```

### Railway

```bash
# 1. railway login
railway login

# 2. railway init
cd packages/jsonversal-mcp-server
railway init

# 3. railway up
railway up

# 4. Set environment
railway env set STDOUT_MODE=http
```

### Docker

```bash
docker build -t jsonversal-mcp .
docker run -p 3000:3000 -e STDOUT_MODE=http jsonversal-mcp
```

## 使用

### MCP 模式（stdio）

```bash
# Claude Desktop 等 MCP 客户端
STDOUT_MODE=mcp node dist/index.js
```

### HTTP 模式（REST API）

```bash
STDOUT_MODE=http PORT=3000 node dist/index.js
```

### HTTP API 调用

```bash
# 健康检查
curl http://localhost:3000/health

# 工具列表
curl http://localhost:3000/tools

# JSON 格式化
curl -X POST http://localhost:3000/json_format \
  -H "Content-Type: application/json" \
  -d '{"json":"{\"ok\":true}","indent":2}'

# JWT 解码
curl -X POST http://localhost:3000/jwt_decode \
  -H "Content-Type: application/json" \
  -d '{"token":"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c"}'
```

## MCP 注册

提交到 [modelcontextprotocol.io/registry](https://modelcontextprotocol.io/registry) 让 Agent 自动发现。

## 开发

```bash
pnpm install
pnpm run dev     # tsx watch
pnpm run build   # tsc
pnpm run test    # handler tests (test.mjs + test-extra.mjs + test-batch2.mjs)
STDOUT_MODE=http pnpm start
```
