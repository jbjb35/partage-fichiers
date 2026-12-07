const MAX = 25_000_000;
const ID = /^(?:[A-Za-z0-9_-]{5}|[A-Za-z0-9_-]{16})$/;
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-";
const secure = {'X-Content-Type-Options':'nosniff','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow, noarchive'};
function validName(n){return typeof n==='string' && n.length>0 && n!=='.' && n!=='..' && new TextEncoder().encode(n).length<=255 && !/[\\/\u0000-\u001f\u007f]/.test(n);}
function parsePath(path){const a=path.split('/');if(a.length!==3||!ID.test(a[1]))return null;try{const name=decodeURIComponent(a[2]);return validName(name)?{key:`${a[1]}/${name}`,name}:null;}catch{return null;}}
function token(){return Array.from(crypto.getRandomValues(new Uint8Array(5)),n=>ALPHABET[n & 63]).join('');}
function rfc5987(s){return encodeURIComponent(s).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());}
function cors(req,env){const o=req.headers.get('Origin');return o&&o===env.ALLOWED_ORIGIN?{'Access-Control-Allow-Origin':o,'Vary':'Origin','Access-Control-Allow-Methods':'POST, DELETE, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Max-Age':'600'}:{'Vary':'Origin'};}
function json(req,env,status,data){return new Response(JSON.stringify(data),{status,headers:{...secure,...cors(req,env),'Content-Type':'application/json; charset=utf-8'}});}
function err(req,env,status,error){return json(req,env,status,{error});}
async function authorized(req,env){if(!env.UPLOAD_KEY)return false;const a=req.headers.get('Authorization')||'';const enc=new TextEncoder();const [x,y]=await Promise.all([crypto.subtle.digest('SHA-256',enc.encode(a)),crypto.subtle.digest('SHA-256',enc.encode('Bearer '+env.UPLOAD_KEY))]);const p=new Uint8Array(x),q=new Uint8Array(y);let d=0;for(let i=0;i<p.length;i++)d|=p[i]^q[i];return d===0;}
async function readBounded(req){if(!req.body)return null;const length=req.headers.get('Content-Length');if(length!==null&&Number(length)>MAX)return null;const reader=req.body.getReader(), chunks=[];let total=0;try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX){await reader.cancel();return null;}chunks.push(value);}}finally{reader.releaseLock();}if(!total)return null;const bytes=new Uint8Array(total);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.byteLength;}return bytes;}
export default {async fetch(req,env){const u=new URL(req.url);const isApi=u.pathname.startsWith('/api/');try{
  if(isApi){
    const origin=req.headers.get('Origin');if(origin&&origin!==env.ALLOWED_ORIGIN)return err(req,env,403,'Origine non autorisée.');
    if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{...secure,...cors(req,env)}});
    if(!env.FILES||!env.UPLOAD_KEY)return err(req,env,503,'Worker non configuré.');
    if(!await authorized(req,env))return err(req,env,401,'Clé de dépôt incorrecte.');
    if(req.method==='POST'&&u.pathname==='/api/upload'){
      const name=u.searchParams.get('name');if(!validName(name))return err(req,env,400,'Nom de fichier invalide.');
      const bytes=await readBounded(req);if(!bytes)return err(req,env,413,'Fichier vide ou supérieur à 25 Mo.');
      for(let attempt=0;attempt<10;attempt++){
        const id=token(), key=`${id}/${name}`;
        const obj=await env.FILES.put(key,bytes,{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'application/octet-stream'}});
        if(obj)return json(req,env,201,{url:`${u.origin}/${id}/${encodeURIComponent(name)}`,name,size:bytes.byteLength});
      }
      return err(req,env,409,'Conflit de lien. Réessayez.');
    }
    if(req.method==='DELETE'&&u.pathname.startsWith('/api/file/')){const p=parsePath(u.pathname.slice('/api/file'.length));if(!p)return err(req,env,400,'Lien invalide.');await env.FILES.delete(p.key);return new Response(null,{status:204,headers:{...secure,...cors(req,env)}});}
    return err(req,env,404,'Route inconnue.');
  }
  if(!['GET','HEAD'].includes(req.method))return new Response(null,{status:405,headers:secure});
  const p=parsePath(u.pathname);if(!p)return new Response('Lien de téléchargement introuvable.',{status:404,headers:secure});
  if(!env.FILES)return new Response('Stockage indisponible.',{status:503,headers:secure});
  const obj=req.method==='HEAD'?await env.FILES.head(p.key):await env.FILES.get(p.key);if(!obj)return new Response('Fichier introuvable ou supprimé.',{status:404,headers:secure});
  const ascii=p.name.replace(/[^\x20-\x7e]|["\\]/g,'_');
  return new Response(req.method==='HEAD'?null:obj.body,{headers:{...secure,'Content-Type':'application/octet-stream','Content-Disposition':`attachment; filename="${ascii}"; filename*=UTF-8''${rfc5987(p.name)}`,'Content-Length':String(obj.size),'Content-Security-Policy':"default-src 'none'; sandbox"}});
}catch(e){console.error('Share request failed',e?.name);return isApi?err(req,env,500,'Erreur de stockage ou de traitement.'):new Response('Erreur de téléchargement.',{status:500,headers:secure});}}};
