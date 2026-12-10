# StudiFlow v2 – staging / test deployment
Do not upload over main or deploy until reviewed. GitHub Pages runs only static files and cannot run this Python server.
1. Run Python 3.11+ locally from project folder: `python backend/server.py`.
2. Open http://localhost:8000 (not GitHub Pages).
3. For AI, obtain an authorized Gemini API key. Set GEMINI_API_KEY as a server environment secret (never put it in JS, HTML, GitHub, or chat). Optional GEMINI_MODEL overrides model. Restart server.
4. For public use, deploy the complete project to a host that runs Python, with HTTPS, persistent SQLite storage (STUDIFLOW_DB points to a persistent volume outside web root), STUDIFLOW_HTTPS=1, and PORT from host. Restrict access during testing; add rate limits, verified email/password reset, backups, and security review before public launch. Do not expose this staging server directly to the internet.
5. /api/health reports whether a key is configured, not whether provider requests succeed. Test a real AI request using a non-sensitive sample.
6. Existing local demo remains; cloud account data will be separate. No migration of historic local browser data is automatic. Keep main intact until acceptance.
7. No external AI credential or hosting account was available during implementation. Real provider responses, browser 3D rendering, and all mobile views remain unverified. Password reset is not implemented and should not be presented as operational.
8. Import automatically adds valid detected rows and permits edits. Verify imported amounts/dates against original. The service sends selected documents to Gemini; inform users and avoid sensitive data in testing.
9. Category themes and translations are improved, not exhaustively complete. Hebrew legacy labels still remain in some views. Institution suggestions expanded, not a verified exhaustive list of every institution and program. Free text remains supported.
