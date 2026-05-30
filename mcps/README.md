# MCPs Index

MCP (Model Context Protocol) servers in this repository.

## mcp-debugger-node

MCP server for Node.js/JavaScript step-through debugging with nvm multi-version support.

- **Path**: `mcps/mcp-debugger-node/`
- **Package**: `@irritus/mcp-debugger-node`
- **Transport**: stdio
- **Dependencies**: `@modelcontextprotocol/sdk`, `ws`, `zod`
- **Source**: Adapted from [debugmcp/mcp-debugger](https://github.com/debugmcp/mcp-debugger)

**Architecture**: Uses the V8 inspector protocol (CDP) directly over WebSocket — no DAP adapter layer. Each debug session manages its own Node.js child process and CDP connection independently.

**Tools** (20 tools, all verified):

| Tool | Description |
|------|-------------|
| `create_debug_session` | Create a debug session with optional nvm Node.js version |
| `list_nvm_versions` | List nvm-installed Node.js versions |
| `list_supported_languages` | List supported languages/runtimes |
| `list_debug_sessions` | List all active debug sessions |
| `start_debugging` | Launch a script in debug mode |
| `attach_to_process` | Attach to a running --inspect process |
| `detach_from_process` | Detach without killing the process |
| `set_breakpoint` | Set a breakpoint at file:line |
| `step_over` | Step over the current statement |
| `step_into` | Step into the next function call |
| `step_out` | Step out of the current function |
| `continue_execution` | Resume until next breakpoint or completion |
| `pause_execution` | Pause a running script |
| `list_threads` | List execution threads |
| `get_stack_trace` | Get current call stack |
| `get_scopes` | Get scope chain for current frame |
| `get_variables` | Inspect variable properties by reference |
| `get_local_variables` | Get local variables in current frame |
| `evaluate_expression` | Evaluate JavaScript in paused context |
| `get_source_context` | Get source code around a line |
| `close_debug_session` | Close session and terminate process |
