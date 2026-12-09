/* =====================================================================
   CONTROLE WALTER — base comum a todos os módulos
   utilitários, armazenamento (local / Firebase), componentes, acesso
   ===================================================================== */
const { useState, useEffect, useMemo, useRef, useCallback } = React;

/* ================= UTILITÁRIOS ================= */
const brl = v => (Number(v)||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const brl0 = v => (Number(v)||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL',maximumFractionDigits:0});
const pct = v => isFinite(v) ? (v*100).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1})+'%' : '—';
const num = v => { if (typeof v==='number') return v; if(!v) return 0; const s=String(v).trim(); const n = s.includes(',') ? Number(s.replace(/\./g,'').replace(',','.')) : Number(s); return isFinite(n)?n:0; };
const hoje = () => { const d=new Date(); d.setMinutes(d.getMinutes()-d.getTimezoneOffset()); return d.toISOString().slice(0,10); };
const dataBR = s => s ? s.split('-').reverse().join('/') : '';
const normaliza = t => String(t||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
// busca "contém": todas as palavras digitadas precisam aparecer em qualquer parte do texto (sem acento/maiúscula); números também casam com CNPJ/CPF sem pontuação
function casaBusca(campos, busca){
  const termos = normaliza(busca).split(/\s+/).filter(Boolean); if(!termos.length) return true;
  const txt = normaliza(campos.filter(Boolean).join(' ')); const dig = campos.filter(Boolean).join(' ').replace(/\D/g,'');
  return termos.every(t => txt.includes(t) || (/\d/.test(t) && t.replace(/\D/g,'').length>=3 && dig.includes(t.replace(/\D/g,''))));
}
const uid = () => Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const fmtSize = b => b<1024?b+' B':b<1048576?(b/1024).toFixed(0)+' KB':(b/1048576).toFixed(1)+' MB';
const MESES = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
const FORMAS_PGTO = ['Pix','Dinheiro','Cartão de crédito','Cartão de débito','Boleto','Transferência','Cheque'];
// datas ISO (aaaa-mm-dd)
const r2 = v => Math.round(v*100)/100;
const addDias = (s, n) => { const d=new Date(s+'T12:00:00'); d.setDate(d.getDate()+n); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const DIAS_SEM = ['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'];
const diaSem = s => DIAS_SEM[(new Date(s+'T12:00:00').getDay()+6)%7];        // 'Seg'…'Dom'
const inicioSemana = s => addDias(s, -((new Date(s+'T12:00:00').getDay()+6)%7)); // segunda-feira
const mesDe = s => String(s||'').slice(0,7);                                   // '2026-12'
const mesNome = k => k ? MESES[+k.slice(5,7)-1]+'/'+k.slice(0,4) : '';        // 'Dez/2026'
const addMeses = (s, n) => { if(!s) return ''; const [a,m,d]=s.split('-').map(Number); const t=new Date(a, m-1+n, 1); const ult=new Date(t.getFullYear(), t.getMonth()+1, 0).getDate(); return `${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,'0')}-${String(Math.min(d,ult)).padStart(2,'0')}`; };
const diasAte = s => s ? Math.round((new Date(s+'T12:00:00') - new Date(hoje()+'T12:00:00'))/86400000) : NaN;
const somaPor = (lista, chave, valor) => { const m={}; lista.forEach(x=>{ const k=typeof chave==='function'?chave(x):x[chave]; m[k]=(m[k]||0)+valor(x); }); return m; };

/* ================= CAMADA DE DADOS ================= */
const CFG = window.FIREBASE_CONFIG;
const CLOUD = !!(CFG && CFG.apiKey && window.firebase);
// LOGIN = vários usuários com e-mail/senha (Firebase Authentication). Senão: modo de uso pessoal com código de acesso.
const LOGIN = CLOUD && window.USAR_LOGIN === true;
const CODIGO_MODE = CLOUD && !LOGIN;
const CHUNK = 700000; // bytes por parte (Firestore aceita até ~1MB por documento)
const MAX_FILE = 20*1024*1024;

// Coleções de cada módulo. Os nomes das coleções das baterias foram mantidos
// (e o banco local continua "controle-baterias") para não perder nenhum dado já lançado.
const COLS_BAT = ['vendas','precos','config','documentos','clientes'];
const COLS_OBRA = ['obra_etapas','obra_gastos','obra_profissionais'];
const COLS_FIN = ['fin_contas','fin_emprestimos'];
const COLS_PESSOAL = [...COLS_OBRA, ...COLS_FIN, 'pessoal_config', 'pessoal_docs'];
// Anexos: baterias em documentos/arquivos; módulos pessoais separados (só o administrador vê)
const ANEXO_BAT = {docs:'documentos', arqs:'arquivos'};
const ANEXO_PES = {docs:'pessoal_docs', arqs:'pessoal_arquivos'};

const LocalStore = (() => {
  const STORES = [...COLS_BAT, 'arquivos', ...COLS_PESSOAL, 'pessoal_arquivos'];
  let dbp; const subs = {};
  const open = () => dbp || (dbp = new Promise((res,rej)=>{
    const r = indexedDB.open('controle-baterias',3);
    r.onupgradeneeded = () => { const d=r.result; STORES.forEach(s=>{ if(!d.objectStoreNames.contains(s)) d.createObjectStore(s,{keyPath:'id'}); }); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  const run = async (store, mode, fn) => { const d = await open(); return new Promise((res,rej)=>{ const t=d.transaction(store,mode); const req=fn(t.objectStore(store)); t.oncomplete=()=>res(req&&req.result); t.onerror=()=>rej(t.error); }); };
  const all = c => run(c,'readonly',s=>s.getAll());
  const emit = async c => { const list = await all(c); (subs[c]||[]).forEach(cb=>cb(list)); };
  return {
    mode:'local',
    subscribe(c, cb){ (subs[c]=subs[c]||[]).push(cb); all(c).then(cb); return ()=>{ subs[c]=subs[c].filter(x=>x!==cb); }; },
    async put(c, obj){ await run(c,'readwrite',s=>s.put(obj)); emit(c); },
    async putMany(c, list){ await run(c,'readwrite',s=>{ list.forEach(o=>s.put(o)); }); emit(c); },
    async del(c, id){ await run(c,'readwrite',s=>s.delete(id)); emit(c); },
    async saveFile(meta, file, onProg, a=ANEXO_BAT){ await run(a.arqs,'readwrite',s=>s.put({id:meta.id, blob:file})); onProg&&onProg(1); await this.put(a.docs, meta); },
    async getFile(meta, a=ANEXO_BAT){ const r = await run(a.arqs,'readonly',s=>s.get(meta.id)); return r && r.blob; },
    async delFile(meta, a=ANEXO_BAT){ await run(a.arqs,'readwrite',s=>s.delete(meta.id)); await this.del(a.docs, meta.id); },
  };
})();

const CloudStore = (() => {
  if (!CLOUD) return null;
  firebase.initializeApp(CFG);
  const fs = firebase.firestore();
  try { fs.enablePersistence({synchronizeTabs:true}).catch(()=>{}); } catch(e){}
  let ACESSO = localStorage.getItem('cb-acesso') || '';
  const col = c => CODIGO_MODE ? fs.collection('acesso').doc(ACESSO).collection(c) : fs.collection(c);
  const strip = o => { const {id, ...rest} = o; return JSON.parse(JSON.stringify(rest)); };
  const blobToB64 = blob => new Promise((res,rej)=>{ const fr=new FileReader(); fr.onload=()=>res(String(fr.result).split(',')[1]||''); fr.onerror=()=>rej(fr.error); fr.readAsDataURL(blob); });
  const b64ToBytes = b64 => { const bin=atob(b64); const a=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) a[i]=bin.charCodeAt(i); return a; };
  return {
    mode:'cloud', fs,
    setAcesso(c){ ACESSO=c; },
    async testar(c){ ACESSO=c; await col('config').doc('geral').get({source:'server'}); },
    subscribe(c, cb){ return col(c).onSnapshot(s=>cb(s.docs.map(d=>({id:d.id, ...d.data()}))), e=>{ console.error(c,e); cb([]); }); },
    put(c, obj){ return col(c).doc(obj.id).set(strip(obj)); },
    async putMany(c, list){ for (let i=0;i<list.length;i+=400){ const b=fs.batch(); list.slice(i,i+400).forEach(o=>b.set(col(c).doc(o.id), strip(o))); await b.commit(); } },
    del(c, id){ return col(c).doc(id).delete(); },
    async saveFile(meta, file, onProg, a=ANEXO_BAT){
      const n = Math.max(1, Math.ceil(file.size/CHUNK));
      for (let i=0;i<n;i++){
        const data = await blobToB64(file.slice(i*CHUNK,(i+1)*CHUNK));
        await col(a.arqs).doc(meta.id+'_'+i).set({doc:meta.id, i, data});
        onProg && onProg((i+1)/n);
      }
      await this.put(a.docs, {...meta, partes:n});
    },
    async getFile(meta, a=ANEXO_BAT){
      const parts = [];
      for (let i=0;i<(meta.partes||1);i++){ const d = await col(a.arqs).doc(meta.id+'_'+i).get(); if(!d.exists) throw new Error('Parte do arquivo não encontrada'); parts.push(b64ToBytes(d.data().data)); }
      return new Blob(parts, {type: meta.mime||'application/octet-stream'});
    },
    async delFile(meta, a=ANEXO_BAT){ await this.del(a.docs, meta.id); for (let i=0;i<(meta.partes||1);i++) await col(a.arqs).doc(meta.id+'_'+i).delete(); },
  };
})();

const store = CloudStore || LocalStore;

function useCol(name, enabled=true){
  const [data,setData] = useState(null);
  useEffect(()=>{ if(!enabled) return; return store.subscribe(name, setData); },[name,enabled]);
  return data;
}

/* ================= COMPONENTES BÁSICOS ================= */
function Modal({title, onClose, children, wide}){
  useEffect(()=>{ const k=e=>e.key==='Escape'&&onClose(); window.addEventListener('keydown',k); return ()=>window.removeEventListener('keydown',k); },[]);
  return <div className="modal-bg" onMouseDown={e=>e.target===e.currentTarget&&onClose()}>
    <div className="modal" style={wide?{maxWidth:980}:null}>
      <div className="row" style={{marginBottom:12}}><h2 style={{margin:0}}>{title}</h2><div className="sp"/><button className="ib" onClick={onClose}>✕</button></div>
      {children}
    </div>
  </div>;
}
let toastFn = ()=>{};
const toast = msg => toastFn(msg);
function Toaster(){
  const [m,setM] = useState(null); const t = useRef();
  toastFn = msg => { setM(msg); clearTimeout(t.current); t.current=setTimeout(()=>setM(null),3200); };
  return m ? <div className="toast">{m}</div> : null;
}
function Money({value, onChange, ...p}){
  const [txt,setTxt] = useState(value===''||value==null?'':String(value).replace('.',','));
  useEffect(()=>{ const cur = num(txt); if (cur !== num(value)) setTxt(value===''||value==null?'':String(value).replace('.',',')); },[value]);
  return <input className="f" inputMode="decimal" value={txt} onChange={e=>{ setTxt(e.target.value); onChange(num(e.target.value)); }} {...p}/>;
}

/* ================= ARQUIVOS (helpers) ================= */
async function anexarArquivos(files, metaBase, onProg, a=ANEXO_BAT){
  let n=0;
  for (const f of files){
    if (f.size>MAX_FILE){ toast(`${f.name} passa de ${fmtSize(MAX_FILE)} e foi ignorado`); continue; }
    const meta = {id:uid(), nome:f.name, mime:f.type||'application/octet-stream', tamanho:f.size, criadoEm:Date.now(), modelos:[], ...metaBase};
    await store.saveFile(meta, f, onProg, a); n++;
  }
  return n;
}
async function arquivoDe(d, a=ANEXO_BAT){ const b = await store.getFile(d, a); if(!b) throw new Error('Arquivo não encontrado'); return new File([b], d.nome, {type:d.mime}); }
function baixarFile(f){ const a=document.createElement('a'); a.href=URL.createObjectURL(f); a.download=f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),5000); }
async function compartilharArquivos(list, titulo, texto, a=ANEXO_BAT){
  try{
    const files=[]; for (const d of list) files.push(await arquivoDe(d, a));
    if (navigator.canShare && navigator.canShare({files})) { await navigator.share({files, title:titulo, text:texto}); return; }
    files.forEach(baixarFile);
    toast('Arquivos baixados — anexe-os no e-mail que vai abrir');
    setTimeout(()=>{ location.href=`mailto:?subject=${encodeURIComponent(titulo)}&body=${encodeURIComponent(texto+'\n\n(arquivos em anexo)')}`; },800);
  }catch(e){ if(e.name!=='AbortError') toast('Não foi possível compartilhar: '+e.message); }
}
const corTipo = (mime,nome) => { const e=(nome.split('.').pop()||'').toLowerCase(); if(e==='pdf') return ['PDF','#d64545']; if(/png|jpe?g|webp|gif|heic/.test(e)) return ['IMG','#2f6fb3']; if(/xlsx?|csv/.test(e)) return ['XLS','#1f8a4c']; if(/docx?/.test(e)) return ['DOC','#2463eb']; if(/apk|exe|msi|zip|rar|7z|ipa/.test(e)) return [e.toUpperCase().slice(0,4),'#7c3aed']; return [e.slice(0,4).toUpperCase()||'ARQ','#6b7280']; };

/* ================= LOGIN (modo nuvem) ================= */
function Login(){
  const [email,setEmail]=useState(''); const [senha,setSenha]=useState(''); const [nome,setNome]=useState('');
  const [modo,setModo]=useState('entrar'); const [erro,setErro]=useState(''); const [busy,setBusy]=useState(false);
  const traduz = e => ({'auth/invalid-credential':'E-mail ou senha incorretos.','auth/wrong-password':'Senha incorreta.','auth/user-not-found':'Usuário não encontrado.','auth/email-already-in-use':'E-mail já cadastrado.','auth/weak-password':'Senha muito fraca (mínimo 6 caracteres).','auth/invalid-email':'E-mail inválido.','permission-denied':'Já existe um administrador. Peça acesso a ele.'}[e.code] || e.message);
  async function go(e){
    e.preventDefault(); setErro(''); setBusy(true);
    try{
      if (modo==='entrar') await firebase.auth().signInWithEmailAndPassword(email.trim(), senha);
      else if (modo==='reset'){ await firebase.auth().sendPasswordResetEmail(email.trim()); setErro('Enviamos um link de redefinição para o seu e-mail.'); }
      else {
        const cred = await firebase.auth().createUserWithEmailAndPassword(email.trim(), senha);
        const fs = CloudStore.fs; const b = fs.batch();
        b.set(fs.collection('config').doc('bootstrap'), {uid:cred.user.uid, em:Date.now()});
        b.set(fs.collection('usuarios').doc(cred.user.uid), {nome:nome||email, email:email.trim(), papel:'admin', ativo:true, criadoEm:Date.now()});
        try { await b.commit(); } catch(err){ await cred.user.delete().catch(()=>{}); throw err; }
        location.reload();
      }
    }catch(err){ setErro(traduz(err)); }
    setBusy(false);
  }
  return <div className="login"><form className="box" onSubmit={go}>
    <div className="logo" style={{color:'var(--brand)',marginBottom:18}}><div className="ic">W</div>Controle Walter</div>
    {modo==='primeiro' && <div style={{marginBottom:10}}><label className="lb">Seu nome</label><input className="f" value={nome} onChange={e=>setNome(e.target.value)}/></div>}
    <div style={{marginBottom:10}}><label className="lb">E-mail</label><input className="f" type="email" required value={email} onChange={e=>setEmail(e.target.value)} autoComplete="username"/></div>
    {modo!=='reset' && <div style={{marginBottom:14}}><label className="lb">Senha</label><input className="f" type="password" required value={senha} onChange={e=>setSenha(e.target.value)} autoComplete={modo==='entrar'?'current-password':'new-password'}/></div>}
    {erro && <div className="small" style={{color:erro.startsWith('Enviamos')?'var(--ok)':'var(--bad)',marginBottom:10}}>{erro}</div>}
    <button className="btn pri" style={{width:'100%',justifyContent:'center'}} disabled={busy}>{busy?'Aguarde…':modo==='entrar'?'Entrar':modo==='reset'?'Enviar link':'Criar administrador'}</button>
    <div className="row small" style={{marginTop:14,justifyContent:'space-between'}}>
      {modo==='entrar' ? <>
        <a href="#" onClick={e=>{e.preventDefault();setModo('reset');setErro('');}}>Esqueci a senha</a>
        <a href="#" onClick={e=>{e.preventDefault();setModo('primeiro');setErro('');}}>Primeiro acesso (admin)</a>
      </> : <a href="#" onClick={e=>{e.preventDefault();setModo('entrar');setErro('');}}>← Voltar ao login</a>}
    </div>
    {modo==='primeiro' && <p className="small muted" style={{marginTop:12}}>Só funciona uma vez: cria o administrador do sistema. Os demais usuários são cadastrados por ele na aba Usuários.</p>}
  </form></div>;
}

/* ================= USUÁRIOS (modo nuvem) ================= */
function Usuarios({me}){
  const users = useCol('usuarios') || [];
  const [novo,setNovo]=useState(null); const [busy,setBusy]=useState(false);
  async function criar(e){
    e.preventDefault(); setBusy(true);
    try{
      const sec = firebase.apps.find(a=>a.name==='sec') || firebase.initializeApp(CFG,'sec');
      const cred = await sec.auth().createUserWithEmailAndPassword(novo.email.trim(), novo.senha);
      await CloudStore.fs.collection('usuarios').doc(cred.user.uid).set({nome:novo.nome, email:novo.email.trim(), papel:novo.papel, ativo:true, criadoEm:Date.now()});
      await sec.auth().signOut(); setNovo(null); toast('Usuário criado. Envie o e-mail e a senha para ele.');
    }catch(err){ toast('Erro: '+(err.code==='auth/email-already-in-use'?'e-mail já cadastrado':err.message)); }
    setBusy(false);
  }
  const upd = (u,patch) => CloudStore.fs.collection('usuarios').doc(u.id).update(patch);
  return <>
    <div className="row" style={{marginBottom:14}}><div><h1>Usuários</h1><div className="sub" style={{margin:0}}>Quem pode acessar o sistema</div></div><div className="sp"/><button className="btn pri" onClick={()=>setNovo({nome:'',email:'',senha:'',papel:'operador'})}>+ Novo usuário</button></div>
    <div className="card" style={{padding:6}}><table><thead><tr><th>Nome</th><th>E-mail</th><th>Perfil</th><th>Situação</th><th/></tr></thead>
      <tbody>{users.sort((a,b)=>(a.nome||'').localeCompare(b.nome||'')).map(u=><tr key={u.id}>
        <td><b>{u.nome}</b>{u.id===me.uid&&<span className="small muted"> (você)</span>}</td><td>{u.email}</td>
        <td><select className="f" style={{width:'auto'}} value={u.papel} disabled={u.id===me.uid} onChange={e=>upd(u,{papel:e.target.value})}><option value="admin">Administrador</option><option value="operador">Operador</option></select></td>
        <td><span className={'pill '+(u.ativo?'p-ok':'p-gray')}>{u.ativo?'Ativo':'Bloqueado'}</span></td>
        <td style={{whiteSpace:'nowrap'}}>{u.id!==me.uid&&<button className="btn sm" onClick={()=>upd(u,{ativo:!u.ativo})}>{u.ativo?'Bloquear':'Reativar'}</button>} <button className="btn sm" onClick={()=>firebase.auth().sendPasswordResetEmail(u.email).then(()=>toast('Link de nova senha enviado para '+u.email))}>Redefinir senha</button></td>
      </tr>)}</tbody></table></div>
    <div className="card small"><b>Perfis:</b> <b>Administrador</b> vê custos, lucros e margens, altera preços e gerencia usuários. <b>Operador</b> lança vendas (custo preenchido automaticamente pela tabela), vê valores de venda e usa os documentos — sem ver custos/margens. Os módulos <b>Reforma Casa</b> e <b>Planilha financeira</b> são exclusivos do administrador.</div>
    {novo && <Modal title="Novo usuário" onClose={()=>setNovo(null)}><form onSubmit={criar}><div className="fg">
      <div className="c2"><label className="lb">Nome</label><input className="f" required value={novo.nome} onChange={e=>setNovo({...novo,nome:e.target.value})}/></div>
      <div className="c2"><label className="lb">E-mail</label><input className="f" type="email" required value={novo.email} onChange={e=>setNovo({...novo,email:e.target.value})}/></div>
      <div className="c2"><label className="lb">Senha inicial</label><input className="f" required minLength="6" value={novo.senha} onChange={e=>setNovo({...novo,senha:e.target.value})}/></div>
      <div className="c2"><label className="lb">Perfil</label><select className="f" value={novo.papel} onChange={e=>setNovo({...novo,papel:e.target.value})}><option value="operador">Operador</option><option value="admin">Administrador</option></select></div>
    </div><div className="row" style={{marginTop:16,justifyContent:'flex-end'}}><button className="btn pri" disabled={busy}>{busy?'Criando…':'Criar usuário'}</button></div></form></Modal>}
  </>;
}

/* ================= CÓDIGO DE ACESSO (uso pessoal) ================= */
function CodigoAcesso({onOk}){
  const [c,setC]=useState(''); const [erro,setErro]=useState(''); const [busy,setBusy]=useState(false);
  async function go(e){
    e.preventDefault(); setErro(''); setBusy(true);
    try{ await CloudStore.testar(c.trim()); localStorage.setItem('cb-acesso', c.trim()); onOk(); }
    catch(err){ CloudStore.setAcesso(''); setErro(err.code==='permission-denied' ? 'Código incorreto.' : 'Não foi possível conectar: '+err.message); }
    setBusy(false);
  }
  return <div className="login"><form className="box" onSubmit={go}>
    <div className="logo" style={{color:'var(--brand)',marginBottom:18}}><div className="ic">W</div>Controle Walter</div>
    <label className="lb">Código de acesso</label>
    <input className="f" type="password" required autoFocus value={c} onChange={e=>setC(e.target.value)} autoComplete="current-password"/>
    {erro && <div className="small" style={{color:'var(--bad)',marginTop:8}}>{erro}</div>}
    <button className="btn pri" style={{width:'100%',justifyContent:'center',marginTop:14}} disabled={busy}>{busy?'Verificando…':'Entrar'}</button>
    <p className="small muted" style={{marginTop:12}}>O código fica salvo neste aparelho — só é pedido de novo se você clicar em “Sair”.</p>
  </form></div>;
}

/* ================= APP ================= */
function InstallBtn(){
  const [ev,setEv]=useState(null); const [ios]=useState(/iphone|ipad|ipod/i.test(navigator.userAgent) && !window.navigator.standalone);
  useEffect(()=>{ const h=e=>{e.preventDefault();setEv(e);}; window.addEventListener('beforeinstallprompt',h); return ()=>window.removeEventListener('beforeinstallprompt',h); },[]);
  if (window.matchMedia('(display-mode: standalone)').matches) return null;
  if (ev) return <button onClick={async()=>{ ev.prompt(); await ev.userChoice; setEv(null); }}>📲 Instalar app</button>;
  if (ios) return <button onClick={()=>alert('No iPhone: toque em Compartilhar (□↑) e depois em “Adicionar à Tela de Início”.')}>📲 Instalar</button>;
  return null;
}

/* ================= COMPONENTES COMUNS DOS MÓDULOS ================= */
function Kpi({l, v, sub, cor, hl, onClick}){
  const st = {borderLeft: cor?`4px solid ${cor}`:undefined, cursor:onClick?'pointer':undefined};
  return <div className={'kpi'+(hl?' hl':'')} style={st} onClick={onClick}>
    <div className="l">{l}</div><div className="v" style={cor&&!hl?{color:cor}:null}>{v}</div>{sub!=null&&<div className="small" style={{opacity:.75,marginTop:2}}>{sub}</div>}
  </div>;
}
// gráfico de barras simples: itens = [{k, rotulo, v, dica}]
function Barras({itens, fmt=brl0, vazio='Sem dados no período.'}){
  if(!itens.length) return <div className="empty">{vazio}</div>;
  const max = Math.max(1, ...itens.map(i=>i.v));
  return <>
    <div className="bars">{itens.map(i=><div className="b" key={i.k} title={i.dica||''}>
      <div className="bv">{i.v>=1000 ? brl0(i.v/1000).replace(/\s?R\$\s?/,'R$ ')+'k' : fmt(i.v)}</div>
      <div className="bf" style={{height:Math.max(2,(i.v/max)*150)+'px'}}/></div>)}</div>
    <div className="bars-x">{itens.map(i=><div key={i.k}>{i.rotulo}</div>)}</div>
  </>;
}
// botão 📎 com contador
function ClipBtn({n, onClick, title}){
  return <button type="button" className="ib" title={title||(n?`${n} anexo(s)`:'Anexar arquivo')} onClick={e=>{e.stopPropagation();onClick();}} style={{position:'relative',opacity:n?1:.45}}>📎{n>0&&<span style={{position:'absolute',top:-2,right:-3,background:'var(--accent)',color:'#fff',borderRadius:9,fontSize:9,padding:'0 4px',fontWeight:700}}>{n}</span>}</button>;
}
const contaAnexos = (docs, campo) => { const m={}; (docs||[]).forEach(d=>{ if(d[campo]) m[d[campo]]=(m[d[campo]]||0)+1; }); return m; };

/* ================= ANEXOS (genérico: comprovantes, fotos, contratos…) ================= */
function AnexosModal({titulo, subtitulo, docs, filtro, metaBase, a=ANEXO_PES, textoEnvio='', onClose}){
  const lista = (docs||[]).filter(filtro).sort((x,y)=>(x.criadoEm||0)-(y.criadoEm||0));
  const ref = useRef(); const [busy,setBusy]=useState(null); const [prev,setPrev]=useState(null);
  async function enviar(files){
    files=[...files]; if(!files.length) return; setBusy(0);
    try{ const n = await anexarArquivos(files, metaBase, p=>setBusy(p), a); if(n) toast(`${n} arquivo(s) anexado(s) ✔`); }
    catch(e){ toast('Erro ao anexar: '+e.message); }
    setBusy(null);
  }
  async function ver(d){ setBusy(.5); try{ const f=await arquivoDe(d,a); setPrev({d,url:URL.createObjectURL(f)}); }catch(e){ toast(e.message); } setBusy(null); }
  async function excluir(d){ if(confirm(`Excluir o anexo "${d.nome}"?`)){ await store.delFile(d,a); toast('Anexo excluído'); } }
  return <Modal title={titulo} onClose={onClose}>
    {subtitulo && <div className="small muted" style={{marginBottom:12}}>{subtitulo}</div>}
    {lista.length ? <div style={{display:'grid',gap:8,marginBottom:12}}>{lista.map(d=>{ const [lbl,cor]=corTipo(d.mime,d.nome);
      return <div key={d.id} className="row" style={{border:'1px solid var(--line)',borderRadius:10,padding:'8px 10px',gap:10,flexWrap:'nowrap'}}>
        <div style={{background:cor,width:34,height:38,borderRadius:6,display:'grid',placeItems:'center',color:'#fff',fontSize:10,fontWeight:700,flex:'none'}}>{lbl}</div>
        <div style={{minWidth:0,flex:1}}><div style={{fontWeight:600,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{d.nome}</div><div className="small muted">{fmtSize(d.tamanho||0)} · {new Date(d.criadoEm).toLocaleDateString('pt-BR')}</div></div>
        <button className="btn sm" onClick={()=>ver(d)}>👁</button>
        <button className="btn sm" onClick={async()=>baixarFile(await arquivoDe(d,a))}>⬇</button>
        <button className="btn sm pri" onClick={()=>compartilharArquivos([d], titulo, textoEnvio, a)}>📤</button>
        <button className="ib" onClick={()=>excluir(d)}>🗑️</button>
      </div>; })}</div>
    : <div className="empty" style={{padding:16}}>Nenhum arquivo anexado.</div>}
    <div className="drop" onClick={()=>ref.current.click()} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();enviar(e.dataTransfer.files);}}>📎 Clique ou arraste aqui — foto, PDF, nota fiscal, recibo, comprovante…</div>
    <input ref={ref} type="file" multiple hidden onChange={e=>{enviar(e.target.files); e.target.value='';}}/>
    {busy!=null && <div className="prog" style={{marginTop:10}}><i style={{width:(busy*100)+'%'}}/></div>}
    {lista.length>1 && <div className="row" style={{marginTop:12}}><div className="sp"/><button className="btn sm pri" onClick={()=>compartilharArquivos(lista, titulo, textoEnvio, a)}>📤 Enviar todos</button></div>}
    {prev && <Modal title={prev.d.nome} wide onClose={()=>{URL.revokeObjectURL(prev.url);setPrev(null);}}>
      {/^image\//.test(prev.d.mime) ? <img src={prev.url} style={{maxWidth:'100%'}}/> : prev.d.mime==='application/pdf' ? <iframe src={prev.url} style={{width:'100%',height:'70vh',border:0}}/> : <div className="empty">Pré-visualização indisponível. Use ⬇ para baixar.</div>}
    </Modal>}
  </Modal>;
}

/* ================= BACKUP GERAL (todos os módulos) ================= */
const COLS_BACKUP = [...COLS_BAT, ...COLS_PESSOAL].filter(c=>c!=='documentos' && c!=='pessoal_docs');
function exportarBackup(dados){
  const data = {versao:3, sistema:'Controle Walter', geradoEm:new Date().toISOString()};
  COLS_BACKUP.forEach(c=>{ if(Array.isArray(dados[c])) data[c]=dados[c]; });
  const b=new Blob([JSON.stringify(data,null,1)],{type:'application/json'});
  const el=document.createElement('a'); el.href=URL.createObjectURL(b); el.download=`backup-controle-walter-${hoje()}.json`; el.click();
}
async function restaurarBackup(f){
  try{
    const d=JSON.parse(await f.text());
    const cols = COLS_BACKUP.filter(c=>Array.isArray(d[c]) && d[c].length);
    if(!cols.length) throw new Error('arquivo de backup inválido');
    if(!confirm(`Importar o backup?\n\n${cols.map(c=>`• ${c}: ${d[c].length}`).join('\n')}\n\nRegistros com o mesmo ID serão substituídos.`)) return;
    for (const c of cols) await store.putMany(c, c==='config' ? d[c].map(x=>({...x, id:x.id||'geral'})) : d[c]);
    toast('Backup importado ✔');
  }catch(e){ toast('Erro: '+e.message); }
}

// assina várias coleções de uma vez; dados = {colecao: [registros]} (undefined enquanto carrega)
function useColecoes(nomes, ativa){
  const [d,setD] = useState({});
  const lista = nomes.filter(ativa);
  useEffect(()=>{
    const subs = lista.map(n=>store.subscribe(n, rows=>setD(o=>({...o,[n]:rows}))));
    return ()=>subs.forEach(u=>typeof u==='function'&&u());
  },[lista.join('|')]);
  return d;
}
