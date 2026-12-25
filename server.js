import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {WebSocketServer} from 'ws';

const fresh=()=>({user:'waiting',page:'waiting',chat:'waiting',messages:'waiting'});
const PORT=3000, HOSTS=[`localhost:${PORT}`,`127.0.0.1:${PORT}`];
const defaults=()=>({username:'',keyword:'!queue',open:true,startup:false,
  instructions:'Want your Roblox game tested? Type {keyword} in the chat to join the queue!',
  overlay:{width:420,height:720,size:22,gap:8,x:16,y:16,opacity:100,title:true,numbers:true,names:true,current:true,hint:true,compact:false}});

export async function start({dir,version='dev',copy=()=>{},startup=()=>{},open}){
  const file=path.join(dir,'queuecast.json'), key=crypto.randomBytes(24).toString('hex');
  let data={settings:defaults(),queue:[],current:null};
  try{const d=JSON.parse(fs.readFileSync(file));data={...data,...d,settings:{...defaults(),...d.settings,overlay:{...defaults().overlay,...d.settings?.overlay}}}}catch{}
  let status='disconnected', error='', note='', chats=0, conn=null, details='', diag=fresh();
  const clients=new Set();
  const push=()=>{
    fs.writeFileSync(file+'.tmp',JSON.stringify(data));fs.renameSync(file+'.tmp',file);
    for(const c of clients){
      const s={...data,status};
      c.send(JSON.stringify(c.admin?{...s,error,details,diag,note,chats,version}:s));
    }
  };
  const join=name=>{
    if(!name||data.current===name||data.queue.includes(name)||data.queue.length>=500)return;
    data.queue.push(name);note=`@${name} joined the queue`;
  };
  function drop(){const c=conn;conn=null;c?.close?.()}
  function connect(){
    drop();status='connecting';error='';details='';diag={...fresh(),user:'pass'};
    const c=conn={};
    const lost=(why,detail='')=>{
      if(c!==conn)return;
      conn=null;status='disconnected';error=why;details=String(detail||why);
      diag[diag.chat==='pass'?'page':'chat']='fail';push();
    };
    try{
      c.close=open(data.settings.username,{
        ready:()=>{if(c!==conn)return;status='connected';diag.page=diag.chat='pass';push()},
        message:(name,text)=>{
          if(c!==conn)return;
          chats++;diag.messages='pass';
          if(data.settings.open&&String(text).trim().toLowerCase()===data.settings.keyword)join(String(name));
          push();
        },
        lost});
    }catch(e){lost('CONNECTION ERROR: The chat window could not be opened.',e.stack)}
  }
  const run={
    connect:v=>{const u=String(v).trim().replace(/^@/,'');if(!/^[\w.]{2,32}$/.test(u)){error='Enter a valid TikTok username.';return}data.settings.username=u;connect()},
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
