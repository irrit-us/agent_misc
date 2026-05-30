# Agent Misc

Collection of miscellaneous items for agents

## Structure

```
.
├── configs/                 # Config file templates
├── instructions/            # Runtime instruction profiles
├── graphs/                  # Agent workflow graphs
├── mcps/                    # Agent MCPs
├── skills/                  # Agent skills
└── README.md
```

## References

### Skills

- [anthropics/skills](https://github.com/anthropics/skills) — claude-api, frontend-design, mcp-builder, pdf, skill-creator
- [trailofbits/skills](https://github.com/trailofbits/skills) — ask-questions-if-underspecified, audit-context-building, c-review, differential-review, gh-cli, modern-python, property-based-testing, semgrep-rule-creator, semgrep-rule-variant-creator, sharp-edges, skill-improver, trailmark
- [pytorch/pytorch](https://github.com/pytorch/pytorch) — skill-writer

### MCPs

- [debugmcp/mcp-debugger](https://github.com/debugmcp/mcp-debugger) — mcp-debugger-node (adapted for nvm multi-version Node.js debugging via V8 inspector protocol)
- [advanced-security/codeql-development-mcp-server](https://github.com/advanced-security/codeql-development-mcp-server) — CodeQL MCP server for LLM-driven query development, AST analysis, and variant analysis

### Tools

- [joernio/joern](https://github.com/joernio/joern) — joern-analysis skill (CPGQL-based static analysis via Code Property Graphs)
