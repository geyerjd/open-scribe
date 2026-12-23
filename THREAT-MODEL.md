# Threat model: Open Scribe
<!-- threat-model-format: 1 -->

Status: Draft for owner review. Entries marked (assumed) come from repository source and policy inspection, not a confirmed owner statement.

## System
Open Scribe is maintained in this repository and is reviewed as an independent security boundary.
Tests, fixtures, generated output, and examples do not ship unless a release workflow explicitly includes them.

## Principals
- P1 External or unauthenticated actor: Controls public inputs, imported content, dependency metadata, and repository-visible data. Trusted for: nothing.
- P2 Authenticated or contributing actor: Includes visitors, users, audio owners, transcription providers, and release operators. Controls: authorized product inputs or proposed source changes. Trusted for: only explicitly authorized actions.
- P3 Operator or release maintainer: Controls deployment settings and approved releases. Trusted for: documented administrative actions, not bypassing audit or tenant boundaries.

## Assets
- A1 Protected system assets: audio, transcripts, account state, provider credentials, and release artifacts.
- A2 Availability and cost controls: Shared capacity, external API spend, and recoverable operator state.
- A3 Supply-chain integrity: Dependencies, GitHub Actions, build artifacts, and release provenance.

## Wanted
- W1 Cross-user, cross-tenant, or unauthenticated access to A1. Where: S1, S2. Why: it breaks an authority boundary. (assumed)
- W2 Injection or unsafe execution that lets P1 or P2 control a privileged sink. Where: S1, S2. Why: it can change code, data, or operator authority. (assumed)
- W3 Secret, dependency, CI, container, or release compromise with a concrete path to A1 or A3. Where: S1, S2. Why: the repository is part of the supply chain. (assumed)
- W4 Resource or spend abuse that one low-trust action can trigger without a bounded control. Where: S1, S2. Why: availability and paid services are assets. (assumed)

## Not wanted
- N1 A checklist deviation with no attacker-controlled entry, crossed boundary, or concrete impact.
  Reason: Hardening advice is tracked separately from vulnerabilities. Source: repository AppSec policy.
- N2 A finding that requires the operator to intentionally grant the attacker the affected authority.
  Reason: Same-principal actions are not boundary violations unless another invariant fails. Source: repository AppSec policy.
- N3 A defect only in non-shipping fixtures or examples.
  Reason: No production reachability. Source: repository AppSec policy.

## Validation
- V1 A finding names the attacker, controlled input, crossed boundary, affected asset, exact source path, and challenged control.
- V2 A confirmed finding includes a bounded test or proof against unmodified source. Scanner output alone is candidate evidence.
- V3 A repair keeps the same security assertion, preserves legitimate behavior, passes native tests, and receives a fresh skeptical review.
- V4 Live production probing, real credentials, destructive operations, and external effects are prohibited without a separate human gate.

## Surfaces
### S1 Application and transcription paths
- paths: web/src/**, packages/**
- reached by: P1, P2, P3
- input: Requests, files, messages, configuration, or source changes controlled by the principals above.
- invariants:
  - I11 Authority checks happen before protected state is read or changed. Enforced under the listed paths. (assumed, owner review required)
  - I12 Untrusted values do not become commands, queries, HTML, paths, or outbound destinations without contextual validation. Enforced under the listed paths. (assumed, owner review required)
- sinks: Identity decisions, durable writes, external requests, tool execution, secret access, and release operations.
### S2 Build and release paths
- paths: scripts/**, .github/workflows/**
- reached by: P1, P2, P3
- input: Requests, files, messages, configuration, or source changes controlled by the principals above.
- invariants:
  - I21 Authority checks happen before protected state is read or changed. Enforced under the listed paths. (assumed, owner review required)
  - I22 Untrusted values do not become commands, queries, HTML, paths, or outbound destinations without contextual validation. Enforced under the listed paths. (assumed, owner review required)
- sinks: Identity decisions, durable writes, external requests, tool execution, secret access, and release operations.

## Global invariants
- G1 GitHub Actions use least privilege and immutable third-party action SHAs. Enforced: .github/workflows/**.
- G2 Secrets do not enter source, logs, artifacts, telemetry, or audit packets. Enforced: .github/workflows/security.yml and repository policy.
- G3 Scanner findings are leads until attacker control, boundary, impact, and challenged controls are established.
- G4 /cso runs on the periodic rotation and on high-risk changes. It does not run on every trivial pull request.
