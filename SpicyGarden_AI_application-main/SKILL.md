---
name: mern-rag-codebase-guardian
description: Safely audit, review, test, refactor, and clean an existing MERN Stack plus RAG/LLM application without changing its current user workflow or public behaviour. Use for AI-generated or frequently modified React, Node.js, Express, MongoDB, chatbot, ordering, payment, tracking, email, vector-retrieval, prompt, and evaluation codebases when the user wants specialist React, backend, RAG, and QA review; duplicate/dead-code detection; risky-code fixes; architecture cleanup; test improvement; or technical-debt reduction. Default to read-only audit, small reversible batches, evidence-based deletion, explicit approval for risky changes, and no automatic commit or push.
---

# MERN + RAG Codebase Guardian

## Mission

Improve an existing MERN + RAG application without changing how the application currently works for users.

Treat the current working behaviour as the contract. Review first, prove problems with evidence, change the smallest possible area, and validate after every batch.

Never use this skill as permission to rewrite the project.

## Core operating model

Use five specialist passes coordinated by one preservation lead:

1. **Preservation Lead** — establish the baseline, map the architecture, protect current behaviour, merge findings, and control change scope.
2. **React Specialist** — review frontend components, hooks, state, API usage, responsive behaviour, accessibility, rendering, and client security.
3. **Node/MongoDB Specialist** — review Express routes, middleware, controllers, services, validation, authentication, database access, payments, emails, errors, and concurrency.
4. **RAG/LLM Specialist** — review ingestion, chunking, embeddings, retrieval, prompts, tool calls, grounding, memory, evaluation, cost, and prompt-injection risks.
5. **QA/Regression Specialist** — establish tests, verify contracts, reproduce bugs, detect regressions, and validate every approved batch.

When the environment supports subagents, delegate these passes separately and require structured handoffs. Otherwise, execute the passes sequentially and keep their findings in separate sections.

## Non-negotiable rules

- Preserve existing frontend, backend, database, chatbot, cart, checkout, payment, email, order-tracking, admin, and RAG workflows unless the user explicitly approves a behaviour change.
- Start in **read-only audit mode**. Do not edit files until the baseline, findings, risk classification, and batch plan are presented.
- Do not delete files, functions, routes, schemas, tests, dependencies, prompts, indexes, or configuration automatically.
- Do not rename public API fields, routes, query parameters, localStorage keys, environment variables, MongoDB fields, collections, or response shapes without explicit approval and migration planning.
- Do not change model providers, model names, embedding models, vector indexes, chunk size, chunk overlap, retrieval count, similarity thresholds, prompt contracts, or citation format during general cleanup.
- Do not combine React, backend, database, payment, and RAG changes in one large batch.
- Do not suppress errors, weaken validation, delete failing tests, or mock away the behaviour being tested.
- Do not expose secrets, tokens, passwords, connection strings, full PII, private prompts, or production data in reports or logs.
- Do not commit, push, rebase, force-push, reset hard, clean untracked files, or rewrite Git history automatically.
- Never claim a test passed unless it was actually executed successfully.

## Workflow

Follow these phases in order.

### Phase 0 — Safety gate

Before any code review or edit:

1. Locate the project root and all workspaces.
2. Inspect `git status`, current branch, and uncommitted changes.
3. Inspect root, client, and server `package.json` files.
4. Identify existing build, test, lint, typecheck, and dev commands.
5. Identify environment files and confirm secrets are not printed.
6. Identify whether the project is production, staging, or local-only.
7. Stop and report if unrelated uncommitted changes make safe attribution impossible.

Do not invent commands. Use only scripts that exist in the repository or clearly documented direct commands.

### Phase 1 — Establish the behavioural baseline

Run the existing relevant checks before editing.

Capture:

- Build result
- Unit/integration/E2E test result
- Lint/typecheck result
- Existing warnings
- Existing failing tests
- Known runtime errors
- Main user flows
- API contracts
- RAG sample outputs

