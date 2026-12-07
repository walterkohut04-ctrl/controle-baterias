/* =====================================================================
   CONTROLE WALTER — aplicativo: acesso, menu de módulos e tela inicial
   ---------------------------------------------------------------------
   Cada módulo fica no seu próprio arquivo (js/baterias.js, js/obra.js,
   js/financas.js) e exporta um objeto MOD_xxx com:
     id, num, nome, icone, cor, desc, privado, colecoes,
     abas({isAdmin}) -> [[id, rótulo, ícone]], abasCelular, Componente, resumo(dados)
   Para criar um módulo novo: novo arquivo + incluir em MODULOS e no index.html.
   ===================================================================== */
const MODULOS = [MOD_BAT, MOD_OBRA, MOD_FIN];
const ABAS_ANTIGAS = ['painel','vendas','nova','clientes','precos','docs','usuarios','config'];
const TODAS_COLECOES = [...new Set(MODULOS.flatMap(m=>m.colecoes))];

function lerRota(){
  const [m,a] = decodeURIComponent(location.hash.slice(1)).split('/');
  if (MODULOS.some(x=>x.id===m)) return {mod:m, aba:a||''};
  if (ABAS_ANTIGAS.includes(m)) return {mod:'bat', aba:m};   // links antigos (#vendas, #painel…)
  return {mod:'inicio', aba:''};
}

function SeletorModulo({modAtual, modulos, irModulo}){
  const [aberto,setAberto]=useState(false); const ref=useRef();
  useEffect(()=>{ const h=e=>{ if(ref.current&&!ref.current.contains(e.target)) setAberto(false); }; document.addEventListener('mousedown',h); return ()=>document.removeEventListener('mousedown',h); },[]);
  const m = modulos.find(x=>x.id===modAtual);
  const ir = id => { setAberto(false); irModulo(id); };
  return <div className="modsel" ref={ref}>
    <button className="modbtn" onClick={()=>setAberto(!aberto)} title="Trocar de módulo">
      <span>{m?m.icone:'🏠'}</span><span className="mn">{m?m.nome:'Início'}</span><span style={{opacity:.7,fontSize:11}}>▼</span></button>
    {aberto && <div className="modmenu">
      <button className={!m?'on':''} onClick={()=>ir('inicio')}><span className="mi">🏠</span><div><b>Início</b><div className="small muted">Resumo de todos os módulos</div></div></button>
      {modulos.map(x=><button key={x.id} className={x.id===modAtual?'on':''} onClick={()=>ir(x.id)}>
        <span className="mi" style={{background:x.cor}}>{x.icone}</span><div><b>{x.num}. {x.nome}</b><div className="small muted">{x.desc}</div></div></button>)}
    </div>}
  </div>;
}

function Inicio({modulos, dados, irModulo, nome, isAdmin}){
  const impRef = useRef();
  const dia = new Date().toLocaleDateString('pt-BR',{weekday:'long', day:'numeric', month:'long'});
  return <>
    <h1>Controle Walter</h1><div className="sub">Olá{nome?`, ${nome}`:''}! Hoje é {dia}. Escolha um módulo:</div>
    <div className="modcards">{modulos.map(m=>{ const r = m.resumo(dados);
      return <div key={m.id} className="modcard" style={{borderTopColor:m.cor}} onClick={()=>irModulo(m.id)}>
        <div className="row" style={{flexWrap:'nowrap'}}><span className="mi" style={{background:m.cor}}>{m.icone}</span>
          <div><div className="small muted">Módulo {m.num}</div><h2 style={{margin:0}}>{m.nome}</h2></div></div>
        <div className="small muted" style={{margin:'8px 0 10px'}}>{m.desc}</div>
        <div className="modres">{r.map((x,i)=><div key={i} onClick={x.aba?e=>{e.stopPropagation();irModulo(m.id,x.aba);}:undefined} style={x.aba?{cursor:'pointer'}:null}>
          <span>{x.l}</span><b style={x.cor?{color:x.cor}:null}>{x.v}</b></div>)}</div>
        <div className="row" style={{marginTop:12}}><div className="sp"/><span className="btn sm dark">Abrir →</span></div>
      </div>; })}</div>
    {isAdmin && <div className="card"><h2>Sistema</h2>
      <p className="small" style={{marginTop:0}}>{CLOUD ? <>☁️ <b>Modo nuvem (Firebase)</b> — {LOGIN?'vários usuários com e-mail e senha.':'uso pessoal protegido por código de acesso; os dados aparecem em qualquer aparelho em que você digitar o código.'}</> : <>💾 <b>Modo local</b> — os dados ficam salvos somente neste navegador/aparelho.</>}</p>
      <div className="row"><button className="btn" onClick={()=>exportarBackup(dados)}>⬇ Backup geral (JSON)</button>
        <button className="btn" onClick={()=>impRef.current.click()}>⬆ Importar backup</button>
        <input ref={impRef} type="file" accept=".json" hidden onChange={e=>{e.target.files[0]&&restaurarBackup(e.target.files[0]); e.target.value='';}}/></div>
      <p className="small muted" style={{marginBottom:0}}>O backup inclui os três módulos (sem os arquivos anexados).</p>
    </div>}
  </>;
}

