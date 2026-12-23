# Code signing policy

Axeron Browser is maintained by [Xolzp](https://github.com/xolzp). Xolzp is the project author, reviewer of external changes and release approver. Each public release requires a manual decision. Report concerns through [SECURITY.md](SECURITY.md). See [PRIVACY.md](PRIVACY.md).

## Current trust model

Windows EXEs do not carry an Authenticode signature. No public certificate, SignPath approval or third-party endorsement is claimed. Windows may report an unknown publisher.

The updater verifies an Ed25519 signature over update.json with the public key in src/update-key.ts. It checks the version, size and SHA-256 of the selected package before installation. SHA256SUMS.txt provides an additional manual integrity check. Verify initial downloads using a trusted copy of the key or independently obtained hashes.

## Release checklist

1. Review the exact source commit and lockfiles. Run Windows builds and tests with temporary profiles. Review notices and external dependencies.
2. Compare the bundled version, package names, update key and repository ID. Check the manual upgrade path and verify both editions before publication.
3. Keep signing separate from CI and untrusted code. The existing key is protected by Windows DPAPI under the maintainer account. Do not commit it or generate a replacement during a rename.
4. Sign the final package manifest locally. Compare uploaded sizes and hashes against local artifacts before approving the draft. Publish source under the matching tag with build instructions and this policy linked from the release notes.
5. Verify the public release, signature and download links. Pause distribution and investigate reports of compromised packages.

## SignPath readiness

Xolzp Code Labs (XCL) is the project team name. The maintainer has applied to SignPath Foundation. Approval is pending. The Windows workflow builds unsigned artifacts from source with locked dependencies and records their version and SHA-256. Current releases are locally packaged and reviewed by Xolzp.

Before enabling SignPath, verify MFA for everyone with repository or signing access, obtain the approved project and policy identifiers, and confirm which Axeron artifacts are eligible. Require verified build provenance, matching product metadata and manual approval for each signing request. Exclude upstream binaries from individual signing. Apply the approved attribution on the homepage and download page only once signing is active. Verify Authenticode and timestamp on final files before creating the updater manifest. See the [current terms](https://signpath.org/terms).
