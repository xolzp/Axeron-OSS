export function physical(k:Pick<Electron.Input,"code"|"key">){
  return /^Key[A-Z]$/.test(k.code)?k.code.slice(3).toLowerCase():k.key.toLowerCase();
}
