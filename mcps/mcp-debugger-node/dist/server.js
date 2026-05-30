import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { SessionManager } from "./session.js";
import { CreateDebugSessionSchema, StartDebuggingSchema, SetBreakpointSchema, SessionIdSchema, AttachToProcessSchema, GetVariablesSchema, GetLocalVariablesSchema, GetStackTraceSchema, GetScopesSchema, EvaluateExpressionSchema, GetSourceContextSchema, PauseExecutionSchema, } from "./types.js";
import { listNvmVersions, getCurrentNvmVersion } from "./nvm-resolver.js";
const NoInputSchema = z.object({}).strict();
const sessionManager = new SessionManager();
const scopeObjectIds = new Map(); // sessionId:scopeObjectId → number
let nextScopeRef = 1;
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
export function createServer() {
    const server = new McpServer({
        name: "mcp-debugger-node",
        version: "1.0.0",
    });
    // --- create_debug_session ---
    server.registerTool("create_debug_session", {
        title: "Create Debug Session",
        description: `Create a new Node.js debug session with optional nvm-based Node.js version selection.

This creates a debug session that can be used to launch and debug Node.js scripts. Use nodeVersion to specify which Node.js version to use (e.g. '22', '22.11.0', 'lts/iron'). If omitted, uses the current default nvm version.

Returns the session ID and metadata needed for subsequent debug operations.`,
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
                            nodeVersion: session.nodeVersion || getCurrentNvmVersion(),
                            createdAt: session.createdAt.toISOString(),
                        }, null, 2),
                    },
                ],
            };
        }
        catch (error) {
            return {
                content: [
                    {
                        type: "text",
                        text: `Error creating debug session: ${error instanceof Error ? error.message : String(error)}`,
                    },
                ],
            };
        }
    });
    // --- list_nvm_versions ---
    server.registerTool("list_nvm_versions", {
        title: "List NVM Versions",
        description: "List all Node.js versions installed via nvm. Shows the path and whether each version is the current default.",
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
            return {
                content: [{ type: "text", text: JSON.stringify(versions, null, 2) }],
            };
        }
        catch (error) {
            return {
                content: [
                    {
                        type: "text",
                        text: `Error listing nvm versions: ${error instanceof Error ? error.message : String(error)}`,
                    },
                ],
            };
        }
    });
    // --- list_supported_languages ---
    server.registerTool("list_supported_languages", {
        title: "List Supported Languages",
        description: "List the languages and runtimes supported by this debugger. Currently Node.js/JavaScript only.",
        inputSchema: NoInputSchema,
        annotations: {
            readOnlyHint: true,
            destructiveHint: false,
            idempotentHint: true,
            openWorldHint: false,
        },
    }, async () => {
        const info = [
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
        ];
        return {
            content: [{ type: "text", text: JSON.stringify(info, null, 2) }],
        };
    });
    // --- list_debug_sessions ---
    server.registerTool("list_debug_sessions", {
        title: "List Debug Sessions",
        description: "List all active debug sessions with their state and metadata.",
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
        return {
            content: [{ type: "text", text: JSON.stringify(sessions, null, 2) }],
        };
    });
    // --- start_debugging ---
    server.registerTool("start_debugging", {
        title: "Start Debugging",
        description: `Launch a Node.js script in debug mode and attach the debugger.

This spawns the script at scriptPath using the Node.js version selected during session creation. It connects via V8 inspector protocol and pauses execution at the entry point.

Args:
  - sessionId: Session ID from create_debug_session
  - scriptPath: Absolute path to the Node.js script
  - args: Command-line arguments for the script
  - stopOnEntry: Pause immediately on start (default: true)
  - justMyCode: Skip node_modules/internals in stack traces (default: true)

After starting, use get_stack_trace to see where execution paused, then step_over/step_into/step_out or continue_execution.`,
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
                content: [
                    {
                        type: "text",
                        text: JSON.stringify({
                            sessionId: params.sessionId,
                            state: session?.state,
                            scriptPath: params.scriptPath,
                            paused: frames.length > 0,
                            topFrame: frames[0]
                                ? {
                                    name: frames[0].name,
                                    file: frames[0].file,
                                    line: frames[0].line,
                                    column: frames[0].column,
                                }
                                : null,
                        }, null, 2),
                    },
                ],
            };
        }
        catch (error) {
            return {
                content: [
                    {
                        type: "text",
                        text: `Error starting debug session: ${error instanceof Error ? error.message : String(error)}`,
                    },
                ],
            };
        }
    });
    // --- attach_to_process ---
    server.registerTool("attach_to_process", {
        title: "Attach to Process",
        description: `Attach to a running Node.js process via its debug port.

The target process must have been started with --inspect or --inspect-brk flag.`,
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
                content: [
                    {
                        type: "text",
                        text: JSON.stringify({
                            sessionId: params.sessionId,
                            state: session?.state,
                            attachedPort: params.port,
                        }),
                    },
                ],
            };
        }
        catch (error) {
            return {
                content: [
                    {
                        type: "text",
                        text: `Error attaching to process: ${error instanceof Error ? error.message : String(error)}`,
                    },
                ],
            };
        }
    });
    // --- detach_from_process ---
    server.registerTool("detach_from_process", {
        title: "Detach from Process",
        description: "Detach from a running Node.js process without killing it. The process continues running.",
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
                content: [
                    {
                        type: "text",
                        text: JSON.stringify({
                            sessionId: params.sessionId,
                            state: session?.state,
                        }),
                    },
                ],
            };
        }
        catch (error) {
            return {
                content: [
                    {
                        type: "text",
                        text: `Error detaching: ${error instanceof Error ? error.message : String(error)}`,
                    },
                ],
            };
        }
    });
    // --- set_breakpoint ---
    server.registerTool("set_breakpoint", {
        title: "Set Breakpoint",
        description: `Set a breakpoint at a specific file and line.

The url should be the full file:// URL of the source file. Line numbers are 0-based (matching CDP convention).

Optionally provide a condition expression that, when evaluated, determines whether the breakpoint triggers.`,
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
            return {
                content: [{ type: "text", text: JSON.stringify(bp, null, 2) }],
            };
        }
        catch (error) {
            return {
                content: [
                    {
                        type: "text",
                        text: `Error setting breakpoint: ${error instanceof Error ? error.message : String(error)}`,
                    },
                ],
            };
        }
    });
    // --- step_over ---
    server.registerTool("step_over", {
        title: "Step Over",
        description: "Execute the next statement without stepping into function calls.",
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
            const frames = client.getCachedFrames();
            return {
                content: [
                    {
                        type: "text",
                        text: JSON.stringify({
                            sessionId: params.sessionId,
                            paused: frames.length > 0,
                            topFrame: frames[0]
                                ? {
                                    name: frames[0].name,
                                    file: frames[0].file,
                                    line: frames[0].line,
                                    column: frames[0].column,
                                }
                                : null,
                        }),
                    },
                ],
            };
        }
        catch (error) {
            return {
                content: [
                    {
                        type: "text",
                        text: `Error stepping over: ${error instanceof Error ? error.message : String(error)}`,
                    },
                ],
            };
        }
    });
    // --- step_into ---
    server.registerTool("step_into", {
        title: "Step Into",
        description: "Step into the next function call.",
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
            const frames = client.getCachedFrames();
            return {
                content: [
                    {
                        type: "text",
                        text: JSON.stringify({
                            sessionId: params.sessionId,
                            paused: frames.length > 0,
                            topFrame: frames[0]
                                ? {
                                    name: frames[0].name,
                                    file: frames[0].file,
                                    line: frames[0].line,
                                    column: frames[0].column,
                                }
                                : null,
                        }),
                    },
                ],
            };
        }
        catch (error) {
            return {
                content: [
                    {
                        type: "text",
                        text: `Error stepping into: ${error instanceof Error ? error.message : String(error)}`,
                    },
                ],
            };
        }
    });
    // --- step_out ---
    server.registerTool("step_out", {
        title: "Step Out",
        description: "Step out of the current function to the caller.",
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
            const frames = client.getCachedFrames();
            return {
                content: [
                    {
                        type: "text",
                        text: JSON.stringify({
                            sessionId: params.sessionId,
                            paused: frames.length > 0,
                            topFrame: frames[0]
                                ? {
                                    name: frames[0].name,
                                    file: frames[0].file,
                                    line: frames[0].line,
                                    column: frames[0].column,
                                }
                                : null,
                        }),
                    },
                ],
            };
        }
        catch (error) {
            return {
                content: [
                    {
                        type: "text",
                        text: `Error stepping out: ${error instanceof Error ? error.message : String(error)}`,
                    },
                ],
            };
        }
    });
    // --- continue_execution ---
    server.registerTool("continue_execution", {
        title: "Continue Execution",
        description: "Resume script execution until the next breakpoint or completion.",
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
            // Wait briefly to see if we hit a breakpoint
            await sessionManager.waitForPause(params.sessionId, 2000);
            const frames = client.getCachedFrames();
            const session = sessionManager.getSession(params.sessionId);
            return {
                content: [
                    {
                        type: "text",
                        text: JSON.stringify({
                            sessionId: params.sessionId,
                            state: session?.state,
                            paused: frames.length > 0,
                            topFrame: frames[0]
                                ? {
                                    name: frames[0].name,
                                    file: frames[0].file,
                                    line: frames[0].line,
                                    column: frames[0].column,
                                }
                                : null,
                        }),
                    },
                ],
            };
        }
        catch (error) {
            return {
                content: [
                    {
                        type: "text",
                        text: `Error continuing: ${error instanceof Error ? error.message : String(error)}`,
                    },
                ],
            };
        }
    });
    // --- pause_execution ---
    server.registerTool("pause_execution", {
        title: "Pause Execution",
        description: "Pause a running script to inspect state, set breakpoints, or evaluate expressions.",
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
            const frames = client.getCachedFrames();
            return {
                content: [
                    {
                        type: "text",
                        text: JSON.stringify({
                            sessionId: params.sessionId,
                            paused: frames.length > 0,
                            topFrame: frames[0]
                                ? {
                                    name: frames[0].name,
                                    file: frames[0].file,
                                    line: frames[0].line,
                                    column: frames[0].column,
                                }
                                : null,
                        }),
                    },
                ],
            };
        }
        catch (error) {
            return {
                content: [
                    {
                        type: "text",
                        text: `Error pausing: ${error instanceof Error ? error.message : String(error)}`,
                    },
                ],
            };
        }
    });
    // --- list_threads ---
    server.registerTool("list_threads", {
        title: "List Threads",
        description: "List execution threads. Node.js is single-threaded so this returns a single 'main' thread.",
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
            content: [
                {
                    type: "text",
                    text: JSON.stringify({
                        sessionId: params.sessionId,
                        threads: [{ id: 0, name: "main", state: session?.state }],
                    }),
                },
            ],
        };
    });
    // --- get_variables ---
    server.registerTool("get_variables", {
        title: "Get Variables",
        description: `Get the properties of a variable or scope object.

Use the variablesReference value returned from get_scopes, get_local_variables, or get_stack_trace to drill into object properties, array elements, or scope variables.`,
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
                    content: [
                        {
                            type: "text",
                            text: JSON.stringify({
                                error: `No object found for variablesReference ${params.variablesReference}. The debug session may have resumed.`,
                            }),
                        },
                    ],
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
            return {
                content: [{ type: "text", text: JSON.stringify(variables, null, 2) }],
            };
        }
        catch (error) {
            return {
                content: [
                    {
                        type: "text",
                        text: `Error getting variables: ${error instanceof Error ? error.message : String(error)}`,
                    },
                ],
            };
        }
    });
    // --- get_local_variables ---
    server.registerTool("get_local_variables", {
        title: "Get Local Variables",
        description: "Get all local variables in the current stack frame when execution is paused.",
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
                    content: [
                        {
                            type: "text",
                            text: JSON.stringify({ error: "Not paused — no stack frames available" }),
                        },
                    ],
                };
            }
            // Find the local scope
            const topFrame = frames[0];
            const localScope = topFrame.scopeChain.find((s) => s.type === "local");
            if (!localScope) {
                return {
                    content: [
                        {
                            type: "text",
                            text: JSON.stringify({ error: "No local scope found" }),
                        },
                    ],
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
            return {
                content: [{ type: "text", text: JSON.stringify(variables, null, 2) }],
            };
        }
        catch (error) {
            return {
                content: [
                    {
                        type: "text",
                        text: `Error getting local variables: ${error instanceof Error ? error.message : String(error)}`,
                    },
                ],
            };
        }
    });
    // --- get_stack_trace ---
    server.registerTool("get_stack_trace", {
        title: "Get Stack Trace",
        description: "Get the current call stack when execution is paused. Returns file, line, column, and function name for each frame.",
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
            const frames = client.getCachedFrames();
            const limited = frames.slice(0, params.maxFrames);
            return {
                content: [
                    {
                        type: "text",
                        text: JSON.stringify(limited.map((f) => ({
                            id: f.id,
                            name: f.name,
                            file: f.file,
                            line: f.line,
                            column: f.column,
                        })), null, 2),
                    },
                ],
            };
        }
        catch (error) {
            return {
                content: [
                    {
                        type: "text",
                        text: `Error getting stack trace: ${error instanceof Error ? error.message : String(error)}`,
                    },
                ],
            };
        }
    });
    // --- get_scopes ---
    server.registerTool("get_scopes", {
        title: "Get Scopes",
        description: `Get the scope chain for the current stack frame when execution is paused.

Returns scopes like 'local', 'closure', 'script', 'global', etc. Each scope has a variablesReference that can be used with get_variables to inspect its contents.`,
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
                    content: [
                        {
                            type: "text",
                            text: JSON.stringify({ error: "Not paused — no stack frames available" }),
                        },
                    ],
                };
            }
            const scopes = frames[0].scopeChain.map((sc) => ({
                name: sc.name || sc.type,
                type: sc.type,
                variablesReference: assignScopeRef(params.sessionId, sc.objectId),
            }));
            return {
                content: [{ type: "text", text: JSON.stringify(scopes, null, 2) }],
            };
        }
        catch (error) {
            return {
                content: [
                    {
                        type: "text",
                        text: `Error getting scopes: ${error instanceof Error ? error.message : String(error)}`,
                    },
                ],
            };
        }
    });
    // --- evaluate_expression ---
    server.registerTool("evaluate_expression", {
        title: "Evaluate Expression",
        description: `Evaluate a JavaScript expression in the context of the current paused stack frame.

This allows inspecting variables, calling functions, or computing values using the current scope. For example: 'myVar', 'typeof x', 'JSON.stringify(obj)', 'arr.map(x => x * 2)'.`,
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
            const frames = client.getCachedFrames();
            const callFrameId = frames[0]?.callFrameId;
            const result = await client.evaluate(params.expression, callFrameId);
            return {
                content: [
                    {
                        type: "text",
                        text: JSON.stringify({
                            expression: params.expression,
                            value: result.value,
                            type: result.type,
                            variablesReference: result.objectId
                                ? assignScopeRef(params.sessionId, result.objectId)
                                : 0,
                        }, null, 2),
                    },
                ],
            };
        }
        catch (error) {
            return {
                content: [
                    {
                        type: "text",
                        text: `Error evaluating expression: ${error instanceof Error ? error.message : String(error)}`,
                    },
                ],
            };
        }
    });
    // --- get_source_context ---
    server.registerTool("get_source_context", {
        title: "Get Source Context",
        description: "Get source code around a specific line for context during debugging.",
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
                contextLines.push({
                    line: i,
                    content: lines[i],
                    current: i === params.line,
                });
            }
            return {
                content: [
                    {
                        type: "text",
                        text: JSON.stringify({
                            url: params.url,
                            totalLines: lines.length,
                            context: contextLines,
                        }, null, 2),
                    },
                ],
            };
        }
        catch (error) {
            return {
                content: [
                    {
                        type: "text",
                        text: `Error getting source: ${error instanceof Error ? error.message : String(error)}`,
                    },
                ],
            };
        }
    });
    // --- close_debug_session ---
    server.registerTool("close_debug_session", {
        title: "Close Debug Session",
        description: "Close a debug session and terminate the associated process if running.",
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
                content: [
                    {
                        type: "text",
                        text: JSON.stringify({
                            sessionId: params.sessionId,
                            closed: true,
                        }),
                    },
                ],
            };
        }
        catch (error) {
            return {
                content: [
                    {
                        type: "text",
                        text: `Error closing session: ${error instanceof Error ? error.message : String(error)}`,
                    },
                ],
            };
        }
    });
    return server;
}
//# sourceMappingURL=server.js.map