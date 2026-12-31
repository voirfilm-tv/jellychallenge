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
let selecting=false, handoff=false, activeToken='', failedToken='';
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
const ageLabel=a=>a+' '+t('ans','years');
function describeAge(){
 const field=$('#age select');
 if(!field)return;
 const a=Number(field.value);
 const ceiling=me.Thresholds.filter(v=>v<=a).at(-1);
 const hint=a<6?t('Petites histoires et animation en famille','Short stories and family animation')
  :a<9?t('Dessins animés et comédies en famille','Family cartoons and comedy')
  :a<12?t('Aventures, animaux et découvertes','Adventure, animals and discovery')
  :a<15?t('Aventure, fantastique et sciences','Adventure, fantasy and science')
  :t('Cinéma ado, musique et documentaires','Teen movies, music and documentaries');
 const rating=ceiling===0?t('Tous publics','General audiences'):ceiling!=null?ceiling+'+':t('Indisponible','Unavailable');
 $('#age small').textContent=hint+' · '+t('Plafond Jellyfin ','Jellyfin limit ')+rating;
}
function view(content,kids=false,choose=false) {
 sequence++;
 const dialog=$('dialog');
 dialog.className=kids?'kids':choose?'chooser':'';
 const actions=kids?'<div class="line">'+avatar(current.Avatar)+button(esc(current.Name)+' ﹀','pick')+'</div>':
    choose && selecting?'':button(t('Retour','Back'),choose?'close':'back','flat');
 dialog.innerHTML='<header><div class="brand">'+esc(brand)+(kids?' Kids':'')+'</div>'+actions+
 '</header><main>'+content+'<div role="alert" class="center"></div></main>';
 if(!dialog.open)dialog.showModal();
 dialog.scrollTop=0;
 const focus=$('main input:not([type=checkbox])')||$('main button');
 focus?.focus({preventScroll:true});
}
function picker() {
 const canAdd=me.CanManage && all().length<me.Limit;
 const faces=all().map(x=>{
  const role=x.Age?t('Enfant','Kids'):x.Id===me.Owner?t('Principal','Owner'):t('Adulte','Adult');
  const lock=x.Id!==me.Current && !x.Age?'<span class="lock" aria-label="PIN"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></svg></span>':'';
  return button('<span class="portrait">'+avatar(x.Avatar)+lock+'</span>'+esc(x.Name)+'<small>'+role+'</small>','open:'+x.Id,'face');
 }).join('');
 view('<div class="center"><h1>'+t('Qui regarde ?','Who’s watching?')+'</h1>'+
   (canAdd && !me.Members.length?'<p>'+t('Choisis ton profil ou ajoute un membre de la famille.','Choose your profile or add a family member.')+'</p>':'')+
   '<div class="faces">'+faces+(canAdd?button('<span class="plus">+</span>'+t('Ajouter un profil','Add profile'),'new','face add'):'')+'</div>'+
   (me.CanManage && me.HasPin?button(t('Gérer les profils','Manage profiles'),'manage','manage'):'')+'</div>',false,true);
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
 '<div id="age" '+(x.Age?'':'hidden')+'><label>'+t('Âge de référence','Viewing age')+'<select name="Age">'+Array.from({length:15},(_,i)=>i+3).map(a=>'<option value="'+a+'" '+(x.Age===a?'selected':'')+'>'+ageLabel(a)+'</option>').join('')+'</select></label><small aria-live="polite"></small></div>'+
 (!isNew?'<details><summary>'+t('Règles de visionnage','Viewing rules')+'</summary>'+
 (x.Age && me.PermitUnrated?check('Unrated',t('Autoriser les titres non classés','Allow unrated titles'),x.Unrated):'')+
 check('Autoplay',t('Épisode suivant automatique','Autoplay next episode'),x.Autoplay)+
 (me.CanDownload?check('Download',t('Téléchargements','Downloads'),x.Download):'')+
 '<label>'+t('Étiquettes à bloquer, séparées par une virgule','Blocked tags, comma separated')+'<input name="Tags" maxlength="320" value="'+esc(x.Tags.join(', '))+'"></label></details>':'')+
 labelPin(!me.HasPin)+(!me.HasPin?password():'')+save(t('Enregistrer','Save'))+
 (!isNew?button(t('Retirer du foyer','Remove profile'),'remove:'+x.Id,'danger flat'):'')+'</form>');
 describeAge();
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
  handoff=true;mount.hidden=true;
  try {await api.onAuthenticated(api,r);sessionStorage.setItem('family-switch',JSON.stringify({id:r.User.Id,server:api.serverId(),at:Date.now()}));}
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
function posterUrl(x){
 return api.getUrl('Items/'+x.Id+'/Images/Primary',{maxWidth:320,...(x.ImageTags?.Primary?{tag:x.ImageTags.Primary}:{})});
}
function cards(title,items) {
 if(!items.length)return '';
 return (title?'<h2>'+esc(title)+'</h2>':'')+'<div class="grid">'+items.map((x,i)=>{
 const src=posterUrl(x);
 return button((x.Poster||x.ImageTags?.Primary?'<img loading="lazy" alt="" src="'+esc(src)+'">':avatar(i%8))+esc(x.Name),'watch:'+x.Id,'poster');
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
 if(tab){
  const r=await call('Items?'+new URLSearchParams(query));
  if(ticket!==sequence)return;
  const items=r.Items||[];
  area.innerHTML=cards('',items)+(items.length?'':'<p>'+t('Aucun titre ici pour le moment.','No titles here yet.')+'</p>')+
   (start?button(t('Précédent','Previous'),'prev'):'')+(start+18<r.TotalRecordCount?button(t('Suivant','Next'),'next'):'');
  for(const [name,n] of [['prev',-18],['next',18]])$('[data-act="'+name+'"]')?.addEventListener('click',()=>kids(tab,term,start+n).catch(showError));
  return;
 }
 const [r,resume,favs]=await Promise.all([
  call('Family/Discover').catch(()=>null),
  call('UserItems/Resume?limit=6&mediaTypes=Video').catch(()=>null),
  call('Items?recursive=true&includeItemTypes=Movie,Series&isFavorite=true&limit=6').catch(()=>null)
 ]);
 if(ticket!==sequence)return;
 const used=new Set();
 const unique=list=>(list?.Items||[]).filter(x=>!used.has(x.Id) && used.add(x.Id));
 const watching=unique(resume),favorites=unique(favs);
 for(const x of watching)if(x.SeriesId)used.add(x.SeriesId);
 const [featured,...rest]=unique(r);
 const groups={little:t('Pour les petits','Little stories'),nature:t('Animaux et nature','Animals and nature'),
  learn:t('Découvertes','Discoveries'),fun:t('Pour rire','Laughs'),adventure:t('Aventures','Adventures'),
  cartoons:t('Dessins animés','Cartoons'),teen:t('À découvrir','Explore'),family:t('En famille','Family time')};
 let html='';
 if(featured){
  const visual=featured.Poster?'<img alt="" src="'+esc(posterUrl(featured))+'">':avatar(current.Avatar);
  const reason=featured.Similar?t('Dans le style de tes favoris','Inspired by your favorites'):groups[featured.Group];
  html='<div class="hero"><div><strong>'+esc(reason)+'</strong><h1>'+esc(featured.Name)+'</h1><p>'+esc(featured.Rating)+
   (featured.Minutes?' · '+featured.Minutes+' min':'')+'</p>'+button(t('Découvrir','Explore'),'watch:'+featured.Id)+'</div>'+visual+'</div>';
 }
 html+=cards(t('Continuer à regarder','Continue watching'),watching)+cards(labels[3],favorites);
 const rows=new Map();
 for(const x of rest) {
  const name=groups[x.Group]||groups.family;
  if(!rows.has(name))rows.set(name,[]);
  rows.get(name).push(x);
 }
 for(const [name,items] of [...rows].slice(0,4))html+=cards(name,items);
 if(!r)html+='<p>'+t('Sélection indisponible pour le moment.','Picks are unavailable right now.')+'</p>'+button(t('Réessayer','Retry'),'nav:0');
 area.innerHTML=html||'<div class="empty"><h2>'+t('Que veux-tu regarder ?','What would you like to watch?')+'</h2><p>'+
  t('Pas encore de sélection pour ton profil. Explore les films et séries autorisés.','No picks yet. Browse the movies and series available to you.')+'</p>'+
  button(labels[1],'nav:1','primary')+' '+button(labels[2],'nav:2')+'</div>';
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
 selecting=false;
 if(child()){kids().catch(showError);return;}
 $('dialog').close();
}
root.addEventListener('change',e=>{if(e.target.name==='Child')$('#age').hidden=!e.target.checked;if(e.target.name==='Age')describeAge();});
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
 if(!b||busy||handoff)return;
 const [act,id]=b.dataset.act.split(':');
 if(act==='pick'||act==='back')picker();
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
// The toolbar belongs to Jellyfin Web. Keep the dialog outside React so rerenders
// never detach an open picker. Observe only toolbar replacement, not the media grid.
const slot=document.createElement('span');
slot.id='jf-family-shortcut';
const shortcut=slot.attachShadow({mode:'open'});
let placementTimer;
const layoutObserver=new MutationObserver(()=>{if(!slot.isConnected || !slot.previousElementSibling)scheduleLayout();});
const avatarSelector='button[aria-controls="app-user-menu"]';
function position(){
 if(!me||handoff)return;
 const avatar=document.querySelector(avatarSelector);
 const hidden=/\/(video|playback|login|selectserver|dashboard)(?:[/?]|$)/i.test(location.hash);
 slot.hidden=hidden;
 if(hidden)return;
 const target=avatar?.parentElement;
 if(target && avatar.getClientRects().length && target.parentElement){
  slot.className='inline';
  if(slot.nextElementSibling!==target)target.before(slot);
  layoutObserver.disconnect();
  layoutObserver.observe(target.parentElement,{childList:true});
  if(target.parentElement.parentElement)layoutObserver.observe(target.parentElement.parentElement,{childList:true});
 }else{
  slot.className='floating';
  if(slot.parentElement!==document.body)document.body.append(slot);
 }
}
function scheduleLayout(){
 clearTimeout(placementTimer);
 placementTimer=setTimeout(position,100);
}
document.addEventListener('click',e=>{
 if(e.target.closest?.(avatarSelector))setTimeout(addMenu,60);
},true);
window.addEventListener('resize',scheduleLayout);
function render(){
 mount.hidden=false;
 root.innerHTML='<link rel="stylesheet" href="'+esc(css)+'"><dialog aria-label="'+t('Profils','Profiles')+'"></dialog>';
 $('dialog').addEventListener('cancel',e=>{
  e.preventDefault();
  if(busy)return;
  if($('dialog').classList.contains('chooser')){if(!selecting)close();}
  else if(!$('dialog').classList.contains('kids'))picker();
 });
 const label=child()?t('Accueil Kids','Kids home'):t('Profils','Profiles');
 shortcut.innerHTML='<link rel="stylesheet" href="'+esc(css)+'"><button id="dock" aria-haspopup="dialog">'+avatar(current.Avatar)+'<span>'+label+'</span></button>';
 shortcut.querySelector('button').onclick=()=>{if(child())kids().catch(showError);else picker();};
 position();
 for(const ms of [300,1200,3500])setTimeout(position,ms);
}
function clearSession(){
 layoutObserver.disconnect();slot.remove();root.replaceChildren();
 document.querySelector('#app-user-menu [data-family]')?.remove();
 seen='';attempted='';me=null;current=null;activeToken='';failedToken='';detail=false;selecting=false;sequence++;
}
function switchedHere(id){
 // This one-use marker prevents a second prompt on the reload following an
 // explicit choice. It never authenticates the visitor or changes permissions.
 try{
  const x=JSON.parse(sessionStorage.getItem('family-switch'));
  sessionStorage.removeItem('family-switch');
  return x?.id===id && x.server===api.serverId() && Date.now()-x.at>=0 && Date.now()-x.at<20000 &&
    performance.getEntriesByType('navigation')[0]?.type==='reload';
 }catch{return false;}
}
async function connect(){
 if(handoff)return;
 const client=window.ApiClient;
 const id=client?.getCurrentUserId?.(),token=client?.accessToken?.();
 if(!id || !token){
  if(me||attempted)clearSession();
  return;
 }
 if(seen===id && activeToken===token && me){
  position();
  if(child() && detail && !/details|video|playback/i.test(location.hash)){detail=false;await kids();}
  return;
 }
 if(loading || (attempted===id && token===failedToken) || typeof client.onAuthenticated!=='function')return;
 clearSession();
 loading=true;
 try{
  api=client;
  const state=await call('Family/Me').catch(e=>{
   if(['denied','ineligible'].includes(e.message)){attempted=id;failedToken=token;}
   throw e;
  });
  if(state.Current!==client.getCurrentUserId()||client.accessToken()!==token||client!==window.ApiClient)return;
  me=state;seen=id;activeToken=token;current=get(id);brand=api.serverInfo()?.Name||'Jellyfin';
  fr=(document.documentElement.lang||navigator.language).startsWith('fr');
  render();
  selecting=!switchedHere(id);
  if(selecting)picker();
  else if(child())await kids();
 }finally{
  loading=false;
  if(!handoff && (window.ApiClient!==client || client.accessToken()!==token))setTimeout(refresh,0);
 }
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
