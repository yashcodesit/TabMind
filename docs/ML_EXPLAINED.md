# How TabMind prepares text for clustering

Phase 5 produces one document per tab. A document here means a string of
space-separated terms paired with the original tab ID. Phase 6 turns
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

## Phase 6 · From words to TF-IDF

Run the default example under **POST /vectorize** in [Swagger](http://127.0.0.1:8000/docs)
after [starting the server](API.md#start-the-server). These are the three documents.

| ID | Clean text | Extra two-word feature |
| --- | --- | --- |
| 101 | react hooks | react hooks |
| 102 | react state | react state |
| 103 | running shoes | running shoes |

### 1. Count terms

Each distinct word (unigram) and adjacent pair (bigram) gets one column.
The five words plus three pairs make eight columns. Term frequency (TF) is
the raw count in one document. In 101, `react`, `hooks` and `react hooks`
each occur once. In `react react hooks`, the TF of `react` would be two.

### 2. Measure rarity

Document frequency (df) counts how many documents contain a feature, regardless
of repetition within each one. With N nonempty documents, Scikit-learn's
smoothed inverse document frequency is

$$
\mathrm{IDF}(t) = 1 + \ln\left(\frac{1 + N}{1 + \mathrm{df}(t)}\right)
$$

Here N is 3. `react` occurs in two documents, so its IDF is
`1 + ln(4/3) = 1.287682`. Each other feature occurs in one document,
giving `1 + ln(4/2) = 1.693147`. The logarithm is natural. Smoothing adds
one to both counts. The outer plus one gives even a universal term weight 1.

### 3. Multiply and normalize

Multiply TF by IDF. For tab 101, the three nonzero weights in the order
`react`, `hooks`, `react hooks` are 1.287682, 1.693147 and 1.693147.
Divide each weight by the row's L2 length so longer pages do not win by size alone.

```text
length = sqrt(1.287682² + 1.693147² + 1.693147²) ≈ 2.718753
react       → 1.287682 / 2.718753 ≈ 0.473630
hooks       → 1.693147 / 2.718753 ≈ 0.622766
react hooks → 1.693147 / 2.718753 ≈ 0.622766
```

The full matrix is shown here rounded for readability. The implementation
keeps full precision in a SciPy compressed sparse row (CSR) matrix, storing
the nonzero values and their positions.

| ID | hooks | react | react hooks | react state | running | running shoes | shoes | state |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 101 | .6228 | .4736 | .6228 | 0 | 0 | 0 | 0 | 0 |
| 102 | 0 | .4736 | 0 | .6228 | 0 | 0 | 0 | .6228 |
| 103 | 0 | 0 | 0 | 0 | .5774 | .5774 | .5774 | 0 |

### 4. Compare tabs

Cosine similarity is the dot product divided by the two vector lengths.
Normalized nonzero rows already have length 1. Multiply corresponding weights
and sum them. Only `react` overlaps between 101 and 102, so their similarity
is approximately `0.473630 × 0.473630 = 0.224325`. Tab 103 shares nothing
and has no positive match. This measures vocabulary overlap, not probability
or semantic equivalence. More tabs in the batch can change these weights.

### Implementation choices and limits

- [vectorizer.py](../backend/app/ml/vectorizer.py) fits a fresh vocabulary per
  request. It splits on whitespace to keep `C++`, `C#`, `R` and `Node.js` intact.
  Bigrams use the cleaned sequence and can span a field boundary.
- The 10,000-feature cap bounds matrix width. Very rare terms can be dropped.
  Empty text is excluded from fitting and restored as a zero row in the original
  order. All-empty input produces a matrix with zero columns. A zero row has
  no valid cosine direction, so the preview reports no match and score 0.
- Only the preview computes pairwise scores. For up to 500 tabs this can involve
  250,000 pairs. It omits self-matches, breaks score ties by input order,
  and reports the five largest weights per tab rounded to six decimals.
  The grouping step will use the full matrix.

## Verify changes

Run from the project root without starting the server.

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests/test_preprocessing.py -q
.\.venv\Scripts\python.exe -m pytest backend/tests/test_vectorizer.py -q
.\.venv\Scripts\python.exe -m pytest backend/tests -q
```

See the [normalizer](../backend/app/ml/preprocessing.py),
[preprocessing tests](../backend/tests/test_preprocessing.py) and
[numerical checks](../backend/tests/test_vectorizer.py).
