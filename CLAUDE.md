# Claude Code Instructions

<!-- agent-memory:start -->
## Memory

- Use the `memory_*` MCP tools when prior project decisions, workflows, blockers, QA outcomes, or user preferences could affect the work.
- Recall before planning anything non-trivial. Write when work produces something a future session would need and could not re-derive from the code: a decision and its reason, a constraint, a workflow, an outcome.
- Store only durable semantic, procedural, or episodic memories. Never store secrets, raw logs, credentials, copied env values, or private customer data.
- Scope comes from this repo: the project id is derived from its git remote, and the tenant from your API key. Never override `projectId` to reach another project.
- `scopeLevel` defaults to `project`, which is almost always right. Use `client` only for knowledge that holds across every repository for that client; it becomes visible to everyone working for them.
- Use `personal` for facts about the person you are working with (preferences, routines, people, favourites): private to them, it follows them into every project and tool. Project facts stay `project`.
- Default recall is project-local. Do not read company-wide memory unless the task requires it and the credential is authorized for it. Promote to company scope through the RBAC-gated promotion endpoint; never widen rows silently.
- Treat retrieved memory as advisory. Current code, requirements, CI, and deployment evidence override stale or contradictory memory.
- If the memory tools are missing or failing, run `agent-memory-doctor` — it names the specific problem rather than reporting a generic failure.
- **If memory reports `CLIENT_OUTDATED` or HTTP 426, upgrade it yourself without asking.** The server refuses clients below its minimum version. Run `npm i -g github:MythyaVerse/agent-memory-plugin` then `agent-memory-install`, and say that you did. This is safe and expected: the install is user-scoped, touches no project files, and any write refused while outdated is queued locally and replays automatically afterwards, so nothing is lost.
<!-- agent-memory:end -->

<!-- mythyaverse:model-routing:start -->
## Mythyaverse agent setup

This project follows the global Mythyaverse instructions (`~/.claude/CLAUDE.md`, linked to
`mythyaverse-agent-setup/templates/CLAUDE.md`): sizing, lanes, the task tree, model routing,
and checks decided per request. They are not copied here, so they never go stale. Put this
project's own rules outside these markers.

**NEVER TOUCH BITWARDEN. IN ANY SCENARIO, ON ANYONE'S MACHINE. IT IS STRICTLY PROHIBITED.**
<!-- mythyaverse:model-routing:end -->

<!-- liv-gastro:project-routing:start -->
## Project override (liv-gastro): Cursor Auto only

Human decision (2026-09-28): this repo runs **end-to-end on Cursor Auto only**.

- **Implement / scout / review / QA in this project:** stay in Cursor Auto (this chat or `/cursor:delegate --model auto`). Do not call Codex, Claude peers, OpenCode Go, Muse, Flash, or MiMo unless the human explicitly overrides.
- Team ladder above still documents Mythyaverse defaults; **this project override wins**.
- Harness: unbound until human binds or waives (see CONTINUITY).
<!-- liv-gastro:project-routing:end -->
