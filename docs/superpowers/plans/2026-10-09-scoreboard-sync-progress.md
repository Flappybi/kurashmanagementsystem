# Execution ledger — 2026-10-09-scoreboard-sync.md

Method: inline execution, following the recommendation accepted by the user.
Ruling: neither project has Git metadata; edit the authorized local projects directly and retain this ledger instead of Git workspace/commit scripts.
Pre-flight: protocol is shared by Tasks 2–4; scoreboard points include fractions while management currently accepts only integers. Extend validation to half points without changing winner rules.
Ruling: preserve existing manual ContestOrder controls as a fallback when no sync provider is mounted, to keep local use and existing tests compatible. App mounts the global provider.
Ruling: persist the full prepared session inside the match so publication and acknowledgement can be recovered after reload without a separate non-atomic storage record.

Task 1: complete — protocol validation and queue tests passed. Score inputs accept half points.
Task 2: complete — atomic save, storage failure, stale identity, duplicate/reordered results and advancement tests passed.
Task 3: complete — global provider and manager tests passed, including acknowledgement failure before auto-next.
Task 4: complete — scoreboard state loading, snapshot recovery, outbox and real hook transport tests passed.
Task 5: complete — management 58 tests and scoreboard 4 tests passed; both TypeScript checks and both production builds passed. Both dev servers returned HTTP 200 on 3000/8080. Real two-app provider/hook integration completed an 8-athlete bracket through final, including offline outbox and retry.
Ruling: add optional ownerId to wire sessions to identify invalidated sessions owned by this management after reload. It does not change participant/result identity checks.
Ruling: separate ResultOutbox and ScoreboardManager into testable modules and include a cross-project integration test exercising real providers/hooks.
Ruling: compare result values semantically rather than JSON field ordering because Firebase may reorder object keys.
Browser QA: cua reported no available browser surfaces (apps=[], browsers=[]). No visual or real Firebase write test is claimed.
Final review: independent read-only reviewer found legacy migration, reserved descendant reset, and transient storage retry issues. All received regression tests, observed failing, then were fixed. Added fatal-load guard so unreadable local data never clears a remote session.
Ruling: explicit legacy replacement is offered in management, with local snapshot backup and conditional transaction. Existing live v1 sessions remain protected. Read-only real Firebase check confirmed a legacy liveMatch payload; no remote writes were performed during implementation QA.
Ruling: permanent initial storage/recovery errors block synchronization; transient write errors remain retryable.
Ruling: the final branch skill has no applicable Git integration action because neither project is a Git repository. Keep authorized changes directly in both local projects.
Final lint: all changed scoreboard integration/component files passed targeted ESLint. Whole-project lint remains failing in inherited src/components/ui/command.tsx (empty interface), src/components/ui/textarea.tsx (empty interface), and tailwind.config.ts (require-style import), plus seven inherited fast-refresh warnings.
Final limitations: no browser surfaces available for visual QA; Firebase liveMatch read access verified, but real Firebase writes/permissions and end-to-end browser interaction remain untested. Firebase database and its permissions were not changed during QA.
