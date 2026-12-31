(() => {
'use strict';
if (document.getElementById('jf-family')) return;
const mount=document.createElement('div');
mount.id='jf-family';
const root=mount.attachShadow({mode:'open'});
const css=new URL('ui.css',document.currentScript.src).href;
document.body.append(mount);
let fr=(document.documentElement.lang || navigator.language).startsWith('fr');
const t=(a,b)=>fr?a:b;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let api,me,current,brand,seen='',loading=false,sequence=0,detail=false,busy=false,attempted='';
const $=q=>root.querySelector(q);
const errors=()=>({
 pin:t('Code incorrect.','Incorrect PIN.'),locked:t('Trop de tentatives. Réessayez dans 15 minutes.','Try again in 15 minutes.'),
 password:t('Vérifiez votre mot de passe.','Check your password.'),
 policy:t('Le compte a changé. Contactez votre administrateur.','Account changed. Contact your administrator.'),
 full:t('Le foyer est complet.','This household is full.'),
 denied:t('Accès refusé.','Access denied.'),
 unavailable:t('Opération impossible. Vérifiez la connexion et les droits du compte.','Could not complete the request. Check the connection and permissions.')
});
async function call(path,body) {
 const url=new URL(api.getUrl(path),location.href);
 if(url.origin!==location.origin) throw Error('denied');
 const header='MediaBrowser Client="'+api.appName()+'", Device="'+api.deviceName()+'", DeviceId="'+api.deviceId()+'", Version="'+api.appVersion()+'", Token="'+api.accessToken()+'"';
 const response=await fetch(url,{headers:{Authorization:header,'Content-Type':'application/json'},cache:'no-store',redirect:'error',
  method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(18000)});
 const result=await response.json().catch(()=>({}));
 if(!response.ok) throw Error(result.Code||(response.status===403?'denied':'unavailable'));
 return result;
}
const post=body=>call('Family/Profiles',body);
const palette=['#87ddd5','#fdad86','#c4a4ff','#f6d075','#79b8f5','#ef94b1','#b2dd85','#ff915e'];
function avatar(i) {
 const color=palette[i%8], ink='#22223e';
 const ears=['M20 43V10Q40 15 46 32M80 43V10Q60 15 54 32',
  'M25 42C-12 5 54 2 38 38M75 42C112 5 46 2 62 38',
  'M32 46C-2 -10 39 -12 43 34M68 46C102 -10 61 -12 57 34',
  'M12 47L3 25L30 32M88 47L97 25L70 32',
  'M32 42L19 9L46 28M68 42L81 9L54 28',
  'M43 40Q22 1 61 8L52 39','M12 51Q-1 6 36 29M88 51Q101 6 64 29',
  'M19 48L11 12L49 31M81 48L89 12L51 31'][i%8];
 return '<svg aria-hidden="true" viewBox="0 0 100 100"><rect width="100" height="100" rx="33" fill="'+color+'"/><path fill="'+ink+'" d="'+ears+'"/><rect x="12" y="24" width="76" height="68" rx="33" fill="'+ink+'"/><path fill="#fff1d2" d="M19 60Q21 27 50 42Q79 27 81 60C87 95 13 95 19 60"/><g fill="'+ink+'"><ellipse cx="35" cy="57" rx="4" ry="6"/><ellipse cx="65" cy="57" rx="4" ry="6"/><path d="M44 64Q50 60 56 64Q50 74 44 64"/></g><path d="M42 71Q50 79 58 71" stroke="'+ink+'" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M26 67h5m38 0h5" stroke="#f98980" stroke-linecap="round" stroke-width="6"/></svg>';
}
function button(label,act,cls='') {
 return '<button type="button" class="'+cls+'" data-act="'+act+'">'+label+'</button>';
}
const labelPin=first=>'<label>'+ (first?t('Choisissez un code parental à 6 chiffres','Choose a 6-digit parental PIN'):t('Code parental','Parental PIN'))+'<input autocomplete="off" type="password" inputmode="numeric" name="Pin" required maxlength="6" pattern="[0-9]{6}"></label>';
const password=()=>'<label>'+t('Mot de passe du compte principal','Account password')+'<input type="password" autocomplete="off" name="Password" required maxlength="512"></label>';
const save=label=>'<div class="line">'+button(t('Retour','Back'),'back','flat')+'<button class="primary">'+label+'</button></div>';
const primary=()=>me.Current===me.Owner;
const child=()=>!!current?.Age && me.Kids;
const all=()=>[{Name:me.Name,Id:me.Owner,Avatar:0,Age:0},...me.Members];
const get=id=>all().find(x=>x.Id===id);
const ageLabel=a=>({3:'3 – 5',6:'6 – 9',10:'10 – 12',13:'13 – 15',16:'16 – 17'})[a]+' '+t('ans','years');
function view(content,kids=false) {
 sequence++;
 const dialog=$('dialog');
 dialog.className=kids?'kids':'';
 dialog.innerHTML='<header><div class="brand">'+esc(brand)+(kids?' Kids':'')+'</div>'+
 (kids?'<div class="line">'+avatar(current.Avatar)+button(esc(current.Name)+' ﹀','pick')+'</div>':button(t('Retour','Back'),'close','flat'))+
 '</header><main>'+content+'<div role="alert" class="center"></div></main>';
 if(!dialog.open)dialog.showModal();
 dialog.scrollTop=0;
 const focus=$('main input:not([type=checkbox])')||$('main button');
 focus?.focus({preventScroll:true});
}
function picker() {
 const canAdd=me.CanManage && all().length<me.Limit;
 view('<div class="center"><h1>'+t('Qui regarde ?','Who’s watching?')+'</h1><div class="faces">'+
 all().map(x=>button(avatar(x.Avatar)+esc(x.Name)+'<small>'+(x.Age?t('Enfant','Kids'):x.Id===me.Owner?t('Principal','Owner'):t('Adulte','Adult'))+'</small>','open:'+x.Id,'face')).join('')+
 (canAdd?button('<span class="plus">+</span>'+t('Ajouter','Add'),'new','face'):'')+'</div>'+
 (me.CanManage && me.HasPin?button(t('Gérer les profils','Manage profiles'),'manage'):'')+'</div>');
}
function manage(){
 view('<div class="box"><h1>'+t('Ma famille','My family')+'</h1>'+me.Members.map(x=>'<div class="row">'+avatar(x.Avatar)+'<span>'+esc(x.Name)+'<small>'+(x.Age?ageLabel(x.Age):t('Adulte','Adult'))+'</small></span>'+
 button(t('Modifier','Edit'),'edit:'+x.Id)+(x.Age?button(t('Historique','History'),'history:'+x.Id):'')+'</div>').join('')+button(t('Changer le code','Reset PIN'),'reset','flat')+button(t('Retour','Back'),'pick')+'</div>');
}
function edit(x) {
 const isNew=!x;
 x=x||{Name:'',Avatar:1,Age:0,Tags:[]};
 const check=(name,label,on)=>'<label><input type="checkbox" name="'+name+'" '+(on?'checked':'')+'>'+label+'</label>';
 view('<form data-action="'+(isNew?'add':'edit')+'" data-id="'+(x.Id||'')+'"><h1>'+t(isNew?'Nouveau profil':'Modifier le profil',isNew?'New profile':'Edit profile')+'</h1>'+
 '<label>'+t('Prénom','Name')+'<input name="Name" value="'+esc(x.Name)+'" maxlength="24" required></label>'+
 '<fieldset><legend>Avatar</legend><div class="avatars">'+palette.map((_,i)=>'<button type="button" aria-label="Avatar '+(i+1)+'" aria-pressed="'+(x.Avatar===i)+'" data-act="avatar:'+i+'">'+avatar(i)+'</button>').join('')+'</div></fieldset>'+
 (isNew && me.Children?check('Child',t('Profil enfant','Kids profile'),false):'')+
 '<div id="age" '+(x.Age?'':'hidden')+'><label>'+t('Tranche d’âge','Age group')+'<select name="Age">'+[3,6,10,13,16].map(a=>'<option value="'+a+'" '+(x.Age===a?'selected':'')+'>'+ageLabel(a)+'</option>').join('')+'</select></label></div>'+
 (!isNew?'<details><summary>'+t('Règles de visionnage','Viewing rules')+'</summary>'+
 (x.Age && me.PermitUnrated?check('Unrated',t('Autoriser les titres non classés','Allow unrated titles'),x.Unrated):'')+
 check('Autoplay',t('Épisode suivant automatique','Autoplay next episode'),x.Autoplay)+
 (me.CanDownload?check('Download',t('Téléchargements','Downloads'),x.Download):'')+
 '<label>'+t('Étiquettes à bloquer, séparées par une virgule','Blocked tags, comma separated')+'<input name="Tags" maxlength="320" value="'+esc(x.Tags.join(', '))+'"></label></details>':'')+
 labelPin(!me.HasPin)+(!me.HasPin?password():'')+save(t('Enregistrer','Save'))+
 (!isNew?button(t('Retirer du foyer','Remove profile'),'remove:'+x.Id,'danger flat'):'')+'</form>');
}
function confirmAction(action,x){
 const message={reset:t('Nouveau code','New PIN'),remove:t('Retirer ce profil ?','Remove this profile?'),history:t('Historique','History'),switch:t('Changer de profil','Switch profile')}[action];
 view('<form data-action="'+action+'" data-id="'+(x?.Id||'')+'"><h1>'+message+'</h1><h2>'+esc(x?.Name)+'</h2>'+
 (action==='remove'?'<p>'+t('Le compte sera désactivé. Son historique sera conservé.','The account will be disabled. Its history will be kept.')+'</p>':'')+
 labelPin(action==='reset')+((action==='reset'||action==='remove'||x?.Id===me.Owner)?password():'')+save(t('Continuer','Continue'))+'</form>');
}
async function submit(body) {
 const r=await post(body);
 if(body.Action==='switch'){
  if(!r.User?.Id||!r.AccessToken||r.User.Id!==body.Id)throw Error('denied');
  mount.hidden=true;
  try {await api.onAuthenticated(api,r);sessionStorage.setItem('family-picked',r.User.Id);}
  finally {location.hash='/home';location.reload();}
  return;
 }
 if(body.Action==='history'){
  view('<div class="box"><h1>'+t('Derniers titres vus','Recently watched')+'</h1>'+
   (r.map(x=>'<div class="row"><span>'+esc(x.Name)+'</span>'+new Date(x.Date).toLocaleDateString()+'</div>').join('')||t('Aucun titre terminé.','No completed titles.'))+button(t('Retour','Back'),'manage')+'</div>');
  return;
 }
 me=await call('Family/Me');picker();
}
const icons=['M3 10L12 3L21 10V21H15V14H9V21H3Z','M3 4H21V20H3ZM3 9H21M8 4L11 9M15 4L18 9','M2 5H22V18H2ZM8 21H16','M12 21L3 12C-2 5 7 0 12 7C17 0 26 5 21 12Z','M16 16L22 22M18 10A8 8 0 1 1 2 10A8 8 0 1 1 18 10'];
function cards(title,items) {
 if(!items.length)return '';
 return (title?'<h2>'+esc(title)+'</h2>':'')+'<div class="grid">'+items.map((x,i)=>{
 const src=api.getUrl('Items/'+x.Id+'/Images/Primary',{maxWidth:300,tag:x.ImageTags?.Primary});
 return button((x.ImageTags?.Primary?'<img loading="lazy" alt="" src="'+esc(src)+'">':avatar(i%8))+esc(x.Name),'watch:'+x.Id,'poster');
 }).join('')+'</div>';
}
async function kids(tab=0,term='',start=0){
 const labels=[t('Accueil','Home'),t('Films','Movies'),t('Séries','Series'),t('Favoris','Favorites'),t('Recherche','Search')];
 view('<nav>'+labels.map((n,i)=>button('<svg aria-hidden="true" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="'+icons[i]+'"/></svg>'+n,'nav:'+i,i===tab?'selected':'')).join('')+'</nav>'+
 (tab===4?'<form data-action="search"><input aria-label="'+labels[4]+'" type="search" value="'+esc(term)+'" required maxlength="80"><button class="primary">'+t('Chercher','Find')+'</button></form>':'')+
 '<section aria-live="polite"></section>',true);
 const ticket=sequence,area=$('section');
 if(tab===4 && !term)return;
 area.textContent=t('Un instant…','One moment…');
 const query={recursive:true,includeItemTypes:tab===1?'Movie':tab===2?'Series':'Movie,Series',fields:'Genres',limit:18,startIndex:start,sortBy:'SortName'};
 if(tab===3)query.isFavorite=true;
 if(tab===4)query.searchTerm=term;
 if(tab===0)Object.assign(query,{sortBy:'DateCreated',sortOrder:'Descending'});
 const [r,resume,favs]=await Promise.all([call('Items?'+new URLSearchParams(query)),...(tab===0?[call('UserItems/Resume?limit=6&mediaTypes=Video'),call('Items?recursive=true&includeItemTypes=Movie,Series&isFavorite=true&limit=6')]:[])]);
 if(ticket!==sequence)return;
 const items=r.Items||[];
 if(tab){
  area.innerHTML=cards('',items)+(items.length?'':'<p>'+t('Aucun titre ici pour le moment.','No titles here yet.')+'</p>')+
   (start?button(t('Précédent','Previous'),'prev'):'')+(start+18<r.TotalRecordCount?button(t('Suivant','Next'),'next'):'');
  for(const [name,n] of [['prev',-18],['next',18]])$('[data-act="'+name+'"]')?.addEventListener('click',()=>kids(tab,term,start+n).catch(showError));
  return;
 }
 const featured=items[0];
 let html=featured?'<div class="hero"><div><h1>'+esc(featured.Name)+'</h1>'+button(t('Découvrir','Explore'),'watch:'+featured.Id)+'</div>'+avatar(current.Avatar)+'</div>':'';
 html+=cards(t('Continuer à regarder','Continue watching'),resume.Items||[])+cards(labels[3],favs.Items||[]);
 const rest=new Set(items.slice(1));
 for(const [label,re] of [[t('Aventures','Adventure'),/aventur|adventur/i],[t('Pour rire','Laughs'),/com[eé]d/i],[t('Dessins animés','Cartoons'),/animat/i],[t('Découvertes','Discoveries'),/document/i],[t('Magie','Magic'),/fantas/i]]){
  const row=Array.from(rest).filter(x=>x.Genres?.some(g=>re.test(g))).slice(0,6);
  row.forEach(x=>rest.delete(x));html+=cards(label,row);
 }
 area.innerHTML=html+cards(t('À découvrir','Explore'),Array.from(rest).slice(0,6))||'<p>'+t('Aucun titre disponible.','No titles available.')+'</p>';
}
function showError(e){
 const el=$('[role=alert]');
 if(el)el.textContent=errors()[e.message]||errors().unavailable;
}
async function protect(fn){
 if(busy)return;busy=true;
 try{await fn();}catch(e){showError(e);}
 finally{busy=false;}
}
function close(){
 if(child()){kids().catch(showError);return;}
 $('dialog').close();
}
root.addEventListener('change',e=>{if(e.target.name==='Child')$('#age').hidden=!e.target.checked;});
root.addEventListener('submit',e=>{
 e.preventDefault();
 const form=e.target, action=form.dataset.action;
 if(action==='search'){kids(4,form.querySelector('input').value.trim()).catch(showError);return;}
 const body={Action:action,...Object.fromEntries(new FormData(form))};
 if(form.dataset.id)body.Id=form.dataset.id;
 if(['add','edit'].includes(action)){
  body.Avatar=Number($('[aria-pressed=true]').dataset.act.split(':')[1]);
  body.Age=$('#age').hidden?0:Number(body.Age);
  for(const key of ['Unrated','Download','Autoplay'])body[key]=!!body[key];
  delete body.Child;
 }
 form.querySelectorAll('input[type=password]').forEach(x=>x.value='');
 protect(()=>submit(body));
});
root.addEventListener('click',e=>{
 const b=e.target.closest('button[data-act]');
 if(!b||busy)return;
 const [act,id]=b.dataset.act.split(':');
 if(act==='dock' && child())kids().catch(showError);
 else if(act==='dock'||act==='pick'||act==='back')picker();
 if(act==='close')close();
 if(act==='manage')manage();
 if(act==='new')edit();
 if(act==='edit')edit(get(id));
 if(act==='avatar')root.querySelectorAll('.avatars button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
 if(['remove','history','reset'].includes(act))confirmAction(act,get(id));
 if(act==='open'){
  const x=get(id);
  if(id===me.Current)close();
  else if(x?.Age)protect(()=>submit({Action:'switch',Id:id}));
  else confirmAction('switch',x);
 }
 if(act==='nav')kids(Number(id)).catch(showError);
 if(act==='watch' && /^[a-f0-9]{32}$/i.test(id)){
  detail=true;$('dialog').close();location.hash='/details?id='+id+'&serverId='+api.serverId();
 }
});
function addMenu(){
 const list=document.querySelector('#app-user-menu [role=menu]');
 if(!list||list.querySelector('[data-family]')||!me)return;
 const entry=document.createElement('button');
 entry.dataset.family='1';entry.setAttribute('role','menuitem');
 entry.textContent=t('Changer de profil','Switch profile');
 entry.style.cssText='display:block;width:100%;text-align:left;background:none;color:inherit;border:0;padding:14px 18px;font:inherit;cursor:pointer';
 entry.onclick=()=>{list.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));picker();};
 list.prepend(entry);
}
document.addEventListener('click',()=>setTimeout(addMenu,100),true);
function render(){
 root.innerHTML='<link rel="stylesheet" href="'+esc(css)+'"><button id="dock" data-act="dock">'+(child()?t('Accueil Kids','Kids home'):t('Profils','Profiles'))+'</button><dialog></dialog>';
 $('dialog').addEventListener('cancel',e=>{e.preventDefault();close();});
}
async function connect(){
 const client=window.ApiClient;
 const id=client?.getCurrentUserId?.();
 if(!id || !client?.accessToken?.()){
  seen='';attempted='';me=null;root.replaceChildren();return;
 }
 if(seen===id && me){
  if($('#dock'))$('#dock').hidden=/video|playback/i.test(location.hash);
  if(child() && detail && !/details|video|playback/i.test(location.hash)){detail=false;await kids();}
  return;
 }
 if(loading || attempted===id || typeof client.onAuthenticated!=='function')return;
 loading=true;
 try{
  api=client;
  const state=await call('Family/Me').catch(e=>{if(['denied','ineligible'].includes(e.message))attempted=id;throw e;});
  if(state.Current!==client.getCurrentUserId())return;
  me=state;seen=id;current=get(id);brand=api.serverInfo()?.Name||'Jellyfin';
  fr=(document.documentElement.lang||navigator.language).startsWith('fr');
  render();
  const last=sessionStorage.getItem('family-picked');
  sessionStorage.removeItem('family-picked');
  if(child())await kids();
  else if(primary() && me.Members.length && last!==id)picker();
 }finally{loading=false;}
}
const refresh=()=>connect().catch(showError);
for(const event of ['hashchange','pageshow','viewshow','focus'])window.addEventListener(event,refresh);
for(const wait of [50,400,1200,3000,6500,12000])setTimeout(refresh,wait);
window.addEventListener('storage',e=>{
 if(e.key==='jellyfin_credentials' && seen && e.newValue){
  try{const item=JSON.parse(e.newValue).Servers.find(x=>x.Id===api.serverId());if(item?.UserId!==seen)location.reload();}catch{}
 }
});
})();
