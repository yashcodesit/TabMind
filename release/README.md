# TabMind standalone edition

[Public site](https://tabmind-by-yash.vercel.app/) · [Chrome ZIP](https://tabmind-by-yash.vercel.app/TabMind.zip)

The public demo takes up to 50 manually entered titles. The Chrome ZIP
supports up to 500 eligible tabs. The download includes extension code and
assets. The repository, virtual environment, private data, test output and
Python service are outside the deployment. No tab content is posted to Vercel.

## Automatic deployment

1. Push to `main` or merge a pull request into it. Every push starts
   [Test and publish TabMind](https://github.com/yashcodesit/TabMind/actions/workflows/release.yml).
   The [workflow file](../.github/workflows/release.yml) also supports
   **Run workflow**. Only `main` can update the Vercel site.
2. The read-only build job runs Node 24 tests and Python 3.12 tests on
   Linux. [build.py](build.py) reads the version from
   [manifest.json](../extension/manifest.json), fills the website version
   and builds a ZIP with consistent timestamps and text line endings.
   Bump the manifest version when you want to announce a new extension version.
3. [verify.py](verify.py) checks the public file list, archive integrity,
   manifest, version, download link, module references and browser engine.
   A failed test or check stops publication. The successful build is stored
   as the `tabmind-public` Actions artifact for one day.
4. The publish job downloads that artifact, skips superseded revisions and
   adds `release.json` with the source commit and ZIP SHA-256. It uses
   GitHub's temporary workflow token with contents write access to push only
   the eight static files (including the two evaluation charts) and this metadata under `public/` on `production`.
   Never merge this generated branch into `main` or edit it by hand.
5. Vercel's GitHub integration serves that branch. The workflow compares the
   live revision, ZIP, charts and homepage with the tested files. A failed live check
   reports an error after publication. It does not automatically roll back.

### Versioned GitHub releases

Update the extension and backend versions together and add notes under
`release/notes/vX.Y.Z.md`. Run the [browser checks](../docs/store/README.md)
and wait for the main deployment to pass. From that exact commit create
and push a matching tag. For the first stable release the commands were
`git tag v1.0.0` and `git push origin refs/tags/v1.0.0`.

A tag reruns the tests and rebuilds the ZIP. The release job compares the
tag version, deployed source revision, checksum and Vercel download before
publishing the GitHub release with the ZIP and checksum file. It downloads
both assets for verification. Tag pushes leave the production branch alone.
If verification fails, inspect the logs and existing assets before retrying.
Preserve published versions and issue corrections with a new tag.

### Project settings

The existing Vercel project `tabmind-by-yash` is connected to
`yashcodesit/TabMind`. Its production branch is `production`, framework
is Other, output directory is `public`, and installation is skipped.
System environment variables must be exposed to the build. The ignored build
step is `test "$VERCEL_GIT_COMMIT_REF" != production`. Canceled Vercel builds
for source branches are expected. The build command is shown below.

```sh
test "$VERCEL_GIT_COMMIT_REF" = production && test -f public/TabMind.zip && test -f public/index.html
```

No Vercel token is stored in GitHub. Keep write access restricted and review
workflow changes. Use standard Linux runners and monitor the private repository's
[Actions allowance](https://docs.github.com/en/billing/concepts/product-billing/github-actions)
and [Vercel Hobby limits](https://vercel.com/docs/plans/hobby). The setup
does not require a paid service. Usage beyond included allowances and changes
to account billing settings can affect availability or cost.

### Check a deployment

Open the Actions run for your push and check both jobs. Compare the source
revision and download with your current `main` checkout in PowerShell.

```powershell
$site = "https://tabmind-by-yash.vercel.app"
$release = Invoke-RestMethod "$site/release.json"
$release.commit -eq (git rev-parse HEAD)
Invoke-WebRequest "$site/TabMind.zip" -OutFile "$env:TEMP/TabMind-release.zip"
(Get-FileHash "$env:TEMP/TabMind-release.zip").Hash -eq $release.sha256
```

Both comparisons should return `True`. If publication fails, inspect the
Actions job and Vercel project logs. Check branch permissions and the Git
connection. Vercel may require the source commit author to have project access.
After correcting a transient problem, use **Run workflow** on `main`.
To restore an older release, revert the offending source change through
review and merge it into `main`. This runs all checks again.

## Build from the repository root

```powershell
node --test tests/*.test.mjs
.\.venv\Scripts\python.exe -m pytest backend/tests -q
.\.venv\Scripts\python.exe release/build.py
.\.venv\Scripts\python.exe release/verify.py
```

The script uses Git and the Python standard library. It copies the static
demo, packages the tracked extension files with manifest.json at the ZIP
root, substitutes site/engine.js for the development HTTP client and adapts
instructions for offline use. The browser engine scores sparse words and
phrases and fits K-Means from two deterministic starts. The build inlines
backend/app/ml/topics.json into both copies of the engine. Supported
activity hints enrich TF-IDF. A relative silhouette discount favors fewer
groups when scores are close. Project preferences can supply labels.
The settings, exclusions, tab protection and Undo logic are shared.

Test the unpacked ZIP with Python stopped in a separate Chrome profile.
Preview six titles from the demo, apply the groups and undo. The local build
does not publish anything. Users must replace their extracted files and
reload the extension to update an existing unpacked installation.
