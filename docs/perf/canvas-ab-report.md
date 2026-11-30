# Canvas A/B On-Off Report v177-ii

Date: 2026-10-14T00:24:28.183Z
Samples: 10 seconds per run, 3 runs per combination, drag + pan/zoom interaction.

| Mode | Node | Average FPS | p95 rAF delta (ms) |
|---|---|---|---|
| on | 241 | 40.33 | 66.70 |
| on | 241 | 30.25 | 83.40 |
| on | 241 | 35.85 | 83.20 |
| off | 241 | 39.98 | 66.70 |
| off | 241 | 28.76 | 83.30 |
| off | 241 | 35.88 | 66.80 |
| on | 5000 | 46.27 | 50.00 |
| on | 5000 | 40.66 | 66.70 |
| on | 5000 | 40.45 | 66.70 |
| off | 5000 | 34.57 | 66.70 |
| off | 5000 | 46.77 | 50.00 |
| off | 5000 | 47.86 | 50.00 |

Note: mode on forces onlyRenderVisibleElements on, off turns it off;
the app default without a query param is unchanged (the override is only on the perf host).
