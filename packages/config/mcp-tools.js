/**
 * MCP 工具 ↔ jsonversal 页面映射。
 *
 * 用途：在有 MCP 对应的工具页正文里给一句上下文链接（"需要编程调用？MCP server 有同名工具"），
 * 以及在 /mcp/ 页反向链回工具页。这是**真实相关**的内链 —— 两边是同一能力的两种入口。
 *
 * ⚠️ 与 mquickcalc 的站群互链不同：jsonversal 是开发者工具、mquickcalc 是金融/健康/保险计算器，
 * 主题零重叠，强行在正文互链属于制造不相关外链（SEO 负分）。故站群互链只保留导航位。
 *
 * 维护：新增 MCP 工具或工具页时同步此处；路径必须与 all-tools.js 的 href 一致。
 * 2026-12-08 实测：25 个 MCP 工具中 23 个有对应页面，覆盖 21 个页面。
 */
export const MCP_TO_PAGE = {
  "json_format": "/tools/json-formatter/",
  "json_validate": "/tools/json-schema-validator/",
  "json_minify": "/tools/json-minify/",
  "json_diff": "/tools/json-diff/",
  "json_to_zod": "/tools/json-to-zod/",
  "json_to_typescript": "/tools/json-to-typescript/",
  "json_to_python": "/codegen/tools/json-to-python/",
  "json_to_pydantic": "/tools/json-to-pydantic/",
  "json_token_count": "/tools/llm-token-calculator/",
  "jsonpath_query": "/tools/jsonpath-tester/",
  "base64_encode": "/devops/tools/base64/",
  "base64_decode": "/devops/tools/base64/",
  "url_encode": "/devops/tools/url-codec/",
  "url_decode": "/devops/tools/url-codec/",
  "number_base": "/devops/tools/number-base/",
  "timestamp_convert": "/devops/tools/timestamp/",
  "csv_to_json": "/codegen/tools/csv-to-json/",
  "json_to_csv": "/codegen/tools/json-to-csv/",
  "regex_test": "/devops/tools/regex/",
  "jwt_decode": "/sec/tools/jwt-decoder/",
  "bcrypt_verify": "/sec/tools/bcrypt/",
  "hash_generate": "/sec/tools/hash-generator/",
  "uuid_generate": "/tools/uuid-v7/",
  "random_token": "/sec/tools/random-token/",
  "password_generate": "/sec/tools/password-generator/"
};

/** 页面 href -> 该页对应的 MCP 工具名数组 */
export const PAGE_TO_MCP = {
  "/tools/json-formatter/": [
    "json_format"
  ],
  "/tools/json-schema-validator/": [
    "json_validate"
  ],
  "/tools/json-minify/": [
    "json_minify"
  ],
  "/tools/json-diff/": [
    "json_diff"
  ],
  "/tools/json-to-zod/": [
    "json_to_zod"
  ],
  "/tools/json-to-typescript/": [
    "json_to_typescript"
  ],
  "/codegen/tools/json-to-python/": [
    "json_to_python"
  ],
  "/tools/json-to-pydantic/": [
    "json_to_pydantic"
  ],
  "/tools/llm-token-calculator/": [
    "json_token_count"
  ],
  "/tools/jsonpath-tester/": [
    "jsonpath_query"
  ],
  "/devops/tools/base64/": [
    "base64_encode",
    "base64_decode"
  ],
  "/devops/tools/url-codec/": [
    "url_encode",
    "url_decode"
  ],
  "/devops/tools/number-base/": [
    "number_base"
  ],
  "/devops/tools/timestamp/": [
    "timestamp_convert"
  ],
  "/codegen/tools/csv-to-json/": [
    "csv_to_json"
  ],
  "/codegen/tools/json-to-csv/": [
    "json_to_csv"
  ],
  "/devops/tools/regex/": [
    "regex_test"
  ],
  "/sec/tools/jwt-decoder/": [
    "jwt_decode"
  ],
  "/sec/tools/bcrypt/": [
    "bcrypt_verify"
  ],
  "/sec/tools/hash-generator/": [
    "hash_generate"
  ],
  "/tools/uuid-v7/": [
    "uuid_generate"
  ],
  "/sec/tools/random-token/": [
    "random_token"
  ],
  "/sec/tools/password-generator/": [
    "password_generate"
  ]
};
