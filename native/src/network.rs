use adblock::{
    lists::{ParseOptions, RuleTypes},
    request::Request,
    Engine, FilterSet,
};
use napi::{bindgen_prelude::Buffer, Error, Result};
use napi_derive::napi;

// Compile only network rules. Cosmetic rules remain in the renderer-compatible CSS engine.
#[napi]
pub fn compile_network(text: String) -> Buffer {
    let mut filters = FilterSet::new(false);
    filters.add_filter_list(
        text,
        ParseOptions {
            rule_types: RuleTypes::NetworkOnly,
            ..Default::default()
        },
    );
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
