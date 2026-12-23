# TabMind security

## Reporting a concern

Use [GitHub private reporting](https://github.com/yashcodesit/TabMind/security/advisories/new)
if enabled. Otherwise, open an issue requesting a private contact channel without
including sensitive details. Include the TabMind version, browser name and version, operating
system, installation type and a synthetic example. Omit real browsing data,
screenshots with personal information and server pairing codes.

## Privacy controls

Start with title-only previews and grant individual websites only when needed.
Site access persists across browser sessions. Background scans cover eligible
tabs across windows even when grouping is manual. Disable background scanning
to restrict page extraction to popup use. Disabling caching prevents new snapshots.
Snapshots expire after 30 minutes. TabMind rejects expired entries on read and
sweeps them during subsequent scans, so inactive sessions can retain expired bytes.

Strict privacy disables page reads and the Python adapter, uses generic names
for new groups and ignores project hints during previews. Your browser still supplies
tab titles and URLs for eligibility and local matching. Disable automatic grouping
and matching separately to prevent automatic changes. Existing tab groups
remain under your browser’s control and may sync. Text masking and sign-in detection
are best effort. Exclude sensitive websites before granting access.

Use **Grouping preferences → Privacy and website access** to remove site grants,
protect websites from reloads or clear extension data. Clearing removes preferences,
pairing, snapshots, up to five Undo records per window and website permissions.
Browser history and native groups are unaffected. Save work before a repair or reload.

## Local Python service

The standalone ZIP excludes Python. Use Python 3.12 and install the runtime with
`python -m pip install --require-hashes -r backend/requirements.lock`.
Use `backend/requirements-dev.lock` for tests. Run `python -m backend.app` in a
private terminal on a trusted device. Keep the server on loopback. Do not forward
its port or publish terminal output. Restart it to rotate the pairing code.
The extension verifies a server proof before sending a signed request. Local HTTP
does not provide transport encryption or protect a compromised operating system.
Only use synthetic examples with offline API documentation.

## Maintaining releases

- Regenerate both locks using the uv commands in their headers after reviewing changes
  to the inputs. Run `python release/audit.py`, `python -m pytest backend/tests`,
  `node --test tests/*.test.mjs`, `python release/build.py` and `python release/verify.py`.
- With puppeteer-core available to Node, set PACK to an absolute extension directory
  and CHROME to the Chrome binary. Run the check-chrome, check-permissions and
  check-site scripts in release using Node. Set SCREENSHOT_DIR to dist for local checks.
- Enable GitHub private reporting, secret scanning and push protection where available.
  Protect main, production and release tags. Require review of workflow changes and
  allow the release job to update production. Keep immutable releases enabled to lock new tags and assets.
  Verify a published archive with `gh release verify-asset v1.6.1 TabMind.zip --repo yashcodesit/TabMind`,
  substituting the appropriate version. CI runs Gitleaks on Git history before publication.
  This check runs after a push. It cannot prevent the initial push of a secret.
- After deployment, verify the response headers against vercel.json on the public site.
  For a suspected release incident, suspend publication, preserve build identifiers,
  revoke affected credentials, investigate in private and publish a verified fixed version.
  Advise affected users to revoke site access, clear data and rotate pairing codes.
