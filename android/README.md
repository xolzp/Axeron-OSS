# Axeron Mobile 0.3.0

Android preview by Xolzp Code Labs. The app is a native Java client using the device's Android System WebView. It shares the Axeron mark and the 25 basic advertising and analytics domains from the desktop policy. It does not package Electron, use a Node bridge, or depend on a remote Axeron server.

## Try the preview

- Android 9 (API 28) or newer with an up-to-date Android System WebView. The preview APK uses a local development signature. It is not a Google Play or production release.
- The interface follows the device language for Ukrainian and falls back to English. Compact windows use bottom navigation. At a window width of 700 dp or more, a top tab strip and toolbar appear.
- Tap the tab count to list open tabs, or hold it to add a tab. Tap a title to switch. Long-press a web link to copy it or open another tab.
- Tap the star to add a bookmark. Tap again, hold a saved tile or use the pencil in Bookmarks to rename, edit the address, reorder or delete it. Icons come from visited pages or built-in artwork. Names and order stay local.
- Under Settings, enable a six-digit PIN to gate startup and return from the background. Changing or removing it requires the old PIN. No recovery is provided. This is an app lock, not encryption of the profile.
- Optimization disables JavaScript, automatic images, home artwork and app animations. Reload manually after switching. Some sites require normal mode.
- Incognito runs in a separate process with a fresh WebView directory. Private tabs close on leaving the app. Downloads, sync, bookmarks, DOM storage and Axeron history are disabled there. Profile cleanup is best effort after process exit and on the next private launch. This does not hide traffic from websites or the network.
- Tap the shield to switch basic domain filtering on or off. There is no full EasyList parser. Some sites may require filtering to be switched off.
- Use the menu to select DuckDuckGo (default), Google, Bing or Brave. A search is sent only after submission.
- Downloads require confirmation and use Android Download Manager. On Android 9 the destination is the app's external Downloads folder. Newer versions use public Downloads. Requests that require sign-in or blob URLs may not work.

## Axeron Sync

In Axeron for Windows 1.7.0 or newer, open the menu and choose Axeron Sync. Select your PC's address on the trusted local network and create a one-time code. Open Axeron Sync on Android, scan the QR shown by Windows 1.7.1 or newer or enter the complete code and tap Connect within three minutes. Keep Windows Sync open during the exchange. A firewall or isolated Wi-Fi network can prevent a connection.

Each transfer merges bookmarks without syncing deletions, and lists regular tab URLs from the other device. Only select links you trust. The exchange is encrypted using AES-GCM. The code contains the secret and should never be posted online. Full addresses can include sensitive parameters. Up to 500 combined bookmarks and 1 MiB per message are supported. No background server runs on Android.

## Data and limitations

URLs of up to 40 open tabs, the 200 most recent distinct history URLs, bookmarks and preferences are saved in the app's private storage. WebView manages its own site storage and cookies. Third-party cookies are disabled. The Clear browsing data menu offers separate controls for history, cache, cookies and WebStorage. It does not remove downloaded files, open tabs or bookmarks. To remove the app's local data completely, use Android app storage settings. Browser history, passwords and profiles are not shared with Axeron for Windows.

There is no Axeron telemetry, account, Tor, desktop extension support or automatic updater in this preview. HTTP links are allowed and highlighted. JavaScript is enabled, without a JavaScript interface to the app. Camera access is requested only for QR scanning. ZXing decodes preview frames locally. The scanner accepts Axeron pairing tokens for private IPv4 addresses. Review the address before connecting. Microphone, location and general file access are not requested. Android may reclaim background pages. Only URLs are restored after process death. Save unfinished work before navigating or closing a tab.

## Build

The mobile JNI library shares native/src/shared.rs with Windows. From the android directory on Windows, use Rust 1.100.1 and PowerShell:

    rustup target add aarch64-linux-android armv7-linux-androideabi x86_64-linux-android i686-linux-android
    ./rust/build.ps1

This builds four self-contained libraries with rust-lld and 16 KiB segment alignment before Gradle packaging. Java fallback rules cover systems without the library. For the Java/Windows exchange test, compile Nearby.java and tests/ExchangeTest.java to the same classes directory, set AXERON_JAVA_TEST to its absolute path and run node --test tests/nearby.cjs from the repository root after building the desktop client.

Open the android folder as a project in Android Studio with Android SDK 36, JDK 17 or 21 and Gradle 8.13. From this directory use an installed Gradle to run `gradle :app:assembleDebug` and `gradle :app:testDebugUnitTest`. Gradle uses your own debug key. Uninstall the preview before installing another build with a different certificate, after saving any needed data.

Plain JVM checks from this directory:

```
javac -encoding UTF-8 -d app/build/check app/src/main/java/com/xolzp/axeron/BrowserRules.java tests/RulesTest.java
java -cp app/build/check com.xolzp.axeron.RulesTest
```

Axeron code is GPL-3.0-only. See LICENSE and COPYRIGHT at repository root.
