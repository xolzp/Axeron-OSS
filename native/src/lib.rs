mod shared;
mod budget;
mod network;
mod policy;
mod storage;
mod windows;
use napi_derive::napi;
#[napi]
pub fn api_version() -> u32 {
    1
}
