import {app,BrowserWindow,dialog,shell,clipboard} from 'electron';
import {start} from './server.js';
import {openReader} from './reader.js';
let win;
if(!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance',()=>{win?.restore();win?.focus()});
  app.whenReady().then(async()=>{
    try{
      const url=await start({dir:app.getPath('userData'),version:app.getVersion(),open:openReader,
        copy:t=>clipboard.writeText(t),
        startup:on=>app.setLoginItemSettings({openAtLogin:on})});
      win=new BrowserWindow({width:1180,height:800,backgroundColor:'#000',autoHideMenuBar:true});
      win.webContents.setWindowOpenHandler(({url})=>{shell.openExternal(url);return{action:'deny'}});
      win.on('closed',()=>app.quit());
      await win.loadURL(url);
    }catch(e){dialog.showErrorBox('QUEUECAST could not start',e.code==='EADDRINUSE'?'Port 3000 is being used by another program. Close it, then open QUEUECAST again.':String(e));app.quit()}
  });
  app.on('window-all-closed',()=>app.quit());
}