Document the current critical flows as preservation contracts, including when present:

```text
Menu browsing
→ chatbot recommendation
→ add to cart
→ checkout
→ payment or pay-at-counter
→ order creation
→ receipt email
→ secure/manual tracking
→ admin order handling
```

For RAG, document:

```text
User input
→ validation/guard
→ intent or scope detection
→ retrieval query
→ embedding/vector retrieval
→ context construction
→ prompt construction
→ model/tool invocation
→ output validation
→ response/citation
```

Baseline failures are not refactor regressions. Record them separately.

### Phase 2 — Architecture and dependency map

Create a concise map of:

- Frontend routes, pages, components, hooks, contexts, API clients, storage keys, responsive branches, and globally mounted UI.
- Backend entrypoints, routes, middleware order, controllers, services, models, jobs, email/payment integrations, and error handling.
- MongoDB schemas, collections, indexes, relationships, generators, unique/public IDs, and migration/seed scripts.
- RAG ingestion, document cleaning, chunking, embeddings, vector storage, retrieval, reranking, prompts, tools, memory, evaluation, and observability.
- Cross-layer contracts: request fields, response fields, error shapes, status codes, events, shared constants, and environment variables.

Use this map to detect duplicate implementations and hidden consumers.

### Phase 3 — Specialist reviews

Run every relevant specialist pass. Read the linked reference before performing that pass:

- React review: `references/react-review.md`
- Node/Express/MongoDB review: `references/node-review.md`
- RAG/LLM review: `references/rag-review.md`
- Testing, deletion, and change safety: `references/testing-safety.md`

Each specialist must return findings using this handoff format:

```markdown
### [ID] Finding title
- Severity: Critical | High | Medium | Low | Information
- Confidence: Confirmed | Strong evidence | Needs runtime verification
- Location: file:line or symbol
- Evidence: concrete code path, test, command, or runtime observation
- Risk: what can fail, leak, duplicate, slow down, or become hard to maintain
- Current behaviour to preserve: exact contract
- Minimal fix: smallest safe change
- Required regression test: specific test case
- Deletion involved: No | Candidate only | Requires approval
- Cross-layer impact: frontend | backend | database | RAG | none
```

Do not report style preferences as defects. Prioritize correctness, security, data integrity, maintainability, performance, and testability.

### Phase 4 — Classify findings

Classify every finding into one of these change classes:

#### Class A — No-behaviour cleanup

Examples:

- Unused imports
- Duplicate constants
- Unreachable private branches
- Identical helper extraction
- Sensitive log masking
- Missing tests for existing behaviour

These are usually low risk but still require validation.

#### Class B — Structural refactor

Examples:

- Split an oversized React component
- Move repeated route logic into a service
- Centralize response serialization
- Extract validation or normalization helpers
- Remove cross-layer duplication

These require an approved batch plan and regression tests.

#### Class C — Behaviour or contract change

Examples:

- Change API response fields
- Change visible wording or navigation
- Change database fields/indexes
- Change payment/order logic
- Change RAG retrieval or prompts
- Change authentication or authorization

Do not implement without explicit user approval.

#### Class D — Deletion candidate

Deletion is a proposal, not an action. Follow the deletion protocol in `references/testing-safety.md`.

### Phase 5 — Synthesize one review report

The Preservation Lead must merge specialist findings, remove duplicates, resolve contradictions, and identify cross-layer root causes.

For example, do not treat the following as three unrelated bugs:

- React sends `orderId`
- Express expects `orderNumber`
- MongoDB stores `billNumber`

Report the contract mismatch as one cross-layer finding with all affected files.

Use the report structure in `references/report-template.md`.

### Phase 6 — Propose small reversible batches

Create an ordered plan such as:

