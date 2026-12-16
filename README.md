# Revlyth

![Revlyth repository field guide cover](public/social-preview.png)

Revlyth is a public GitHub repository analyzer by **Deep Datta Chaudhury**. Explore commit activity, language composition, project structure, documentation and maintenance evidence. Open a commit or file to verify a finding. Use the Investigation desk to read a source file at the analyzed commit and follow a question back to its cited lines.

## What changed?

Compare branches, tags or commit SHAs in a public GitHub repository. The Pages dashboard links to **What changed?** above the analyzer. The comparison also has a direct entry point at `changes.html` under the site's project URL.

![Actual comparison result showing the Revlyth snapshot, suggested first file, directory breakdown and evidence table](docs/what-changed.png)

### A 30-second walkthrough

| Time | Action | What to look for |
| --- | --- | --- |
| 0–5s | From the dashboard, open **What changed?** and choose **Try it on Revlyth**. | The badge identifies the bundled snapshot and its UTC capture date. |
| 5–15s | Read the takeaway and expand **How this file was selected**. | There are 18 changed files. Four are under `public/`. The guide suggests `api/main.py` and links to the pinned file. |
| 15–25s | Filter the evidence by `src/` and sort by deletions. | Three paths remain. Each filename opens its source. The summary continues to describe the full comparison. |
| 25–30s | Open **Full GitHub comparison**. | Inspect the same immutable revision range on GitHub. To try your own, enter a repository, base and head and choose **Compare live**. |

### Comparison data flow and limits

