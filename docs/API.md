# TabMind local API · v0.14.0

The API validates, vectorizes and [clusters tab text](ML_EXPLAINED.md#phase-7)
in memory. Previews can expose cleaned text or terms. The clustering response
contains IDs, named groups and scores. Labels may contain private keywords.
Chrome calls `POST /cluster` on [Preview groups](../extension/README.md#preview-real-tabs)
and during [opt-in automatic grouping](../extension/README.md#grouping-preferences).

## Start the server

Open PowerShell in the repository root. Complete the [Python setup](../README.md#developer-quick-start)
once, then run this command whenever you want to test the API.

```powershell
.\.venv\Scripts\python.exe -m backend.app
```

Keep this terminal open. Press **Ctrl+C** to stop the server. The default
address is `http://127.0.0.1:8000`. No account or paid service is required.

| Method | Path | What to expect |
| --- | --- | --- |
| GET | [/health](http://127.0.0.1:8000/health) | API version, availability and ML readiness |
| POST | `/preprocess` | Ordered list of IDs and cleaned text. Use synthetic data for previews. |
| POST | `/vectorize` | Vocabulary size, strongest terms and nearest match per tab |
| POST | `/cluster` | Selected K, silhouette scores, group membership and IDs without usable text |
| GET | [/docs](http://127.0.0.1:8000/docs) | Interactive Swagger UI served from local files |
| GET | [/openapi.json](http://127.0.0.1:8000/openapi.json) | Machine-readable API contract |

## Test with Chrome

1. Visit [Swagger UI](http://127.0.0.1:8000/docs) with the server running.
2. Expand **GET /health**, click **Try it out**, then **Execute**.
   Expect `status` to be `ok` and `clustering_ready` to be `true`.
3. Expand **POST /preprocess**, click **Try it out** and **Execute**. Expect the following preview.

```json
[
  {"id": 101, "text": "react hooks managing state react usestate"},
  {"id": 102, "text": "c++ node.js internships"}
]
```

4. Expand **POST /cluster** and execute its six-tab example.

```json
{
  "tabs": [
    {"id": 101, "title": "React Hooks Tutorial"},
    {"id": 102, "title": "React Hooks Examples"},
    {"id": 201, "title": "Running Shoes Sale"},
    {"id": 202, "title": "Running Shoes Reviews"},
    {"id": 301, "title": "Python Internship Listings"},
    {"id": 302, "title": "Python Internship Applications"}
  ]
}
```

Expected response for the example above

```json
{
  "status": "clustered",
  "tab_count": 6,
  "usable_count": 6,
  "selected_k": 3,
  "silhouette_score": 0.608612,
  "candidate_scores": [
    {"k": 2, "score": 0.338118},
    {"k": 3, "score": 0.608612},
    {"k": 4, "score": 0.405741},
    {"k": 5, "score": 0.202871}
  ],
  "groups": [
    {"name": "React Development", "tab_ids": [101, 102]},
    {"name": "Shopping", "tab_ids": [201, 202]},
    {"name": "Job Applications", "tab_ids": [301, 302]}
  ],
  "ungrouped_tab_ids": []
}
```

5. Change the second ID to match the first and execute again. The server
   returns HTTP 422 with the reason `duplicate_id`.
6. Replace the request body with `{"tabs":[]}`. Expect HTTP 422 again.

```json
{
  "detail": [
    {"field": "body.tabs", "reason": "too_short"}
  ]
}
```

## Test group names

As of v0.14.0, two or more configured projects with at least two unambiguous
title matches each can influence membership. A single configured project
still affects naming alone. See [project matching](ML_EXPLAINED.md#project-matching).

In **POST /cluster**, select **Try it out**, replace the body and click **Execute**.

```json
{
  "project_names": ["Blue-Harbor"],
  "tabs": [
    {"id": 0, "title": "FlowPilot Dashboard"},
    {"id": 1, "title": "FlowPilot Settings"},
    {"id": 2, "title": "Blue Harbor Docs"},
    {"id": 3, "title": "Blue Harbor Guide"}
  ]
}
```

Expect **FlowPilot** for 0 and 1 and **Blue-Harbor** for 2 and 3.
Remove the project_names line and run again. The second label becomes
**Blue Harbor**. Membership and scores stay the same.

Try two separate topics that map to the same category.

```json
{
  "tabs": [
    {"id": 0, "title": "React hooks state"},
    {"id": 1, "title": "React hooks state"},
    {"id": 2, "title": "React router routes"},
    {"id": 3, "title": "React router routes"}
  ]
}
```

Expect **React Development** and **React Development (2)**. Duplicate titles
are intentional here. [See the naming rules](ML_EXPLAINED.md#phase-8).

## Interpret clustering results

Starting with v0.13.0, supported activity keywords can add a coordinate
to the TF-IDF vectors used by `/cluster`. The API reports raw silhouettes
and selects K using silhouette × 0.965^(K − 2). The selected candidate
can have a lower raw score than a more fragmented partition.
[See the worked example](ML_EXPLAINED.md#phase-13--connect-short-titles).

Every validated ID appears once, in a group or in `ungrouped_tab_ids`.
Zero vectors have no usable vocabulary and go into that separate list.
When no usable rows remain, K is 0. With one or two usable rows, identical
vectors or no positive split, K is 1. This means the API had insufficient
evidence to split the batch. It does not imply the tabs share a topic.
K of 0 or 1 has a null silhouette score. Only valid partitions appear in
`candidate_scores`. Labels may repeat short titles. Treat results as private.

## Preview TF-IDF in Chrome

Execute the built-in example under **POST /vectorize**. It uses the same
request format as the two other POST routes. Use synthetic examples because
this preview returns terms derived from your text.

```json
{
  "tabs": [
    {"id": 101, "title": "React Hooks"},
    {"id": 102, "title": "React State"},
    {"id": 103, "title": "Running Shoes"}
  ]
}
```

Expect `feature_count` of 8. The response includes a `tabs` array in request
order. Here is its first item.

```json
{
  "id": 101,
  "top_terms": [
    {"term": "hooks", "weight": 0.622766},
    {"term": "react hooks", "weight": 0.622766},
    {"term": "react", "weight": 0.47363}
  ],
  "closest_id": 102,
  "similarity": 0.224325
}
```

Tab 103 returns `closest_id: null` and `similarity: 0`. A single tab also
has no neighbor. Empty rows return `top_terms: []`. The [worked example](ML_EXPLAINED.md)
explains how the scores are calculated. The popup only calls the clustering route.

## Test with PowerShell

In a second terminal, use synthetic examples. No personal Chrome data is needed.

```powershell
$base = 'http://127.0.0.1:8000'
Invoke-RestMethod "$base/health"
$payload = @{
    tabs = @(
        @{ id = 101; title = 'React Hooks'; description = 'A guide to state'; headings = @('Using hooks') }
        @{ id = 102; title = 'Frontend internships' }
    )
} | ConvertTo-Json -Depth 5
Invoke-RestMethod -Uri "$base/preprocess" -Method Post -ContentType 'application/json' -Body $payload
Invoke-RestMethod -Uri "$base/vectorize" -Method Post -ContentType 'application/json' -Body $payload | ConvertTo-Json -Depth 6
Invoke-RestMethod -Uri "$base/cluster" -Method Post -ContentType 'application/json' -Body $payload
```

## Request fields

Send a JSON object with a `tabs` array of **1 to 500** items. The
500-tab limit is a project default. Each tab must have a distinct ID.
Two different tabs can share a title.

Only `/cluster` accepts two optional top-level preferences.

**max_groups** is a whole number from 2 through 10, default 10. Add
`"max_groups": 2,` before the tabs field in the six-tab example and run it
again. Only K = 2 is scored. The cap limits the search and a single group
is still possible. Values outside the range return HTTP 422. The extension
filters small groups after clustering and keeps their members ungrouped.

**project_names** is an array.
Supply up to 50 preferred spellings, each up to 32 characters, with one or
two words separated by a space or hyphen. Each word starts with a letter
and can include letters, combining marks and digits. Preferences apply to
this request only. The last spelling wins for equivalent entries. A name
must match a retained TF-IDF feature, so stop words can prevent a match.

Fields inside each tab

| Field | Required | Accepted values |
| --- | --- | --- |
| `id` | Yes | Integer from 0 through 2,147,483,647. Quoted numbers and booleans are rejected. |
| `title` | Yes | 1–200 characters after trimming whitespace |
| `description` | No | Up to 320 characters, defaults to an empty string |
| `headings` | No | Up to six nonblank strings of at most 120 characters each, defaults to an empty list |

Only send those fields. When using a cached snapshot, take the ID and title
from the current tab. Copy just the description and headings from the snapshot.
For a title-only tab, omit both optional fields. Exclude URLs, cache keys,
timestamps, form values and page bodies. Unknown fields fail validation.

## Troubleshooting

| Result | How to respond |
| --- | --- |
| Connection refused | Start the server and leave the terminal open. |
| Address already in use | Check whether TabMind is already running by opening `/health`. |
| 400 Invalid host | Use the loopback address shown above. |
| 403 Origin denied | Use local Swagger or check the [extension ID](#extension-origin). |
| 405 Method not allowed | Use POST for `/cluster`. Typing that address in Chrome sends GET. |
| 415 Unsupported media type | Send `Content-Type: application/json`. |
| 422 Validation failed | Correct the reported fields. List indexes start at zero, so `body.tabs.1.title` means the second title. |

## Extension origin

For the default unpacked install, load the `extension` directory in this checkout.
The backend derives its Chrome ID from the absolute directory path. Only that
extension origin can make a cross-origin browser POST to `/cluster`. The API
also accepts its JSON preflight. Local Swagger and CLI tools still work.
This browser check cannot authenticate arbitrary local processes.

If Swagger works but preview fails, compare the ID on `chrome://extensions`
with the output of the first command below. If they differ, stop the API,
replace the placeholder with the actual 32-letter ID and restart in PowerShell.

```powershell
.\.venv\Scripts\python.exe -c "from backend.app.config import EXTENSION_ORIGIN; print(EXTENSION_ORIGIN)"
$env:TABMIND_EXTENSION_ID = 'paste-your-extension-id-here'
.\.venv\Scripts\python.exe -m backend.app
```

Run `Remove-Item Env:TABMIND_EXTENSION_ID` in that shell before restarting to
return to automatic detection. Use a trusted local server. The popup rejects
redirects, omits credentials and cancels requests after 30 seconds.

## Developer notes

Run `.\.venv\Scripts\python.exe -m pytest backend/tests -q` from the repository root.
The tests run in memory through HTTPX and need no listening server.

The launcher binds Uvicorn to loopback and disables access logging. The API checks
the Host header and rejects mismatched browser origins. Local processes can still
call this unauthenticated development service. Keep it on loopback. Requests
are processed in memory with no database. Validation responses include up to
20 field paths and reason codes and omit submitted values. Use synthetic data
because text fields may still contain personal information.

| Source | Role |
| --- | --- |
| [Package](../backend/app/__init__.py) | Identifies the application package |
| [Launcher](../backend/app/__main__.py) | Starts Uvicorn on loopback |
| [Configuration](../backend/app/config.py) | Defines address, version and limits |
| [Schemas](../backend/app/schemas.py) | Defines strict input and response models |
| [Preprocessing](../backend/app/ml/preprocessing.py) | Builds a document for every tab, including empty results |
| [Vectorization](../backend/app/ml/vectorizer.py) | Fits sparse word and phrase features and previews cosine matches |
| [K selection](../backend/app/ml/cluster_selection.py) | Fits K-Means and scores candidate partitions |
| [Clustering](../backend/app/ml/clustering.py) | Preserves tab IDs and separates empty rows |
| [Naming](../backend/app/ml/naming.py) | Ranks shared terms and gives each group a distinct label |
| [Application](../backend/app/main.py) | Serves routes and local docs, checks access and formats errors |
| [Tests](../backend/tests/test_api.py) | Checks contract, boundaries, privacy and documentation |
| [Dependencies](../backend/requirements.txt) | Lists the packages used to run and test the service |
