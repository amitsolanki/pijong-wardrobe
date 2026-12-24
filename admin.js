'use strict';
const $=id=>document.getElementById(id), local=location.protocol==='file:';
const labels={villain:'Supervillain',jungle:'Jungle adventure',classic:'Classic Pip'};
let art='villain',image='',pose=0,rows=[],editing=null,revision=0,ready=false,dirty=false;
const iso=ms=>new Date(ms-new Date(ms).getTimezoneOffset()*60000).toISOString().slice(0,16);
const stamp=ms=>new Date(ms).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
const show=(msg,bad=false)=>{$('status').textContent=msg;$('status').className=bad?'error':'';};
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const encode=s=>new TextEncoder().encode(s);
const label=row=>labels[row.art]||row.name;
$('zone').textContent='Times in '+Intl.DateTimeFormat().resolvedOptions().timeZone+' · Ends at the selected minute.';
$('help').textContent='Export a draft, sign it locally, then replace wardrobe.json on the host. Only signed schedules reach phones.';
function preview(){
 const grid=art==='upload'?+$('grid').value:art==='classic'?1:2;
 const src=art==='upload'?(image?'data:image/png;base64,'+image:''):'./'+(art==='classic'?'pip-win.png':art+'.webp');
 $('title').textContent=labels[art]||$('name').value.trim()||'New outfit';
 $('badge').textContent=art==='upload'?'Custom':'Built in';
 $('custom').hidden=art!=='upload';
 for(const b of $('choices').children)b.classList.toggle('active',b.dataset.art===art);
 for(const [i,b] of [...$('poses').children].entries()){
   b.classList.toggle('active',i===pose);
   b.onclick=()=>{pose=i;preview();};
 }
 Object.assign($('preview').style,{backgroundImage:src?'url("'+src+'")':'none',backgroundSize:grid===1?'contain':'200% 200%',backgroundPosition:grid===1?'center':(pose%2*100)+'% '+(pose>1?100:0)+'%'});
}
function reset(){
 editing=null;art='villain';pose=0;image='';$('edit').reset();
 const start=Math.max(Math.ceil(Date.now()/60000)*60000,rows.at(-1)?.end||0);
 $('start').value=iso(start);$('end').value=iso(start+86400000);
 $('editorTitle').textContent='Schedule an outfit';$('save').textContent='Add to schedule';preview();
}
function render(){
 $('rows').replaceChildren();
 $('count').textContent=rows.length+' / 24';
 $('publish').disabled=!ready||!dirty;
 if(!rows.length)$('rows').textContent='No events scheduled. Daily rotation is active.';
 for(const row of rows){
  const item=document.createElement('div');item.className='event';
  const info=document.createElement('div'),name=document.createElement('b'),state=document.createElement('span');
  name.textContent=label(row);info.append(name,document.createElement('br'),stamp(row.start)+' – '+stamp(row.end));
  state.textContent=Date.now()>=row.end?'Ended':Date.now()<row.start?'Scheduled':'Active now';
  item.append(info,state);
  for(const action of ['Edit','Remove']){
   const button=document.createElement('button');button.textContent=action;
   button.onclick=()=>{
    if(action==='Remove'){
     rows=rows.filter(x=>x!==row);dirty=true;reset();render();show('Removed from draft. Export to apply.');return;
    }
    editing=row;art=row.art;image=row.image||'';$('artfile').value='';$('name').value=row.name||'';
    $('grid').value=row.grid||2;$('start').value=iso(row.start);$('end').value=iso(row.end);
    $('editorTitle').textContent='Edit event';$('save').textContent='Save changes';preview();$('editorTitle').scrollIntoView({block:'center'});
   };
   item.append(button);
  }
  $('rows').append(item);
 }
}
for(const b of $('choices').children)b.onclick=()=>{art=b.dataset.art;preview();};
$('name').oninput=preview;$('grid').onchange=preview;$('resetDraft').onclick=reset;
$('artfile').onchange=async()=>{
 const file=$('artfile').files[0];image='';preview();if(!file)return;
 try{
   if(file.size>2097152||file.type!=='image/png')throw Error('Use a PNG up to 2 MB.');
   const h=new DataView(await file.slice(0,32).arrayBuffer());
   const width=h.getUint32(16);
   if(h.getUint32(0)!==0x89504e47||h.getUint32(20)!==width||width<128||width>1536)throw Error('Use a square PNG from 128 to 1536 px.');
   const bmp=await createImageBitmap(file);
   const canvas=document.createElement('canvas');canvas.width=canvas.height=width;
   canvas.getContext('2d').drawImage(bmp,0,0);bmp.close();
   if(file!==$('artfile').files[0])return;
   image=canvas.toDataURL('image/png').split(',')[1];
   if(bytes(image).length>2097152)throw Error('Use a smaller PNG. Try 1024 px.');
   preview();show('Preview all poses before adding the event.');
 }catch(e){image='';show(e.message,true);}
};
$('edit').onsubmit=e=>{
 e.preventDefault();
 try{
  const row={art,start:Date.parse($('start').value),end:Date.parse($('end').value)};
  if(art==='upload'){
    const grid=+$('grid').value;
    if(!image)throw Error('Select a PNG first.');
    const w=new DataView(bytes(image).buffer).getUint32(16);
    if(w<128*grid||w%grid)throw Error('Each pose needs at least 128 pixels and equal dimensions.');
    Object.assign(row,{name:$('name').value.trim(),grid,image});
  }
  rows=PipSchedule.sorted([...rows.filter(x=>x!==editing),row]);
  dirty=true;reset();render();show(local?'Draft saved in this tab. Export to keep it.':'Draft ready. Export to apply changes.');
 }catch(err){show(err.message,true);}
};
async function read(text,remote){
 if(text.length>8388608)throw Error('File too large.');
 const {payload,signature}=JSON.parse(text);
 const pub=await crypto.subtle.importKey('jwk',{kty:'OKP',crv:'Ed25519',x:window.pijongKey},'Ed25519',false,['verify']);
 if(!await crypto.subtle.verify('Ed25519',pub,bytes(signature),encode(payload)))throw Error('Invalid publisher signature.');
 const doc=JSON.parse(payload);
 if(doc.version!==1)throw Error('Unsupported schedule version.');
 rows=PipSchedule.sorted(doc.campaigns);
 if(remote)revision=doc.revision;
 dirty=!remote;reset();render();
}
$('import').onclick=()=>$('load').click();
$('load').onchange=async()=>{
 try{
 const file=$('load').files[0];if(!file||file.size>8388608)throw Error('Choose a schedule up to 8 MB.');
 if(dirty&&!confirm('Replace the current draft?'))return;
 await read(await file.text(),false);show('Opened as a draft.');
 }catch(e){show(e.message,true);}finally{$('load').value='';}
};

$('publish').onclick=()=>{
 const draft=JSON.stringify({version:1,baseRevision:revision,campaigns:PipSchedule.sorted(rows)});
 const link=document.createElement('a');
 link.href=URL.createObjectURL(new Blob([draft],{type:'application/json'}));
 link.download='wardrobe-draft.json';link.click();
 setTimeout(()=>URL.revokeObjectURL(link.href),2000);
 dirty=false;show('Draft exported. Sign locally before publishing.');
};
setInterval(render,30000);
window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=true;}};
async function init(){
 reset();
 if(!local){
   const response=await fetch('./wardrobe.json',{cache:'no-store'});
   if(response.ok)await read(await response.text(),true);
   else if(response.status!==404)throw Error('Cannot load the live schedule.');
 }
 ready=true;render();show(local?'Local workspace':'Connected to the wardrobe feed');
}
init().catch(e=>show(e.message,true));
