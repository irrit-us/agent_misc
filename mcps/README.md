# MCPs Index

MCP (Model Context Protocol) servers in this repository.

## mcp-debugger-node

Interactive Node.js/JavaScript step-through debugger using the V8 inspector protocol (CDP).

- **Path**: `mcps/mcp-debugger-node/`
- **Package**: `@irritus/mcp-debugger-node` (v1.0.0)
- **Transport**: stdio
- **Dependencies**: `@modelcontextprotocol/sdk` ^1.6.0, `ws`, `zod`
- **Source**: Adapted from [debugmcp/mcp-debugger](https://github.com/debugmcp/mcp-debugger)
- **Config**: See [README](./mcp-debugger-node/README.md) for Claude Code MCP setup

### Architecture

CDP (WebSocket) → V8 Inspector → Node.js process. No DAP adapter layer. Each session manages its own child process and CDP connection independently.

### Workflow

```
setup: list_nvm_versions → create_debug_session
  ↓
execution: start_debugging | attach_to_process
  ↓
inspection: get_stack_trace → get_scopes → get_local_variables → evaluate_expression
  ↓                      ↓
navigation: step_over/into/out | continue | pause
  ↓                      ↓
inspection: get_variables → evaluate_expression → get_source_context
  ↓
teardown: close_debug_session (or detach_from_process)
```

### Tools by Phase

| Phase | Count | Tools |
|-------|-------|-------|
| Setup | 3 | `list_nvm_versions`, `list_supported_languages`, `create_debug_session` |
| Execution | 9 | `start_debugging`, `attach_to_process`, `detach_from_process`, `set_breakpoint`, `step_over`, `step_into`, `step_out`, `continue_execution`, `pause_execution` |
| Inspection | 6 | `get_stack_trace`, `get_scopes`, `get_variables`, `get_local_variables`, `evaluate_expression`, `get_source_context` |
| Discovery | 2 | `list_debug_sessions`, `list_threads` |
| Teardown | 1 | `close_debug_session` |

**Total**: 20 tools (all verified working against Node.js 22 via V8 inspector protocol)
