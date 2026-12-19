<div align="center">
  <img src="ui/mark.png" width="88" height="88" alt="Browser X">
  <h1>Browser X</h1>
  <p><strong>A Windows browser with a side-by-side web panel, built-in ad blocking and memory controls.</strong></p>
  <p>
    <a href="https://github.com/xolzp/BrowserX_OSS/releases/latest/download/Browser-X-Setup.exe"><img alt="Download Windows installer" src="https://img.shields.io/badge/Download_Windows_installer-54dbc1?style=for-the-badge&labelColor=141418"></a>
    <a href="https://github.com/xolzp/BrowserX_OSS/releases/latest/download/Browser-X.exe"><img alt="Download portable EXE" src="https://img.shields.io/badge/Portable_EXE-24272e?style=for-the-badge"></a>
  </p>
  <p>Windows x64 · Electron · Chromium · TypeScript</p>
  <p><a href="#installation">Installation</a> · <a href="#build-from-source">Build from source</a> · <a href="#testing">Testing</a> · <a href="#support-development">Support development</a> · <a href="https://github.com/xolzp/BrowserX_OSS/releases">All releases</a></p>
</div>

Keep a chat open alongside a video, pin a reference page next to your work, or put idle tabs to sleep before starting a game. Browser X remembers the width of your web panel, your shortcuts and your preferences for each profile.

## Installation

| Download | How to use it |
| --- | --- |
| [Windows installer](https://github.com/xolzp/BrowserX_OSS/releases/latest/download/Browser-X-Setup.exe) | Close Browser X, run `Browser-X-Setup.exe` and choose an installation folder. Launch Browser X from the Start menu. |
| [Portable edition](https://github.com/xolzp/BrowserX_OSS/releases/latest/download/Browser-X.exe) | Run `Browser-X.exe` directly. Profile data is stored separately in the Windows application data directory. |
| [SHA-256 checksums](https://github.com/xolzp/BrowserX_OSS/releases/latest/download/SHA256SUMS.txt) | Compare the published digest with the output of `Get-FileHash .\Browser-X-Setup.exe -Algorithm SHA256` in PowerShell. |

These Windows builds are unsigned. Download them from this repository’s [Releases](https://github.com/xolzp/BrowserX_OSS/releases) page. To uninstall the installed edition, open **Windows Settings → Apps → Installed apps → Browser X**.

### Updates

**Upgrading from 1.1.1 or earlier?** Download your edition manually once. Starting with 1.2.0, Windows builds check GitHub after startup and every 24 hours. Browser X downloads the matching installer or portable package in the background. Check progress in **Settings → About Browser X**. Save your work and click **Restart and update** when ready. Active downloads must finish first. The portable edition needs write access to its folder.

The updater verifies an Ed25519 signature on the release manifest and checks the package size and SHA-256 digest. Failed verification prevents automatic installation. The Windows executables still lack Authenticode signatures.

Windows builds use the .NET Framework 4.x C# compiler included with Windows x64 to build the restart helper. For maintainers, run `node scripts/sign.cjs portable` with the actual build directory after building both executables. Publish `update.json` and `update.sig` alongside them under the matching stable version tag. Keep the DPAPI-protected signing key in `%LOCALAPPDATA%\BrowserX-Release` private and preserve access to its Windows account. Losing the key requires a manual upgrade to trust a replacement. Forks should change the repository URLs and generate their own key pair with `node scripts/sign.cjs init` in a fresh environment without an existing src/update-key.ts.

## Features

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

Browser X opens sign-in windows with a connection to the original tab or sidebar page so a provider can send its result back. If a site reports that a pop-up was blocked, click the blocked-window icon beside the address bar or go to **Settings → Privacy → Pop-ups**. Choose **Allow** for the site you started from, return to the page and retry sign-in.

**After a click** is the default. **Block** denies new windows from the site. Rules apply to the exact protocol, host and port. Private rules are separate and expire when the last private tab closes. A provider may still restrict sign-in based on its own browser policy.

### Profiles and the local vault

Under **Bank cards → + Crypto wallet**, you can store a name, network, public address and 12 or 24 recovery words. The encrypted record stays in the local profile vault. Browser X checks the word count only. It cannot recover funds or verify the phrase. Anyone with access to the unlocked vault can reveal the phrase. Keep a separate offline backup and never share the words with support or websites.

To change a profile password, open **Settings → Profiles → Change password** next to that account. Enter the current password for the selected profile, then enter and confirm the new one. The minimum length is eight characters.

Each profile has a separate master password shared by its saved logins and cards. Change it from either manager. There is no password recovery. Vault encryption covers vault records. Browsing history, bookmarks and other profile files are outside that vault.

## Build from source

Use Windows x64, Git, Node.js, npm and PowerShell. The project has been built with Node.js 26.15.0 and npm 11.21.3. The first build needs internet access to download dependencies and packaging tools.

```powershell
git clone https://github.com/xolzp/BrowserX_OSS.git
cd BrowserX_OSS
npm.cmd ci
```

If you downloaded the source ZIP, extract it and run `npm.cmd ci` in the directory containing `package.json`.

| Command | Result |
| --- | --- |
| `npm.cmd run dev` | Compile the app and start Electron. Close and rerun after source changes. |
| `npm.cmd run build` | Compile TypeScript and prepare the bundled filter lists. |
| `npm.cmd run dist` | Build the NSIS installer and portable executable for Windows x64. |

The installer is written to `portable\Browser-X-Setup.exe` and the standalone executable to `portable\Browser-X.exe`. The unpacked app in `portable\win-unpacked` requires its companion files.

## Testing

```powershell
npm.cmd test
node --test tests/updates.cjs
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

If Browser X helps you, you can support its development using one of the options below.

[**Support Browser X on monobank ↗**](https://send.monobank.ua/jar/ABHBPZzEXz)

**Bridged USDT** · Confirm the network with the developer before transferring.

```text
0xf375524BF4529d70Bf01fCc944b763c367530910
```

**ETH**

```text
0xf375524BF4529d70Bf01fCc944b763c367530910
```

For questions, contact [BrowserX.help@gmail.com](mailto:BrowserX.help@gmail.com). You can also help by [reporting a bug](https://github.com/xolzp/BrowserX_OSS/issues) with your Windows version and steps to reproduce it. Keep personal data out of reports.

## Project layout

- [src/](src/) contains the Electron main process, tab lifecycle, profiles, update checks, IPC and Windows memory management.
- [ui/](ui/) contains the interface, translations, settings, menus and local vault.
- [filters/](filters/) and [shield/](shield/) contain filter lists and the bundled extension.
- [tests/](tests/) contains the Windows smoke-test runner and update tests.
- [package.json](package.json) defines the npm commands and installer configuration.

The project declares ISC in `package.json`. EasyList and EasyPrivacy are provided by [EasyList](https://easylist.to/) under their [own terms](https://easylist.to/pages/licence.html). Dependencies retain their respective licenses.

---

[Telegram](https://t.me/BrowserX_TG) · [X](https://x.com/BrowserX_Twitt) · [GitHub Issues](https://github.com/xolzp/BrowserX_OSS/issues)
