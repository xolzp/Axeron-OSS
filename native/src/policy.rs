use napi_derive::napi;

#[napi]
pub fn saving(
    manual: bool,
    automatic: bool,
    unplugged: bool,
    percent: i32,
    threshold: i32,
) -> bool {
    manual || (automatic && unplugged && (0..=threshold).contains(&percent))
}

#[napi]
pub fn game_target(enabled: bool, limit: u32) -> u32 {
    if enabled {
        limit.min(1024)
    } else {
        1024
    }
}

// Return indices and actions only for tabs that need attention.
#[napi]
pub fn lifecycle_plan(ages: Vec<f64>, game: bool, eco: bool, minutes: u32) -> Vec<u32> {
    let mut plan = Vec::new();
    for (i, age) in ages.into_iter().enumerate() {
        let action = lifecycle_policy(age, true, game, eco, minutes);
        if action != 0 {
            plan.extend([i as u32, action]);
        }
    }
    plan
}

// 0 = keep, 1 = freeze, 2 = discard. Electron checks eligibility immediately before applying.
#[napi]
pub fn lifecycle_policy(age: f64, enabled: bool, game: bool, eco: bool, minutes: u32) -> u32 {
    if !enabled {
        return 0;
    }
    let (freeze, discard) = if game {
        (2000, 45000)
    } else if eco {
        (60000, 900000)
    } else {
        let delay = minutes.clamp(1, 180) * 60000;
        (delay, (delay + 600000).max(900000))
    };
    if age > discard as f64 {
        2
    } else if age >= freeze as f64 {
        1
    } else {
        0
    }
}

// -1 = reset, 0 = hold, 1 = collect, 2 = evict.
#[napi]
pub fn pressure(
    used: u32,
    enabled: bool,
    limit: u32,
    game: bool,
    collecting: bool,
    due: bool,
) -> i32 {
    let target = if game {
        game_target(enabled, limit)
    } else {
        limit
    } as u64;
    let usage = used as u64 * 100;
    if (!enabled && !game) || usage < target * if game { 90 } else { 80 } {
        return -1;
    }
    if !due && !(collecting && usage >= target * 92) {
        return 0;
    }
    if collecting {
        2
    } else {
        1
    }
}

#[napi]
pub fn victim(sizes: Vec<f64>, last: Vec<f64>) -> i32 {
    sizes
        .iter()
        .zip(last.iter())
        .enumerate()
        .max_by(|a, b| {
            a.1 .0
                .total_cmp(b.1 .0)
                .then_with(|| b.1 .1.total_cmp(a.1 .1))
                .then_with(|| b.0.cmp(&a.0))
        })
        .map_or(-1, |(i, _)| i as i32)
}

#[napi]
pub fn block(host: String, path: String, kind: String, level: u32, external: bool) -> bool {
    block_parts(&host, &path, &kind, level, external)
}

pub(crate) fn block_parts(host: &str, path: &str, kind: &str, level: u32, external: bool) -> bool {
    if kind == "mainFrame" {
        return false;
    }
    if crate::shared::blocked(host, level) {
        return true;
    }
    if level < 3 {
        return false;
    }
    let lower = if path.bytes().any(|b| b.is_ascii_uppercase()) {
        std::borrow::Cow::Owned(path.to_ascii_lowercase())
    } else {
        std::borrow::Cow::Borrowed(path)
    };
    if lower.split('/').any(|part| {
        matches!(
            part.split(['.', '_', '-']).next(),
            Some("ad" | "ads" | "adserver" | "tracking" | "pixel" | "beacon")
        )
    }) {
        return true;
    }
    level == 4
        && external
        && (matches!(kind, "ping" | "cspReport")
            || [
                "analytics",
                "telemetry",
                "tracker",
                "marketing",
                "metrics",
                "adservice",
                "sponsor",
            ]
            .iter()
            .any(|s| host.contains(s) || lower.contains(s)))
}

#[napi]
pub fn download_name(raw: String, prefix: String, occupied: Vec<String>) -> String {
    let clean: String = raw
        .rsplit(['\\', '/'])
        .next()
        .unwrap_or("")
        .chars()
        .map(|c| {
            if c < ' '
                || "<>:\"|?*".contains(c)
                || matches!(c,'\u{202a}'..='\u{202e}'|'\u{2066}'..='\u{2069}')
            {
                '_'
            } else {
                c
            }
        })
        .collect();
    let clean = clean.trim_end_matches([' ', '.']);
    let mut name = clean
        .chars()
        .rev()
        .take(120)
        .collect::<String>()
        .chars()
        .rev()
        .collect::<String>();
    if name.is_empty() {
        name = "download".into()
    }
    let lower = name.to_lowercase();
    let stem = lower.split('.').next().unwrap_or("").trim_end();
    if matches!(stem, "con" | "nul" | "prn" | "aux")
        || ((stem.starts_with("com") || stem.starts_with("lpt"))
            && stem.len() == 4
            && stem.as_bytes()[3].is_ascii_digit())
        || occupied.iter().any(|n| n.to_lowercase() == lower)
    {
        return format!("{}-{}", prefix, name);
    }
    name
}

#[napi]
pub fn address_kind(s: String) -> u32 {
    crate::shared::address_kind(&s)
}

// A single call per tick also reconciles frozen tabs. Entries are
// [last active timestamp, flags: 1=background, 2=frozen, 4=transition].
#[napi]
pub fn tab_actions(
    rows: Vec<f64>,
    now: f64,
    enabled: bool,
    game: bool,
    eco: bool,
    minutes: u32,
) -> Vec<u32> {
    let mut plan = Vec::new();
    for (i, pair) in rows.chunks_exact(2).enumerate() {
        let flags = pair[1] as u8;
        if flags & 4 != 0 {
            continue;
        }
        let action = lifecycle_policy(now - pair[0], enabled && flags & 1 != 0, game, eco, minutes);
        if action != 0 || flags & 2 != 0 {
            plan.extend([i as u32, action]);
        }
    }
    plan
}

#[napi]
pub fn merge_links(mut existing: Vec<String>, incoming: Vec<String>) -> Vec<String> {
    let mut seen: std::collections::HashSet<_> = existing.iter().cloned().collect();
    existing.extend(incoming.into_iter().filter(|url| seen.insert(url.clone())));
    existing
}

// Milliseconds between full process-tree samples. The cheap Job Object counter
// is still checked every second while a memory limit is enabled.
#[napi]
pub fn sample_delay(
    hidden: bool,
    eco: bool,
    game: bool,
    tab_limit: bool,
    busy: bool,
    used: u32,
    limit: u32,
) -> u32 {
    let cap = if game {
        game_target(limit != 0, limit)
    } else {
        limit
    };
    if tab_limit || busy || (cap != 0 && used as u64 * 4 >= cap as u64 * 3) {
        return 1000;
    }
    if game && hidden {
        3000
    } else if hidden {
        5000
    } else if eco {
        2000
    } else {
        1000
    }
}
