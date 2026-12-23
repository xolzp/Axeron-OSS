# Axeron Mobile 0.1.0 alpha

Android preview by Xolzp Code Labs. The app is a native Java client using the device's Android System WebView. It shares the Axeron mark and the 25 basic advertising and analytics domains from the desktop policy. It does not package Electron, use a Node bridge, or depend on a remote Axeron server.

## Try the preview

- Android 9 (API 28) or newer with an up-to-date Android System WebView. The preview APK uses a local development signature. It is not a Google Play or production release.
- The interface follows the device language for Ukrainian and falls back to English. Compact windows use bottom navigation. At a window width of 700 dp or more, a top tab strip and toolbar appear.
- Tap the tab count to list open tabs, or hold it to add a tab. Tap a title to switch. Long-press a web link to copy it or open another tab.
- Tap the star to add or remove a bookmark. Long-press a bookmark or history entry in the menu to remove it.
- Tap the shield to switch basic domain filtering on or off. There is no full EasyList parser. Some sites may require filtering to be switched off.
- Use the menu to select DuckDuckGo (default), Google, Bing or Brave. A search is sent only after submission.
- Downloads require confirmation and use Android Download Manager. On Android 9 the destination is the app's external Downloads folder. Newer versions use public Downloads. Requests that require sign-in or blob URLs may not work.

## Data and limitations

URLs of up to 40 open tabs, the 200 most recent distinct history URLs, bookmarks and preferences are saved in the app's private storage. WebView manages its own site storage and cookies. Third-party cookies are disabled. The Clear browsing data menu offers separate controls for history, cache, cookies and WebStorage. It does not remove downloaded files, open tabs or bookmarks. To remove the app's local data completely, use Android app storage settings. Browser history, passwords and profiles are not shared with Axeron for Windows.

There is no Axeron telemetry, account, private browsing, Tor, desktop extension support or automatic updater in this preview. HTTP links are allowed and highlighted. JavaScript is enabled, without a JavaScript interface to the app. Android permissions for camera, microphone, location and general file access are not requested. Android may reclaim background pages. Only URLs are restored after process death. Save unfinished work before navigating or closing a tab.

## Build

Open the android folder as a project in Android Studio with Android SDK 36, JDK 17 or 21 and Gradle 8.13. From this directory use an installed Gradle to run `gradle :app:assembleDebug` and `gradle :app:testDebugUnitTest`. Gradle uses your own debug key. Uninstall the preview before installing another build with a different certificate, after saving any needed data.

Plain JVM checks from this directory:

```
javac -encoding UTF-8 -d app/build/check app/src/main/java/com/xolzp/axeron/BrowserRules.java tests/RulesTest.java
java -cp app/build/check com.xolzp.axeron.RulesTest
```

Axeron code is GPL-3.0-only. See LICENSE and COPYRIGHT at repository root.
