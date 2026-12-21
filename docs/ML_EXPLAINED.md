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

## Phase 7

### K-Means and automatic group counts

Start with the [six-tab request](API.md#test-with-chrome). The API uses the full
sparse matrix, including terms beyond the preview's five strongest weights.
Each nonzero row is one point. Tab IDs are labels for the output only.

### Phase 13 · Connect short titles

Two titles such as “Flight alerts” and “Hotel booking” share no words.
The [activity vocabulary](../backend/app/ml/topics.json) gives each a
Travel clue. Count distinct matching terms from the tokenized fields.
An exact tie or no match leaves the row unchanged. At least two different
activities must each have two supporting tabs. Only those supported
activities contribute a coordinate. This prevents a single activity from
dominating a window of otherwise unrelated projects.

Append a value of 1.5 in the chosen activity dimension to the unit TF-IDF
row, then normalize again. Two matching rows with original cosine c now
have cosine (c + 2.25) / 3.25. Two different hinted rows have cosine
c / 3.25. A hinted row compared to a plain row has cosine c / √3.25.
This keeps the original vocabulary while allowing strong topic evidence
to influence distance. The 1.5 weight is a heuristic. English keywords
can miss other languages and misinterpret ambiguous words. For example,
“training” can describe a workout or a model.

The API's vector preview and evaluation's common-space silhouette use
plain TF-IDF. The cluster endpoint scores the enriched vectors. The public
engine computes the equivalent distance using dot products. A strict
majority activity can replace the generic Other Tabs name when the usual
naming rules find no label.

### 1. Fit one candidate K

For each K, K-Means minimizes the sum of squared Euclidean distances from each
point to its assigned center. This sum is called inertia.

$$
J = \sum_{i=1}^{n} \|x_i - \mu_{c_i}\|_2^2
$$

1. K-Means++ seeds K initial centers, favoring points far from existing seeds.
2. Assign each row to its closest center. Euclidean distance is the square
   root of the sum of squared coordinate differences.
3. Move each center to the coordinate-wise mean of its members.
4. Repeat assignment and averaging until convergence or the iteration limit.
   Keep the lowest-inertia result of ten starts with seed 42.

For a small illustration, use four two-dimensional points (1,1), (1,3),
(8,8), (8,10) and initial centers (1,1) and (8,8). Point (1,3) is 2 units
from the first center and sqrt(74) from the second. The first two points
join the first center, the others join the second. Taking the means gives
(1,2) and (8,9). Every point is now one unit from its center, so inertia
falls from 8 to 4. Assignments stay the same on the next pass.

### 2. Compare different K values

Inertia tends to decrease as more centers are added. To compare different
K values, TabMind evaluates separation as well as compactness. For point i:

- a(i) is the mean distance to the other members of its group.
- b(i) is the smallest mean distance to the members of any other group.
- The individual silhouette is

$$
s(i) = \frac{b(i)-a(i)}{\max(a(i),b(i))}
$$

A singleton gets 0. Average the individual scores across all usable rows.
Scores approach 1 for well-separated groups, 0 for similar within-group and
outside distances, and can be negative for poorly assigned points. The score
is not a probability. The implementation reuses one Euclidean distance table
for all candidates. Only that table is dense, at most 500 by 500 entries.

### 3. Reproduce the six-tab score

At K = 3, the React pair shares three features (react, hooks, react hooks).
Each title adds two features unique to that document, such as tutorial and
hooks tutorial. The other two pairs follow the same pattern.

- Shared IDF = 1 + ln(7/3) = 1.847298. Unique IDF = 1 + ln(7/2) = 2.252763.
- With weights p and q respectively, the normalized dot product within each
  pair is 3p² / (3p² + 2q²) = 0.502150.
- Two unit vectors have squared distance 2 minus twice their dot product.
  With the shared activity coordinate, a = sqrt(2 − 2 × (0.502150 + 2.25) / 3.25) ≈ 0.5535.
- Other topics share no terms, so b = sqrt(2) ≈ 1.414214.
- Each point scores approximately 0.608612 using unrounded values.
  The six-point average is the same.

| K | Mean silhouette |
| ---: | ---: |
| 2 | 0.338118 |
| **3** | **0.608612** |
| 4 | 0.405741 |
| 5 | 0.202871 |

### 4. Handle uncertainty and preserve IDs

- Compare K from 2 through the smallest of 10, usable rows minus one and
  distinct nonzero vectors. Skip fits that yield fewer labels than requested.
- Keep duplicate rows in the calculation. They contribute once per tab, so
  many identical tabs can influence the result.
- Rank candidates by raw silhouette × 0.965^(K − 2). A further split must
  improve a positive score by about 3.63% relative to its predecessor.
  For example, K=2 scoring 0.50 beats K=3 scoring 0.51 because
  0.51 × 0.965 = 0.49215. Return the original scores for inspection.
- Compare full-precision adjusted scores in ascending K. An improvement must exceed
  0.000000001 to replace the current best. Round only the response to six decimals.
- With no positive split above that tolerance, return one unsplit group.
  If no usable rows exist, return no groups. Zero rows always stay ungrouped.
- Order groups by first appearance in the request. Suggestions
  can change when the batch changes. These tests establish behavior on synthetic
  data. Real-world topic quality still needs evaluation.

Run ` .\.venv\Scripts\python.exe -m pytest backend/tests/test_clustering.py -v `
from the repository root. Read [selection](../backend/app/ml/cluster_selection.py),
[ID mapping](../backend/app/ml/clustering.py) and [tests](../backend/tests/test_clustering.py).

## Phase 8

Once K-Means has assigned tabs, [naming.py](../backend/app/ml/naming.py)
reads the corresponding rows of the original TF-IDF matrix. It never refits
the model or moves tabs.

### 1. Find shared keywords

For each word or two-word phrase, add its weights across the group and
divide by the number of tabs. This is one coordinate of the group centroid.
Missing terms contribute zero. Here are illustrative weights for three tabs.

| Term | Tab A | Tab B | Tab C | Mean | Tabs containing it |
| --- | ---: | ---: | ---: | ---: | ---: |
| flowpilot | 0.6 | 0.5 | 0.4 | 0.50 | 3 |
| dashboard | 0.8 | 0 | 0 | 0.27 | 1 |
| deploy | 0 | 0.4 | 0.2 | 0.20 | 2 |

The mean for flowpilot is (0.6 + 0.5 + 0.4) / 3 = 0.50. Dashboard has
a strong weight on one page but fails the coverage check. A term must occur
in at least half the tabs, rounded up, and at least two tabs for any group
larger than one. For a singleton, one occurrence is enough.

Rank eligible features by descending mean. Break ties by higher coverage,
then prefer phrases, then use alphabetical order.

### 2. Pick the first matching rule

Within each rule, check the highest ranked terms first.

1. Use a matching preferred project spelling from the request. A hyphen
   matches a space, so Blue-Harbor can label the feature blue harbor.
2. Restore a repeated mixed-case title word like FlowPilot. It must start
   uppercase, contain a lowercase-to-uppercase transition in English letters
   and have the same spelling in at least two titles meeting the coverage rule.
3. Translate known keywords into topics. For example, react becomes React
   Development and internship becomes Job Applications.
4. Format the strongest remaining usable term, such as Solar Eclipse.
   Skip generic interface words and doubled words. Use Other Tabs when
   no suitable keyword remains.

These rules estimate intent. A brand can look like a project and a review
of shoes can look like shopping. Short titles or private terms may appear
verbatim in a label. Use synthetic inputs when sharing results.

### 3. Resolve duplicates

Keep the first label and append (2), (3) and so on in group order. Check
uniqueness without regard to case after shortening to 32 characters,
including the suffix. This limit is a TabMind design choice. Names are
unique within one response and can change with the batch or its order.

Try the [two API examples](API.md#test-group-names) or run
` .\.venv\Scripts\python.exe -m pytest backend/tests/test_naming.py -v `.

### Project matching

From v0.14.0 both engines normalize configured names and look for whole
token sequences in titles. For example, North-Bay matches “North Bay
shopping”. Only a title matching one configured name contributes a vote.
When two distinct projects have at least two votes each, each supported
project gets its own coordinate in place of the usual activity clue on
matching rows. Other rows retain their usual activity clues. This is a
preference, so a low group cap can still merge projects. Names in page
descriptions alone do not trigger the project rule. Stop-word removal
can make different names indistinguishable.
