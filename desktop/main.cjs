const {app,BrowserWindow,protocol,net,session,Menu,shell,dialog}=require("electron");
const path=require("node:path");
const {pathToFileURL}=require("node:url");
protocol.registerSchemesAsPrivileged([{scheme:"aura",privileges:{standard:true,secure:true,supportFetchAPI:true}}]);
const home="aura://app/index.html";
let win;
const local=url=>{try{const parsed=new URL(url);return parsed.protocol==="aura:"&&parsed.hostname==="app";}catch{return false;}};
const csp="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; worker-src 'self' blob:; connect-src 'self' https://vladmandic.github.io; object-src 'none'; base-uri 'none'; frame-ancestors 'none'";
async function start(){
 app.setAppUserModelId("com.auralabs.auraunlock");
 const root=path.join(__dirname,"..","desktop-dist");
 protocol.handle("aura",async request=>{
  try{
   if(!local(request.url)||request.method!=="GET")return new Response("Not found",{status:404});
   const uri=new URL(request.url);
   const pathname=decodeURIComponent(uri.pathname);
   const file=path.resolve(root,"."+ (pathname==="/"?"/index.html":pathname));
   const relative=path.relative(root,file);
   if(!relative||relative===".."||relative.startsWith(".."+path.sep)||path.isAbsolute(relative))return new Response("Not found",{status:404});
   const response=await net.fetch(pathToFileURL(file).href);
   if(file.endsWith(".html")){
    const headers=new Headers(response.headers);
    headers.set("Content-Security-Policy",csp);
    return new Response(response.body,{status:response.status,headers});
   }
   return response;
  }catch{return new Response("Not found",{status:404});}
 });
 win=new BrowserWindow({width:680,height:780,minWidth:480,minHeight:600,title:"AuraUnlock | Desktop prototype",backgroundColor:"#f5f7f6",show:false,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,webSecurity:true,spellcheck:false}});
 const wc=win.webContents;
 session.defaultSession.setPermissionCheckHandler((contents,permission,origin,details)=>contents===wc&&permission==="media"&&local(origin)&&details.mediaType==="video");
 session.defaultSession.setPermissionRequestHandler((contents,permission,callback,details)=>callback(contents===wc&&permission==="media"&&local(details.requestingUrl)&&Array.isArray(details.mediaTypes)&&details.mediaTypes.length>0&&details.mediaTypes.every(t=>t==="video")));
 wc.setWindowOpenHandler(()=>({action:"deny"}));
 wc.on("will-navigate",(event,url)=>{if(url!==home)event.preventDefault();});
 wc.on("will-attach-webview",event=>event.preventDefault());
 Menu.setApplicationMenu(Menu.buildFromTemplate([{label:"AuraUnlock",submenu:[{label:"Windows sign-in options",click:()=>shell.openExternal("ms-settings:signinoptions").catch(()=>dialog.showErrorBox("Settings unavailable","Open Windows Settings > Accounts > Sign-in options."))},{role:"quit"}]}]));
 win.once("ready-to-show",()=>win.show());
 await win.loadURL(home);
}
if(!app.requestSingleInstanceLock())app.quit();
else{
 app.on("second-instance",()=>{if(win){if(win.isMinimized())win.restore();win.focus();}});
 app.whenReady().then(start).catch(error=>{dialog.showErrorBox("AuraUnlock could not start",String(error));app.quit();});
 app.on("window-all-closed",()=>app.quit());
}
