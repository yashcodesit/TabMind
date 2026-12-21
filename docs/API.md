# TabMind local API · v0.6.0

The API validates and [cleans tab text](ML_EXPLAINED.md) in memory.
Previews can expose cleaned text or terms. The API does not yet assign topics,
create Chrome groups or accept requests from the extension.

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
| POST | `/cluster` | Accepted tab count and number with nonzero vectors |
| GET | [/docs](http://127.0.0.1:8000/docs) | Interactive Swagger UI served from local files |
| GET | [/openapi.json](http://127.0.0.1:8000/openapi.json) | Machine-readable API contract |

## Test with Chrome

1. Visit [Swagger UI](http://127.0.0.1:8000/docs) with the server running.
2. Expand **GET /health**, click **Try it out**, then **Execute**.
   Expect `status` to be `ok` and `clustering_ready` to be `false`.
3. Expand **POST /preprocess**, click **Try it out** and **Execute**. Expect the following preview.

```json
[
  {"id": 101, "text": "react hooks managing state react usestate"},
  {"id": 102, "text": "c++ node.js internships"}
]
```

4. Execute the same example in **POST /cluster**. The response counts nonzero vectors.

```json
{
  "status": "validated",
  "tab_count": 2,
  "usable_count": 2,
  "groups": []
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
explains how the scores are calculated. The extension does not call the API yet.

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

Send a JSON object with a single `tabs` array of **1 to 500** items. The
500-tab limit is a project default. Each tab must have a distinct ID.
Two different tabs can share a title.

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
| 403 Origin denied | Use the built-in Swagger page or a local CLI. Browser integration comes in Phase 9. |
| 405 Method not allowed | Use POST for `/cluster`. Typing that address in Chrome sends GET. |
| 415 Unsupported media type | Send `Content-Type: application/json`. |
| 422 Validation failed | Correct the reported fields. List indexes start at zero, so `body.tabs.1.title` means the second title. |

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
| [Application](../backend/app/main.py) | Serves routes and local docs, checks access and formats errors |
| [Tests](../backend/tests/test_api.py) | Checks contract, boundaries, privacy and documentation |
| [Dependencies](../backend/requirements.txt) | Lists the packages used to run and test the service |
