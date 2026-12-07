'use strict';
const $ = id => document.getElementById(id);
const MAX = 25_000_000;
let selected = null, busy = false;
const endpoint = $('endpoint');
try { endpoint.value = localStorage.getItem('share-worker-url') || ''; } catch {}
if (!endpoint.value) document.querySelector('details').open = true;
function base() {
  const u = new URL(endpoint.value.trim());
  if (u.protocol !== 'https:' || u.username || u.password || u.search || u.hash || u.pathname !== '/') throw new Error('Indiquez une adresse HTTPS de Worker, sans chemin.');
  return u.origin;
}
function message(id, text, error = false) { $(id).textContent = text; $(id).classList.toggle('error', error); }
function refresh() { $('send').disabled = busy || !selected || !$('secret').value || !endpoint.value; }
function select(f) {
  selected = null; $('result').hidden = true; $('progress').hidden = true;
  message('status', ''); $('selection').hidden = true;
  if (f) {
    if (!f.size || f.size > MAX) message('status','Fichier vide ou supérieur à 25 Mo.',true);
    else { selected = f; $('selection').textContent = `${f.name} · ${(f.size/1e6).toLocaleString('fr-FR',{maximumFractionDigits:2})} Mo`; $('selection').hidden = false; }
  } refresh();
}
$('save').onclick = () => { try { const b=base(); endpoint.value=b; localStorage.setItem('share-worker-url',b); message('configStatus','Adresse enregistrée sur cet appareil.'); refresh(); } catch(e) { message('configStatus',e.message,true); } };
endpoint.oninput = refresh; $('secret').oninput = refresh;
$('file').onchange = e => { if (!busy) select(e.target.files[0]); e.target.value=''; };
const drop=$('drop');
for(const ev of ['dragenter','dragover']) drop.addEventListener(ev,e=>{e.preventDefault(); if(!busy) drop.classList.add('drag');});
for(const ev of ['dragleave','drop']) drop.addEventListener(ev,e=>{e.preventDefault(); drop.classList.remove('drag');});
drop.addEventListener('drop',e=>{if(!busy){if(e.dataTransfer.files.length!==1){select(null);message('status','Choisissez un seul fichier.',true);}else select(e.dataTransfer.files[0]);}});
$('uploadForm').onsubmit = e => {
  e.preventDefault(); if(busy||!selected)return;
  let b; try{b=base();}catch(err){message('status',err.message,true);return;}
  const secret=$('secret').value; const file=selected;
  busy=true; refresh(); $('file').disabled=true; $('result').hidden=true; $('progress').hidden=false; $('progress').value=0;
  message('status','Envoi en cours…');
  const xhr=new XMLHttpRequest();
  const finish=()=>{busy=false; $('file').disabled=false; refresh();};
  xhr.open('POST',`${b}/api/upload?name=${encodeURIComponent(file.name)}`);
  xhr.setRequestHeader('Authorization',`Bearer ${secret}`); xhr.setRequestHeader('Content-Type','application/octet-stream'); xhr.timeout=180000;
  xhr.upload.onprogress = ev=>{if(ev.lengthComputable){$('progress').value=100*ev.loaded/ev.total;if(ev.loaded===ev.total)message('status','Enregistrement du fichier…');}};
  xhr.onload=()=>{finish(); let data={};try{data=JSON.parse(xhr.responseText);}catch{} if(xhr.status===201 && data.url){$('link').value=data.url; $('open').href=data.url; $('revoke').value=data.url; $('result').hidden=false; $('progress').value=100; message('status','Fichier partagé.');}else{ $('progress').hidden=true; message('status',data.error||`Échec HTTP ${xhr.status}.`,true);}};
  xhr.onerror=xhr.ontimeout=()=>{finish();$('progress').hidden=true;message('status','Connexion impossible ou délai dépassé. Vérifiez le Worker et sa configuration CORS.',true);};
  try{xhr.send(file);}catch(err){finish();$('progress').hidden=true;message('status',err.message,true);}
};
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText($('link').value);message('status','Lien copié.');}catch{$('link').focus();$('link').select();message('status','Sélectionnez Copier dans le menu de votre appareil.');}};
$('delete').onclick=async()=>{
  let b,u;const secret=$('secret').value;try{b=base();u=new URL($('revoke').value.trim());if(u.origin!==b||u.search||u.hash||!/^\/(?:[A-Za-z0-9_-]{5}|[A-Za-z0-9_-]{16})\/[^/]+$/.test(u.pathname))throw new Error('Lien de partage invalide.');if(!secret)throw new Error('Saisissez votre clé de dépôt.');}catch(e){message('deleteStatus',e.message,true);return;}
  if(!confirm('Supprimer définitivement ce fichier ?'))return;
  $('delete').disabled=true;try{const r=await fetch(`${b}/api/file${u.pathname}`,{method:'DELETE',headers:{Authorization:`Bearer ${secret}`}});if(!r.ok){let d={};try{d=await r.json();}catch{}throw new Error(d.error||`Erreur HTTP ${r.status}`);}message('deleteStatus','Lien révoqué.');if($('link').value===u.href)$('result').hidden=true;$('revoke').value='';}catch(e){message('deleteStatus',e.message,true);}finally{$('delete').disabled=false;}
};
refresh();
