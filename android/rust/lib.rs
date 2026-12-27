#![cfg_attr(target_os = "android", no_std)]
// The desktop and Android clients compile exactly the same URL classifier and rules.
#[path = "../../native/src/shared.rs"]
mod shared;

#[cfg(target_os = "android")]
#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    loop {
        core::hint::spin_loop();
    }
}

use core::ffi::c_void;
type Env = *const *const *const c_void;
type Obj = *mut c_void;

// Read a bounded ASCII host or address from the JNI function table.
// Non-ASCII text and longer inputs use the platform fallback (-1).
unsafe fn classify(env: Env, string: Obj, mode: i32) -> i32 {
    if string.is_null() {
        return -1;
    }
    let length: unsafe extern "system" fn(Env, Obj) -> i32 = core::mem::transmute(*(*env).add(164));
    let region: unsafe extern "system" fn(Env, Obj, i32, i32, *mut u16) =
        core::mem::transmute(*(*env).add(220));
    let len = length(env, string);
    if !(1..=512).contains(&len) {
        return -1;
    }
    let mut units = core::mem::MaybeUninit::<[u16; 512]>::uninit();
    let mut ascii = core::mem::MaybeUninit::<[u8; 512]>::uninit();
    let src = units.as_mut_ptr().cast::<u16>();
    let dst = ascii.as_mut_ptr().cast::<u8>();
    region(env, string, 0, len, src);
    for i in 0..len as usize {
        let c = *src.add(i);
        if c > 127 {
            return -1;
        }
        *dst.add(i) = (c as u8).to_ascii_lowercase();
    }
    let s = core::str::from_utf8_unchecked(core::slice::from_raw_parts(dst, len as usize));
    match mode {
        0 => input_hints(s),
        1 => shared::blocked(s, 2) as i32,
        2 => plain_web(s) as i32,
        _ => -1,
    }
}

#[no_mangle]
pub unsafe extern "system" fn Java_com_xolzp_axeron_BrowserRules_inspect(
    env: Env,
    _class: Obj,
    input: Obj,
    mode: i32,
) -> i32 {
    classify(env, input, mode)
}

// Self-contained comparison for LLVM's slice equality lowering on Android.
#[cfg(target_os = "android")]
#[no_mangle]
unsafe extern "C" fn memcmp(a: *const c_void, b: *const c_void, len: usize) -> i32 {
    let (a, b) = (a.cast::<u8>(), b.cast::<u8>());
    for i in 0..len {
        let diff = a.add(i).read_volatile() as i32 - b.add(i).read_volatile() as i32;
        if diff != 0 {
            return diff;
        }
    }
    0
}

// Accept only a strict subset of java.net.URI. All other input (including
// ports, escapes, IDNs, IP addresses and credentials) uses the platform parser.
fn plain_web(url: &str) -> bool {
    let Some(rest) = url
        .strip_prefix("https://")
        .or_else(|| url.strip_prefix("http://"))
    else {
        return false;
    };
    let (host, path) = rest.split_once('/').unwrap_or((rest, ""));
    if host.len() > 253
        || !host.contains('.')
        || !host
            .rsplit('.')
            .next()
            .is_some_and(|t| t.starts_with(|c: char| c.is_ascii_alphabetic()))
    {
        return false;
    }
    host.split('.').all(|label| {
        !label.is_empty()
            && label.len() <= 63
            && !label.starts_with('-')
            && !label.ends_with('-')
            && label
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b == b'-')
    }) && path.bytes().all(|b| {
        b.is_ascii_alphanumeric()
            || matches!(b, b'/' | b'.' | b'-' | b'_' | b'?' | b'&' | b'=' | b'~')
    })
}

// Return all input hints together so the address bar needs one JNI call.
// The Java fallback handles Unicode and long inputs.
fn input_hints(s: &str) -> i32 {
    let mut flags = shared::address_kind(s) as i32;
    if s.starts_with("http://") || s.starts_with("https://") {
        flags |= 4
    }
    if let Some((prefix, tail)) = s.split_once(':') {
        if prefix.starts_with(|c: char| c.is_ascii_alphabetic())
            && prefix
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'+' | b'-' | b'.'))
        {
            flags |= 8;
        }
        if !prefix.is_empty()
            && !prefix.contains([' ', '/'])
            && tail
                .split([' ', '/'])
                .next()
                .is_some_and(|v| v.get(1..).is_some_and(|x| x.contains('@')))
        {
            flags |= 8;
        }
    }
    flags
}
