# Big Three Review Command

Run the Big Three code review agents (implementation-reviewer, security-engineer, test-engineer) in parallel against all uncommitted changes. No arguments required — just run `/big-review`.

## Usage
```
/big-review [optional description of what was implemented]
```

## What It Does

1. **Detects the changed scope** — `git diff --name-only` and `git diff --cached --name-only` to identify all modified and new files since the last commit (or against a base branch).
2. **Launches three Agent Manager worktree sessions in parallel:**

   | Agent | Focus | What it reviews |
   |-------|-------|-----------------|
   | `implementation-reviewer` | Correctness & architecture | Implementation matches intent, follows codebase conventions, type safety, no `any`, strict mode, British English in UI copy, no `Math.random`/MD5/SHA-1/bare `@ts-ignore` |
   | `security-engineer` | Security & threat surface | OWASP Top 10, authz bypass, injection (CSV, script, SQL), XSS, auth/session logic, secrets exposure, data exfiltration paths, rate limiting gaps |
   | `test-engineer` | Test coverage & quality | Missing edge cases, untested error paths, mock accuracy vs real code, assertion quality, gap analysis between implementation and tests |

3. **Each agent:**
   - Runs in an isolated git worktree (no changes to the working tree)
   - Reads the changed files identified in step 1
   - Runs `npm run lint` and `npm test` to verify current state
   - Produces a review report only — does NOT modify any implementation files
   - Reports findings with severity (blocking / minor / informational)

4. **Synthesises the three reports** into a single summary with:
   - Combined findings table (sorted by severity)
   - Per-agent verdicts (Pass / Needs revision / Blocked)
   - Overall recommendation
   - Handoff options for the user

## Pre-flight (before launching agents)

- `npm run lint` — must be 0 errors on new/modified files
- `npm test` — baseline established (pre-existing failures noted, not blocking)
- `git diff --stat` — summary of changed files to scope each agent

## Agent Prompts

Each agent receives:
1. The list of changed files (from `git diff --name-only`)
2. The `git diff` output for those files
3. The implementation description (from the command argument)
4. Instructions to produce a report only — no file modifications

### implementation-reviewer prompt
```
Review the following changes to Happy House Bills (TallyDuo).
Changed files: <file list>
Implementation description: <description>

Review for: correctness vs intent, architecture conventions, type safety (no any, strict mode), no Math.random/MD5/SHA1, no bare @ts-ignore, British English in UI copy, accessibility (semantic HTML, ARIA), performance (debouncing, memoisation). Run npm run lint and npm test. Produce a review report with findings table (severity: blocking/minor/informational). Do NOT modify any files.
```

### security-engineer prompt
```
Review the security posture of the following changes to Happy House Bills (TallyDuo).
Changed files: <file list>
Implementation description: <description>

Review for: OWASP Top 10, authz bypass, injection (CSV, script, SQL, path traversal), XSS, auth/session logic, secrets exposure, data exfiltration paths, rate limiting gaps, provenance immutability. Reference docs/SECURITY_HARDENING_PLAN.md and docs/LOGGING_AUDIT_STRATEGY.md for the security spec. Produce a security review report with findings table (severity: blocking/minor/informational). Do NOT modify any files.
```

### test-engineer prompt
```
Review the test coverage for the following changes to Happy House Bills (TallyDuo).
Changed files: <file list>
Test files: <test file list>
Implementation description: <description>

Run the relevant test files. Review for: missing edge cases, untested error paths, mock accuracy vs real code, assertion quality (behaviour not implementation), gap analysis between implementation and tests. Identify tests that pass but test wrong behaviour. Produce a test coverage report with findings table (severity: blocking/minor/informational). Do NOT modify any files.
```

## Output

Present a synthesised summary:

```markdown
# Big Three Review: <description>

**Date:** <today>
**Changed files:** <count> files

## Verdicts
| Agent | Verdict |
|-------|---------|
| Implementation Reviewer | Pass / Needs revision / Blocked |
| Security Engineer | Pass / Needs revision / Blocked |
| Test Engineer | Pass / Needs revision / Blocked |

## Findings (by severity)
| # | Agent | File | Issue | Severity | Suggested fix |
|---|-------|------|-------|----------|---------------|
| 1 | ... | ... | ... | blocking | ... |

## Recommendation
<one-paragraph overall assessment>

## Next Steps
- [ ] Fix blocking issues and re-run /big-review
- [ ] Promote to 03-ready-for-review (if all Pass)
- [ ] Deep-dive with /run-agent security-engineer (if security concerns)
```

## Bypass

- `--no-security` — skip security-engineer (non-security changes only)
- `--no-tests` — skip test-engineer (trivial changes, no new logic)
- `--no-impl` — skip implementation-reviewer (test-only changes)

## Examples
```
/big-review added provenance schema fields, Splitwise CSV import, and export verification flow
/big-review added export verification flow --no-tests
/big-review fixed typo in settings.vue --no-security --no-tests --no-impl
```