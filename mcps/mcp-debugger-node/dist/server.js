import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { SessionManager } from "./session.js";
import { CreateDebugSessionSchema, StartDebuggingSchema, SetBreakpointSchema, SessionIdSchema, AttachToProcessSchema, GetVariablesSchema, GetLocalVariablesSchema, GetStackTraceSchema, GetScopesSchema, EvaluateExpressionSchema, GetSourceContextSchema, PauseExecutionSchema, } from "./types.js";
import { listNvmVersions, getCurrentNvmVersion } from "./nvm-resolver.js";
const NoInputSchema = z.object({}).strict();
const sessionManager = new SessionManager();
const scopeObjectIds = new Map();
let nextScopeRef = 1;
// --- Shared helpers ---
function assignScopeRef(sessionId, objectId) {
    const key = `${sessionId}:${objectId}`;
    if (!scopeObjectIds.has(key)) {
        scopeObjectIds.set(key, nextScopeRef++);
    }
    return scopeObjectIds.get(key);
}
function getObjectIdByRef(sessionId, ref) {
    for (const [key, v] of scopeObjectIds) {
        if (v === ref && key.startsWith(`${sessionId}:`)) {
            return key.slice(sessionId.length + 1);
        }
    }
    return undefined;
}
function formatTopFrame(frame) {
    if (!frame)
        return null;
    return { name: frame.name, file: frame.file, line: frame.line, column: frame.column };
}
function formatPauseResult(sessionId, client) {
    const frames = client.getCachedFrames();
    return {
        sessionId,
        paused: frames.length > 0,
        topFrame: formatTopFrame(frames[0]),
    };
}
function json(text) {
    return [{ type: "text", text: JSON.stringify(text, null, 2) }];
}
function errorResponse(context, err) {
    return {
        content: [
            {
                type: "text",
                text: `Error ${context}: ${err instanceof Error ? err.message : String(err)}`,
            },
        ],
    };
}
// --- Descriptions ---
const DESC_START_DEBUGGING = `Launch a Node.js script in debug mode and attach the V8 inspector.

Spawns the script at scriptPath using the Node.js version selected during session creation. Connects via the V8 inspector protocol (CDP) over WebSocket and pauses at the entry point.

Args:
  - sessionId (string): Session ID from create_debug_session
  - scriptPath (string): Absolute path to the Node.js script to debug
  - args (string[], optional): Command-line arguments for the script
  - stopOnEntry (boolean, default: true): Pause immediately when the script starts
  - justMyCode (boolean, default: true): Skip node_modules/Node internals in stack traces

Returns:
  {
    sessionId: string,
    state: "RUNNING" | "PAUSED" | "TERMINATED" | "ERROR",
    scriptPath: string,
    paused: boolean,
    topFrame: { name: string, file: string, line: number, column: number } | null
  }

After starting, use get_stack_trace to see where execution paused, then step_over/step_into/step_out or continue_execution. Set breakpoints with set_breakpoint before continuing.

Error Handling:
  - Returns "Session X not found" if sessionId is invalid
  - Returns "Inspector not ready" if the node process fails to start its debug port
  - Returns nvm-related errors if the selected Node version is not installed`;
const DESC_STEP_OVER = `Execute the next statement without stepping into function calls.

If the current line contains a function call, the entire call executes and the debugger pauses on the next line. Use this to skip over uninteresting function internals.

Args:
  - sessionId (string): Session ID

Returns:
  {
    sessionId: string,
    paused: boolean,
    topFrame: { name: string, file: string, line: number, column: number } | null
  }

The response includes the new pause location so agents can keep their place automatically.

Error Handling:
  - Returns an error message if the session is not paused or not found`;
const DESC_STEP_INTO = `Step into the next function call on the current line.

If the current line calls a function, execution enters that function and pauses at its first statement. If there is no function call, behaves like step_over.

Args:
  - sessionId (string): Session ID

Returns:
  {
    sessionId: string,
    paused: boolean,
    topFrame: { name: string, file: string, line: number, column: number } | null
  }

Error Handling:
  - Returns an error message if the session is not paused or not found`;
