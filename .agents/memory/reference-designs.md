---
name: reference-designs
description: Recall before designing the gateway or harness or deciding what to borrow from another project.
metadata:
  type: reference
  scope: Design of nl-gateway and nl-node
  status: active
  last_verified: 2026-12-07
---

Use sub2api as the primary gateway reference and New API for a second comparison. Ory Kratos is a supplementary reference for session and recovery mechanics. The inspected revisions and what each informed are in the [gateway trust design](../../docs/design/0002-gateway-trust-and-admin.md#1-what-to-learn-from-the-references), approved by the user on 2026-12-05. For the harness, the user named Claude Code, Codex, and pi as useful examples, and on 2026-12-07 FreeHand (microsoft/FreeHand, MIT), which the user called the newest open-source minimal agent and a very strong one. It was read at commit 608160a (2026-12-06) with its paper (arXiv 2612.02442); what it showed, including where it loses, is in [0005](../../docs/design/0005-tools-ledger-context-surgery-presets.md), section 3.5. Prompt design learns from Claude Code's prompts; NL's prompts are English and the system prompt states the reply language, and no tool's prompt carries a workflow requirement as many of Claude Code's do (M1 in [[architecture-invariants]], user, 2026-12-07).

**How to apply:** Keep source checkouts in gitignored `.ref/` for reading. Learn patterns, not application code: NL's gateway and harness implementations are Rust. Check the license before reusing anything beyond a design idea (E8 in [[architecture-invariants]]).

**Evidence:** User direction on 2026-11-16, the request on 2026-12-03 to clone sub2api, New API, and similar projects to `.ref/`, and the request on 2026-12-07 to pull FreeHand there; the gateway proposal cites the inspected sources.

**Recheck when:** The user changes the references or a design depends on behavior at a different revision.
