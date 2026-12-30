// The NSIS command passes a single URL after --. Never interpret switches as links.
export function launchLink(args:string[]){
  const marker=args.indexOf("--");
  const raw=marker>=0?args[marker+1]:undefined;
  if(!raw||raw.length>65536||!/^https?:\/\//i.test(raw)||/[\x00-\x20\x7f\\]/.test(raw))return;
  const url=URL.parse(raw);
  if(url&&!url.username&&!url.password)return url.href;
}
export function settingsUri(build:number){
  return build>=22621?"ms-settings:defaultapps?registeredAppUser=Axeron%20Browser":"ms-settings:defaultapps";
}
