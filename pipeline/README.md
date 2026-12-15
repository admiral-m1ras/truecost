# pipeline/ — offline data work (Python, not deployed)

| File | Step | What it does |
|---|---|---|
| `invent.py` | S3 | Adaption Invent: ~1000 aid-line label variants with their aid type |
| `validate.py` | S9 | Invent rows → clean (label, type) pairs: label from the prompt, type from the answer; drops ambiguous, contradicting and duplicate rows |
| `generate.py` | S9 | 60 deterministic letters (txt / pdf / photo, 3 templates) + exact ground truth → `eval/letters/` |
| `../eval/benchmark.test.ts` | S9 | `npm run eval`: our pipeline vs a naive prompt → `eval/results.json` (results: `eval/README.md`) |

```bash
pip install -r pipeline/requirements.txt
python pipeline/invent.py --estimate
```
Needs `ADAPTION_API_KEY` in `.env.local`. Method and metrics: `docs/PLAN.md` (S9) and `docs/SPEC.md` ("Как измеряем качество").
