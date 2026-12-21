# Axeron 1.6.1 · Windows idle memory

Three valid runs per version on one PC, Electron 45.8.2. Each cell shows the median in MiB across all browser processes. Private bytes measure private committed memory. Summed working sets include shared pages more than once. Windows Job commit is the group value used by the limiter. The three measures are different.

| Sample | Private 1.6.0 | Private 1.6.1 | Job 1.6.0 | Job 1.6.1 | Working sets 1.6.0 | Working sets 1.6.1 |
|---|---:|---:|---:|---:|---:|---:|
| New tab, 5 s | 297 | 227 | 299 | 227 | 499 | 509 |
| New tab, 20 s | 290 | 221 | 290 | 221 | 512 | 510 |
| New tab, 40 s | 289 | 220 | 290 | 220 | 418 | 508 |
| Local page, 3 s after load | 323 | 260 | 324 | 260 | 526 | 625 |
| 6 s after close | 333 | 240 | 334 | 240 | 522 | 524 |
| 36 s after close | 275 | 236 | 275 | 236 | 419 | 521 |

First navigation to a local page with 500 paragraphs, measured from navigation request through did-finish-load, took 93 ms in 1.6.0 (93, 99, 93) and 162 ms in 1.6.1 (162, 154, 193). Preparing rules on demand adds work to the first navigation. No general web speed improvement is claimed.

The new tab uses less private memory. Summed working sets increased at several points. Some runs overlapped other tests and packaging, which can affect shared memory, GPU allocations and timing. One 1.6.1 run with an extra site renderer was excluded and repeated with a UUID profile. Results are indicative, not a RAM guarantee.

After building each version, run `node tests/idle.cjs 3` using the harness from 1.6.1. It instruments a temporary copy of the compiled app, uses isolated profiles, starts a loopback server and writes per-process samples to `release-idle-*/idle.jsonl`. The test mode skips automatic downloads, update checks and reporting. It does not measure a daily filter update, installed add-ons or restored sites.

# Browser X 1.3.0 · Windows x64 comparison

The two unpacked release builds ran on the same PC with the same Electron 45.8.2 runtime. We alternated 1.2.0 and 1.3.0 three times using a fresh temporary profile per run. The built-in `--bx-20` test opens 20 public URLs at 2.3 second intervals, waits 20 seconds, then tries an allocation above the Windows Job Object limit. It samples the process group about twice per second.

| Version | Run | HTTP 2xx | Finished | Tabs | Live | Median MiB | Peak MiB | Blocked |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1.2.0 | 1 | 20 | 18 | 21 | 21 | 1563.5 | 1637 | 17 |
| 1.3.0 | 1 | 20 | 20 | 20 | 19 | 1486 | 1702 | 38 |
| 1.2.0 | 2 | 19 | 19 | 20 | 20 | 1580 | 1674 | 35 |
| 1.3.0 | 2 | 19 | 19 | 20 | 20 | 1590 | 1716 | 37 |
| 1.2.0 | 3 | 19 | 19 | 20 | 20 | 1618 | 1811 | 38 |
| 1.3.0 | 3 | 20 | 20 | 20 | 18 | 1424 | 1767 | 38 |

- **HTTP 2xx** counts unique target hosts with a successful main navigation. **Finished** also requires a load-completion event. Both counts stop before artificial memory pressure. A connection timeout can produce a Chromium error page, which does not count as a successful load.
- **Tabs**, **Live** and **Blocked** show the last sample before the pressure probe. Unloaded tabs are still listed. Blocked requests depend on live site content.
- **Median** uses samples with at least 20 open tabs before the probe. **Peak** is the highest sampled value from the start through that window. Both report Windows Job Object committed memory in MiB, including the main process, renderers, GPU and utilities. Commit is different from the physical RAM working set.
- These are online workloads with varying page content, network conditions and background work. They do not establish a page-load speedup or a guaranteed reduction in memory use.

The median of the three per-run medians was 1580 MiB for 1.2.0 and 1486 MiB for 1.3.0. In two 1.3.0 runs one or two tabs had been unloaded before the probe. The second pair kept 20 live tabs in both builds and differed by 10 MiB in favor of 1.2.0. The first 1.2.0 run had an extra tab. GNU.org timed out in both second runs and in the final 1.2.0 run.

All six runs reported a 2048 MiB job limit throughout. Every Electron process in each final pre-probe sample belonged to the job. Windows refused all six above-limit allocations with error 1455. The logs contained no abnormal renderer or child-process exits.

## Reproduction

Start each unpacked build from a separate empty results directory. Close other Browser X instances before testing. Use the same network and run the versions sequentially. The probe intentionally creates temporary memory pressure.

```powershell
$exe = (Resolve-Path '.\portable\win-unpacked\Browser X.exe').Path
$run = New-Item -ItemType Directory -Path (Join-Path $env:TEMP ([guid]::NewGuid().ToString()))
Start-Process -FilePath $exe -ArgumentList '--bx-20' -WorkingDirectory $run.FullName -WindowStyle Hidden -Wait
node tests/load-summary.cjs $run.FullName
```

The complete URL list and probe are in [src/main.ts](src/main.ts). Pass multiple run directories to [tests/load-summary.cjs](tests/load-summary.cjs) to compare their JSONL logs. No private user profiles or user history are needed.
