"""S9: 60 deterministic synthetic aid letters with exact ground truth, for the extraction benchmark.

Every letter is made from numbers first, so its ExtractedOffer is known exactly (no model labels it).
- Amounts within federal first-year limits: Pell <= $7,395, Direct Subsidized <= $3,500,
  Subsidized + Unsubsidized <= $5,500, Parent PLUS <= $20,000 (lib/contracts PARENT_PLUS_ANNUAL_CAP).
- Some letters leave out cost lines (only tuition, or tuition + housing), some grants are first-year only.
- "You pay" scenarios:
    hidden    total aid includes loans and work-study, and "you pay" subtracts them (like Whitmore);
    honest    "you pay" = cost minus grants only, loans listed as ways to pay (like a College Financing Plan);
    nostated  no "you pay" line, total aid includes loans.
- 3 templates: a plain letter, a student-portal table (Fall / Spring / Year) and a College Financing Plan.
- Input kinds: letter i is txt, pdf or a phone photo (JPEG) by i % 3, so each kind gets every template.

Usage: python pipeline/generate.py   (needs Chrome or Edge; see render_letters.py)
Writes eval/letters/<id>.{txt|pdf|jpg}, eval/letters/<id>.json (truth) and eval/letters/manifest.json.
"""
from __future__ import annotations

import html
import io
import json
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from render_letters import Renderer, letter_html, photo_effect  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "eval" / "letters"
SEED = 20271215
N = 60
YEAR = "2027-2028"

SCHOOLS = [
    "Ashford College", "Brookhaven University", "Cedar Ridge University", "Dunmore College", "Eastlake University",
    "Fairhaven College", "Glenwood University", "Harrow State University", "Ironwood College", "Juniper Valley University",
    "Kestrel College", "Linden Hall University", "Marlow State University", "Northgate College", "Oakmont University",
    "Pinecrest College", "Quarry Hill University", "Riverbend State University", "Stonebridge College", "Thornfield University",
]

LABELS = {
    "pell": ["Federal Pell Grant", "Pell Grant", "Fed Pell Grant"],
    "fseog": ["Federal SEOG", "FSEOG", "Federal Supplemental Educational Opportunity Grant"],
    "state_grant": ["Cal Grant A", "MAP Grant (Illinois)", "TAP Award", "Ohio College Opportunity Grant", "PHEAA State Grant", "TEXAS Grant"],
    "institutional_grant": ["{school} Grant", "University Grant", "Need-Based Grant", "Institutional Award", "{school} Tuition Grant"],
    "merit_scholarship": ["Presidential Scholarship", "Trustee Scholarship", "Dean's Scholarship", "Founders Award", "Academic Merit Award"],
    "work_study": ["Federal Work-Study", "FWS", "Work-Study (estimated earnings)", "Federal Work Study Program"],
    "direct_subsidized": ["Federal Direct Subsidized Loan", "Direct Sub Loan", "Fed Direct Subsidized"],
    "direct_unsubsidized": ["Federal Direct Unsubsidized Loan", "Direct Unsub Loan", "Fed Direct Unsub"],
    "parent_plus": ["Federal Parent PLUS Loan", "Parent PLUS Loan", "Direct PLUS (Parent)", "Parent PLUS (est.)"],
    "private_loan": ["Alternative Loan (private lender)", "Private Education Loan"],
    "institutional_loan": ["University Loan", "Institutional Loan"],
}
GIFT = {"pell", "fseog", "state_grant", "institutional_grant", "merit_scholarship"}
LOANS = {"direct_subsidized", "direct_unsubsidized", "parent_plus", "private_loan", "institutional_loan"}
COA_LINES = [("tuitionFees", "Tuition and Fees"), ("housingFood", "Housing and Food"), ("books", "Books and Supplies"),
             ("transportation", "Transportation"), ("personal", "Personal Expenses")]
ACCENTS = ["#7a1f2b", "#1f4e79", "#2e6b3f", "#5b3a7a", "#8a5a14", "#2f5f6b"]


def usd(n: float) -> str:
    return f"${n:,.0f}"


