# How TabMind prepares text for clustering

Phase 5 produces one document per tab. A document here means a string of
space-separated terms paired with the original tab ID. Phase 6 will turn
these documents into numerical features.

## Follow a tab through the pipeline

Try this synthetic request in [POST /preprocess](API.md#test-with-chrome).

```json
{
  "tabs": [
    {
      "id": 101,
      "title": "React Hooks 2026 | YouTube",
      "description": "Managing state with React",
      "headings": ["React Hooks", "useState"]
    },
    {"id": 102, "title": "C++ and Node.js Internships"}
  ]
}
```

| Step | Tab 101 | Why |
| --- | --- | --- |
| Normalize | `react hooks 2026 \| youtube` | Decode HTML entities, normalize Unicode variants and fold case. |
| Clean the title | `react hooks 2026` | Drop a recognized site name only when it follows a spaced separator at the end of the title. |
| Filter tokens | `react hooks` | Drop standalone numbers, punctuation and a short list of common English words. |
| Clean the other fields | `managing state react`, `react hooks`, `usestate` | Apply the same word rules without title suffix removal. |
| Combine | `react hooks managing state react usestate` | Keep the first copy of each normalized field, in title, description and heading order. |

The heading “React Hooks” repeats the cleaned title, so it contributes no extra
copy. The word “react” still appears twice because the description uses it in a
different phrase. This preserves word frequency for later TF-IDF scoring.

Tab 102 yields `c++ node.js internships`. It needs no description or headings.
Use this same input format when only a title is available. For cached pages,
provide the current title with the cached description and headings. The backend
does not fetch pages or read Chrome storage.

## Choices and limits

- The recognized suffixes are YouTube, GitHub, LinkedIn, Stack Overflow,
  Google Search and Reddit. A title such as “GitHub Actions” keeps its brand.
- Words in other scripts and accented letters are supported. Only English
  stop words are filtered. Languages without spaces may need additional segmentation.
- Technical terms such as `C`, `R`, `C++17`, `C#`, `.NET`, `Node.js` and `HTML5`
  survive. Punctuation can split hyphenated names. Numeric versions such as
  `3.12` and years are dropped, which can lose useful distinctions.
- HTTP(S) and www links, tokens containing @ and the extension's redaction
  marker are removed. This is not anonymization. Names and private words may
  remain. Use synthetic examples and avoid sharing personal output.
- If every field reduces to noise, the result keeps the ID with `text: ""`.
  For example, `{"tabs":[{"id":7,"title":"2026 !!!"}]}` produces one accepted
  tab and zero usable documents. Blank input titles still fail API validation.

## Verify changes

Run from the project root without starting the server.

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests/test_preprocessing.py -q
.\.venv\Scripts\python.exe -m pytest backend/tests -q
```

See the [normalizer](../backend/app/ml/preprocessing.py) and
[examples under test](../backend/tests/test_preprocessing.py). When adding
TF-IDF, use the existing token boundaries so punctuation-sensitive terms and
single-letter languages survive vectorization.
