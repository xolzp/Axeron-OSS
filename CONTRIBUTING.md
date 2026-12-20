# Contributing to Axeron Browser

Use the [Windows build instructions](README.md#build-from-source). Work on a separate branch, keep changes focused and open a pull request against main. Describe the user-visible impact and tests. Include screenshots for UI changes, with personal information removed.

By submitting a contribution you confirm that you have the right to provide it under GPL-3.0-only. You retain copyright in your contributions. Identify third-party material and its license, and document substantial AI assistance. Preserve attribution and include lockfile updates when changing dependencies.

Run `npm.cmd run build`, `node --test tests/updates.cjs tests/native.cjs` and the relevant Electron tests. Use disposable profiles and synthetic records. Do not include actual credentials, wallet words, private keys, local profiles, signed update files or executables.

Changes touching permissions, the vault, untrusted web content or the updater should explain their security impact. Use [private reporting](SECURITY.md) for vulnerabilities. Xolzp reviews external changes before merging and approves public releases.