- **Bundled snapshot.** The browser reads [the checked-in fixture](public/change-snapshot.json). Captured on 2026-12-07 UTC from the local Git objects with `git diff --name-status` and `git diff --numstat` between a parent and its direct child. [The source comparison](https://github.com/deepgotnochill-cmd/Revlyth/compare/54b5a6f53e33754da17a889b314fd4dcd4f1d5b7...4368341a87b2447ce6ebc3cfc568f45eb5a2fa46) and the fixture record both full SHAs. This example includes generated dashboard and standalone files in the totals.
- **Live.** Anonymous browser requests resolve each ref to a SHA and fetch the first page of GitHub's three-dot comparison. The file list describes differences between the common ancestor and head. Deleted paths link to the common ancestor. Renamed paths display both names and link to the head. Both modes use the same deterministic summarizer.
- **Coverage.** [GitHub's comparison endpoint](https://docs.github.com/en/rest/commits/commits#compare-two-commits) can return at most 300 files. A capped, malformed or missing list is marked incomplete. Unknown line counts display as a dash and are excluded from the known sums. GitHub may report zero for binary changes and omit the patch. Counts alone cannot establish whether a file is binary, how long the work took, its quality or its risk.
- **Reading order.** Count changed paths by top-level directory, using the new path for a rename. Display up to six groups. Prefer a surviving path under `src/`, `api/` or `app/`, then a test or script, then other paths. Break ties alphabetically by full path. This heuristic gives a reproducible starting point and can miss a more informative file in an unfamiliar layout.
- **Optional explanation.** Browsers with an already available on-device LanguageModel may explain the findings using links to the pinned comparison and suggested file. The summary, table and links require no model, backend, downloads or API key. AI prose can be wrong. The analyzer's separate server-backed Investigation desk is unchanged.
- **Failure behavior.** An invalid ref, unavailable repository, network failure or exhausted quota clears the previous comparison and displays an error. The snapshot button and `changes.html#sample` open saved data. The standalone HTML analyzer keeps its existing offline workflow. The comparison requires serving the static files together over HTTP.

## Open the demo

[Launch Revlyth](https://deepgotnochill-cmd.github.io/Revlyth/) to analyze a public repository in your browser. This edition uses anonymous GitHub REST requests and requires no API key. Open Investigation desk, select a source file, and ask a question without signing in. The public demo shares 20 AI review attempts per UTC day.

Download the project and open **Revlyth.html** in a desktop browser. The bundled React report works offline. Enter a public GitHub URL for a fresh report, or choose the Flask or C++ practice shortcut. Press **/** to focus the search field. Hover or keyboard-focus a point in the activity chart to read its date and count.

### Publish the dashboard on GitHub Pages

Place the contents of this folder at your repository root. In **Settings → Pages**, choose **GitHub Actions**. From **Actions**, run **Publish dashboard**. The workflow tests and builds the static dashboard and publishes it on pushes to main or when manually started. Its repository-relative assets support project URLs such as `https://USERNAME.github.io/REPOSITORY/`. The public demo uses GitHub’s anonymous API. For AI answers, run the full stack below.

Use **public/social-preview.png** as the GitHub social preview or upload it as media for the LinkedIn project.

## Explore a project before reviewing it

Open **File explorer** to drill into the project map. Folder bars show indexed descendant file counts for up to twelve immediate folders per level. A partial-tree notice identifies incomplete coverage. **Tooling evidence** links recognized configuration filenames to their exact Git revision. These checks identify configuration files rather than inferring runtime dependencies or versions.

From **Recommendations**, expand the review prompt and choose **Download review as Markdown**. The export includes revision, sample size, observed maintenance signals, and links to tooling evidence. Visual repository navigation was inspired by [RepoMind](https://github.com/403errors/repomind).

From the Overview source list or File explorer, choose a file to open the Investigation desk. **Read pinned source** makes one anonymous GitHub request for the selected text file. Find text locally and open the displayed line range at the analyzed commit. In a package.json file, the desk links recognized build, test, lint and typecheck scripts to unambiguous declaration lines. These are declared commands. Their execution status is unknown. Preparing a test question fills the editor. Submitting the question uses the configured AI service.

### Work with an explanation

Choose a direct answer, a beginner explanation, an execution trace or a test plan. A question like “Explain lines 45–53” gives those lines priority during retrieval. The API accepts ranges of up to 100 lines and checks that the selected excerpts cover them.

Use **Edit your notes** to refine the answer. **Ask a follow-up** prepares an editable question using the first citation and a short excerpt of the original response. The review selector keeps earlier drafts for the selected file in memory. **Save Markdown** exports your draft, the question and links pinned to the report revision. Save your notes before selecting another file, analyzing a new repository or reloading.

The standalone file can read public source with a GitHub connection. Choose **Start notes from these lines** to write and export cited notes without calling the AI service.

## Run the full stack

Install Docker with Compose. From this directory, copy `.env.example` to `.env` and set `POSTGRES_PASSWORD` to a random URL-safe password. Add `OPENAI_API_KEY` to enable explanations. A read-only `GITHUB_TOKEN` increases the GitHub request quota. Use a token restricted to public repository data.

```sh
docker compose up --build
```

Visit **http://localhost:3000**. Nginx serves the Next.js static export and forwards `/api/` to FastAPI. PostgreSQL and the API are on the internal Compose network. Database initialization creates the vector extension and chunk table on first startup. For an existing database, apply `db/init.sql` with a role allowed to create extensions.

## Analyze a repository

1. Enter an HTTPS GitHub repository URL and select **Analyze**.
2. Use Overview for exact-source metrics, UTC commit samples and language-byte proportions.
3. Open File explorer or Documentation to inspect files at the sampled Git revision. Recommendations identify their file evidence and flag incomplete trees.
4. In Investigation desk, choose a text file, ask a question and expand its cited excerpts.

The first screen shows a dated React repository snapshot. Its commit page and root tree are verified against the same revision. Under Analysis scope & sources, review the sample boundaries. Live analyses replace that snapshot only after the GitHub requests succeed.

## Architecture

### Production (GitHub Pages + Cloudflare Worker)

| Layer | Implementation |
| --- | --- |
| Frontend | Static Next.js App Router export (`output: 'export'`), React, strict TypeScript, Tailwind CSS and dashboard styles hosted on GitHub Pages |
| Repository analysis | Browser-to-GitHub REST (`api.github.com`) with pinned revision verification and local source-review fallback |
| AI backend (`#spark`) | Cloudflare Worker (`worker/index.js`) with `AI_LIMITER` rate limiting and Cloudflare Cache API for validated responses |
| AI model | Google Gemini (`gemini-flash-lite-latest`) via `GEMINI_API_KEY` Worker secret — zero PostgreSQL or Render dependency |

### Legacy / Optional Self-Hosted Backend (Render + PostgreSQL)

| Layer | Implementation |
| --- | --- |
| Repository service | FastAPI, Pydantic and HTTPX against GitHub REST (`api/`, `hosted.py`) |
| Retrieval | PostgreSQL 17 and `pgvector`, cosine distance within one file and revision (`db/init.sql`, `api/rag.py`) |
| Models | OpenAI embeddings and chat completions, using server-side `OPENAI_API_KEY` |

The renderer and analysis functions live in `src/`. The Next.js page loads their browser modules. `scripts/assets.mjs` uses Node’s TypeScript erasure to prepare those modules. Next exports the same browser modules for Pages and Docker.

## Trace a question across files

Open the Investigation desk, choose the primary file, then use **Find imports** to suggest related files. You can also add a test or another file directly. Select up to two related files and ask a question such as “Where does the value passed to parseInput come from?” The desk can trace the flow, check assumptions or propose an integration test. Select a numbered reference to open its exact excerpt and follow the link to the pinned GitHub revision. Follow-ups restore the files and include a short, editable summary of the preceding exchange. Export the notes as Markdown before switching the primary file.

Import suggestions use literal relative JavaScript, TypeScript and Python references. This is a text search, so dynamic imports, aliases and ambiguous paths may be missed. When the static snapshot is incomplete, **Find imports** can request that commit's tree from GitHub. Only matched, eligible files become suggestions. A symbol appearing in two files is a lead to inspect, not proof of a runtime call.

For multi-file questions the browser ranks at most six excerpts by imports, shared identifiers, named symbols and the question. An explicit line range targets the primary file. The hosted API receives the revision, question and spans, then reads those paths again at that revision. It sends up to 12,000 source characters in one chat request before any bounded retry. Every returned point must reference an excerpt and all files must be covered. The browser compares the returned excerpts with its own copy. If verification fails or the model is unavailable, an eligible device model or a labeled source comparison can still show the evidence. Matching citations cannot prove the interpretation is correct.

For single-file questions, try a backtick-quoted identifier or a call like `parseInput()`. Exact matches prioritize the declaration and nearby uses before semantic retrieval. This works without embedding a new file when the identifier is found.

## Evidence and limits

- Repository counts and language totals reflect GitHub at retrieval time. Open items include open issues and pull requests. Watchers means subscribers.
- Live history includes at most 100 default-branch commits. The chart counts retrieved commits per UTC day in a selectable window. A zero means zero in the sample. It cannot establish repository-wide inactivity.
- Tree reads are pinned to the sampled head, capped at 5,000 paths and marked partial when truncated. Empty repositories have no revision. File-presence rules recognize naming conventions and do not assess test coverage or documentation quality.
- The featured snapshot includes 30 commits and root-level paths. Source endpoint URLs are in `public/featured.json`.
- Successful reports are cached for five minutes with bounded process memory. Failed requests are retryable. A repository that becomes private may remain in the cache until expiry.
- File overviews and explicit ranges use one chat request with pinned text. Long overviews sample declarations, so a summary may omit details. For other questions, Revlyth sends chunks and the question for embedding together on first use. It stores chunk vectors by repository, revision and path, then retrieves up to four excerpts. Source is never executed. The server checks excerpt IDs and explicit line references. Always compare an interpretation with the cited code.
- A short provider rate limit gets one bounded retry. Quota failures and long retry windows skip the retry. A failed or unavailable AI service triggers a labeled browser review using already loaded lines or the pinned GitHub file. This mode finds declarations, terms and exact ranges without generating explanations. It requires access to GitHub unless the file is already open. If the source is unavailable, Revlyth reports that and shows no new citations. Identical successful AI questions reuse the editable answer until the file changes.
- Browsers with an available Prompt API model can generate a second opinion on-device from the pinned evidence. Select **Use on-device AI** to skip the hosted request. When hosted AI is unavailable, an already installed browser model is tried automatically. Downloading a model requires an explicit click and may consume several GB. The browser checks line references against supplied excerpts, but cannot certify the model’s interpretation. **Review source without AI** skips both models. On supported literal CommonJS imports, **Plan tests** also works without either model.
- Supported UTF-8 source files are limited to 60 KB and 128 overlapping chunks. AI requests have per-process concurrency and request limits. Code explanations require a configured backend.

## Development

Use Node 22.14+ and Python 3.11+. Create a virtual environment and install the dependencies.

```sh
python -m pip install -r requirements.txt
python -m uvicorn api.main:app --reload --env-file .env
```

Set `NEXT_PUBLIC_API_URL=http://localhost:8000` in `.env.local` and run:

```sh
npm ci
npm run dev
```

For retrieval during local development, also export `DATABASE_URL` for an initialized PostgreSQL instance. Configure `CORS_ORIGINS` as a comma-separated list of frontend origins. Next.js uses `NEXT_PUBLIC_API_URL` at build time. Leave it empty for anonymous GitHub analysis with AI disabled.

## Tests and builds

```sh
python -m unittest discover -s tests
npm test
npm run typecheck
npm run build
```

For a Pages build, set `REVLYTH_BASE_PATH=/Revlyth` before `npm run build`. Leave it unset when serving at the domain root.

## API

The Docker Compose gateway exposes the API at `http://localhost:3000/api`. Append the routes below to that base URL. For interactive documentation with Uvicorn running directly on port 8000, open `http://localhost:8000/docs`.

| Method and route | Payload | Result |
| --- | --- | --- |
| GET /health | — | Service status |
| POST /analyze | `{"url":"https://github.com/pallets/flask"}` | Typed repository report |
| POST /explain | Repository URL, revision SHA, indexed path and question | Explanation and cited excerpts |

Example analysis request:

```sh
curl -X POST http://localhost:3000/api/analyze -H "Content-Type: application/json" -d '{"url":"https://github.com/deepgotnochill-cmd/Revlyth"}'
```

For `POST /explain`, send `url`, `revision` (the full `head` from the analysis response), `path` (a returned source-file path), and `question`. A successful answer includes `sources` with the file path, line range, excerpt and GitHub link.

Keep `OPENAI_API_KEY`, the optional `GITHUB_TOKEN`, and database credentials in the backend environment. The Pages build reads public GitHub data directly. Its network requests are visible in browser developer tools and carry no private token.

FastAPI provides the full schemas at `/docs`. GitHub requests go only to the fixed REST host and reject redirects. Tokens remain on the server. For internet-facing AI deployments, place authentication, HTTPS and shared quotas at the ingress, set provider spending limits and schedule retention for older `code_chunks`. The bundled Compose configuration binds the web port to loopback.

## Legacy: Private AI review on Render (FastAPI + PostgreSQL)

[Start the Render deployment](https://render.com/deploy?repo=https://github.com/deepgotnochill-cmd/Revlyth). The blueprint deploys the Python API and PostgreSQL with pgvector in Singapore. Enter your own OpenAI key in Render's secret field. The hosted workspace uses the username **deep** and the generated **REVIEW_PASSWORD** from your service environment. Open the web service's HTTPS URL and sign in to analyze your repository and ask questions under Investigation desk. The health check and POST /public/explain are public. The public route accepts the same JSON as /api/explain, and reserves a PostgreSQL quota slot before model calls. PUBLIC_AI_DAILY_LIMIT configures the shared daily attempt limit (default 20, zero pauses access). Failed provider calls count toward this limit.

The free web service can sleep when idle and the free database expires after 30 days. Model calls use your provider account. Review plan details before enabling a paid service.

### Ask what could be improved

In the public dashboard, open **Recommendations → Prepare an AI review prompt** for a copyable prompt with revision-specific evidence. For a private model-generated answer, run this PowerShell example after the Render workspace is deployed. Replace the origin with the actual service URL. PowerShell prompts for the workspace password.

```powershell
$origin = 'https://YOUR-SERVICE.onrender.com'
$credential = Get-Credential -UserName deep -Message 'Revlyth review workspace'
$headers = @{ Authorization = 'Basic ' + [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes('deep:' + $credential.GetNetworkCredential().Password)) }
$url = 'https://github.com/deepgotnochill-cmd/Revlyth'
$report = Invoke-RestMethod "$origin/api/analyze" -Method Post -Headers $headers -ContentType 'application/json' -Body (@{url=$url} | ConvertTo-Json)
$body = @{url=$url; revision=$report.head; path='api/analyzer.py'; question='Suggest one improvement to maintainability supported by this file. Cite the exact lines, describe the impact, and give a regression test.'}
Invoke-RestMethod "$origin/api/explain" -Method Post -Headers $headers -ContentType 'application/json' -Body ($body | ConvertTo-Json) | ConvertTo-Json -Depth 8
```

## Author

[Deep Datta Chaudhury on GitHub](https://github.com/deepgotnochill-cmd)


## Release from Windows
Run `.\deploy.ps1` from a main checkout with Node 22.14+ and Git. It installs the locked dependencies, builds the standalone file and the Pages export, checks references and publishes main. Use `-CheckOnly` to skip Git changes. Add `-LocalDocker` to build and probe localhost before publishing. Copy `.env.example` to `.env` and set a random URL-safe POSTGRES_PASSWORD first for Docker. The new revlyth_data volume starts empty. Back up and migrate any earlier database separately. The old volume is retained.
