#!/usr/bin/env node
// Dedicated MCP stdio binary entry point (`npx -y @jsonversal/mcp-server` / `jsonversal-mcp`).
// Always speaks MCP JSON-RPC over stdin/stdout, ignoring shell STDOUT_MODE / STDIO_MODE so a
// stray environment variable from an HTTP deployment cannot switch MCP clients to HTTP.
import { startMcpStdio } from './index.js';

startMcpStdio();
