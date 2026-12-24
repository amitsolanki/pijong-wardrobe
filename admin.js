'use strict';
const el=id=>document.getElementById(id);
const labels={villain:'Supervillain',jungle:'Jungle adventure',classic:'Classic Pip'};
const nameOf=row=>labels[row.art]||row.name;
const phase=row=>Date.now()<row.start?'Scheduled':Date.now()>=row.end?'Ended':'Active now';
const date=ms=>new Date(ms).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
let selected,pose=0;
const buttons=[...el('poses').children];
function preview(row){
  selected=row;
  const art=row.art, grid=art==='upload'?row.grid:art==='classic'?1:2;
  const src=art==='upload'?'data:image/png;base64,'+row.image:'./'+(art==='classic'?'pip-win.png':art+'.webp');
  el('title').textContent=nameOf(row);
  el('badge').textContent=row.start?phase(row):'Daily outfit';
  el('poses').style.display=grid===1?'none':'';
  el('preview').setAttribute('aria-label',nameOf(row)+(grid===2?' · '+buttons[pose].textContent:''));
  Object.assign(el('preview').style,{backgroundImage:'url("'+src+'")',backgroundSize:grid===1?'contain':'200% 200%',backgroundPosition:grid===1?'center':(pose%2*100)+'% '+(pose>1?100:0)+'%'});
  buttons.forEach((b,i)=>{b.classList.toggle('active',i===pose);b.setAttribute('aria-pressed',i===pose);});
}
buttons.forEach((b,i)=>b.onclick=()=>{if(selected){pose=i;preview(selected);}});
async function load(){
  const response=await fetch('./wardrobe.json',{cache:'no-store'});
  if(!response.ok)throw Error();
  const {payload,signature}=await response.json();
  const pub=await crypto.subtle.importKey('jwk',{kty:'OKP',crv:'Ed25519',x:window.pijongKey},'Ed25519',false,['verify']);
  if(!await crypto.subtle.verify('Ed25519',pub,bytes(signature),new TextEncoder().encode(payload)))throw Error();
  const doc=JSON.parse(payload);
  if(doc.version!==1)throw Error();
  const events=PipSchedule.sorted(doc.campaigns);
  el('status').textContent='Verified schedule · View only';
  el('zone').textContent='Times in '+Intl.DateTimeFormat().resolvedOptions().timeZone;
  const list=el('rows');
  if(!events.length)list.textContent='No events scheduled.';
  const updates=[];
  for(const row of events){
    const item=document.createElement('div'),b=document.createElement('button'),time=document.createElement('time'),state=document.createElement('span');
    item.className='event';b.textContent=nameOf(row);
    time.textContent=date(row.start)+' – '+date(row.end);
    b.append(time);item.append(b,state);list.append(item);
    updates.push(()=>{state.textContent=phase(row);b.setAttribute('aria-pressed',row===selected)});
    b.onclick=()=>{preview(row);updates.forEach(update=>update())};
  }
  preview(events.find(e=>phase(e)==='Active now')||events.find(e=>phase(e)==='Scheduled')||events.at(-1)||{art:'villain'});
  updates.forEach(update=>update());
  setInterval(()=>{updates.forEach(update=>update());if(selected.start)el('badge').textContent=phase(selected)},10000);
}
load().catch(()=>{el('status').textContent='Could not verify the schedule. Please refresh.';});
