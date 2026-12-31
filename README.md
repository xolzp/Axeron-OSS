<div align="center">
  <img src="ui/mark.png" width="88" height="88" alt="Axeron Browser">
  <h1>Axeron Browser</h1>
  <p><a href="https://xolzp.github.io/Axeron-OSS/"><strong>Official website</strong></a> · <a href="https://xolzp.github.io/Axeron-OSS/#community">Community statistics</a></p>
  <a href="https://xolzp.github.io/Axeron-OSS/#community"><img src="https://axeron-analytics.axeron-xolzp.workers.dev/badge.svg" alt="Online installations, opt-in only"></a>
  <p><strong>A browser for Windows and Android with Rust-powered filtering and memory controls on Windows.</strong></p>
  <p>
    <a href="https://github.com/xolzp/Axeron-OSS/releases/latest/download/Axeron-Browser-Setup.exe"><img alt="Download Windows installer" src="https://img.shields.io/badge/Download_Windows_installer-54dbc1?style=for-the-badge&labelColor=141418"></a>
    <a href="https://github.com/xolzp/Axeron-OSS/releases/latest/download/Axeron-Browser.exe"><img alt="Download portable EXE" src="https://img.shields.io/badge/Portable_EXE-24272e?style=for-the-badge"></a>
  </p>
  <p><a href="BENCHMARK.md">Request filtering benchmarks and test instructions</a></p>
  <p>Windows x64 · Electron · Chromium · TypeScript · Rust · SQLite</p>
  <p><a href="#installation">Installation</a> · <a href="#build-from-source">Build from source</a> · <a href="#testing">Testing</a> · <a href="#support-development">Support development</a> · <a href="https://github.com/xolzp/Axeron-OSS/releases">All releases</a></p>
</div>

Keep a chat open alongside a video, pin a reference page next to your work, or put idle tabs to sleep before starting a game. Axeron Browser remembers the width of your web panel, your shortcuts and your preferences for each profile.

## Installation

