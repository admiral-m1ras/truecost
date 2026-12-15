"""S9: turn the Invent rows into clean (label, aid type) pairs.

Invent did not keep the "completion is one type code" constraint (constraints_status=failed):
a row is either a bare label with an explanation, or a question that quotes the label.
So we read the label from the prompt and the type from the start of the explanation,
and drop every row where either is ambiguous:

- label: the whole prompt when it is short and not a question, else the one quoted label
  (rows quoting several labels are dropped, we cannot tell which type goes with which);
- type: the one type code the answer names (`direct_unsubsidized`), else the one aid type its
  first sentences describe ("Federal Pell Grant", "Parent PLUS"...); none or several -> dropped;
- checks: type in AID_TYPES, label 2-80 chars, no "loan" label typed as a gift and no
  loan type without a loan word, duplicates (case and punctuation folded) dropped.

Usage: python pipeline/validate.py   (reads pipeline/data/invent_labels.jsonl)
Writes eval/invent_labels.clean.jsonl and prints what was dropped and why.
"""
from __future__ import annotations

import json
import re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "pipeline" / "data" / "invent_labels.jsonl"
OUT = ROOT / "eval" / "invent_labels.clean.jsonl"

AID_TYPES = [
    "pell", "fseog", "state_grant", "institutional_grant", "merit_scholarship", "outside_scholarship",
    "work_study", "direct_subsidized", "direct_unsubsidized", "parent_plus", "private_loan", "institutional_loan",
]
LOAN_TYPES = {"direct_subsidized", "direct_unsubsidized", "parent_plus", "private_loan", "institutional_loan"}

# Phrases an explanation uses for each type, checked on its first two sentences.
PHRASES: list[tuple[str, str]] = [
    ("pell", r"\bpell grant\b|\bfederal pell\b"),
    ("fseog", r"\bfseog\b|supplemental educational opportunity"),
    ("parent_plus", r"\bparent plus\b|\bdirect plus loan for parents\b|\bplus loan\b"),
    ("direct_unsubsidized", r"\bdirect unsubsidized\b|\bunsubsidized (?:federal |direct |stafford )?(?:student )?loan\b"),
    ("direct_subsidized", r"\bdirect subsidized\b|(?<!un)\bsubsidized (?:federal |direct |stafford )?(?:student )?loan\b"),
    ("work_study", r"\bwork[- ]study\b"),
    ("private_loan", r"\bprivate (?:student |education |alternative )?loan\b|\balternative loan\b"),
    ("institutional_loan", r"\binstitutional loan\b|\buniversity loan\b|\bcollege loan\b"),
    ("state_grant", r"\bstate(?:-funded|-level| government)? (?:grant|aid|need-based grant)\b|\bstate grant\b"),
    ("merit_scholarship", r"\bmerit(?:-based)? (?:scholarship|award|aid)\b"),
    ("outside_scholarship", r"\b(?:outside|external|private|third-party) scholarship\b"),
    ("institutional_grant", r"\binstitutional (?:grant|aid|scholarship)\b"),
]

# A single quote opens only after a space or bracket (so "son's" is not a quote) and closes before one.
QUOTED = re.compile(r"(?:(?<=[\s(\[:])|^)'([^\n]{2,80}?)'(?=[\s.,;:?!)\]]|$)|\"([^\"\n]{2,80})\"|“([^”\n]{2,80})”")
CODE = re.compile(r"\b(" + "|".join(AID_TYPES) + r")\b")


def label_of(prompt: str) -> str | None:
    p = prompt.strip()
    if len(p) <= 80 and "?" not in p and not re.search(r"\b(?:I|my|me|you|your|please|what|how)\b", p, re.I):
        return p
    found = {next(g for g in m.groups() if g) for m in QUOTED.finditer(p)}
    return found.pop() if len(found) == 1 else None


def type_of(completion: str) -> str | None:
    codes = set(CODE.findall(completion))
    if len(codes) == 1:
        return codes.pop()
    if codes:
        return None
    head = " ".join(re.split(r"(?<=[.!?])\s+", completion.strip())[:2]).lower().replace("*", "")
    hits = {t for t, rx in PHRASES if re.search(rx, head)}
    return hits.pop() if len(hits) == 1 else None


def fold(label: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", label.lower()).strip()


def main() -> None:
    rows = [json.loads(line) for line in RAW.open(encoding="utf-8")]
    dropped: Counter[str] = Counter()
    seen: set[str] = set()
    clean = []
    for i, row in enumerate(rows):
        label = label_of(row["enhanced_prompt"])
        if not label:
            dropped["label ambiguous"] += 1
            continue
        label = label.strip(" .")
        kind = type_of(row["enhanced_completion"])
        if not kind:
            dropped["type ambiguous"] += 1
            continue
        if kind not in AID_TYPES:
            dropped["type outside taxonomy"] += 1
            continue
        has_loan_word = bool(re.search(r"\bloan\b|\bplus\b|\bunsub|\bsub\b|\bsubsidized\b", label, re.I))
        if ("loan" in label.lower() and kind not in LOAN_TYPES) or (kind in LOAN_TYPES and not has_loan_word):
            dropped["label contradicts type"] += 1
            continue
        key = fold(label)
        if len(key) < 2:
            dropped["label empty"] += 1
            continue
        if key in seen:
            dropped["duplicate"] += 1
            continue
        seen.add(key)
        clean.append({"label": label, "type": kind, "row": i})

    OUT.parent.mkdir(exist_ok=True)
    with OUT.open("w", encoding="utf-8", newline="\n") as f:
        for r in clean:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    print(f"{len(rows)} rows -> {len(clean)} clean pairs -> {OUT.relative_to(ROOT)}")
    for reason, n in dropped.most_common():
        print(f"  dropped {n:4d}  {reason}")
    print("  by type:", dict(Counter(r["type"] for r in clean).most_common()))


if __name__ == "__main__":
    main()
