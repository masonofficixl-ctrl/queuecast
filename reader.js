import {BrowserWindow} from 'electron';
// Runs inside the TikTok page: collects chat rows added after it starts.
export const PAGE=`(()=>{
  if(!window.__qc){
    const out=[],seen=new WeakSet(),q='[data-e2e="chat-message"]';
    const scan=keep=>document.querySelectorAll(q).forEach(row=>{
      const owner=row.querySelector('[data-e2e="message-owner-name"]');if(!owner||seen.has(row))return;
      const nick=owner.innerText.trim(),lines=row.innerText.split('\\n').map(s=>s.trim()).filter(Boolean);
      let text=lines.at(-1)||'';if(text.startsWith(nick))text=text.slice(nick.length).replace(/^\\s*:?\\s*/,'');
      if(!text||text===nick)return;
      seen.add(row);
      const href=row.querySelector('a[href*="/@"]')?.getAttribute('href')||'';
      const handle=(href.match(/\\/@([\\w.]+)/)||[])[1];
      if(keep)out.push({name:(handle||nick).slice(0,50),text:text.slice(0,200)});
    });
    scan(false);
    new MutationObserver(()=>scan(true)).observe(document.body,{childList:true,subtree:true,characterData:true});
    window.__qc=out;
  }
  let status;try{status=JSON.parse(document.getElementById('SIGI_STATE').textContent).LiveRoom.liveRoomUserInfo.user.status}catch{}
  return{path:location.pathname,status,chat:!!document.querySelector('[data-e2e="chat-message"]'),messages:window.__qc.splice(0)};
})()`;

export function openReader(user,{ready,message,lost}){
  const w=new BrowserWindow({width:520,height:820,title:'TikTok LIVE chat (keep open)',autoHideMenuBar:true,
    webPreferences:{partition:'persist:tiktok',sandbox:true,backgroundThrottling:false}});
  w.webContents.setAudioMuted(true);
  let done=false,found=false,timer;
  const end=(why,detail)=>{if(done)return;close();lost(why,detail)};
  function close(){done=true;clearTimeout(timer);if(!w.isDestroyed())w.destroy()}
  w.on('closed',()=>end('CONNECTION ERROR: The TikTok chat window was closed.'));
  const poll=async()=>{
    try{
      const r=await w.webContents.executeJavaScript(PAGE);
      if(done)return;
      if(r.status===4)return end('LIVE NOT FOUND: Make sure your account is currently LIVE.');
      const onLive=r.path.toLowerCase()===`/@${user}/live`.toLowerCase();
      if(found&&!onLive)return end('CONNECTION ERROR: The chat window left your LIVE page.','Now at '+r.path);
      if(onLive){
        if(!found&&r.chat){found=true;ready()}
        for(const m of r.messages)message(m.name,m.text);
      }
    }catch{}
    if(!done)timer=setTimeout(poll,500);
  };
  w.loadURL(`https://www.tiktok.com/@${encodeURIComponent(user)}/live`).catch(e=>{if(e.code!=='ERR_ABORTED')end('CONNECTION ERROR: The TikTok page could not be loaded.',String(e))});
  poll();
  return close;
}
