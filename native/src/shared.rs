// Literal dispatch avoids scanning the entire list for every suffix.
fn minimum_level(suffix: &str) -> u32 {
    match suffix {
        "doubleclick.net" | "googlesyndication.com" | "google-analytics.com" => 1,
        "googletagmanager.com"
        | "adservice.google.com"
        | "connect.facebook.net"
        | "hotjar.com"
        | "clarity.ms"
        | "adnxs.com"
        | "taboola.com"
        | "adsrvr.org"
        | "criteo.com"
        | "criteo.net"
        | "scorecardresearch.com"
        | "quantserve.com"
        | "amazon-adsystem.com"
        | "pubmatic.com"
        | "rubiconproject.com"
        | "ads-twitter.com"
        | "analytics.tiktok.com"
        | "pixel.wp.com"
        | "adform.net"
        | "bat.bing.com"
        | "mc.yandex.ru"
        | "outbrain.com" => 2,
        "mixpanel.com"
        | "segment.io"
        | "amplitude.com"
        | "fullstory.com"
        | "ads.linkedin.com"
        | "snap.licdn.com"
        | "analytics.twitter.com"
        | "stats.wp.com"
        | "mouseflow.com"
        | "matomo.cloud" => 3,
        _ => u32::MAX,
    }
}

pub fn blocked(host: &str, level: u32) -> bool {
    // The longest rule has three labels. Only check the last two and three.
    let host = host.trim_end_matches('.');
    let mut dots = host.rmatch_indices('.');
    if dots.next().is_none() {
        return false;
    }
    let start = dots.next().map(|(i, _)| i + 1).unwrap_or(0);
    let level = level.clamp(1, 4);
    if minimum_level(&host[start..]) <= level {
        return true;
    }
    if start == 0 {
        return false;
    }
    let start = dots.next().map(|(i, _)| i + 1).unwrap_or(0);
    minimum_level(&host[start..]) <= level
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
