use napi::{Error, Result};
use napi_derive::napi;
use std::{
    ffi::c_void,
    mem::{size_of, zeroed},
    ptr::{null, null_mut},
};
use windows_sys::Win32::{
    Foundation::{CloseHandle, HANDLE},
    System::{
        JobObjects::*,
        Memory::{VirtualAlloc, VirtualFree, MEM_COMMIT, MEM_RELEASE, MEM_RESERVE, PAGE_READWRITE},
        Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS},
        Threading::GetCurrentProcess,
    },
};
const MB: usize = 1 << 20;
fn last() -> Error {
    Error::from_reason(std::io::Error::last_os_error().to_string())
}
fn check(ok: i32) -> Result<()> {
    if ok != 0 {
        Ok(())
    } else {
        Err(last())
    }
}

#[napi(object)]
pub struct Power {
    pub percent: i32,
    pub on_battery: bool,
}

#[napi]
pub fn battery() -> Power {
    let mut s: SYSTEM_POWER_STATUS = unsafe { zeroed() };
    if unsafe { GetSystemPowerStatus(&mut s) } == 0
        || s.BatteryLifePercent > 100
        || s.BatteryFlag == 128
    {
        return Power {
            percent: -1,
            on_battery: false,
        };
    }
    Power {
        percent: s.BatteryLifePercent as i32,
        on_battery: s.ACLineStatus == 0,
    }
}

#[napi(object)]
pub struct Snapshot {
    pub pids: Vec<u32>,
    pub commit: Option<u32>,
    pub limit: u32,
    pub peak: f64,
}

#[napi]
pub struct MemoryJob {
    handle: HANDLE,
}
impl Drop for MemoryJob {
    fn drop(&mut self) {
        unsafe {
            CloseHandle(self.handle);
        }
    }
}
impl MemoryJob {
    fn limits(&self) -> Result<JOBOBJECT_EXTENDED_LIMIT_INFORMATION> {
        let mut data: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = unsafe { zeroed() };
        check(unsafe {
            QueryInformationJobObject(
                self.handle,
                JobObjectExtendedLimitInformation,
                (&mut data as *mut JOBOBJECT_EXTENDED_LIMIT_INFORMATION).cast(),
                size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32,
                null_mut(),
            )
        })?;
        Ok(data)
    }
    fn current(&self) -> Option<u32> {
        // Windows JobObjectMemoryUsageInformation (28) reports job-wide commit in bytes.
        let mut bytes = [0u64; 2];
        if unsafe {
            QueryInformationJobObject(self.handle, 28, bytes.as_mut_ptr().cast(), 16, null_mut())
        } != 0
        {
            Some(bytes[0].div_ceil(MB as u64) as u32)
        } else {
            None
        }
    }
}
#[napi]
impl MemoryJob {
    #[napi(constructor)]
    pub fn new() -> Result<Self> {
        let handle = unsafe { CreateJobObjectW(null(), null()) };
        if handle.is_null() {
            return Err(last());
        }
        let job = Self { handle };
        check(unsafe { AssignProcessToJobObject(handle, GetCurrentProcess()) })?;
        Ok(job)
    }
    #[napi]
    pub fn set(&self, mb: u32) -> Result<()> {
        let mut data: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = unsafe { zeroed() };
        if mb != 0 {
            data.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_JOB_MEMORY
        }
        data.JobMemoryLimit = mb as usize * MB;
        check(unsafe {
            SetInformationJobObject(
                self.handle,
                JobObjectExtendedLimitInformation,
                (&data as *const JOBOBJECT_EXTENDED_LIMIT_INFORMATION).cast(),
                size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32,
            )
        })?;
        let result = self.limits()?;
        if result.BasicLimitInformation.LimitFlags & JOB_OBJECT_LIMIT_JOB_MEMORY
            != data.BasicLimitInformation.LimitFlags
            || (mb != 0 && result.JobMemoryLimit != data.JobMemoryLimit)
        {
            return Err(Error::from_reason("Job limit verification failed"));
        }
        Ok(())
    }
    #[napi]
    pub fn commit(&self) -> Option<u32> {
        self.current()
    }
    #[napi]
    pub fn inspect(&self) -> Result<Snapshot> {
        let data = self.limits()?;
        let mut list = [0usize; 1024];
        check(unsafe {
            QueryInformationJobObject(
                self.handle,
                JobObjectBasicProcessIdList,
                list.as_mut_ptr().cast(),
                size_of::<[usize; 1024]>() as u32,
                null_mut(),
            )
        })?;
        // The Win64 list stores two DWORD counters before the ULONG_PTR array.
        let n = (list[0] >> 32).min(list.len() - 1);
        let pids = list[1..=n].iter().map(|x| *x as u32).collect();
        Ok(Snapshot {
            pids,
            commit: self.current(),
            limit: if data.BasicLimitInformation.LimitFlags & JOB_OBJECT_LIMIT_JOB_MEMORY == 0 {
                0
            } else {
                (data.JobMemoryLimit / MB) as u32
            },
            peak: data.PeakJobMemoryUsed as f64 / MB as f64,
        })
    }
}

// Used only by the isolated --bx-20 pressure probe.
#[napi]
pub struct Probe {
    ptr: *mut c_void,
    code: u32,
}
impl Drop for Probe {
    fn drop(&mut self) {
        self.release()
    }
}
#[napi]
impl Probe {
    #[napi(constructor)]
    pub fn new(mb: u32) -> Result<Self> {
        if mb == 0 || mb > 4096 {
            return Err(Error::from_reason("Invalid pressure probe"));
        }
        let ptr = unsafe {
            VirtualAlloc(
                null(),
                mb as usize * MB,
                MEM_COMMIT | MEM_RESERVE,
                PAGE_READWRITE,
            )
        };
        let code = if ptr.is_null() {
            unsafe { windows_sys::Win32::Foundation::GetLastError() }
        } else {
            0
        };
        Ok(Self { ptr, code })
    }
    #[napi(getter)]
    pub fn error(&self) -> u32 {
        self.code
    }
    #[napi]
    pub fn release(&mut self) {
        if !self.ptr.is_null() {
            unsafe {
                VirtualFree(self.ptr, 0, MEM_RELEASE);
            }
            self.ptr = null_mut()
        }
    }
}

// Values in KiB, aligned with Electron's process sample. Older Windows builds
// may leave the EX2 fields untouched. A negative value requests a fallback.
#[napi]
pub fn private_working_sets(pids: Vec<u32>) -> Vec<f64> {
    use windows_sys::Win32::System::{
        ProcessStatus::{K32GetProcessMemoryInfo, PROCESS_MEMORY_COUNTERS_EX2},
        Threading::{OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION},
    };
    pids.into_iter()
        .map(|pid| unsafe {
            let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
            if handle.is_null() {
                return -1.0;
            }
            let mut info: PROCESS_MEMORY_COUNTERS_EX2 = zeroed();
            info.cb = size_of::<PROCESS_MEMORY_COUNTERS_EX2>() as u32;
            info.PrivateWorkingSetSize = usize::MAX;
            let ok = K32GetProcessMemoryInfo(handle, (&raw mut info).cast(), info.cb);
            CloseHandle(handle);
            if ok == 0
                || info.PrivateWorkingSetSize > info.WorkingSetSize
                || (info.PrivateWorkingSetSize == 0 && info.WorkingSetSize > 0)
            {
                return -1.0;
            }
            info.PrivateWorkingSetSize as f64 / 1024.0
        })
        .collect()
}
