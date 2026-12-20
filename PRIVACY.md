# Axeron Browser privacy policy

Version 1.4.1 · Maintained by Xolzp · [axeron.support@gmail.com](mailto:axeron.support@gmail.com)

## On this computer

Settings, profile metadata, bookmarks, history, download records, pinned sites, session URLs, site permissions, wallpaper and filter statistics are stored locally. Existing installations retain the Browser X data directory. Some older JSON files remain for rollback. Chromium also stores site data such as cookies, cache and local storage. No Axeron cloud account or history synchronization is required.

A profile password controls entry through the application. It does not encrypt all profile files. The separate local vault encrypts its records using a master password and AES-GCM. The vault window blocks HTTP and HTTPS requests. An unlocked vault, a compromised computer or someone with the master password can expose records. Keep recovery words offline and never send secrets to support. There is no master password recovery.

## Network activity

- Sites, embedded resources and the selected search engine receive the requests you make, including search terms, IP address and browser information. Links to community and donation services open the respective providers.
- Website icons can be loaded from bookmark, tab and sidebar sites, including default shortcuts. This may contact a site before you visit it. You can remove shortcuts.
- GitHub receives release checks on every launch by default or every three days. The browser stores the chosen schedule, last successful check time and attempted version locally across profiles. At startup, verified updates install automatically. In an open session, updates can download in the background and wait for a restart.
- When protection is enabled, the browser checks EasyList and EasyPrivacy for updated filter lists. Network and cosmetic matching run locally. You can change protection settings and configure site exceptions.
- Installing an extension can contact Google or the selected download site. Extensions may read or transmit data according to their permissions. Review their publishers and remove unused extensions.
- Camera and microphone requests require permission. Only grant access to sites you trust. Third-party services apply their own policies.

## Private tabs and removal

Private tabs use an in-memory web session and are excluded from normal browsing history and session restore. Private browsing does not hide traffic from websites or network operators. Downloaded files and deliberately saved items may remain. Downloaded files require separate deletion.

Use browser controls to clear history, remove entries and delete profiles. Removed profile data may remain in the Windows Recycle Bin or backups. The uninstaller preserves user data. Before manually removing any profile data, close the browser and back up anything you want to keep.

If you contact support, the email provider processes your message. Include only the information needed to resolve the issue. Never send a vault, seed phrase, full profile or payment information.
