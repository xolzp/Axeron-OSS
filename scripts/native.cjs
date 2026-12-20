const {execFileSync}=require("node:child_process");
const fs=require("node:fs");
const path=require("node:path");
if(process.platform!=="win32"||process.arch!=="x64")throw Error("Windows x64 required");
execFileSync("cargo",["build","--release","--locked","--manifest-path","native/Cargo.toml"],{stdio:"inherit",windowsHide:true});
fs.mkdirSync("dist",{recursive:true});
fs.copyFileSync(path.join(process.env.CARGO_TARGET_DIR||"native/target","release/browser_x.dll"),"dist/browser_x.node");
const core=require("../dist/browser_x.node");
if(core.apiVersion()!==1)throw Error("Unexpected native API");
