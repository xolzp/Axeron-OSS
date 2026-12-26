const LOW: &[&str] = &[
    "doubleclick.net",
    "googlesyndication.com",
    "google-analytics.com",
];
const STANDARD: &[&str] = &[
    "googletagmanager.com",
    "adservice.google.com",
    "connect.facebook.net",
    "hotjar.com",
    "clarity.ms",
    "adnxs.com",
    "taboola.com",
    "adsrvr.org",
    "criteo.com",
    "criteo.net",
    "scorecardresearch.com",
    "quantserve.com",
    "amazon-adsystem.com",
    "pubmatic.com",
    "rubiconproject.com",
    "ads-twitter.com",
    "analytics.tiktok.com",
    "pixel.wp.com",
    "adform.net",
    "bat.bing.com",
    "mc.yandex.ru",
    "outbrain.com",
];
const HIGH: &[&str] = &[
    "mixpanel.com",
    "segment.io",
    "amplitude.com",
    "fullstory.com",
    "ads.linkedin.com",
    "snap.licdn.com",
    "analytics.twitter.com",
    "stats.wp.com",
    "mouseflow.com",
    "matomo.cloud",
];

pub fn blocked(host: &str, level: u32) -> bool {
    let mut suffix = host.trim_end_matches('.');
    loop {
        if LOW.contains(&suffix)
            || (level >= 2 && STANDARD.contains(&suffix))
            || (level >= 3 && HIGH.contains(&suffix))
        {
            return true;
        }
        match suffix.split_once('.') {
            Some((_, rest)) => suffix = rest,
            None => break,
        }
    }
    false
}

// 0: search, 1: local address, 2: hostname. URL parsing stays on the platform.
pub fn address_kind(s: &str) -> u32 {
    if s.is_empty() || s.chars().any(char::is_whitespace) {
        return 0;
    }
    let authority = s.split('/').next().unwrap_or_default();
    let host = authority.split(':').next().unwrap_or_default();
    if host.eq_ignore_ascii_case("localhost")
        || host == "127.0.0.1"
        || authority == "[::1]"
        || authority.starts_with("[::1]:")
    {
        1
    } else if authority.contains('.') {
        2
    } else {
        0
    }
}
