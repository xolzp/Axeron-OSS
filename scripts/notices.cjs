const fs = require("node:fs");
fs.writeFileSync("dist/privacy-setup.txt",fs.readFileSync("PRIVACY.md","utf8").replace(/\r?\n/g,"\r\n"),"utf16le");
const path = require("node:path");
const {execFileSync} = require("node:child_process");
const licenses = new Map();
const entries = [];
function include(name, version, license, url, dir) {
  const id = name + "@" + version;
  entries.push([id, license, url].join("   "));
  const files = fs.readdirSync(dir, {withFileTypes:true})
    .filter(f => f.isFile() && /^(licen[cs]e|unlicense|copying|notice)/i.test(f.name))
    .map(f => fs.readFileSync(path.join(dir, f.name), "utf8"));
  if (name === "qrcode-generator") files.push(fs.readFileSync("scripts/NAPI-LICENSE.txt","utf8").replace(/^Copyright.*$/m,"Copyright (c) 2009 Kazuhiko Arase"));
  if (!files.length && /^napi/.test(name)) files.push(fs.readFileSync("scripts/NAPI-LICENSE.txt","utf8"));
  if (!files.length && name === "seahash") files.push(fs.readFileSync("scripts/NAPI-LICENSE.txt","utf8")
    .replace(/^Copyright.*$/m, "SeaHash contributors, MIT per upstream Cargo.toml"));
  if (!files.length && name === "flatbuffers") files.push(apache);
  if (!files.length) throw Error("Missing license for " + id);
  for (const file of files) {
    const text = file.replace(/\r\n/g,"\n").trim();
    if (!licenses.has(text)) licenses.set(text, new Set());
    licenses.get(text).add(id);
  }
}
const {packages} = JSON.parse(execFileSync("cargo", ["metadata","--locked","--offline","--format-version","1",
  "--manifest-path","native/Cargo.toml","--filter-platform","x86_64-pc-windows-gnu"],
  {windowsHide:true, encoding:"utf8", maxBuffer:16e6}));
const apache = fs.readFileSync(packages.map(p => path.join(path.dirname(p.manifest_path),"LICENSE-APACHE")).find(p=>fs.existsSync(p)), "utf8");
for (const [dir,p] of Object.entries(require("../package-lock.json").packages)) {
  if (dir && !p.dev) include(dir.split("node_modules/").pop(), p.version, p.license, p.resolved, dir);
}
for (const p of packages) if (p.source) include(p.name, p.version, p.license,
  "https://crates.io/api/v1/crates/"+p.name+"/"+p.version+"/download", path.dirname(p.manifest_path));
const output = ["Axeron Browser dependencies and source locations", ...entries.sort()];
for (const [text, names] of licenses) output.push("", [...names].sort().join(", "), "", text);
fs.mkdirSync("dist",{recursive:true});
fs.writeFileSync("dist/THIRD-PARTY.txt",output.join("\n")+"\n");
