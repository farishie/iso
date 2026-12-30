# Rev.12 checks

From the project directory, run `node --test tests/*.cjs` for the original modules, viewer entry points and authenticated page transport tests. Node 24 was used. No live account is involved.

The optional `tests/integration/preview-pg.cjs` fixture uses @electric-sql/pglite 0.6.4 in a throwaway development environment. It creates empty tables and mock Auth and Storage functions inside a new in-memory PostgreSQL instance. It exercises both setup scripts, grants, reader restrictions, inactive status, changed revisions, stale uploads, unrelated accounts and access after withdrawal. No production project is contacted.

For browser acceptance testing, use synthetic records and a separate browser profile.

1. On a clean origin, add a three-page PDF with one archived revision. Prepare previews with a test folder. Close and reopen without connecting, inspect every page and check for burned-in UNCONTROLLED COPY.
2. Test zoom, page input, full screen, print media, Ctrl+P, Ctrl+S, context menu, archived revisions, and the date entry dialog. Save a Buddhist calendar date and confirm its Gregorian equivalent. The QMR metadata backup must contain no attachment payloads, including trash.
3. With a different, unprepared hash, ensure no previously generated image is shown. Test a mismatched file selection. For an Office attachment verify a separate PDF companion does not overwrite the original.
4. In an isolated test environment publish two active documents, leaving one draft. Verify an independent viewer profile receives JPEG pages only. Check filters at 390 × 844, withdraw a publication, retry the next page, refresh and sign out.
5. Check the controller readiness counts for missing, unknown and locally prepared files, select across a page boundary, verify the locked selection scope and confirm the Cloud filter stays unavailable until checked. Try the date editor on just one row.
6. Star an item on a 390 px screen, open the second page, rotate it, sign in again and resume. Verify that a second reader cannot see these preferences. Withdraw and refresh, then check the item has disappeared.
7. Run `npm ci`, `npm test`, `npm run build` and `npx wrangler deploy --dry-run`. Only static assets belong in `dist`. Confirm there are no source documents, backups, tests, environment or SQL files.
8. Verify in your own ISO project with actual user roles before rolling out. The browser simulation does not cover your network drive, Storage service implementation, device policies or production permissions.
