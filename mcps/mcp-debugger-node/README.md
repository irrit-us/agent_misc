# mcp-debugger-node

MCP server for Node.js/JavaScript step-through debugging with nvm multi-version support.

## Features

- **Step-through debugging**: step over, step into, step out, continue, pause
- **Breakpoints**: set, verify, and hit conditional/unconditional breakpoints
- **Variable inspection**: examine local variables, scope chains, and object properties
- **Expression evaluation**: evaluate arbitrary JavaScript in the paused stack frame
- **nvm multi-version**: select any installed Node.js version per debug session
- **Attach mode**: attach to already-running `--inspect` processes
- **Lightweight**: uses the V8 inspector protocol (CDP) directly over WebSocket — only 3 dependencies

## Requirements

- Node.js >= 18.0.0
- [nvm](https://github.com/nvm-sh/nvm) (optional — for multi-version support; otherwise uses `node` on PATH)

## Installation

```bash
cd mcps/mcp-debugger-node
npm install
npm run build
```

## MCP Configuration

Add to your Claude Code or MCP client configuration:

```json
{
  "mcpServers": {
    "mcp-debugger-node": {
      "command": "node",
      "args": ["/path/to/agent_misc/mcps/mcp-debugger-node/dist/index.js"]
    }
  }
}
```

## Tools

| Tool | Description |
|------|-------------|
| `create_debug_session` | Create a new debug session with optional nvm Node.js version |
| `start_debugging` | Launch and debug a Node.js script |
| `attach_to_process` | Attach to a running `--inspect` process |
| `detach_from_process` | Detach without killing the process |
| `set_breakpoint` | Set a breakpoint at file:line |
| `step_over` | Step over the next statement |
| `step_into` | Step into the next function call |
| `step_out` | Step out of the current function |
| `continue_execution` | Resume until next breakpoint or completion |
| `pause_execution` | Pause a running script |
| `get_stack_trace` | Get current call stack |
| `get_scopes` | Get scope chain for current frame |
| `get_variables` | Inspect variable properties by reference |
| `get_local_variables` | Get all local variables in current frame |
| `evaluate_expression` | Evaluate JavaScript in paused context |
| `get_source_context` | Get source code around a line |
| `list_debug_sessions` | List all active sessions |
| `list_nvm_versions` | List nvm-installed Node.js versions |
| `list_supported_languages` | List supported languages/runtimes |
| `close_debug_session` | Close session and terminate process |

## Usage Example

```
1. create_debug_session({ nodeVersion: "22" })
2. start_debugging({ sessionId: "...", scriptPath: "/path/to/script.js", stopOnEntry: true })
3. get_stack_trace({ sessionId: "..." })
4. get_local_variables({ sessionId: "..." })
5. set_breakpoint({ sessionId: "...", url: "file:///path/to/script.js", line: 10 })
6. continue_execution({ sessionId: "..." })
7. evaluate_expression({ sessionId: "...", expression: "myVar" })
8. close_debug_session({ sessionId: "..." })
```

## Architecture

```
mcp-debugger-node/
├── src/
│   ├── index.ts          # Stdio entry point
│   ├── server.ts         # MCP tool definitions
│   ├── session.ts        # Debug session lifecycle
│   ├── cdp-client.ts     # V8 inspector CDP client
│   ├── nvm-resolver.ts   # nvm version resolution
│   └── types.ts          # Zod schemas & TypeScript types
└── dist/                 # Compiled output
```

This server uses the [Chrome DevTools Protocol](https://chromedevtools.github.io/devtools-protocol/) directly over WebSocket — no DAP adapter layer. Each debug session manages its own Node.js child process and CDP connection independently.