const DESC_STEP_OUT = `Step out of the current function to its caller.

Resumes execution until the current function returns, then pauses at the call site.

Args:
  - sessionId (string): Session ID

Returns:
  {
    sessionId: string,
    paused: boolean,
    topFrame: { name: string, file: string, line: number, column: number } | null
  }

Error Handling:
  - Returns an error message if the session is not paused or not found`;
const DESC_SET_BREAKPOINT = `Set a breakpoint at a specific file and line.

When execution reaches the specified location, the debugger pauses for inspection. Optionally provide a condition expression that evaluates in the breakpoint's scope — the breakpoint only triggers when the condition is truthy.

Args:
  - sessionId (string): Session ID
  - url (string): File URL (e.g. 'file:///absolute/path/to/script.js')
  - line (number): 0-based line number per CDP convention
  - condition (string, optional): JavaScript expression evaluated at breakpoint scope

Returns:
  {
    id: string,           // CDP breakpoint ID (e.g. "1:3:0:file:///path/to/script.js")
    url: string,          // File URL
    line: number,         // 0-based line
    condition?: string,   // Conditional expression if provided
    verified: boolean     // True if CDP confirmed the location is valid
  }

Note: Breakpoints use exact URL matching, not regex. Use the same URL format that appears in get_stack_trace responses.

Error Handling:
  - Returns an error if the session is not found or CDP rejects the location`;
const DESC_CONTINUE = `Resume script execution after a pause.

Execution continues until the next breakpoint is hit, the next Debugger.pause() call, or the script completes. Waits briefly (2s) after resuming to detect if a breakpoint was hit immediately.

Args:
  - sessionId (string): Session ID

Returns:
  {
    sessionId: string,
    state: string,
    paused: boolean,        // True if execution paused at a breakpoint
    topFrame: { name, file, line, column } | null
  }

Use after setting breakpoints or inspecting state at a pause location. If the script runs to completion, state will be TERMINATED.

Error Handling:
  - Returns an error if the session is not found`;
const DESC_PAUSE = `Pause a running script to inspect state.

Sends Debugger.pause() via CDP to interrupt execution. Once paused, you can inspect stack frames, scopes, variables, and evaluate expressions.

Args:
  - sessionId (string): Session ID

Returns:
  {
    sessionId: string,
    paused: boolean,
    topFrame: { name: string, file: string, line: number, column: number } | null
  }

Error Handling:
  - Returns an error if the session is not found`;
