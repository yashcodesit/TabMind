"""Seeded, balanced browsing tasks. Labels and hostnames never enter ML inputs."""
from random import Random

SIZES = (10, 50, 100, 200, 500)
SEEDS = (17, 29, 43, 61, 89)
TOPICS = {
    "development": ("react.dev", "React hooks|React state|JSX components|React forms|Frontend debugging|Component testing|JavaScript rendering|React routing",
                    "Build a React interface|Debug JavaScript components|Frontend component patterns"),
    "jobs": ("jobs.example", "Python internship|Frontend jobs|Interview prep|Graduate jobs|Internship openings|Resume tips|Engineer careers|Hiring portal",
             "Prepare a job application|Internship interview questions|Submit a resume for open positions"),
    "college": ("campus.example", "Python assignment|Statistics homework|Lecture notes|Lab submission|Course portal|Exam prep|Assignment deadline|Research methods",
                "University course materials|Submit homework and lab reports|Review college assignment feedback"),
    "shopping": ("shop.example", "Running shoes|Laptop deals|Headphone reviews|Shopping cart|Phone cases|Sneaker sale|Camera deals|Price comparison",
                 "Compare shopping prices|Check shipping and product availability|Read product reviews before checkout"),
    "entertainment": ("stream.example", "Music playlist|Movie reviews|Comedy clips|Film trailers|Gaming streams|Running music|Live concerts|Movie releases",
                      "Watch movies and trailers|Stream live music|Weekly entertainment playlist"),
}
SHARED = ("youtube.com", "reddit.com", "search.example", "notes.example")
SUFFIXES = ("guide", "examples", "latest", "for beginners", "updates", "questions",
            "discussion", "2026", "overview", "part two", "saved", "new releases")


def sample(size, seed, mixed):
    rng = Random(seed)
    entries = []
    for i in range(size):
        topic = list(TOPICS)[i % len(TOPICS)]
        site, titles, details = TOPICS[topic]
        host = site if rng.random() < 0.45 else rng.choice(SHARED)
        subject = rng.choice(titles.split("|"))
        title = f"{subject} — {rng.choice(SUFFIXES)}"
        if rng.random() < 0.08:
            title = rng.choice(("Dashboard", "Saved items", "Weekly updates"))
        tab = {"id": 1001 + i, "title": title}
        description = rng.choice(details.split("|"))
        if rng.random() < 0.7 and mixed:
            tab.update(description=description, headings=[subject])
        entries.append((tab, topic, host))
    rng.shuffle(entries)
    return entries


if __name__ == "__main__":
    import json
    from pathlib import Path

    cases = [{"size": size, "seed": seed, "mixed": mixed,
              "tabs": [t for t, _, _ in sample(size, seed, mixed)]}
             for size in SIZES for seed in SEEDS for mixed in (False, True)]
    Path("dist/cases.json").write_text(json.dumps(cases), encoding="utf-8")