| Download | How to use it |
| --- | --- |
| [Windows installer](https://github.com/xolzp/Axeron-OSS/releases/latest/download/Axeron-Browser-Setup.exe) | Close Axeron Browser, run `Axeron-Browser-Setup.exe` and choose an installation folder. Launch Axeron Browser from the Start menu. |
| [Portable edition](https://github.com/xolzp/Axeron-OSS/releases/latest/download/Axeron-Browser.exe) | Run `Axeron-Browser.exe` directly. Profile data is stored separately in the Windows application data directory. |
| [SHA-256 checksums](https://github.com/xolzp/Axeron-OSS/releases/latest/download/SHA256SUMS.txt) | Compare the published digest with the output of `Get-FileHash .\Axeron-Browser-Setup.exe -Algorithm SHA256` in PowerShell. |

These Windows builds are unsigned. Download them from this repository’s [Releases](https://github.com/xolzp/Axeron-OSS/releases) page. To uninstall the installed edition, open **Windows Settings → Apps → Installed apps → Axeron Browser**.

### Updates

**Moving from Browser X 1.3.1 or earlier?** Close all Browser X windows. Download the matching Axeron edition manually once. The old updater rejects the GitHub redirect after the repository rename. Use the same Windows account and installation folder, or replace the old portable file. Existing profiles use the original Browser X data folder. Do not delete it. Back up your profile before upgrading.

In **Settings → Updates**, choose **Every launch** (default) or **Every 3 days** for all profiles. When a check is due, Axeron checks GitHub before sign-in, downloads and verifies the update, then installs it and restarts. Select **Skip this time** before installation to continue using your current version. An offline check does not block sign-in indefinitely.

In three-day mode, an open browser also checks hourly whether 72 hours have passed. Updates found while browsing are staged until you choose **Restart and update** or reopen Axeron. If installation fails, use **Check for updates** to retry manually.

The updater verifies an Ed25519 signature on the release manifest and checks the package size and SHA-256 digest. Failed verification prevents automatic installation. The Windows executables still lack Authenticode signatures.

Windows builds use the .NET Framework 4.x C# compiler included with Windows x64 to build the restart helper. For maintainers, run `node scripts/sign.cjs portable` with the actual build directory after building both executables. Publish `update.json` and `update.sig` alongside them under the matching stable version tag. Keep the DPAPI-protected signing key in `%LOCALAPPDATA%\BrowserX-Release` private and preserve access to its Windows account. Losing the key requires a manual upgrade to trust a replacement. Forks should change the repository URLs and generate their own key pair with `node scripts/sign.cjs init` in a fresh environment without an existing src/update-key.ts.

## Features

### 1.7.6 · Text size on Windows

Open **Settings → Appearance** to adjust interface text from 85% to 130% in 5% steps without changing window zoom. **Reset size** restores 100%.

Choose **Website text size** to set body text to 12–24 px in regular tabs and the sidebar, even when the website font override is off. **Website default** restores the original sizes. Private pages retain their own styles. Both settings persist across restarts.

### 1.7.5 · Website fonts on Windows

Enable **Settings → Appearance → Apply font to websites** to use the selected interface font for page text in regular tabs and the sidebar. The option is off by default and never applies to private tabs. Turn it off to restore site styles. Pages with restrictive font policies may fall back to a system font. Code blocks, icon classes and embedded frames can keep their own fonts.

### 1.7.4 · Interface fonts for Windows

Open **Settings → Appearance → Interface font** to preview Inter, Manrope, Lora or JetBrains Mono offline. Add a local TTF, OTF, WOFF or WOFF2 file up to 16 MB. Axeron remembers your choice across restarts and keeps website fonts unchanged. Reset returns to Segoe UI. To delete an imported font, select it and confirm removal.

[Bundled fonts and licenses](ui/fonts/README.md) · Run `node tests/font-profile.cjs` after building on Windows to test import, persistence and removal.

### 1.7.3 · Game Mode and Windows integration

With the sleep timer enabled, eligible background tabs freeze after 2 seconds in Game Mode and may be unloaded after 45 seconds. Selecting an unloaded tab reloads the page. Save your work before switching. Axeron excludes active, pinned, protected, audible and downloading tabs, media capture and detected drafts from game cleanup. Automatic background filter checks, usage reporting and scheduled update polling pause while playing. Manual checks stay available.

The toolbar and task manager now show private working set across browser processes, with an approximation symbol when Windows cannot provide the exact counters. The Windows limit still applies to committed memory. Interface zoom starts at 100% and respects existing settings.

Run the Windows installer to register Axeron for HTTP and HTTPS. In Settings → General, open Windows Settings and confirm your preference. The portable build leaves associations unchanged.

### 1.7.2 · Windows performance and Axeron Mobile 0.3.1

Rust now schedules Windows process sampling, reads the latest SQLite visit directly and handles more request filtering. Windows defers history, downloads and QR generation until needed. Minimized windows skip routine UI refreshes and return to full sampling on restore. Android loads history on demand, can release cached icons under memory pressure and uses Rust for common address checks. See [measurements and limitations](BENCHMARK.md).

### QR pairing

Install [Axeron Mobile for Android 9+](https://github.com/xolzp/Axeron-OSS/releases/download/android-v0.3.1/Axeron-Mobile-0.3.1.apk) on your phone or tablet. This is a test build. [Android source and build instructions](android/README.md).

In a regular Windows tab, open **☰ → Axeron Sync**, select the PC's private IPv4 address and create a code. On Android, open **☰ → Axeron Sync**, scan the QR code or enter the whole code and confirm. Both devices must be on the same trusted network and the Windows app must be reachable. Keep the code private. It expires after three minutes or one exchange.

Sync adds bookmarks in both directions and lists regular tabs from the other device. URLs may contain sensitive data. This is a manual merge, so deletions do not propagate. The limit is 500 combined bookmarks, 500 tabs per device and 1 MiB per message. History, passwords, cookies and private tabs stay local. Windows now batches frozen-tab decisions in Rust. Android and Windows share basic domain rules and address classification.

### 1.6.9 · Dedicated task manager screen

Open **Task manager** from the sidebar, the **☰** menu or **Shift+Esc**. It now has its own screen in the main browser window. Press **Esc**, select **Done** or click the sidebar icon again to return to your tab.

### 1.6.8 · Task manager, tab protection and browsing data

- Press **Shift+Esc** to see CPU and memory by process, switch tabs and unload eligible background tabs. Shared processes count once in browser totals.
- Axeron protects edited form fields against automatic tab unloading and asks before closing. For embedded or custom editors, right-click the tab to keep the tab or site loaded. Save your work before reloading or navigating away.
- Find 17 commands in **Settings → Keyboard shortcuts**. Letter shortcuts now follow physical keys across layouts.
- Press **Ctrl+Shift+Delete** to choose what to clear in the regular profile. The time range applies only to browsing history. Other selected categories cover all time. Downloaded files stay on disk.
- Rust handles process summaries and tab selection under memory pressure. The interface skips unchanged tab lists.

### 1.6.7 · Setup privacy and a centered new tab

Axeron Browser is maintained by **Xolzp Code Labs (XCL)**. The installer shows the [privacy policy](PRIVACY.md) and lets you disable automatic app updates, filter updates and website icon requests. Usage reporting requires separate profile consent. A portable copy or silent upgrade without saved setup preferences asks before the first update check. Both editions share these preferences for your Windows account.

Find blocking counters under **Settings → Statistics**. Use **Settings → Appearance → Minimal new tab** for a plain background and centered search without shortcut tiles. Normal browsing and your search engine stay unchanged.

To uninstall, open Windows Settings → Apps → Installed apps → Axeron Browser → Uninstall. For a portable copy, close it and delete the portable EXE. Local profile data and privacy preferences are retained.

### 1.6.6 · Memory after closing tabs

Eight seconds after the last regular site closes, Axeron checks whether any pages or downloads still need the session. If the session is idle, it requests an early stop for the same HTTP and HTTPS service workers that were running at close. This can interrupt background work such as a pending sync. Registrations and local data stay in place. Extension workers are excluded. Chromium can restart a worker on a later visit or event.

Rust now processes tab memory samples and freeze or discard decisions in batches. See [measurements](BENCHMARK.md). After building, run `npx --no-install electron tests/idle-cleanup.cjs` to check that reopening a page protects the worker and that site storage survives cleanup.

### 1.6.5 · Private browsing from the sidebar

Choose **Private window with Tor** next to the regular private browsing button. The local search page stays open while Axeron verifies the Tor connection in the background. Enter a URL or search DuckDuckGo once connected. Click **Tor** beside the address bar to close the current page and return to search in the same session. Close the window to end the session.

### 1.6.4 · New tab background fix

Fixed a dark rectangle in the upper-left corner of the new tab page. Axeron keeps full color precision while retaining Chromium’s low-memory mode. Run `node tests/background.cjs` after building to check the background in three themes.

### 1.6.3 · Full-screen video

Use the player's full-screen button in a tab, embedded player, private window or sidebar. Press **Esc** to return to the page. If you entered browser full screen with **F11** first, leaving the video keeps the browser in full screen. Closing a full-screen video tab restores the previous window layout.

### 1.6.2 · Browser menu, full screen and private Tor window

Use **☰** at the right of the toolbar for tabs, history, downloads, extensions, profiles and settings. The sidebar stays available. Press **F11** to toggle full screen.

**☰ → Private window with Tor** opens an isolated Axeron window with its own temporary session. First use directly downloads the [Tor Expert Bundle](https://www.torproject.org/download/tor/) for Windows x64 and verifies the archive and executable against pinned SHA-256 values. The window enables browsing after a Tor exit check. Only this window uses Tor. It blocks downloads, pop-ups and device permissions. Normal private tabs continue to use the regular network.

Axeron uses Chromium and lacks the full fingerprinting and anonymity protections of [Tor Browser](https://support.torproject.org/tor-browser/security/using-tor-with-other-browsers/). Use Tor Browser when anonymity is important. See [privacy details](PRIVACY.md) and [performance measurements](BENCHMARK.md).

### 1.6.1 · Lower memory use on the new tab page

Axeron creates a site renderer when you navigate. It loads filter rules on demand and releases them after 15 seconds without a site or web panel. Automatic list refresh waits for an open site or panel. Rust tracks per-tab memory, excludes shared renderers and checks the five-second grace period before a background tab can be unloaded.

See the [Windows measurements and test instructions](BENCHMARK.md) for memory use and first navigation timings.

### 1.6.0 · First run, local PINs and per-tab memory controls

New users get a welcome screen before creating their profile. Existing installations retain their sign-in settings. Under **Settings → Performance**, an optional per-tab target ranges from 256 to 4096 MB. The starting value is 1024 MB and the control is off by default. Axeron unloads an eligible idle tab after its main renderer stays over the target for five seconds. The active tab, media sessions, downloads and tabs sharing a main renderer are protected from this rule. This is an estimate and a soft limit. Unsaved edits can be lost. The global Windows memory limit remains independent.

Use [Discussions](https://github.com/xolzp/Axeron-OSS/discussions) for feedback and [Issues](https://github.com/xolzp/Axeron-OSS/issues/new) for reproducible bugs. Report vulnerabilities privately via [SECURITY.md](SECURITY.md).

### 1.5.1 · Link handling

Ordinary web links that request a new tab open inside Axeron, including links from the sidebar and private tabs. Middle-click and Ctrl+click keep your current tab in front. Explicit popup windows and sign-in flows that need a separate window remain available under your popup permissions.

### 1.5.0 · Community statistics

An optional prompt after sign-in lets you help count active installations. Usage reporting defaults to off and can be changed under **Settings → Privacy**. Participating installations report a random ID and version every ten minutes while a regular tab is selected. The online counter uses a rolling 15-minute window. Private tabs pause reporting. See the [privacy policy](PRIVACY.md) and [analytics setup](analytics/README.md).

The [English website](https://xolzp.github.io/Axeron-OSS/) includes Windows downloads, the public online count and GitHub release totals. Downloads include repeat downloads and upgrades. The badge may be cached by GitHub.

### 1.4.1 · Startup updates

Corrected the new tab wordmark and added an update window with download progress and scheduling. On 1.4.0, use **Settings → About Axeron Browser** to get this release.

### 1.4.0 · Axeron Browser

Browser X is now Axeron Browser. The name, repository and contacts have changed. Existing profile folders, bookmarks, vault encryption and signing keys stay compatible. See [migration notes](#updates) before installing.

**© 2026 Xolzp** · [GPL-3.0-only](LICENSE) · [Code signing policy](CODE_SIGNING.md) · [Privacy](PRIVACY.md) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md) · [Trademarks](TRADEMARKS.md)

Version 1.4.0 and later project code is released under GPL-3.0-only. Earlier ISC grants remain in place. See the [license review](LICENSING.md) and [third-party notices](NOTICE).

### 1.3.1 · Compact update button

When an update is ready, a turquoise double-arrow icon appears beside the address bar. Hover over it to see **Restart and update**. The full button label remains in **Settings → About Axeron Browser**.

### 1.3.0 · Rust Hybrid Update

Axeron Browser keeps the Electron interface, web views, profile controls, extensions and updater. A native Rust module connects to the main process through Node-API. Windows memory accounting, background tab decisions, power policy, network filtering and local library storage now use Rust. End users do not need a Rust installation.

The browser uses [Brave’s adblock-rust](https://github.com/brave/adblock-rust) to validate EasyList and EasyPrivacy, compile both lists, filter network requests and generate static hiding rules. Axeron ignores scriptlets and procedural actions. Electron handles request interception, navigation and downloads. Rust sanitizes file names and persists the non-private transfer list.

On first launch, each profile imports its 1.2 history, bookmarks and download list into `browser-x.sqlite`. Existing JSON files are kept for rollback and mirrored on edits or clean shutdown. New profiles use SQLite directly. The encrypted vault, cookies and profile passwords retain their previous formats.

| Area | What you can do |
| --- | --- |
| Tabs and sidebar | Drag, pin, duplicate, mute and reopen tabs. Add sites to a resizable web panel and reorder their icons. |
| New tab | Pick a background, rearrange bookmark icons, show or hide blocking statistics and choose a search provider. |
| Performance | Monitor browser-wide memory, set a memory limit, use game mode or enable battery saver at a chosen charge level. |
| Privacy | Use separate profiles, private tabs, per-site exceptions and four levels of ad and tracker blocking. |
| Appearance | Choose a theme, set an accent color and scale the browser interface from 85% to 125% independently of websites. |
| Extensions | Install compatible extensions and pin them to the toolbar. Support depends on the extension APIs available in Electron. |
| Languages | English, Ukrainian, Russian, Spanish and German, with automatic system language selection. |

Idle tabs freeze after five minutes by default. Change the timer or turn it off in **Settings → Performance**. The separate memory limiter may still unload tabs under pressure. Save unfinished work before using a low limit.

### Sign-in windows and site permissions

Axeron Browser opens sign-in windows with a connection to the original tab or sidebar page so a provider can send its result back. If a site reports that a pop-up was blocked, click the blocked-window icon beside the address bar or go to **Settings → Privacy → Pop-ups**. Choose **Allow** for the site you started from, return to the page and retry sign-in.

**After a click** is the default. **Block** denies new windows from the site. Rules apply to the exact protocol, host and port. Private rules are separate and expire when the last private tab closes. A provider may still restrict sign-in based on its own browser policy.

### Profiles and the local vault

Under **Bank cards → + Crypto wallet**, you can store a name, network, public address and 12 or 24 recovery words. The encrypted record stays in the local profile vault. Axeron Browser checks the word count only. It cannot recover funds or verify the phrase. Anyone with access to the unlocked vault can reveal the phrase. Keep a separate offline backup and never share the words with support or websites.

To change a profile credential, open **Settings → Profiles → Change password** next to that account. Enter the existing credential, choose a password of at least eight characters or a four-digit PIN, then confirm it.

Each profile has a separate vault credential shared by saved logins, cards and wallet records. Change it from either manager. PIN mode uses Windows account protection and is weaker than a strong password. Prefer a long, unique password for sensitive data. Switch back to password mode before moving the profile or reinstalling Windows. There is no credential recovery. Vault encryption covers vault records. Browsing history, bookmarks and other profile files are outside that vault.

## Build from source

Use Windows x64, Git, Node.js, npm, PowerShell and [rustup](https://rustup.rs/). This build used Node.js 26.15.0, npm 11.21.3, Rust 1.100.1 and [w64devkit](https://github.com/skeeto/w64devkit/releases) x64 2.12.1. Extract w64devkit and put its bin directory on PATH for the bundled SQLite compiler. The first build downloads dependencies and packaging tools.

```powershell
git clone https://github.com/xolzp/Axeron-OSS.git
cd Axeron-OSS
rustup toolchain install stable-x86_64-pc-windows-gnu --profile minimal
rustup override set stable-x86_64-pc-windows-gnu
$env:RUSTFLAGS = "-C link-self-contained=yes"
gcc --version
npm.cmd ci
```

If you downloaded the source ZIP, extract it and run `npm.cmd ci` in the directory containing `package.json`.

| Command | Result |
| --- | --- |
| `npm.cmd run dev` | Compile the app and start Electron. Close and rerun after source changes. |
| `npm.cmd run build` | Build the locked Rust module, compile TypeScript and prepare the bundled filter lists. |
| `npm.cmd run dist` | Build the NSIS installer and portable executable for Windows x64. |

The installer is written to `portable\Axeron-Browser-Setup.exe` and the standalone executable to `portable\Axeron-Browser.exe`. The unpacked app in `portable\win-unpacked` requires its companion files.

## Testing

See the [1.2.0 and 1.3.0 comparison](BENCHMARK.md) for the Windows 20-site runs, memory measurements and reproduction steps.

```powershell
npm.cmd test
node --test tests/updates.cjs tests/native.cjs tests/analytics.cjs
npm.cmd run dist
.\tests\smoke.ps1
```

The Electron tests use temporary profiles, artificial vault records and a local HTTP server. The update tests simulate GitHub responses, version comparisons and network errors. The PowerShell script launches the unpacked build three times to check browser features, profile isolation and state after restart. See the [bug report in Ukrainian](BUGS.md) for the initial findings.

## Keyboard shortcuts

| Action | Shortcut |
| --- | --- |
| New tab / private tab | `Ctrl+T` / `Ctrl+Shift+N` |
| Close / reopen tab | `Ctrl+W` / `Ctrl+Shift+T` |
| Address bar / bookmark | `Ctrl+L` / `Ctrl+D` |
| History / downloads | `Ctrl+H` / `Ctrl+J` |
| Developer tools | `F12` |

## Support development

If Axeron Browser helps you, you can support its development using one of the options below.

[**Support Axeron Browser on monobank ↗**](https://send.monobank.ua/jar/ABHBPZzEXz)

**Bridged USDT** · Confirm the network with the developer before transferring.

```text
0xf375524BF4529d70Bf01fCc944b763c367530910
```

**ETH**

```text
0xf375524BF4529d70Bf01fCc944b763c367530910
```

For questions, contact [axeron.support@gmail.com](mailto:axeron.support@gmail.com). You can also help by [reporting a bug](https://github.com/xolzp/Axeron-OSS/issues) with your Windows version and steps to reproduce it. Keep personal data out of reports.

## Project layout

- [src/](src/) contains the Electron main process, tab lifecycle, profiles, update checks, IPC and bindings to Rust.
- [native/](native/) contains the Rust Node-API module, Windows Job Object integration, battery detection, network rules, resource policies and SQLite storage.
- [scripts/](scripts/) contains native build tooling, release signing and the Windows restart helper.
- [ui/](ui/) contains the interface, translations, settings, menus and local vault.
- [filters/](filters/) and [shield/](shield/) contain filter lists and the bundled extension.
- [tests/](tests/) contains the Windows smoke-test runner and update tests.
- [package.json](package.json) defines the npm commands and installer configuration.

See [LICENSE](LICENSE), [COPYRIGHT](COPYRIGHT), [NOTICE](NOTICE) and [TRADEMARKS.md](TRADEMARKS.md) for licensing, attribution and branding.

---

[Telegram](https://t.me/Axeron_TG) · [X](https://x.com/Axeron_Browser) · [GitHub Issues](https://github.com/xolzp/Axeron-OSS/issues)
