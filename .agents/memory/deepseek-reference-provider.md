---
name: deepseek-reference-provider
description: Recall before designing or implementing anything that calls a language model, web search or fetch, speech recognition, or speech synthesis, before designing the tool system, or when choosing which provider to build for first.
metadata:
  type: project
  scope: Provider interfaces in the node and the model proxy in the gateway
  status: active
  last_verified: 2026-12-07
---

NL is designed around the DeepSeek API. The main model is the one the user named "DeepSeek V4.1 Flash". The user also plans to use DeepSeek's official search and fetch APIs and its speech-recognition and speech-synthesis APIs. Integrating them is later work, not a current task.

What DeepSeek's documentation said when read on 2026-11-18:

- The API comes in three formats: Chat Completions, an Anthropic-compatible `/messages`, and a Responses-compatible API. The pages name the models `deepseek-flash` and `deepseek-v4-pro`; which id the user's "V4.1 Flash" maps to is not confirmed.
- Tool use works in thinking and non-thinking mode (since V3.2). Strict schemas are a beta on the `/beta` base URL, with schema limits listed in the tool-calls guide.
- Forcing a tool call (`tool_choice` `any` or a named tool, in the Anthropic format) works only in non-thinking mode; in thinking mode with only client tools it returns HTTP 400.
- No format supports deferred tool loading, `tool_reference` blocks, or client-side tool search, and tool definitions cannot be added mid-conversation. Every format accepts `system` messages mid-conversation; only the Anthropic and Responses formats accept inserted tool-call messages.
- Web search and URL reading are server tools: `deepseek_web_search` and `deepseek_read_url` in the Anthropic format, `web_search` in the Responses format and only with `deepseek-v4-pro`.
- `cache_control` is ignored, because caching is automatic. The Responses format ignores `parallel_tool_calls` and silently ignores unsupported parameters.
- The pages say nothing about streaming tool-call arguments or about several tool calls in one Chat Completions response.

Read on 2026-12-06 (https://api-docs.deepseek.com/quick_start/pricing, https://api-docs.deepseek.com/guides/kv_cache): `deepseek-flash` (DeepSeek-V4.1-Flash-1017) and `deepseek-v4-pro` (DeepSeek-V4-Pro-0813) both have a 1M context and at most 384K output. Peak prices per 1M tokens: Flash $0.006 cache hit, $0.30 miss, $1.20 output; Pro $0.044, $1.32, $3.96; off-peak is half, and peak is 01:00-04:00 and 06:00-10:00 UTC on weekdays other than Chinese public holidays. The cache is on by default, matches whole prefix units only (made at the end of each user input and model output, and at fixed intervals in long ones), is best effort, and is cleared typically a few hours to a few days after last use; no lifetime, unit size, or per-key scope is stated. Usage reports `prompt_cache_hit_tokens` and `prompt_cache_miss_tokens`. NL's cache rules build on these figures ([docs/design/0003](../../docs/design/0003-modules-entries-and-context-tools.md), 4.7).

Measured by others (read 2026-12-07): the FreeHand paper (arXiv 2612.02442, Table 7) ran a self-hosted DeepSeek V4.1 Flash on Terminal-Bench 4 for 5 rounds. DeepSeek's own harness, deepseek-ai/deepseek-harness 0.2.2rc2, scored 28.9% and FreeHand's bash-only harness 23.8%, the rounds spreading by 6 to 7 points, while FreeHand beat every first-party harness with frontier models; the paper counts the Flash result as qualitative. NL has not read DeepSeek's harness (the paper cites release dsh 0.2.3-alpha.2, 2026-11-22).

**Why:** The user's choice, stated on 2026-11-16. The user gave no reasons. The documented facts above shaped the tool system: DeepSeek has no native tool search, and NL calls every tool beyond the core through tool_use on every provider (M6, [[tool-system]]).

**How to apply:** Build each provider interface for DeepSeek first, behind the interface that E5 in [[architecture-invariants]] requires. Size the harness for a small, fast main model: few tools, plain instructions, short prompts. A minimal harness that wins with frontier models may lose with it, as FreeHand's did, so measure before making one the default. The speech APIs and the open items above (argument streaming, parallel calls) are unverified; read the documentation of the version in use when the work starts, and do not write calls from memory (E8).

**Evidence:** User statement in conversation, 2026-11-16. https://api-docs.deepseek.com/guides/tool_calls/, https://api-docs.deepseek.com/guides/anthropic_api, and https://api-docs.deepseek.com/guides/responses_api, read 2026-11-18. https://arxiv.org/abs/2612.02442, read 2026-12-07.

**Recheck when:** The integration work starts, DeepSeek changes its models or APIs (in particular if it adds tool search or deferred loading), or the user names another main provider.
