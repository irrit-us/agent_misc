"""
Knowdit — minimal AgentFlow graph implementing the paper's Section 3.3 audit loop.

Paper: Knowdit: Agentic Smart Contract Vulnerability Detection with
       Auditing Knowledge Summarization (arXiv:2603.26270)

Nodes map 1:1 to Section 3.3 components:
  3.3.2 KnowledgeMapper      → mapper
  3.3.3 SpecificationGenerator → spec_gen
  3.3.4 HarnessSynthesizer    → harness_synth
  3.3.5 TestExecutor          → executor
  3.3.6 FindingReflector      → reflector

Loop back-edges implement the feedback-driven refinement described in 3.3.1.
"""

from agentflow import Graph, claude

with Graph("knowdit", max_iterations=5, scratchboard=True) as g:
    # 3.3.2 — classify project, query KG, emit (semantic, pattern) pairs
    mapper = claude(
        task_id="mapper",
        prompt="""You are the Knowledge Mapper (Section 3.3.2).

Given the target project below, perform two tasks:
1. Classify it into DeFi business types (Lending, Dexes, Yield, etc.)
2. For each identified business type, query the Knowdit KG to retrieve
   relevant (DeFi semantic, vulnerability pattern) pairs.

Output a JSON array of pairs. Each pair must include:
- semantic: the DeFi semantic name and definition
- pattern: the vulnerability pattern name and root cause
- reasoning: why this pair is relevant to the target

Target project:
{{ target }}""",
        tools="read_only",
    )

    # 3.3.3 — concretize each pair into a 3-state auditing specification
    spec_gen = claude(
        task_id="spec_gen",
        prompt="""You are the Specification Generator (Section 3.3.3).

Given a (semantic, pattern) pair from the Knowledge Mapper, produce a
3-state auditing specification for the target project:

1. INITIAL STATE — invariants after contract setup/deployment
2. PRE-VULN STATE — preconditions before the vulnerability triggers
3. POST-VULN STATE — the violated invariant that encodes the bug

Each state must include concrete variable names and conditions from the
actual Solidity source code.

Semantic-pattern pair:
{{ nodes.mapper.output }}

{% if nodes.reflector.output %}
Prior reflector feedback (regenerate to address issues):
{{ nodes.reflector.output }}
{% endif %}""",
        tools="read_only",
    )

    # 3.3.4 — synthesize an executable Foundry fuzz harness from the spec
    harness_synth = claude(
        task_id="harness_synth",
        prompt="""You are the Harness Synthesizer (Section 3.3.4).

Translate the auditing specification into an executable Foundry fuzz harness:

- Encode INITIAL STATE as a setUp() function
- Translate PRE-VULN and POST-VULN invariants into require() oracles
- Wrap target contract interfaces as Foundry handler functions

The harness must compile and run with `forge test`.

Specification:
{{ nodes.spec_gen.output }}""",
        tools="read_write",
    )

    # 3.3.5 — execute the harness, collect coverage and violation traces
    executor = claude(
        task_id="executor",
        prompt="""You are the Test Executor (Section 3.3.5).

Run the fuzzing harness and report:

1. Whether a violation was triggered (assertion/oracle failure)
2. The full execution trace and state changes if violated
3. Line coverage achieved

Harness to execute:
{{ nodes.harness_synth.output }}

Run: forge test -vvv and report all results.""",
        tools="read_write",
    )

    # 3.3.6 — classify violation, record feedback, route to next action
    reflector = claude(
        task_id="reflector",
        prompt="""You are the Finding Reflector (Section 3.3.6).

Classify the execution result into exactly one of:

- TrueFinding — violation matches the vulnerability pattern; a real bug
- SpecIssue — specification was incomplete or inaccurate; needs regeneration
- HarnessIssue — harness failed to compile or misrepresented the spec
- ExpectedBehavior — contract reverted by design (e.g., onlyOwner check)
- OutOfScope — finding is explicitly excluded by project README/rules

Output JSON with keys: classification, reasoning, severity (if TrueFinding).

Execution result:
{{ nodes.executor.output }}

Specification:
{{ nodes.spec_gen.output }}""",
        tools="read_only",
        success_criteria=[
            {"kind": "output_contains", "value": "TrueFinding"},
        ],
    )

    # --- edges: linear pipeline + loop back-edges (Section 3.3.1) ---
    mapper >> spec_gen >> harness_synth >> executor >> reflector

    # SpecIssue or HarnessIssue → regenerate specification from feedback
    reflector.on_failure >> spec_gen

print(g.to_json())
