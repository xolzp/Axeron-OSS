# License review for 1.4.0

The maintainer authorized GPL-3.0-only for the original Axeron Browser code from 1.4.0. The Git history through Browser X 1.3.1 lists one author identity. Git authorship alone does not prove ownership. The project includes AI-assisted work. This review is a dependency and provenance check, not a legal opinion.

| Material | Findings and distribution approach |
| --- | --- |
| Previous project releases | The earlier package metadata declared ISC. Preserve existing grants, notices and copies. See [COPYRIGHT](COPYRIGHT) and [ISC](https://opensource.org/license/isc). |
| Project code | [GNU GPL version 3 only](LICENSE). The full corresponding project source, build scripts and lockfiles are supplied through the matching public tag. Include them when redistributing modified binaries as required by the GPL. Commercial redistribution remains permitted. |
| Electron, Chromium and SQLite | Retain the runtime notices. Chromium is a multi-license distribution. SQLite upstream is public domain. These components retain their own terms. |
| npm production dependencies | The 1.4.0 lockfile lists MIT and MPL-2.0. The Ghostery packages remain under MPL-2.0. |
| Native dependency graph | The Windows graph includes MIT, Apache-2.0, ISC, Zlib, Unicode-3.0, MPL-2.0 and dual-license alternatives. Retain the applicable notices. Select MIT for Unlicense OR MIT where applicable. |
| MPL components | Keep unmodified component source available under MPL-2.0. Verify secondary-license eligibility before combining modified files with GPL code. See the [Mozilla FAQ](https://www.mozilla.org/en-US/MPL/2.0/FAQ/). |
| Filter data | EasyList and EasyPrivacy retain their headers and exceptions. Use the GPLv3 option under [upstream terms](https://easylist.to/pages/licence.html) where available. |
| Identity | The project name and logo are subject to [branding guidance](TRADEMARKS.md). No registered trademark or exclusive ownership of third-party content is asserted. |

No obvious blocker was identified in the declared licenses for this transition. The review does not certify the provenance of every asset, AI-generated fragment, nested Chromium component or downloaded filter. Recheck new dependencies, alternative license expressions and third-party materials for each release.

Run `npm.cmd run build` to generate the dependency notices in dist/THIRD-PARTY.txt. The build reads package-lock.json and locked Cargo metadata. The packaged Windows resources include the project license and notices. Source archives for third-party libraries are linked alongside their versions.
