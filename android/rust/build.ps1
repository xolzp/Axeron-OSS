$ErrorActionPreference='Stop'
$targets=@{'arm64-v8a'='aarch64-linux-android';'armeabi-v7a'='armv7-linux-androideabi';'x86_64'='x86_64-linux-android';'x86'='i686-linux-android'}
foreach($abi in $targets.Keys){
    $out=New-Item -Force -ItemType Directory -Path "$PSScriptRoot/../app/src/main/jniLibs/$abi"
    rustc "$PSScriptRoot/lib.rs" --crate-type cdylib --edition 2021 --target $targets[$abi] -C opt-level=s -C panic=abort -C linker=rust-lld -C linker-flavor=ld.lld -C default-linker-libraries=no -C link-arg=-z -C link-arg=max-page-size=16384 -C link-arg=--no-undefined -C link-arg=-Bsymbolic -C lto=fat -C codegen-units=1 -C strip=symbols -o "$($out.FullName)/libaxeron.so"
    if($LASTEXITCODE){throw "Rust Android build failed for $abi"}
}
