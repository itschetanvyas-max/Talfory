# Python reference engine

`baseline.py` is a line-for-line Python port of `src/engine/baseline.ts`. It
reads the same `baseline-v1.json` config. `test_parity.py` checks it against
30 cases produced by the TypeScript engine.

Use it as the starting point for data-science work: back-testing, calibration,
and training a machine-learning model that replaces the rules behind the same
input and output contract.

```bash
pip install -r engine-py/requirements.txt
python3 -m pytest engine-py
```