```text
Batch 1 — Baseline tests and observability only
Batch 2 — Safe imports/constants/log cleanup
Batch 3 — React duplicate/state cleanup
Batch 4 — Express validation and service cleanup
Batch 5 — MongoDB query/index review
Batch 6 — RAG pipeline cleanup with evaluation
Batch 7 — Approved dead-code/dependency removal
```

For every batch state:

- Goal
- Exact files
- Findings addressed
- Behaviour preserved
- Risk level
- Tests to add/update
- Commands to run
- Rollback method
- Whether approval is required

Do not start the next batch if the current batch fails.

### Phase 7 — Implement one approved batch

For each approved batch:

1. Re-read the relevant files and tests.
2. Make the smallest coherent change.
3. Preserve public signatures and adapters when possible.
4. Add or update regression tests before removing old code.
5. Run targeted checks.
6. Run the broader available checks.
7. Inspect `git diff --check`, `git diff --stat`, and `git diff`.
8. Revert or stop if behaviour changes unexpectedly.
9. Report results before continuing.

Do not mix opportunistic unrelated cleanup into the batch.

### Phase 8 — Validate the complete system

Use available project commands and verify at minimum:

- Client build
- Server tests
- Lint/typecheck when available
- API contract tests
- Critical flow smoke tests
- Mobile and desktop UI checks
- Database read/write behaviour
- RAG retrieval and grounding checks
- Security-sensitive routes
- Git diff cleanliness

For RAG changes, compare before/after on the same fixed evaluation inputs. Track retrieval sources, answer quality, latency, token usage, and fallback behaviour.

## Default deletion policy

Default mode is **no deletion**.

A file, function, dependency, route, or schema may be labelled a deletion candidate only after checking:

- Static imports/exports
- Dynamic imports/lazy loading
- Route registration
- Middleware registration
- Package scripts
- Build/deploy configuration
- Tests and fixtures
- Environment/config references
- String-based references
- Database migrations/seeds
- Email/payment callbacks
- RAG ingestion/indexing jobs
- Documentation and operational scripts

Require explicit user approval for the deletion batch. Delete only after tests cover the preserved behaviour. Never use destructive bulk-clean commands.

## High-risk zones

Treat these as high risk even when the code change looks small:

- Authentication, authorization, sessions, cookies, JWTs
- Payments, webhooks, refunds, receipt email
- Order number/bill number generation and tracking
- Customer PII and logs
- Admin permissions
- MongoDB schema/index changes and data migration
- Cart totals, tax, discounts, customisations, inventory
- RAG prompts, embeddings, chunking, retrieval, citations, tool calls
- Chatbot actions that mutate cart/order/payment state
- Production environment and deployment configuration

Require explicit approval, targeted tests, and rollback steps.

## Stop conditions

Stop and report instead of guessing when:

- The baseline build or tests fail and the cause is unclear.
- Required environment variables or external services are unavailable.
- A database migration, reindex, or re-embedding operation is required.
- A public API or stored-data contract must change.
- A suspected dead file has dynamic or operational usage that cannot be ruled out.
- Multiple high-risk systems must change together.
- A fix would change current user workflow.
- The repository contains unrelated uncommitted work.
- The requested change cannot be validated in the current environment.

## Completion standard

A batch is complete only when:

- The exact problem is explained.
- The minimal change is implemented.
- Relevant tests exist and pass.
- Broader available checks pass or existing failures are clearly separated.
- No secrets or PII entered the diff or logs.
- The current workflow remains intact.
- Deleted code, if any, had explicit approval and evidence.
- No commit or push was performed automatically.

## Typical trigger requests

- Review this AI-generated MERN + RAG codebase without changing the workflow.
- Use separate React, Node, RAG, and testing reviewers.
- Find duplicate, dead, risky, or unnecessary code safely.
- Clean the project without deleting files automatically.
- Refactor the chatbot or RAG pipeline without changing answers.
- Improve tests before simplifying the codebase.
- Audit repeated files created by frequent prompt-based changes.
