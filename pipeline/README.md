# pipeline/ — offline data work (Python, not deployed)

| File | Step | What it does |
|---|---|---|
| `invent.py` | S3 | Adaption Invent: ~1000 aid-line label variants with their aid type |
| `validate.py` | S9 | Drops Invent rows with a type outside the taxonomy or duplicate labels |
| `generate.py` | S9 | 60–90 deterministic letters + exact ground truth (federal limits, missing COA lines, first-year grants) |
| `eval.py` | S9 | Our pipeline vs a naive prompt → `eval/results.json` |

```bash
pip install -r pipeline/requirements.txt
python pipeline/invent.py --estimate
```
Needs `ADAPTION_API_KEY` in `.env.local`. Method and metrics: `docs/PLAN.md` (S9) and `docs/SPEC.md` ("Как измеряем качество").
