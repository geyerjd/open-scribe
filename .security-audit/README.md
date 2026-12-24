# Repository security audit contract

This repository uses a single-repository vulnerability harness. It does not share findings, state, or execution across repositories.

Method sources:

- Cloudflare security-audit-skill pinned at ff8913ca900023b4b50b7d0db54fb9c321d7d29f under the MIT license.
- Cloudflare's Build your own vulnerability harness architecture.
- The installed gstack /cso evidence and sandbox contract.

The harness keeps five stages: recon, focused hunt, adversarial validation, structured output, and an independent source recheck. Persist state under .security-audit/runs/, which Git ignores. Do not commit raw prompts, credentials, source excerpts, or unredacted scanner output.

Run /cso for the scheduled rotation and when a change touches authentication, authorization, secrets, tenant boundaries, payments, uploads, webhooks, infrastructure, dependencies, CI/CD, agent tools, MCP, production data, or privileges. Do not run /cso for every trivial pull request.

The GitHub Security workflow is the mechanical merge gate. Scanner output is candidate evidence. A supported vulnerability still requires an attacker, controlled entry, crossed boundary, concrete impact, and challenged controls.

THREAT-MODEL.md is a draft until the owner reviews entries marked (assumed).
