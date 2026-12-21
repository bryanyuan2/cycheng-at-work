# FR-9 Build and deploy (P1)

> Priority: P1 · Milestone: M4 (CI checks in M2) · Depends on: FR-13 · Main directory: root CI configuration

**Requirements**

- A push to the main branch makes GitHub Actions build the site and deploy it to GitHub Pages.
- Data validation runs before the build. CI also runs the type check, lint, every unit and component test of every workspace, the locale key consistency check and the AC ownership check; it is set up in W0, before automatic deployment.
- CI is the gate for merging to main: it runs on every PR and every push to main, and a PR cannot merge when any check fails. This is enforced by branch protection on main (required status check, and the branch must be up to date before merging), which the owner sets up on GitHub.

**Acceptance criteria**

- AC-9.1: After a push the site updates automatically, within 10 minutes.
- AC-9.2: When the build or data validation fails, the live version is not overwritten.
- AC-9.3: CI runs on pull_request and on pushes to main, and its steps include the type check, lint, every unit and component test of every workspace, locale key consistency and the AC ownership check; a deliberately failing unit test in any workspace makes CI fail.
