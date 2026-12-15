"""S9a: generate aid-line label variants with Adaption Invent.

Each row: an aid line label as a college might print it -> its aid type.
After validation (pipeline/validate.py: type in the taxonomy, label not a duplicate),
the labels extend the keyword dictionary of the engine, and the eval measures
classification accuracy with the base dictionary vs the Invent-extended one.
Letters for the extraction benchmark are generated deterministically (pipeline/generate.py),
so their labels are exact by construction (see docs/PLAN.md, S9).

Usage (from truecost/):
    pip install -r pipeline/requirements.txt
    python pipeline/invent.py --estimate        # price only, creates nothing
    python pipeline/invent.py --launch --rows 1000
    python pipeline/invent.py --status
    python pipeline/invent.py --download        # when succeeded: rows -> pipeline/data/invent_labels.jsonl

Reads ADAPTION_API_KEY from .env.local. Docs: https://docs.adaptionlabs.ai/adaptive-data/invent-a-dataset/
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

from adaption import Adaption
from dotenv import load_dotenv

STATE = Path(__file__).with_name("state.json")
ROWS = Path(__file__).parent / "data" / "invent_labels.jsonl"

TYPES = [
    "pell", "fseog", "state_grant", "institutional_grant", "merit_scholarship",
    "outside_scholarship", "work_study", "direct_subsidized", "direct_unsubsidized",
    "parent_plus", "private_loan", "institutional_loan",
]

DATASET_PROMPT = f"""Line labels exactly as US colleges print them in financial aid offer letters
and student portals, each with its aid type. The prompt is ONE label (for example
"Fed Direct Unsub Loan", "Trustee Merit Award", "FWS - Fall/Spring", "Cal Grant B",
"Parent PLUS (est.)", "University Need-Based Grant"). The completion is exactly one of:
{", ".join(TYPES)}.
Vary wording a lot: abbreviations, school-branded names, portal codes, punctuation, words
like award/gift/aid/assistance that hide loans, state program names from many states,
and labels that mention eligibility or terms. Keep the type correct by federal definitions:
anything that must be repaid is a loan type, work-study is work_study."""

# Explicit taxonomy (codes from GET /datasets/invent/domains). Without it Invent infers the
# domains from the prompt, and that inference can be unavailable (400).
SUBDOMAINS = [
    "academic_education.higher_education",
    "academic_education.college_admissions",
    "personal_finance.banking_lending",
    "parenting_family.family_finances",
]


def client() -> Adaption:
    load_dotenv(".env.local")
    return Adaption()


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--estimate", action="store_true")
    ap.add_argument("--launch", action="store_true")
    ap.add_argument("--status", action="store_true")
    ap.add_argument("--download", action="store_true")
    ap.add_argument("--rows", type=int, default=1000)
    args = ap.parse_args()
    c = client()

    if args.estimate or args.launch:
        ds = c.datasets.invent(
            dataset_prompt=DATASET_PROMPT,
            subdomains=SUBDOMAINS,
            rows=args.rows,
            name="truecost-aid-labels",
            estimate=args.estimate,
        )
        print(ds)
        if args.launch:
            STATE.write_text(json.dumps({"invent_dataset_id": ds.id, "rows": args.rows}, indent=2))
            print("saved", STATE)
    if args.status:
        state = json.loads(STATE.read_text())
        print(c.datasets.get(state["invent_dataset_id"]))
    if args.download:
        state = json.loads(STATE.read_text())
        ROWS.parent.mkdir(exist_ok=True)
        c.datasets.download(state["invent_dataset_id"], file_format="jsonl").write_to_file(ROWS)
        print("saved", ROWS, sum(1 for _ in ROWS.open(encoding="utf-8")), "rows")


if __name__ == "__main__":
    main()