def r50(rnd: random.Random, lo: int, hi: int) -> int:
    return rnd.randint(lo // 50, hi // 50) * 50


def make_offer(i: int, rnd: random.Random, template: str) -> tuple[dict, str]:
    school = SCHOOLS[i % len(SCHOOLS)] if i < len(SCHOOLS) else f"{SCHOOLS[i % len(SCHOOLS)].split()[0]} {rnd.choice(['Institute', 'College', 'University'])}"
    coa_variant = rnd.choices(["full", "direct", "tuition"], [0.5, 0.25, 0.25])[0]
    coa = {k: None for k, _ in COA_LINES}
    coa["tuitionFees"] = r50(rnd, 9000, 62000)
    if coa_variant in ("full", "direct"):
        coa["housingFood"] = r50(rnd, 9000, 17000)
    if coa_variant == "full":
        coa["books"] = r50(rnd, 600, 1400)
        coa["transportation"] = r50(rnd, 400, 1800)
        coa["personal"] = r50(rnd, 900, 2800)
    total_coa = sum(v for v in coa.values() if v)

    items: list[dict] = []

    def add(t: str, amount: int, renewable: str = "unknown", condition: str | None = None, label: str | None = None) -> None:
        label = label or rnd.choice(LABELS[t]).format(school=school.split()[0])
        items.append({"label": label, "amount": amount, "period": "year", "typeGuess": t,
                      "renewable": renewable, "condition": condition})

    if rnd.random() < 0.4:
        add("pell", rnd.choice([7395, r50(rnd, 750, 7300)]))
    if rnd.random() < 0.12:
        add("fseog", r50(rnd, 200, 4000))
    if rnd.random() < 0.3:
        add("state_grant", r50(rnd, 1000, 9000))
    if rnd.random() < 0.85:
        add("institutional_grant", r50(rnd, 2000, max(2500, int(total_coa * 0.4))))
    if rnd.random() < 0.5:
        add("merit_scholarship", r50(rnd, 1000, 15000), "yes", f"cumulative GPA of {rnd.choice(['3.0', '3.25', '3.5'])} or higher")
    if rnd.random() < 0.3:
        add("institutional_grant", r50(rnd, 500, 4000), "no", "first year only",
            label=rnd.choice(["Early Deposit Award (first year only)", "Welcome Grant - first year only", "Enrollment Incentive (year 1)"]))
    # Grants never exceed 80% of the cost.
    gifts = [it for it in items if it["typeGuess"] in GIFT]
    while gifts and sum(it["amount"] for it in gifts) > 0.8 * total_coa:
        gifts[-1]["amount"] = max(500, int(gifts[-1]["amount"] * 0.6) // 50 * 50)
        if sum(it["amount"] for it in gifts) > 0.8 * total_coa and len(gifts) > 1:
            items.remove(gifts.pop())

    if rnd.random() < 0.5:
        add("work_study", r50(rnd, 1000, 3500))
    if rnd.random() < 0.85:
        sub = rnd.choice([3500, 3500, r50(rnd, 1500, 3500)])
        add("direct_subsidized", sub)
        add("direct_unsubsidized", 5500 - sub)
    else:
        add("direct_unsubsidized", 5500)
    if rnd.random() < 0.38:
        add("parent_plus", r50(rnd, 4000, 20000))
    if rnd.random() < 0.1:
        add("private_loan", r50(rnd, 3000, 10000))
    if rnd.random() < 0.06:
        add("institutional_loan", r50(rnd, 1000, 4000))

    # Total aid never exceeds the cost: trim the parent / private loans first.
    for t in ("private_loan", "parent_plus"):
        over = sum(it["amount"] for it in items) - total_coa
        for it in [x for x in items if x["typeGuess"] == t]:
            if over > 0:
                it["amount"] = max(0, (it["amount"] - over) // 50 * 50)
        items = [it for it in items if it["amount"] > 0]
    # Still over (a cheap school with full federal aid): the tuition is higher, not the aid lower.
    over = sum(it["amount"] for it in items) - total_coa
    if over > 0:
        coa["tuitionFees"] += over + 1000
        total_coa += over + 1000

    scenario = "honest" if template == "cfp" else rnd.choices(["hidden", "honest", "nostated"], [0.55, 0.2, 0.25])[0]
    grants = sum(it["amount"] for it in items if it["typeGuess"] in GIFT)
    all_aid = sum(it["amount"] for it in items)
    if scenario == "hidden":
        stated = {"totalAid": all_aid, "netCost": total_coa - all_aid,
                  "netCostLabel": rnd.choice(["Your Estimated Cost After Aid", "Remaining Balance", "Amount You Owe"])}
    elif scenario == "honest":
        stated = {"totalAid": grants, "netCost": total_coa - grants, "netCostLabel": "Net Price" if template == "cfp" else rnd.choice(["Net Price", "Cost After Grants"])}
    else:
        stated = {"totalAid": all_aid, "netCost": None, "netCostLabel": None}

    offer = {
        "school": school, "academicYear": YEAR, "termsPerYear": 2,
        "coa": {**coa, "other": None, "total": total_coa, "period": "year"},
        "aidItems": items, "stated": stated,
    }
    return offer, scenario


def line(label: str, amount: float, width: int = 46) -> str:
    return f"  {label} {'.' * max(3, width - len(label))} {usd(amount)}"


def text_letter(o: dict, scenario: str) -> str:
    """Template 'letter': plain text with dotted leaders (also the txt input)."""
    gifts = [it for it in o["aidItems"] if it["typeGuess"] in GIFT]
    other = [it for it in o["aidItems"] if it["typeGuess"] not in GIFT]
    out = ["SAMPLE LETTER - SYNTHETIC DEMO DATA - NOT A REAL INSTITUTION", "", o["school"], "Office of Financial Aid",
           f"{YEAR} Financial Aid Offer", "", "Congratulations! We are pleased to offer you the following financial aid.", "",
           "Estimated Cost of Attendance (per year)"]
    out += [line(name, o["coa"][k]) for k, name in COA_LINES if o["coa"][k]]
    out += [line("Total Cost of Attendance", o["coa"]["total"]), "", "Your Award"]
    award = o["aidItems"] if scenario != "honest" else gifts
    for it in award:
        out.append(line(it["label"], it["amount"]))
        if it["condition"]:
            out.append(f"    ({'renewable with a ' + it['condition'] if it['renewable'] == 'yes' else it['condition']})")
    out += ["", line("TOTAL FINANCIAL AID AWARD" if scenario != "honest" else "Total Grants and Scholarships", o["stated"]["totalAid"])]
    if scenario == "honest" and other:
        out += ["", "Other ways to pay (not included above)"] + [line(it["label"], it["amount"]) for it in other]
    if o["stated"]["netCost"] is not None:
        out += ["", line(o["stated"]["netCostLabel"], o["stated"]["netCost"], 46)]
    out += ["", "Please accept your offer in the Student Portal by May 1, 2027."]
    return "\n".join(out) + "\n"


CSS = """<style>
  @page { size: Letter; margin: 0.6in; }
  body { font: 14px/1.35 Arial, Helvetica, sans-serif; color: #1b1b1b; margin: 0; }
  @media screen { body { padding: 48px 64px; } }
  .note { font-size: 11px; color: #777; letter-spacing: .04em; }
  h1 { font-size: 22px; margin: 10px 0 2px; color: ACCENT; } h2 { font-size: 15px; margin: 16px 0 6px; color: ACCENT; }
  table { border-collapse: collapse; width: 100%; } td, th { padding: 4px 8px; border-bottom: 1px solid #ddd; text-align: left; }
  td.n, th.n { text-align: right; font-variant-numeric: tabular-nums; } tr.total td { font-weight: bold; border-top: 2px solid #333; }
  .box { border: 2px solid ACCENT; padding: 8px 12px; margin-top: 12px; font-size: 16px; }
  .small { font-size: 12px; color: #555; }
</style>"""


def esc(s: str) -> str:
    return html.escape(s)


def portal_html(o: dict, scenario: str, accent: str) -> str:
    """Template 'portal': a student-portal award table with Fall / Spring / Year columns."""
    def row(label: str, amount: float, cls: str = "") -> str:
        return (f'<tr class="{cls}"><td>{esc(label)}</td><td class="n">{usd(amount / 2)}</td>'
                f'<td class="n">{usd(amount / 2)}</td><td class="n">{usd(amount)}</td></tr>')
    gifts = [it for it in o["aidItems"] if it["typeGuess"] in GIFT]
    other = [it for it in o["aidItems"] if it["typeGuess"] not in GIFT]
    head = '<tr><th>Item</th><th class="n">Fall</th><th class="n">Spring</th><th class="n">Academic Year</th></tr>'
    parts = [f'<div class="note">SAMPLE LETTER - SYNTHETIC DEMO DATA - NOT A REAL INSTITUTION</div>',
             f"<h1>{esc(o['school'])} Student Portal</h1><div class='small'>Financial Aid Award Summary, {YEAR}</div>",
             f"<h2>Estimated Cost of Attendance</h2><table>{head}"]
    parts += [row(name, o["coa"][k]) for k, name in COA_LINES if o["coa"][k]]
    parts += [row("Total Cost of Attendance", o["coa"]["total"], "total"), "</table>", f"<h2>Awards</h2><table>{head}"]
    for it in (o["aidItems"] if scenario != "honest" else gifts):
        label = it["label"] + (f" (renewable: {it['condition']})" if it["renewable"] == "yes" else f" ({it['condition']})" if it["condition"] else "")
        parts.append(row(label, it["amount"]))
    parts.append(row("Total Awards" if scenario != "honest" else "Total Grants and Scholarships", o["stated"]["totalAid"], "total") + "</table>")
    if scenario == "honest" and other:
        parts += [f"<h2>Optional Loans and Work-Study (not included above)</h2><table>{head}"] + [row(it["label"], it["amount"]) for it in other] + ["</table>"]
    if o["stated"]["netCost"] is not None:
        parts.append(f'<div class="box">{esc(o["stated"]["netCostLabel"])}: <b>{usd(o["stated"]["netCost"])}</b> per year</div>')
    return f'<!doctype html><html><head><meta charset="utf-8">{CSS.replace("ACCENT", accent)}</head><body>{"".join(parts)}</body></html>'


def cfp_html(o: dict, accent: str) -> str:
    """Template 'cfp': in the spirit of the College Financing Plan (net price = cost minus grants)."""
    def row(label: str, amount: float, cls: str = "") -> str:
        return f'<tr class="{cls}"><td>{esc(label)}</td><td class="n">{usd(amount)}</td></tr>'
    gifts = [it for it in o["aidItems"] if it["typeGuess"] in GIFT]
    loans = [it for it in o["aidItems"] if it["typeGuess"] in LOANS]
    work = [it for it in o["aidItems"] if it["typeGuess"] == "work_study"]
    parts = [f'<div class="note">SAMPLE LETTER - SYNTHETIC DEMO DATA - NOT A REAL INSTITUTION</div>',
             f"<h1>{esc(o['school'])}</h1><div class='small'>College Financing Plan, {YEAR} academic year</div>",
             "<h2>Cost of Attendance</h2><table>"]
    parts += [row(name, o["coa"][k]) for k, name in COA_LINES if o["coa"][k]]
    parts += [row("Estimated Cost of Attendance", o["coa"]["total"], "total"), "</table>",
              "<h2>Grants and Scholarships to Pay for College</h2><table>"]
    parts += [row(it["label"] + (" - first year only" if it["renewable"] == "no" else ""), it["amount"]) for it in gifts]
    parts += [row("Total Grants and Scholarships (gift aid; no repayment needed)", o["stated"]["totalAid"], "total"), "</table>",
              f'<div class="box">Net Price: <b>{usd(o["stated"]["netCost"])}</b> (cost of attendance minus grants and scholarships)</div>',
              "<h2>Options to Pay Net Price</h2><table>"]
    parts += [row(it["label"], it["amount"]) for it in work + loans]
    parts.append("</table><p class='small'>Loans must be repaid. Work-study is earned through a campus job.</p>")
    return f'<!doctype html><html><head><meta charset="utf-8">{CSS.replace("ACCENT", accent)}</head><body>{"".join(parts)}</body></html>'


def main() -> None:
    rnd = random.Random(SEED)
    OUT.mkdir(parents=True, exist_ok=True)
    manifest = []
    with Renderer() as renderer:
        for i in range(N):
            kind = ["txt", "pdf", "photo"][i % 3]
            template = ["letter", "portal", "cfp"][(i // 3) % 3]
            offer, scenario = make_offer(i, rnd, template)
            text = text_letter(offer, scenario)
            # Evidence: the label and amount as printed (the benchmark compares amounts, not evidence).
            for it in offer["aidItems"]:
                it["evidence"] = f"{it['label']} {usd(it['amount'])}"
            lid = f"L{i + 1:02d}"
            accent = ACCENTS[i % len(ACCENTS)]
            doc = {"letter": lambda: letter_html(text, accent), "portal": lambda: portal_html(offer, scenario, accent),
                   "cfp": lambda: cfp_html(offer, accent)}[template]()
            if kind == "txt":
                file = f"{lid}.txt"
                # A txt input of an HTML template is that page's visible text, as a browser would copy it.
                (OUT / file).write_text(text if template == "letter" else html_to_text(doc), encoding="utf-8", newline="\n")
            else:
                pdf, shot = renderer.render(doc)
                if kind == "pdf":
                    file = f"{lid}.pdf"
                    (OUT / file).write_bytes(pdf)
                else:
                    file = f"{lid}.jpg"
                    buf = io.BytesIO()
                    photo_effect(shot, seed=lid).save(buf, format="JPEG", quality=82)
                    (OUT / file).write_bytes(buf.getvalue())
            (OUT / f"{lid}.json").write_text(json.dumps(offer, indent=2) + "\n", encoding="utf-8", newline="\n")
            manifest.append({"id": lid, "kind": kind, "template": template, "scenario": scenario, "file": file,
                             "parentPlus": any(it["typeGuess"] == "parent_plus" for it in offer["aidItems"])})
            print(lid, kind, template, scenario, file, flush=True)
    (OUT / "manifest.json").write_text(json.dumps({"seed": SEED, "letters": manifest}, indent=1) + "\n", encoding="utf-8", newline="\n")


def html_to_text(doc: str) -> str:
    """Visible text of a generated page: one table row per line, cells separated by tabs."""
    import re
    body = doc.split("<body>", 1)[1]
    body = re.sub(r"</(tr|h1|h2|div|p|table)>", "\n", body)
    body = re.sub(r"</t[dh]>", "\t", body)
    body = re.sub(r"<[^>]+>", "", body)
    lines = [re.sub(r"[ \t]+$", "", html.unescape(ln)).strip() for ln in body.split("\n")]
    return "\n".join(ln for ln in lines if ln) + "\n"


if __name__ == "__main__":
    main()
