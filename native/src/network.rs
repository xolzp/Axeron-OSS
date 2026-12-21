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
        let resource = match kind.as_str() {
            "subFrame" => "sub_frame",
            "webSocket" => "websocket",
            "cspReport" => "csp_report",
            "objectSubRequest" => "object_subrequest",
            x => x,
        };
        let Ok(request) = Request::new(&url, &source, resource, &method) else {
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
