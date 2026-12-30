# Axeron performance measurements

## Game Mode in 1.7.3

A local Windows test opened five loopback pages, each with a 12 MiB buffer and a timer. It protected the active page, a pinned page and a simulated dirty tab. The other two pages froze, resumed when Game Mode was disabled, then unloaded after Game Mode was enabled again. Selecting an unloaded page reloaded it.

| One run | Before | After |
| --- | ---: | ---: |
| Browser processes | 9 | 7 |
| Private working set reported by Axeron, MiB | 263 | 201 |
| Independent Windows snapshot for matching PIDs, MiB | 264 | 201 |
| Group commit, MiB | 401 | 301 |

Run `node tests/game-profile.cjs` after building. To include the independent measurement, compile `tests/working-set.rs` and supply its executable path as the first argument. Axeron reads PrivateWorkingSetSize from Windows for its process list. Timing and process grouping can differ from Task Manager. These results describe one synthetic workload and do not predict game FPS or savings on other sites.

## Windows 1.7.2 compared with 1.7.1

On one Windows x64 PC with a Ryzen 7 5700U, three completed pairs of local runs used Electron 45.8.2, fresh profiles with 1,000 synthetic visits and 200 downloads, no extensions, and no external pages. The test opened history, closed it and minimized the browser. The first history batch contained 80 rows in 1.7.2 and 1,000 in 1.7.1. Search still covers the full list.

| Measurement | 1.7.1 | 1.7.2 |
| --- | ---: | ---: |
| Launch to first UI state, ms | 1378, 736, 1601 | 1150, 687, 1518 |
| Private bytes across processes after minimizing, MiB | 266, 266, 256 | 201, 199, 197 |
| CPU time across processes over 10.2 seconds minimized, ms | 93, 202, 196 | 58, 53, 62 |
| Full process samples in that interval | 11, 11, 11 | 2, 2, 2 |

Median private bytes fell from 266 to 199 MiB and median CPU time from 196 to 58 ms in this specific workload. Startup varied widely. Paired reductions ranged from 49 to 228 ms. A fourth pair was incomplete because the candidate process exited without reporting a sample. The unmatched baseline was 708 ms, 263 MiB and 199 ms CPU. A replacement pair is included above. Earlier empty-window trials without opening history showed inconsistent memory and startup results. These numbers do not establish general savings for active browsing, page loads or Android.

To reproduce, build the current version and run `node tests/idle-profile.cjs release-171/win-unpacked/resources/app.asar 3` with a trusted 1.7.1 package. The test instruments temporary copies and skips onboarding and update checks. Keep the windows minimized during each sample. The clock starts before spawning Electron and ends after tab restoration and initial sampling. CPU is the change in cumulative process CPU time, not a utilization percentage.

## Windows request filtering in 1.7.2

A local test compared the previous TypeScript routing logic and 1.7.1 native module against the development build with Rust request routing. Both used the same bundled filter snapshot. The two paths agreed on all 6,000 input rows.

| Workload | 1.7.1 | Development | Time saved |
| --- | ---: | ---: | ---: |
| Mixed origins, level 2 | 150.92 ms | 104.72 ms | 31% |
| Same origin, level 2 | 42.59 ms | 21.52 ms | 49% |
| Mixed origins, level 4 | 171.00 ms | 138.77 ms | 19% |

Each time is the median of seven runs after two warm-ups, alternating order. One run processes 2,000 synthetic requests ten times, bypassing the session decision cache. The test ran on Windows x64 with Node 26.15.0 and an AMD Ryzen 7 5700U. Results apply to the filter function alone. They do not measure page loads, RAM, battery life or Android performance.

To reproduce, save a copy of `dist/browser_x.node` from a trusted local build of tag `v1.7.1`. Build the current tree with `npm.cmd run build` and run `node tests/shield-perf.cjs C:\path\to\saved\browser_x.node`. Without the argument the comparison uses the current native module on both sides.

# Axeron 1.6.6 vs 1.6.5 and Chrome

Median private working set in MiB, summed across the Windows process tree. We used tests/compare.cjs with tests/working-set.rs on one PC. Each browser had three fresh profiles. Axeron ran instrumented copies of the 1.6.5 release and 1.6.6 build with the RAM limiter off. Chrome used a blank page at idle. Axeron used its new tab page. No forced working set trimming was used.

| Sample | Axeron 1.6.5 | Axeron 1.6.6 | Chrome 159.0.8154.113 |
|---|---:|---:|---:|
| Idle at 10 seconds | 114 | 112 | 189 |
| 20 live sites | 1108 | 1096 | 1211 |
| 20 seconds after closing sites | 407 | 203 | 397 |
| 45 seconds after closing sites | 205 | 197 | 208 |

