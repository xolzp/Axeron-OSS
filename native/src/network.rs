use adblock::{lists::ParseOptions, request::Request, Engine, FilterSet};
use napi::{bindgen_prelude::Buffer, Error, Result};
use napi_derive::napi;

#[napi]
pub fn complete_lists(text: String) -> bool {
    use adblock::lists::{parse_filter, ParsedLine};
    let mut network = 0;
    let mut cosmetic = 0;
    for line in text.lines() {
        match parse_filter(line, false, ParseOptions::default()) {
            Ok(ParsedLine::Network(_)) => network += 1,
            Ok(ParsedLine::Cosmetic(_)) => cosmetic += 1,
            _ => continue,
        }
        if network >= 30000 && cosmetic >= 5000 {
            return true;
        }
    }
    false
}

// One snapshot for both network and cosmetic lookups.
#[napi]
pub fn compile_network(text: String) -> Buffer {
    let mut filters = FilterSet::new(false);
    filters.add_filter_list(text, ParseOptions::default());
    Engine::new_with_filter_set(filters).serialize().into()
}

#[napi]
pub struct Network {
    engine: Engine,
}
#[napi]
impl Network {
    #[napi(constructor)]
    pub fn new(data: Buffer) -> Result<Self> {
        let mut engine = Engine::default();
        engine
            .deserialize(&data)
            .map_err(|_| Error::from_reason("Invalid network rules"))?;
        Ok(Self { engine })
    }
    // Only inject static selectors with a fixed declaration. Never run list scriptlets.
    #[napi]
    pub fn cosmetics(&self, url: String) -> String {
        let resources = self.engine.url_cosmetic_resources(&url);
        let mut css = String::new();
        for selector in resources.hide_selectors {
            if selector.contains(['{', '}', '@', '\\']) || selector.contains("/*") {
                continue;
            }
            css.push_str(&selector);
            css.push_str("{display:none!important}\n");
        }
        css
    }

    // -1 = explicit exception, 0 = fall through to level rules, 1 = block
    #[napi]
    pub fn check(
        &self,
        url: String,
        source: String,
        kind: String,
        method: String,
        third_only: bool,
    ) -> i32 {
        self.lookup(&url, &source, &kind, &method, third_only)
    }

    #[napi]
    pub fn decide(
        &self,
        url: String,
        source: String,
        kind: String,
        method: String,
        level: u32,
    ) -> i32 {
        decide(Some(self), &url, &source, &kind, &method, level)
    }

    fn lookup(&self, url: &str, source: &str, kind: &str, method: &str, third_only: bool) -> i32 {
        let resource = match kind {
            "subFrame" => "sub_frame",
            "webSocket" => "websocket",
            "cspReport" => "csp_report",
            "objectSubRequest" => "object_subrequest",
            x => x,
        };
        let Ok(request) = Request::new(url, source, resource, method) else {
            return 0;
        };
        if third_only && !request.is_third_party {
            return 0;
        }
        let result = self.engine.check_network_request(&request);
        if result.should_block() {
            1
        } else if result.exception.is_some() {
            -1
        } else {
            0
        }
    }
}

// Only the common serialized Chromium URL form. Return control to WHATWG URL
// for credentials, IDNs in Unicode, nonstandard ports, escaped hosts, etc.
fn parts(url: &str) -> Option<(&str, &str, &str)> {
    let rest = url
        .strip_prefix("https://")
        .or_else(|| url.strip_prefix("http://"))?;
    let end = rest.find('/')?;
    let host = &rest[..end];
    if host.is_empty()
        || !host
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'.' || b == b'-')
    {
        return None;
    }
    // WHATWG canonicalizes numeric hosts, e.g. 127.1.
    let last = host.trim_end_matches('.').rsplit('.').next()?;
    if last.is_empty() || last.starts_with("0x") || last.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    Some((&url[..url.len() - rest.len() + end + 1], host, &rest[end..]))
}

// -1 asks the caller to use the platform URL parser. 2 requests lazy loading.
fn decide(
    engine: Option<&Network>,
    url: &str,
    source: &str,
    kind: &str,
    method: &str,
    level: u32,
) -> i32 {
    if kind == "mainFrame" {
        return 0;
    }
    let Some((origin, host, tail)) = parts(url) else {
        return -1;
    };
    let same = source.starts_with(origin);
    if level >= 2 && !(level == 2 && same) {
        let Some(net) = engine else { return 2 };
        match net.lookup(
            url,
            if source.is_empty() { url } else { source },
            kind,
            method,
            level == 2,
        ) {
            1 => return 1,
            -1 => return 0,
            _ => {}
        }
    }
    let external =
        level == 4 && !same && (source.starts_with("http:") || source.starts_with("https:"));
    if external && parts(source).is_none() {
        return -1;
    }
    let path = if level >= 3 {
        let p = tail.split(['?', '#']).next().unwrap_or_default();
        if p.contains(['\\', '\r', '\n', '\t'])
            || p.contains("/.")
            || p.contains('%')
            || p.ends_with(' ')
        {
            return -1;
        }
        p
    } else {
        ""
    };
    crate::policy::block_parts(host, path, kind, level, external) as i32
}

#[napi]
pub fn basic_decision(url: String, source: String, kind: String, level: u32) -> i32 {
    decide(None, &url, &source, &kind, "GET", level)
}
