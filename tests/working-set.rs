// Windows x64 test helper. Walk SYSTEM_PROCESS_INFORMATION for one process tree.
#[link(name = "ntdll")]
extern "system" {
    fn NtQuerySystemInformation(class: u32, buf: *mut u64, len: u32, needed: *mut u32) -> i32;
}
fn main() {
    assert_eq!(std::mem::size_of::<usize>(), 8);
    let root: u64 = std::env::args().nth(1).unwrap().parse().unwrap();
    let mut data = vec![0u64; 131072];
    let mut len = 0;
    loop {
        let status = unsafe {
            NtQuerySystemInformation(5, data.as_mut_ptr(), (data.len() * 8) as u32, &mut len)
        };
        if status == 0 {
            break;
        }
        assert_eq!(status as u32, 0xc0000004);
        data.resize(len as usize / 8 + 16384, 0);
    }
    let mut rows = Vec::new();
    let mut offset = 0;
    loop {
        let r = &data[offset..len as usize / 8];
        rows.push((r[10], r[11], r[1], r[18], r[25]));
        let step = r[0] as u32;
        if step == 0 {
            break;
        }
        offset += step as usize / 8;
    }
    let mut ids = vec![root];
    let mut i = 0;
    while i < ids.len() {
        for &(pid, parent, ..) in &rows {
            if parent == ids[i] && !ids.contains(&pid) {
                ids.push(pid)
            }
        }
        i += 1;
    }
    for &(pid, _, private, working, commit) in &rows {
        if ids.contains(&pid) {
            println!("{pid} {private} {working} {commit}")
        }
    }
}