The 20 sites opened 2.3 seconds apart with a further 20-second wait. All runs had 20 successful document responses. Chrome had 17 completed loads in its final run, all other samples had 20. Site content and process counts varied. These are local snapshots, not a general speed ranking.

| Browser | 20 tabs by round | 20 s after closing | 45 s after closing |
|---|---|---|---|
| 1.6.5 | 1108 / 1150 / 1103 | 377 / 447 / 407 | 170 / 234 / 205 |
| 1.6.6 | 1085 / 1243 / 1096 | 213 / 203 / 173 | 212 / 197 / 166 |
| Chrome | 1211 / 1399 / 1015 | 397 / 473 / 236 | 208 / 267 / 198 |

At 20 seconds after closing, the two website service workers remained running in all three 1.6.5 samples and zero in 1.6.6. By 45 seconds both versions had zero. The median difference fell from 204 MiB to 8 MiB. The most consistent gain was earlier reclamation. The test did not measure the individual contribution of the Rust changes.

# Axeron 1.6.4 vs 1.6.3 and Chrome

Median private working set in MiB across the Windows process tree, three fresh profiles per browser. The Axeron runs used instrumented copies of the released app bundles before the Tor home changes. The memory limit was off. Each round rotated the starting browser. The same 20 live sites opened 2.3 seconds apart, followed by a 20-second wait.

| Sample | Axeron 1.6.3 | Axeron 1.6.4 | Chrome 159.0.8154.113 |
|---|---:|---:|---:|
| Idle at 10 seconds | 122 | 112 | 188 |
| 20 tabs | 1122 | 1125 | 1169 |
| 20 seconds after closing sites | 412 | 376 | 251 |
| 45 seconds after closing sites | 203 | 171 | 214 |

All runs kept 20 tabs open. In order by round, the 20-tab samples were 1087, 1122, 1242 MiB for 1.6.3, 1125, 1116, 1249 for 1.6.4 and 1130, 1175, 1169 for Chrome. One page was still pending at sampling in the first 1.6.3 run and the last two Chrome runs. Chrome recorded 19 successful document responses in the last run. All other runs recorded 20. The 3 MiB median difference between Axeron versions is small relative to run-to-run variation. These snapshots cannot establish a causal effect of the rendering fix or rule out a long-term leak.

# Local optimization build vs 1.6.1 and Chrome

Windows x64 private working set, MiB, summed across each process tree. This approximates the Memory column in Task Manager. These are resident private pages, distinct from committed memory used by the Axeron limiter. The test does not trim working sets.

| Sample | Axeron 1.6.1 | Local build | Chrome 159.0.8154.108 |
|---|---:|---:|---:|
| Idle at 10 seconds | 123 | 121 | 190 |
| 20 tabs | 1247 | 1211 | 1150 |
| 20 seconds after closing sites | 443 | 411 | 258 |
| 45 seconds after closing sites | 226 | 200 | 222 |

One sequential comparison on this PC using clean profiles, first 1.6.1, then Chrome, then the local build. All 20 tabs remained open. Both Axeron runs finished 20 loads. Chrome reported 20 document responses and 19 completed loads at sampling time. Both Axeron runs had two service workers at 20 seconds after closing sites and zero at 45 seconds. Site content, network speed, GPU caching and worker lifetimes vary. The figures are snapshots and do not establish a general ranking.

The test uses a temporary instrumented copy of Axeron under Electron 45.8.2 with the global limit off, no automatic updates or analytics, and the built-in filter enabled. Chrome uses a separate temporary profile and a local DevTools connection. Chrome starts with about:blank and Axeron with its new tab UI. Each opens the same 20 public URLs in tests/compare.cjs at roughly 2.3 second intervals, then waits another 20 seconds. Browser automation, built-in filtering and background services differ.

In three alternating pairs of fresh launches, the first navigation to the same local page with 500 paragraphs took 167, 159, 158 ms in 1.6.1 and 97, 94, 97 ms in the local build. Median time fell from 159 to 97 ms. This measures navigation through did-finish-load, including site renderer creation. It excludes app startup, DNS and external network delays. The test did not simulate typing in the address bar.

After building on Windows x64, use PowerShell with the Rust toolchain on PATH. Running the first two browser tests contacts public websites. The local variant uses only a loopback test page.

```powershell
rustc --edition 2021 tests/working-set.rs -o working-set.exe
node tests/compare.cjs axeron
node tests/compare.cjs chrome
node tests/compare.cjs axeron local
```

Set AX_CHROME to override the Chrome executable and AX_WS to override the helper path. The ignored release-compare-* directories contain temporary profiles or app copies and per-process samples. Keep these directories private.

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
