import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {WebSocketServer} from 'ws';
import {TikTokLiveConnection,WebcastEvent,ControlEvent} from 'tiktok-live-connector';

const PORT=3000, HOSTS=[`localhost:${PORT}`,`127.0.0.1:${PORT}`];
const defaults=()=>({username:'',keyword:'!queue',open:true,startup:false,
  instructions:'Want your Roblox game tested? Type {keyword} in the chat to join the queue!',
  overlay:{width:420,height:720,size:22,gap:8,x:16,y:16,opacity:100,title:true,numbers:true,names:true,current:true,hint:true,compact:false}});

export async function start({dir,version='dev',copy=()=>{},startup=()=>{}}){
  const file=path.join(dir,'queuecast.json'), key=crypto.randomBytes(24).toString('hex');
  let data={settings:defaults(),queue:[],current:null};
  try{const d=JSON.parse(fs.readFileSync(file));data={...data,...d,settings:{...defaults(),...d.settings,overlay:{...defaults().overlay,...d.settings?.overlay}}}}catch{}
  let status='disconnected', error='', note='', chats=0, conn=null, retry, tries=0;
  const clients=new Set();
  const push=()=>{
    fs.writeFileSync(file+'.tmp',JSON.stringify(data));fs.renameSync(file+'.tmp',file);
    for(const c of clients){
      const s={...data,status};
      c.send(JSON.stringify(c.admin?{...s,error,note,chats,version}:s));
    }
  };
  const join=name=>{
    if(!name||data.current===name||data.queue.includes(name)||data.queue.length>=500)return;
    data.queue.push(name);note=`@${name} joined the queue`;
  };
  function drop(){clearTimeout(retry);const c=conn;conn=null;c?.disconnect()?.catch?.(()=>{})}
  async function connect(){
    drop();status='connecting';error='';push();
    const c=conn=new TikTokLiveConnection(data.settings.username,{processInitialData:false});
    c.on(WebcastEvent.CHAT,m=>{
      if(c!==conn)return;
      chats++;
      const text=String(m.comment??m.content??'').trim().toLowerCase();
      if(data.settings.open&&text===data.settings.keyword)join(m.user?.uniqueId||m.user?.displayId);
      push();
    });
    const lost=why=>{
      if(c!==conn)return;
      conn=null;status='disconnected';error=why;
      if(tries++<5){error+=' Trying again in 10 seconds.';retry=setTimeout(connect,10000)}
      push();
    };
    c.on(ControlEvent.DISCONNECTED,()=>lost('The LIVE chat connection dropped.'));
    c.on(ControlEvent.ERROR,e=>console.error(e?.info||e));
    try{await c.connect();if(c!==conn)return c.disconnect();status='connected';tries=0;push()}
    catch(e){
      if(c!==conn)return;
      conn=null;status='disconnected';
      error=`Could not connect. Check the username and that you are LIVE. (${e?.message||e})`;push();
    }
  }
  const run={
    connect:v=>{const u=String(v).trim().replace(/^@/,'');if(!/^[\w.]{2,32}$/.test(u)){error='Enter a valid TikTok username.';return}data.settings.username=u;tries=0;connect()},
    disconnect:()=>{drop();status='disconnected';error=''},
    keyword:v=>{const k=String(v).trim().toLowerCase();if(/^\S{1,30}$/.test(k))data.settings.keyword=k},
    instructions:v=>data.settings.instructions=String(v).slice(0,200),
    open:v=>data.settings.open=!!v,
    startup:v=>{data.settings.startup=!!v;startup(!!v)},
    overlay:v=>{for(const [k,d] of Object.entries(defaults().overlay))if(typeof v?.[k]===typeof d)data.settings.overlay[k]=v[k]},
    overlayDefaults:()=>data.settings.overlay=defaults().overlay,
    next:()=>data.current=data.queue.shift()??null,
    test:n=>{const i=data.queue.indexOf(n);if(i<0)return;data.queue.splice(i,1);if(data.current)data.queue.unshift(data.current);data.current=n},
    remove:n=>data.queue=data.queue.filter(x=>x!==n),
    move:([n,d])=>{const i=data.queue.indexOf(n),j=i+d;if(i>=0&&j>=0&&j<data.queue.length)[data.queue[i],data.queue[j]]=[data.queue[j],data.queue[i]]},
    clear:()=>data.queue=[],
    reset:()=>{data.queue=[];data.current=null;chats=0;note=''},
    wipe:()=>{drop();status='disconnected';error=note='';startup(false);data={settings:defaults(),queue:[],current:null}},
    copy:()=>copy(`http://localhost:${PORT}/overlay`),
  };
  const pages={'/':'index.html','/overlay':'overlay.html'};
  const server=http.createServer((req,res)=>{
    const page=pages[req.url.split('?')[0]];
    if(!page||!HOSTS.includes(req.headers.host)){res.writeHead(404);return res.end()}
    res.writeHead(200,{'content-type':'text/html; charset=utf-8'});
    res.end(fs.readFileSync(new URL('./public/'+page,import.meta.url)));
  });
  const wss=new WebSocketServer({server,maxPayload:4096,
    verifyClient:({origin,req})=>HOSTS.includes(req.headers.host)&&(!origin||HOSTS.some(h=>origin==='http://'+h))});
  wss.on('error',()=>{});
  wss.on('connection',(ws,req)=>{
    ws.admin=new URL(req.url,'http://x').searchParams.get('k')===key;
    clients.add(ws);ws.on('close',()=>clients.delete(ws));
    ws.on('message',raw=>{
      if(!ws.admin)return;
      try{const [cmd,v]=JSON.parse(raw);if(Object.hasOwn(run,cmd)){run[cmd](v);push()}}catch(e){console.error(e)}
    });
    push();
  });
  await new Promise((ok,no)=>{server.once('error',no);server.listen(PORT,'127.0.0.1',ok)});
  return `http://localhost:${PORT}/?k=${key}`;
}
