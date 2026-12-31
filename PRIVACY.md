# Axeron Browser privacy policy

## Your choices

Xolzp Code Labs (XCL) maintains Axeron. Usage statistics are off unless you agree in a profile. If enabled, Axeron sends a random installation ID and browser version through Cloudflare every ten minutes. No browsing history is included. You can leave all four installation options off. For security, check for updates manually if you turn off automatic checks.

The installer and first-run screen offer independent choices for GitHub updates, filter downloads, website icons and a usage consent prompt. Choices apply to this Windows account across installed and portable editions. Settings are stored in %APPDATA%\Axeron Privacy. A new interactive setup renews profile consent. Silent upgrades preserve saved preferences. With no saved setup choices, Axeron displays this policy before checking for updates. Under Settings → Privacy you can change automatic connections and turn statistics on or off for the current profile. Requests already in progress may finish. The local blocking counters in Settings → Statistics are separate.

## Optional Tor window

Only the separate private Tor window uses the Tor client. First use or a missing or changed binary triggers a direct HTTPS request to dist.torproject.org for the Windows x64 Expert Bundle (16.0.4, Tor 0.4.9.18). That server sees your normal network address. The pinned version changes through Axeron updates. The verified client and license remain in the profile. The Tor client runs separately and connects to relays.

The start page is local. Axeron checks `https://check.torproject.org/api/ip` in the background through its local SOCKS5 proxy before enabling browsing. Navigation to the verification host is blocked in the Tor window. Searches in this window go to DuckDuckGo when submitted. Other tabs, browser updates and other browser services keep their normal connections.

The Tor window uses a temporary Chromium partition and does not add visits to Axeron history. Closing the window stops its Tor client and requests cleanup of temporary state. A crash can leave temporary files. Do not rely on this for anonymity. Chromium fingerprinting, accounts, operating system activity and traffic correlation can expose identity. See the [Tor Project guidance](https://support.torproject.org/tor-browser/security/using-tor-with-other-browsers/).

When you opt in to website fonts, regular pages may detect the chosen font through text measurements. This option is disabled in private tabs.

Custom interface fonts are copied into local browser storage. Axeron does not upload these files or install them in Windows. To remove a font, select it under Settings → Appearance and confirm removal.

Version 1.7.5 · Maintained by Xolzp · [axeron.support@gmail.com](mailto:axeron.support@gmail.com)

## On this computer

Settings, profile metadata, bookmarks, history, download records, pinned sites, session URLs, site permissions, wallpaper and filter statistics are stored locally. Existing installations retain the Browser X data directory. Some older JSON files remain for rollback. Chromium also stores site data such as cookies, cache and local storage. No Axeron cloud account or history synchronization is required.

A profile credential controls entry through the application. It does not encrypt all profile files. The separate local vault uses AES-GCM with a key derived from the vault password or PIN. The vault window blocks HTTP and HTTPS requests. An unlocked vault, a compromised computer or someone with the vault credential can expose records. Keep recovery words offline and never send secrets to support. There is no credential recovery.

Four-digit PINs are optional for the profile and the entire shared vault. PIN mode additionally protects the profile verifier or encrypted vault with Electron safeStorage on Windows. This is tied to the current Windows user and local encryption data. It does not protect against other software running as that user. PINs have far fewer possible values than long passwords. Use a strong password for sensitive records. Switch to passwords before moving data or reinstalling Windows. Incorrect profile PINs and incorrect vault credentials trigger local retry delays from 5 to 180 minutes.

## Optional usage statistics

Starting in 1.5.0, each profile can opt in after unlocking or under **Settings → Privacy → Usage statistics**. Closing or cancelling the prompt leaves collection off. The browser sends no usage report before consent. Turning it off stops future reports and cancels pending requests. Unsent reports are not stored or replayed.

While a regular tab is active, including when the browser is minimized, participating copies send a random installation UUID and app version over HTTPS to `axeron-analytics.axeron-xolzp.workers.dev/beat` at startup and approximately every ten minutes. Private tabs pause reporting. Consenting profiles sharing the same data folder share one ID. No account name, page URL, search, vault data or hardware ID is included. This is pseudonymous data. Cloudflare processes network metadata such as IP addresses to deliver and protect requests. The analytics database does not store IP addresses.

The Worker replaces the UUID with its SHA-256 digest and keeps the last version and server timestamp. Inactive records expire after 30 days, with cleanup every ten minutes. The public count includes installations seen within the past 15 minutes, so a recently closed browser can still be counted. Counts are estimates, not verified people. Aggregate ten-minute samples expire after 366 days. The peak count has no identifier and is retained indefinitely. The maintainer sees only aggregates in the dashboard, including activity windows and versions.

The download site requests a public online count from Cloudflare and public release totals from GitHub. It does not send browser installation identifiers or submit heartbeats. Contact axeron.support@gmail.com with privacy questions.

## Network activity

- Sites, embedded resources and the selected search engine receive the requests you make, including search terms, IP address and browser information. Links to community and donation services open the respective providers.
- Website icons can be loaded from bookmark, tab and sidebar sites, including default shortcuts. This may contact a site before you visit it. You can remove shortcuts.
- When automatic updates are enabled, GitHub receives release checks on every launch by default or every three days. The browser stores the chosen schedule, last successful check time and attempted version locally across profiles. At startup, verified updates install automatically. In an open session, updates can download in the background and wait for a restart.
- If enabled, automatic filter updates contact easylist.to while protection is active. Bundled filtering remains available offline. Network and cosmetic matching run locally. You can change protection settings and configure site exceptions.
- Disabling icon requests turns off requests from the browser interface. Open sites and extensions may still load their own images or make connections. Session restore loads previously open pages. Disable it separately in Settings if you want to start with a blank tab.
- Service policies include https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement and https://www.cloudflare.com/privacypolicy/ and https://policies.google.com/privacy and https://duckduckgo.com/privacy and https://www.torproject.org/about/privacy/ .
- Installing an extension can contact Google or the selected download site. Extensions may read or transmit data according to their permissions. Review their publishers and remove unused extensions.
- Camera and microphone requests require permission. Only grant access to sites you trust. Third-party services apply their own policies.

## Private tabs and removal

Tab protection keeps a temporary flag when you edit a supported field in the main document. The protection feature does not read or store the field contents. Sites you manually protect in regular browsing are saved by hostname in your profile.

Axeron Sync is opt-in for each transfer. Windows listens only on the selected private IPv4 address for up to three minutes. The single-use code contains a secret. Enter it only on your own Android device. AES-GCM protects the exchanged bookmarks and full addresses of regular tabs, which may include sensitive query strings. Both devices keep merged bookmarks. Received tab lists stay in memory until cleared or closed. No passwords, cookies, browsing history or private tabs are part of the transfer. Clearing a bookmark on one device does not remove it from another. No Axeron cloud account is involved.

Private tabs use an in-memory web session and are excluded from normal browsing history and session restore. Private browsing does not hide traffic from websites or network operators. Downloaded files and deliberately saved items may remain. Downloaded files require separate deletion.

Use browser controls to clear history, remove entries and delete profiles. Removed profile data may remain in the Windows Recycle Bin or backups. The uninstaller preserves user data. Before manually removing any profile data, close the browser and back up anything you want to keep.

If you contact support, the email provider processes your message. Include only the information needed to resolve the issue. Never send a vault, seed phrase, full profile or payment information.
