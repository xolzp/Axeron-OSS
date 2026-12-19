import {tr} from "./language";
import koffi = require("koffi");

// Windows x64 ABI. Keep this handle open for the lifetime of main.
export function createJob() {
  if (process.platform !== "win32" || process.arch !== "x64")
    throw Error(tr("Потрібна Windows x64"));
  const k = koffi.load("kernel32.dll");
  const create = k.func("void *CreateJobObjectW(void *, void *)");
  const assign = k.func("int AssignProcessToJobObject(void *, void *)");
  const current = k.func("void *GetCurrentProcess()");
  const set = k.func(
    "int SetInformationJobObject(void *, int, void *, uint32_t)",
  );
  const query = k.func(
    "int QueryInformationJobObject(void *, int, _Out_ void *, uint32_t, void *)",
  );
  const error = k.func("uint32_t GetLastError()");
  function check(ok: unknown) {
    if (!ok) throw Error("Job Object • Win32 " + error());
  }
  const handle = create(null, null);
  check(handle);
  check(assign(handle, current()));
  const inspect = () => {
    const info = Buffer.alloc(144), list = Buffer.alloc(8192), mem = Buffer.alloc(16);
    check(query(handle,9,info,144,null));
    check(query(handle,3,list,list.length,null));
    const pids = Array.from({length:list.readUInt32LE(4)},(_,i)=>Number(list.readBigUInt64LE(8+8*i)));
    const commit = query(handle,28,mem,16,null) ? Math.ceil(Number(mem.readBigUInt64LE())/1048576) : null;
    return {pids,commit,limit:info.readUInt32LE(16)&512 ? Number(info.readBigUInt64LE(120))/1048576 : 0,peak:Number(info.readBigUInt64LE(136))/1048576};
  };
  const allocate = (mb:number) => {
    const alloc=k.func("void *VirtualAlloc(void *, size_t, uint32_t, uint32_t)");
    const free=k.func("int VirtualFree(void *, size_t, uint32_t)");
    const ptr=alloc(null,mb*1048576,0x3000,4);
    if (!ptr) return {error:error(),release:()=>{}};
    return {error:0,release:()=>check(free(ptr,0,0x8000))};
  };
  return Object.assign((mb: number) => {
    const info = Buffer.alloc(144); // JOBOBJECT_EXTENDED_LIMIT_INFORMATION
    info.writeUInt32LE(mb ? 0x200 : 0, 16);
    info.writeBigUInt64LE(BigInt(mb) * 1048576n, 120);
    check(set(handle, 9, info, info.length));
    const result = Buffer.alloc(144);
    check(query(handle, 9, result, result.length, null));
    if (
      (result.readUInt32LE(16) & 512) !== (mb ? 512 : 0) ||
      (mb && result.readBigUInt64LE(120) !== BigInt(mb) * 1048576n)
    )
      throw Error(tr("Не вдалося перевірити ліміт"));
  },{inspect,allocate});
}