function App(){
  const [authUser,setAuthUser]=useState(LOGIN?undefined:{uid:CLOUD?'walter':'local'});
  const [acessoOk,setAcessoOk]=useState(!CODIGO_MODE || !!localStorage.getItem('cb-acesso'));
  const [perfil,setPerfil]=useState(LOGIN?undefined:{papel:'admin',nome:CLOUD?'Uso pessoal':'Usuário local',ativo:true});
  useEffect(()=>{ if(!LOGIN) return; return firebase.auth().onAuthStateChanged(async u=>{ setAuthUser(u||null); if(u){ try{ const d=await CloudStore.fs.collection('usuarios').doc(u.uid).get(); setPerfil(d.exists?{...d.data(),uid:u.uid}:null); }catch(e){ setPerfil(null); } } else setPerfil(undefined); }); },[]);
  const liberado = !!(authUser && perfil && perfil.ativo && acessoOk);
  const isAdmin = perfil?.papel==='admin';
  const modulos = MODULOS.filter(m=>!m.privado || isAdmin);
  const colecoes = [...new Set(modulos.flatMap(m=>m.colecoes))];
  const dados = useColecoes(TODAS_COLECOES, c=>liberado && colecoes.includes(c));

  const [rota,setRota]=useState(lerRota); const [navSeq,setNavSeq]=useState(0);
  const ultimaAba = useRef({});
  const [bannerOk,setBannerOk]=useState(()=>!!localStorage.getItem('cb-banner-ok'));
  useEffect(()=>{ const h=()=>{ setRota(lerRota()); window.scrollTo(0,0); }; window.addEventListener('hashchange',h); return ()=>window.removeEventListener('hashchange',h); },[]);
  const ir = (mod, aba) => { const alvo = mod==='inicio' ? 'inicio' : `${mod}/${aba||ultimaAba.current[mod]||'painel'}`; if(location.hash.slice(1)!==alvo) location.hash=alvo; else window.scrollTo(0,0); };

  if (CODIGO_MODE && !acessoOk) return <><CodigoAcesso onOk={()=>setAcessoOk(true)}/><Toaster/></>;
  if (CLOUD && authUser===undefined) return <div className="empty" style={{paddingTop:80}}>Carregando…</div>;
  if (CLOUD && !authUser) return <><Login/><Toaster/></>;
  if (CLOUD && perfil===undefined) return <div className="empty" style={{paddingTop:80}}>Carregando…</div>;
  if (CLOUD && (!perfil || !perfil.ativo)) return <div className="login"><div className="box"><h2>Acesso não liberado</h2><p>Sua conta ({authUser.email}) ainda não foi liberada ou está bloqueada. Peça ao administrador para cadastrá-lo.</p><button className="btn" onClick={()=>firebase.auth().signOut()}>Sair</button></div></div>;
  if (!colecoes.every(c=>dados[c])) return <div className="empty" style={{paddingTop:80}}>Carregando dados…</div>;

  // quem não é administrador só vê o módulo de baterias
  const modId = rota.mod==='inicio' ? (modulos.length>1 ? 'inicio' : modulos[0].id) : (modulos.some(m=>m.id===rota.mod) ? rota.mod : modulos[0].id);
  const mod = modulos.find(m=>m.id===modId) || null;
  const abas = mod ? mod.abas({isAdmin}) : [];
  const aba = mod ? (abas.some(a=>a[0]===rota.aba) ? rota.aba : abas[0][0]) : '';
  if (mod) ultimaAba.current[mod.id] = aba;
  const irAba = a => ir(mod.id, a);
  const clicaAba = a => { setNavSeq(n=>n+1); irAba(a); };
  const semCloudBanner = !CLOUD && !bannerOk;
  const nomeUsuario = LOGIN ? (perfil.nome||'').split(' ')[0] : 'Walter';
  const Comp = mod?.Componente;

  return <>
    <header className="top"><div className="topin">
      <a className="logo" href="#inicio" title="Início"><div className="ic">W</div><span className="lt">Controle Walter</span></a>
      {modulos.length>1 && <SeletorModulo modAtual={mod?.id} modulos={modulos} irModulo={id=>ir(id)}/>}
      <nav className="nav">{abas.map(([k,l,i])=><button key={k} title={l} className={aba===k?'on':''} onClick={()=>clicaAba(k)}><span className="ni">{i}</span><span className="nl">{l}</span></button>)}</nav>
      <div className="who"><InstallBtn/><span className="nm">{perfil.nome}{isAdmin?' · admin':''}</span>{LOGIN&&<button onClick={()=>firebase.auth().signOut()}>Sair</button>}{CODIGO_MODE&&<button title="Remove o código deste aparelho" onClick={()=>{ if(confirm('Sair deste aparelho? Será preciso digitar o código de acesso novamente.')){ localStorage.removeItem('cb-acesso'); location.reload(); } }}>Sair</button>}</div>
    </div></header>
    <main>
      {semCloudBanner && <div className="banner">💾 Modo local: os dados estão salvos só neste aparelho. Para usar em vários aparelhos, configure o Firebase (veja o README).<div className="sp"/><button className="btn sm" onClick={()=>{localStorage.setItem('cb-banner-ok','1'); setBannerOk(true);}}>Entendi</button></div>}
      {!mod && <Inicio modulos={modulos} dados={dados} irModulo={ir} nome={nomeUsuario} isAdmin={isAdmin}/>}
      {mod && <Comp key={mod.id} aba={aba} irAba={irAba} navSeq={navSeq} dados={dados} isAdmin={isAdmin} authUser={authUser} perfil={perfil}/>}
    </main>
    {mod && <nav className="bnav">{abas.filter(([k])=>(mod.abasCelular||abas.map(a=>a[0])).includes(k)).map(([k,l,i])=><button key={k} className={aba===k?'on':''} onClick={()=>clicaAba(k)}><span>{i}</span>{l}</button>)}</nav>}
    <Toaster/>
  </>;
}

ReactDOM.createRoot(document.getElementById('root')).render(<App/>);
if ('serviceWorker' in navigator){ const reg=()=>navigator.serviceWorker.register('sw.js').catch(()=>{}); document.readyState==='complete' ? reg() : window.addEventListener('load',reg); }