export function createServer() {
    const server = new McpServer({
        name: "mcp-debugger-node",
        version: "1.0.0",
    });
    // --- create_debug_session ---
    server.registerTool("create_debug_session", {
        title: "Create Debug Session",
        description: "Create a new Node.js debug session with optional nvm-based Node.js version selection. " +
            "Use nodeVersion to specify which Node.js version to use (e.g. '22', '22.11.0', 'lts/iron'). " +
            "If omitted, uses the current default nvm version. Returns the session ID for subsequent debug operations.",
        inputSchema: CreateDebugSessionSchema,
        annotations: {
            readOnlyHint: false,
            destructiveHint: false,
            idempotentHint: false,
            openWorldHint: false,
        },
    }, async (params) => {
        try {
            const session = sessionManager.createSession(params.nodeVersion, params.name);
            return {
                content: [
                    {
                        type: "text",
                        text: JSON.stringify({
                            sessionId: session.id,
                            name: session.name,
                            state: session.state,
                            nodeVersion: session.nodeVersion?.version || getCurrentNvmVersion(),
                            createdAt: session.createdAt.toISOString(),
                        }),
                    },
                ],
            };
        }
        catch (err) {
            return errorResponse("creating debug session", err);
        }
    });
    // --- list_nvm_versions ---
    server.registerTool("list_nvm_versions", {
        title: "List NVM Versions",
        description: "List all Node.js versions installed via nvm with their paths and default status. " +
            "Use this to discover available versions before creating a debug session with a specific nodeVersion.",
        inputSchema: NoInputSchema,
        annotations: {
            readOnlyHint: true,
            destructiveHint: false,
            idempotentHint: true,
            openWorldHint: false,
        },
    }, async () => {
        try {
            const versions = listNvmVersions();
            return { content: json(versions) };
        }
        catch (err) {
            return errorResponse("listing nvm versions", err);
        }
    });
    // --- list_supported_languages ---
    server.registerTool("list_supported_languages", {
        title: "List Supported Languages",
        description: "List the languages and runtimes supported by this debugger (Node.js/JavaScript). " +
            "Returns capabilities including launch, attach, breakpoints, step-through, variable-inspection, " +
            "expression-evaluation, and multi-version support via nvm.",
        inputSchema: NoInputSchema,
        annotations: {
            readOnlyHint: true,
            destructiveHint: false,
            idempotentHint: true,
            openWorldHint: false,
        },
    }, async () => {
        return {
            content: json([
                {
                    language: "javascript",
                    displayName: "Node.js / JavaScript",
                    version: process.version,
                    capabilities: [
                        "launch",
                        "attach",
                        "breakpoints",
                        "step-through",
                        "variable-inspection",
                        "expression-evaluation",
                        "multi-version (nvm)",
                    ],
                },
            ]),
        };
    });
    // --- list_debug_sessions ---
    server.registerTool("list_debug_sessions", {
        title: "List Debug Sessions",
        description: "List all active debug sessions with their state, Node version, script path, " +
            "and active breakpoints. Use this to find session IDs for subsequent operations.",
        inputSchema: NoInputSchema,
        annotations: {
            readOnlyHint: true,
            destructiveHint: false,
            idempotentHint: true,
            openWorldHint: true,
        },
    }, async () => {
        const sessions = sessionManager.getAllSessions().map((s) => ({
            sessionId: s.id,
            name: s.name,
            state: s.state,
            nodeVersion: s.nodeVersion?.version || getCurrentNvmVersion(),
            scriptPath: s.scriptPath,
            createdAt: s.createdAt.toISOString(),
            breakpoints: sessionManager.getBreakpoints(s.id),
        }));
        return { content: json(sessions) };
    });
    // --- start_debugging ---
    server.registerTool("start_debugging", {
        title: "Start Debugging",
        description: DESC_START_DEBUGGING,
        inputSchema: StartDebuggingSchema,
        annotations: {
            readOnlyHint: false,
            destructiveHint: false,
            idempotentHint: false,
            openWorldHint: false,
        },
    }, async (params) => {
        try {
            await sessionManager.startDebugging(params.sessionId, params.scriptPath, {
                args: params.args,
                stopOnEntry: params.stopOnEntry,
                justMyCode: params.justMyCode,
            });
            const session = sessionManager.getSession(params.sessionId);
            const client = sessionManager.getClient(params.sessionId);
            const frames = client.getCachedFrames();
            return {
                content: json({
                    sessionId: params.sessionId,
                    state: session?.state,
                    scriptPath: params.scriptPath,
                    paused: frames.length > 0,
                    topFrame: formatTopFrame(frames[0]),
                }),
            };
        }
        catch (err) {
            return errorResponse("starting debug session", err);
        }
    });
    // --- attach_to_process ---
    server.registerTool("attach_to_process", {
        title: "Attach to Process",
        description: "Attach to a running Node.js process via its debug port. " +
            "The target process must have been started with --inspect or --inspect-brk. " +
            "Use this to debug an already-running server or long-lived process without restarting it.",
        inputSchema: AttachToProcessSchema,
        annotations: {
            readOnlyHint: false,
            destructiveHint: false,
            idempotentHint: false,
            openWorldHint: true,
        },
    }, async (params) => {
        try {
            await sessionManager.attachToProcess(params.sessionId, params.port);
            const session = sessionManager.getSession(params.sessionId);
            return {
                content: json({
                    sessionId: params.sessionId,
                    state: session?.state,
                    attachedPort: params.port,
                }),
            };
        }
        catch (err) {
            return errorResponse("attaching to process", err);
        }
    });
    // --- detach_from_process ---
    server.registerTool("detach_from_process", {
        title: "Detach from Process",
        description: "Detach from a running Node.js process without killing it. " +
            "The process continues running independently. The session returns to CREATED state and can be reused.",
        inputSchema: SessionIdSchema,
        annotations: {
            readOnlyHint: false,
            destructiveHint: false,
            idempotentHint: true,
            openWorldHint: true,
        },
    }, async (params) => {
        try {
            await sessionManager.detachFromProcess(params.sessionId);
            const session = sessionManager.getSession(params.sessionId);
            return {
                content: json({ sessionId: params.sessionId, state: session?.state }),
            };
        }
        catch (err) {
            return errorResponse("detaching", err);
        }
    });
    // --- set_breakpoint ---
    server.registerTool("set_breakpoint", {
        title: "Set Breakpoint",
        description: DESC_SET_BREAKPOINT,
        inputSchema: SetBreakpointSchema,
        annotations: {
            readOnlyHint: false,
            destructiveHint: false,
            idempotentHint: true,
            openWorldHint: false,
        },
    }, async (params) => {
        try {
            const bp = await sessionManager.setBreakpoint(params.sessionId, params.url, params.line, params.condition);
            return { content: json(bp) };
        }
        catch (err) {
            return errorResponse("setting breakpoint", err);
        }
    });
    // --- step_over ---
    server.registerTool("step_over", {
        title: "Step Over",
        description: DESC_STEP_OVER,
        inputSchema: SessionIdSchema,
        annotations: {
            readOnlyHint: false,
            destructiveHint: false,
            idempotentHint: false,
            openWorldHint: false,
        },
    }, async (params) => {
        try {
            const client = sessionManager.getClient(params.sessionId);
            await client.stepOver();
            await sessionManager.waitForPause(params.sessionId);
            return { content: json(formatPauseResult(params.sessionId, client)) };
        }
        catch (err) {
            return errorResponse("stepping over", err);
        }
    });
    // --- step_into ---
    server.registerTool("step_into", {
        title: "Step Into",
        description: DESC_STEP_INTO,
        inputSchema: SessionIdSchema,
        annotations: {
            readOnlyHint: false,
            destructiveHint: false,
            idempotentHint: false,
            openWorldHint: false,
        },
    }, async (params) => {
        try {
            const client = sessionManager.getClient(params.sessionId);
            await client.stepInto();
            await sessionManager.waitForPause(params.sessionId);
            return { content: json(formatPauseResult(params.sessionId, client)) };
        }
        catch (err) {
            return errorResponse("stepping into", err);
        }
    });
    // --- step_out ---
    server.registerTool("step_out", {
        title: "Step Out",
        description: DESC_STEP_OUT,
        inputSchema: SessionIdSchema,
        annotations: {
            readOnlyHint: false,
            destructiveHint: false,
            idempotentHint: false,
            openWorldHint: false,
        },
    }, async (params) => {
        try {
            const client = sessionManager.getClient(params.sessionId);
            await client.stepOut();
            await sessionManager.waitForPause(params.sessionId);
            return { content: json(formatPauseResult(params.sessionId, client)) };
        }
        catch (err) {
            return errorResponse("stepping out", err);
        }
    });
    // --- continue_execution ---
    server.registerTool("continue_execution", {
        title: "Continue Execution",
        description: DESC_CONTINUE,
        inputSchema: SessionIdSchema,
        annotations: {
            readOnlyHint: false,
            destructiveHint: false,
            idempotentHint: false,
            openWorldHint: false,
        },
    }, async (params) => {
        try {
            const client = sessionManager.getClient(params.sessionId);
            await client.resume();
            await sessionManager.waitForPause(params.sessionId, 2000);
            const frames = client.getCachedFrames();
            const session = sessionManager.getSession(params.sessionId);
            return {
                content: json({
                    sessionId: params.sessionId,
                    state: session?.state,
                    paused: frames.length > 0,
                    topFrame: formatTopFrame(frames[0]),
                }),
            };
        }
        catch (err) {
            return errorResponse("continuing", err);
        }
    });
    // --- pause_execution ---
    server.registerTool("pause_execution", {
        title: "Pause Execution",
        description: DESC_PAUSE,
        inputSchema: PauseExecutionSchema,
        annotations: {
            readOnlyHint: false,
            destructiveHint: false,
            idempotentHint: true,
            openWorldHint: false,
        },
    }, async (params) => {
        try {
            const client = sessionManager.getClient(params.sessionId);
            await client.pause();
            await sessionManager.waitForPause(params.sessionId);
            return { content: json(formatPauseResult(params.sessionId, client)) };
        }
        catch (err) {
            return errorResponse("pausing", err);
        }
    });
    // --- list_threads ---
    server.registerTool("list_threads", {
        title: "List Threads",
        description: "List execution threads in the debug session. Node.js is single-threaded so this " +
            "always returns a single 'main' thread with the current session state.",
        inputSchema: SessionIdSchema,
        annotations: {
            readOnlyHint: true,
            destructiveHint: false,
            idempotentHint: true,
            openWorldHint: false,
        },
    }, async (params) => {
        const session = sessionManager.getSession(params.sessionId);
        return {
            content: json({
                sessionId: params.sessionId,
                threads: [{ id: 0, name: "main", state: session?.state }],
            }),
        };
    });
    // --- get_variables ---
    server.registerTool("get_variables", {
        title: "Get Variables",
        description: "Get the properties of a variable or scope object by variablesReference. " +
            "Use variablesReference values returned from get_scopes, get_local_variables, or evaluate_expression " +
            "to drill into object properties, array elements, or scope contents.",
        inputSchema: GetVariablesSchema,
        annotations: {
            readOnlyHint: true,
            destructiveHint: false,
            idempotentHint: true,
            openWorldHint: false,
        },
    }, async (params) => {
        try {
            const client = sessionManager.getClient(params.sessionId);
            const objectId = getObjectIdByRef(params.sessionId, params.variablesReference);
            if (!objectId) {
                return {
                    content: json({
                        error: `No object found for variablesReference ${params.variablesReference}. The debug session may have resumed.`,
                    }),
                };
            }
            const props = await client.getProperties(objectId);
            const variables = props.map((p) => ({
                name: p.name,
                value: p.value,
                type: p.type,
                variablesReference: p.objectId
                    ? assignScopeRef(params.sessionId, p.objectId)
                    : 0,
            }));
            return { content: json(variables) };
        }
        catch (err) {
            return errorResponse("getting variables", err);
        }
    });
    // --- get_local_variables ---
    server.registerTool("get_local_variables", {
        title: "Get Local Variables",
        description: "Get all local variables in the current (topmost) stack frame when execution is paused. " +
            "Returns name, value, type, and a variablesReference for each variable — use get_variables " +
            "to drill into objects and arrays.",
        inputSchema: GetLocalVariablesSchema,
        annotations: {
            readOnlyHint: true,
            destructiveHint: false,
            idempotentHint: true,
            openWorldHint: false,
        },
    }, async (params) => {
        try {
            const client = sessionManager.getClient(params.sessionId);
            const frames = client.getCachedFrames();
            if (frames.length === 0) {
                return {
                    content: json({ error: "Not paused — no stack frames available" }),
                };
            }
            const localScope = frames[0].scopeChain.find((s) => s.type === "local");
            if (!localScope) {
                return {
                    content: json({ error: "No local scope found in current frame" }),
                };
            }
            const props = await client.getProperties(localScope.objectId);
            const variables = props.map((p) => ({
                name: p.name,
                value: p.value,
                type: p.type,
                variablesReference: p.objectId
                    ? assignScopeRef(params.sessionId, p.objectId)
                    : 0,
            }));
            return { content: json(variables) };
        }
        catch (err) {
            return errorResponse("getting local variables", err);
        }
    });
    // --- get_stack_trace ---
    server.registerTool("get_stack_trace", {
        title: "Get Stack Trace",
        description: "Get the current call stack when execution is paused. Each frame includes the function name, " +
            "source file URL, 0-based line and column numbers. Frames are ordered from innermost (index 0) " +
            "to outermost. Use maxFrames to limit results (default 50, max 100).",
        inputSchema: GetStackTraceSchema,
        annotations: {
            readOnlyHint: true,
            destructiveHint: false,
            idempotentHint: true,
            openWorldHint: false,
        },
    }, async (params) => {
        try {
            const client = sessionManager.getClient(params.sessionId);
            const frames = client.getCachedFrames().slice(0, params.maxFrames);
            return {
                content: json(frames.map((f) => ({
                    id: f.id,
                    name: f.name,
                    file: f.file,
                    line: f.line,
                    column: f.column,
                }))),
            };
        }
        catch (err) {
            return errorResponse("getting stack trace", err);
        }
    });
    // --- get_scopes ---
    server.registerTool("get_scopes", {
        title: "Get Scopes",
        description: "Get the scope chain for the current stack frame. Scopes are ordered from innermost (local) " +
            "to outermost (global). Common scope types: 'local', 'closure', 'script', 'global', 'module'. " +
            "Each scope includes a variablesReference — pass it to get_variables to inspect the scope's contents.",
        inputSchema: GetScopesSchema,
        annotations: {
            readOnlyHint: true,
            destructiveHint: false,
            idempotentHint: true,
            openWorldHint: false,
        },
    }, async (params) => {
        try {
            const client = sessionManager.getClient(params.sessionId);
            const frames = client.getCachedFrames();
            if (frames.length === 0) {
                return {
                    content: json({ error: "Not paused — no stack frames available" }),
                };
            }
            const scopes = frames[0].scopeChain.map((sc) => ({
                name: sc.name || sc.type,
                type: sc.type,
                variablesReference: assignScopeRef(params.sessionId, sc.objectId),
            }));
            return { content: json(scopes) };
        }
        catch (err) {
            return errorResponse("getting scopes", err);
        }
    });
    // --- evaluate_expression ---
    server.registerTool("evaluate_expression", {
        title: "Evaluate Expression",
        description: "Evaluate a JavaScript expression in the context of the current paused stack frame. " +
            "Use this to inspect variables, call functions, or compute values. " +
            "Examples: 'myVar', 'typeof x', 'JSON.stringify(obj)', 'arr.filter(x => x > 0)'. " +
            "The expression has access to all variables in the current scope.",
        inputSchema: EvaluateExpressionSchema,
        annotations: {
            readOnlyHint: true,
            destructiveHint: false,
            idempotentHint: false,
            openWorldHint: false,
        },
    }, async (params) => {
        try {
            const client = sessionManager.getClient(params.sessionId);
            const callFrameId = client.getCachedFrames()[0]?.callFrameId;
            const result = await client.evaluate(params.expression, callFrameId);
            return {
                content: json({
                    expression: params.expression,
                    value: result.value,
                    type: result.type,
                    variablesReference: result.objectId
                        ? assignScopeRef(params.sessionId, result.objectId)
                        : 0,
                }),
            };
        }
        catch (err) {
            return errorResponse("evaluating expression", err);
        }
    });
    // --- get_source_context ---
    server.registerTool("get_source_context", {
        title: "Get Source Context",
        description: "Get source code around a specific line for context during debugging. " +
            "Returns the specified number of lines before and after the target line, " +
            "marked with a 'current' flag on the target line. Lines are 0-based.",
        inputSchema: GetSourceContextSchema,
        annotations: {
            readOnlyHint: true,
            destructiveHint: false,
            idempotentHint: true,
            openWorldHint: false,
        },
    }, async (params) => {
        try {
            const client = sessionManager.getClient(params.sessionId);
            const source = await client.getSource(params.url);
            const lines = source.split("\n");
            const start = Math.max(0, params.line - params.contextLines);
            const end = Math.min(lines.length, params.line + params.contextLines + 1);
            const contextLines = [];
            for (let i = start; i < end; i++) {
                contextLines.push({ line: i, content: lines[i], current: i === params.line });
            }
            return {
                content: json({ url: params.url, totalLines: lines.length, context: contextLines }),
            };
        }
        catch (err) {
            return errorResponse("getting source", err);
        }
    });
    // --- close_debug_session ---
    server.registerTool("close_debug_session", {
        title: "Close Debug Session",
        description: "Close a debug session and terminate the associated Node.js process. " +
            "Sends SIGTERM first, then SIGKILL after 3s if the process hasn't exited. " +
            "Cleans up all session resources including CDP connection, breakpoints, and scope references.",
        inputSchema: SessionIdSchema,
        annotations: {
            readOnlyHint: false,
            destructiveHint: true,
            idempotentHint: true,
            openWorldHint: false,
        },
    }, async (params) => {
        try {
            await sessionManager.closeSession(params.sessionId);
            return {
                content: json({ sessionId: params.sessionId, closed: true }),
            };
        }
        catch (err) {
            return errorResponse("closing session", err);
        }
    });
    return server;
}
//# sourceMappingURL=server.js.map