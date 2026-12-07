/* =====================================================================
   MÓDULO 1 — CONTROLE DE BATERIA
   ===================================================================== */
/* ================= DADOS INICIAIS (planilha Baterias_Full.xlsx – aba Jun.) ================= */
const SEED_PRECOS = [
  { id:'ind-digital-can', categoria:'Indicador', modelo:'Digital CAN', valorAntigo:674, valor:680 },
  { id:'car-48v30a', categoria:'Carregador', modelo:'48V30A', valorAntigo:2530, valor:2900 },
  { id:'car-24v30a', categoria:'Carregador', modelo:'24V30A', valorAntigo:1488, valor:1600 },
  { id:'bat-24v105ah', categoria:'Bateria', modelo:'24V105AH', valorAntigo:7118, valor:6900 },
  { id:'bat-24v163ah', categoria:'Bateria', modelo:'24V163AH', valorAntigo:10600, valor:10600 },
  { id:'bat-24v230ah', categoria:'Bateria', modelo:'24V230AH', valorAntigo:10398, valor:11600 },
  { id:'bat-48v230ah', categoria:'Bateria', modelo:'48V230AH', valorAntigo:21402, valor:20800 },
];
// [data, cliente, modelo, indicador, carregador, bateria, venda, condPgto, status]
const SEED_VENDAS_RAW = [
  ['2026-06-11','PTA','24V230AH Star',623.53,1600,11600,17000,'30/60/90','ok'],
  ['2026-06-11','PTA','24V230AH Star',623.53,1600,11600,17000,'30/60/90','ok'],
  ['2026-06-11','PTA','24V230AH Star',623.53,1600,11600,17000,'30/60/90','ok'],
  ['2026-06-16','Lass','24V230AH TE',680,1600,11600,18000,'30/60','ok'],
  ['2026-06-29','Lass','24V230AH TE',680,1600,11600,18000,'30/60','ok'],
  ['2026-07-30','VR','24V230AH Star',680,0,11600,18000,'30/60/90','aberto'],
  ['2026-07-30','VR','24V230AH Star',680,0,11600,18000,'30/60/90','aberto'],
  ['2026-07-30','VR','48V230AH',680,0,20800,32000,'30/60/90','aberto'],
  ['2026-07-30','Tecnopemt','24V163AH',680,0,10070,10750,'30/60/90','aberto'],
  ['2026-08-12','Pacatuba','24V230AH',680,0,11600,18000,'30/60','aberto'],
  ['2026-09-20','Bermac','48V230AH',680,0,20800,30000,'30/60/90','aberto'],
  ['2026-09-28','Lass','24V105AH',680,1600,6900,13000,'30/60/90','aberto'],
  ['2026-09-28','Lass','24V230AH',680,1600,11600,18000,'30/60/90','aberto'],
  ['2026-11-09','J2D','24V230AH',680,0,10050,16000,'A definir','aberto'],
  ['2026-11-09','Lass','24V105AH',680,1600,6400,12000,'30/60/90/120','aberto'],
  ['2026-11-09','Lass','24V105AH',680,1600,6400,12000,'30/60/90/120','aberto'],
  ['2026-11-09','Lass','24V105AH',680,1600,6400,12000,'30/60/90/120','aberto'],
];
const SEED_VENDAS = SEED_VENDAS_RAW.map((r,i)=>({
  id:'v'+String(i+1).padStart(3,'0'), data:r[0], cliente:r[1], modelo:r[2], qtd:1,
  indicador:r[3], indicadorNome:'Digital CAN', carregador:r[4], carregadorNome: r[4]? (r[2].startsWith('48')?'48V30A':'24V30A') : '', bateria:r[5], venda:r[6], condPgto:r[7], status:r[8],
  obs:'Importado da planilha (aba Jun.)', criadoEm:Date.now()+i
}));
const CONFIG_PADRAO = { id:'geral', imposto:0.24, metaMargem:0.20 };
const COND_PGTO = ['À vista','30','30/60','30/60/90','30/60/90/120','A definir'];
const TIPOS_DOC = ['Ficha técnica','Certificado / Laudo','Manual','Garantia','Sistema','Nota fiscal','Foto','Proposta','Outro'];

// chave do modelo: "24V230AH Star" -> "24V230"
const chaveModelo = s => { const m=String(s||'').toUpperCase().replace(/\s/g,'').match(/(\d+)V(\d+)/); return m? m[1]+'V'+m[2] : String(s||'').toUpperCase().trim(); };

function calc(v, imposto){
  const q = Math.max(1, num(v.qtd)||1);
  const custoUn = num(v.indicador)+num(v.carregador)+num(v.bateria);
  const custo = custoUn*q, venda = num(v.venda)*q;
  const lucroBruto = venda-custo;
  const lucroLiq = lucroBruto*(1-imposto);
  const margem = venda ? lucroLiq/venda : NaN;
  return { q, custoUn, custo, venda, lucroBruto, imposto: lucroBruto*imposto, lucroLiq, margem };
}
// Comissão: por padrão é o lucro c/ imposto; se informado, vale o valor efetivamente recebido
function comissao(v, imposto){ const c=calc(v,imposto); const rec = v.status==='ok' && v.valorRecebido!=null && v.valorRecebido!=='' ? num(v.valorRecebido) : c.lucroLiq; return {prevista:c.lucroLiq, recebida: v.status==='ok'?rec:0, aReceber: v.status==='ok'?0:c.lucroLiq}; }
function margemClasse(m, meta){ if(!isFinite(m)) return ''; if(m<=0) return 'm-bad'; if(m<meta*0.75) return 'm-warn'; return 'm-ok'; }
// preço para atingir margem líquida m: V = C / (1 - m/(1-t))
function precoSugerido(custoUn, meta, imposto){ const d = 1 - meta/(1-imposto); return d>0 ? custoUn/d : NaN; }

/* ================= PAINEL ================= */
function Painel({vendas, cfg, isAdmin, irPara}){
  const anos = useMemo(()=>[...new Set(vendas.map(v=>(v.data||'').slice(0,4)).filter(Boolean))].sort().reverse(),[vendas]);
  const [ano,setAno]=useState('todos'); const [mes,setMes]=useState('todos'); const [cli,setCli]=useState('todos');
  const clientes = useMemo(()=>[...new Set(vendas.map(v=>v.cliente))].sort(),[vendas]);
  const fil = vendas.filter(v=>(ano==='todos'||v.data?.startsWith(ano)) && (mes==='todos'||v.data?.slice(5,7)===mes) && (cli==='todos'||v.cliente===cli));
  const t = fil.reduce((a,v)=>{ const c=calc(v,cfg.imposto); a.custo+=c.custo; a.venda+=c.venda; a.lb+=c.lucroBruto; a.ll+=c.lucroLiq; a.q+=c.q; return a; },{custo:0,venda:0,lb:0,ll:0,q:0});
  const margem = t.venda? t.ll/t.venda : NaN;

  const porMes = useMemo(()=>{ const m={}; fil.forEach(v=>{ const k=(v.data||'').slice(0,7); const c=calc(v,cfg.imposto); m[k]=m[k]||{k,venda:0,ll:0,q:0}; m[k].venda+=c.venda; m[k].ll+=c.lucroLiq; m[k].q+=c.q; }); return Object.values(m).sort((a,b)=>a.k.localeCompare(b.k)).slice(-12); },[fil,cfg]);
  const maxMes = Math.max(1,...porMes.map(m=>m.venda));
  const agrupa = key => { const m={}; fil.forEach(v=>{ const k= key==='modelo'? chaveModelo(v.modelo)+'AH' : v[key]; const c=calc(v,cfg.imposto); m[k]=m[k]||{k,q:0,venda:0,custo:0,ll:0}; m[k].q+=c.q; m[k].venda+=c.venda; m[k].custo+=c.custo; m[k].ll+=c.lucroLiq; }); return Object.values(m).sort((a,b)=>b.venda-a.venda); };
  const porCli = agrupa('cliente'), porMod = agrupa('modelo');
  const maxCli = Math.max(1,...porCli.map(x=>x.venda));
  const abertos = fil.filter(v=>v.status!=='ok');
  const com = fil.reduce((a,v)=>{ const k=comissao(v,cfg.imposto); a.rec+=k.recebida; a.arec+=k.aReceber; return a; },{rec:0,arec:0});
  const aDefinir = fil.filter(v=>/definir/i.test(v.condPgto||''));
  const baixas = fil.filter(v=>calc(v,cfg.imposto).margem < cfg.metaMargem*0.75);

  return <>
    <div className="row" style={{marginBottom:14}}>
      <div><h1>Painel</h1><div className="sub" style={{margin:0}}>Custos, vendas e margem de lucro — imposto sobre lucro de {pct(cfg.imposto)}</div></div>
      <div className="sp"/>
      <select className="f" style={{width:'auto'}} value={ano} onChange={e=>setAno(e.target.value)}><option value="todos">Todos os anos</option>{anos.map(a=><option key={a}>{a}</option>)}</select>
      <select className="f" style={{width:'auto'}} value={mes} onChange={e=>setMes(e.target.value)}><option value="todos">Todos os meses</option>{MESES.map((m,i)=><option key={m} value={String(i+1).padStart(2,'0')}>{m}</option>)}</select>
      <select className="f" style={{width:'auto'}} value={cli} onChange={e=>setCli(e.target.value)}><option value="todos">Todos os clientes</option>{clientes.map(c=><option key={c}>{c}</option>)}</select>
    </div>
    {isAdmin ? <div className="grid kpis" style={{marginBottom:16}}>
      <div className="kpi"><div className="l">Total custo</div><div className="v">{brl(t.custo)}</div></div>
      <div className="kpi"><div className="l">Total venda</div><div className="v">{brl(t.venda)}</div></div>
      <div className="kpi"><div className="l">Lucro bruto</div><div className="v">{brl(t.lb)}</div></div>
      <div className="kpi"><div className="l">Lucro líquido</div><div className="v">{brl(t.ll)}</div></div>
      <div className="kpi hl"><div className="l">Margem de lucro</div><div className="v">{pct(margem)}</div></div>
    </div> : null}
    {isAdmin ? <div className="grid" style={{gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',marginBottom:16}}>
      <a href="#" onClick={e=>{e.preventDefault();irPara('vendas','aberto');}} className="kpi" style={{textDecoration:'none',color:'inherit',borderLeft:'4px solid var(--warn)'}}><div className="l">⏳ Comissão a receber ({abertos.length})</div><div className="v" style={{color:'var(--warn)'}}>{brl(com.arec)}</div></a>
      <a href="#" onClick={e=>{e.preventDefault();irPara('vendas','ok');}} className="kpi" style={{textDecoration:'none',color:'inherit',borderLeft:'4px solid var(--ok)'}}><div className="l">✅ Comissão recebida ({fil.length-abertos.length})</div><div className="v" style={{color:'var(--ok)'}}>{brl(com.rec)}</div></a>
    </div> : <div className="grid kpis" style={{marginBottom:16,gridTemplateColumns:'repeat(2,1fr)'}}>
      <div className="kpi"><div className="l">Baterias vendidas</div><div className="v">{t.q}</div></div>
      <div className="kpi hl"><div className="l">Total vendido</div><div className="v">{brl(t.venda)}</div></div>
    </div>}

    <div className="two">
      <div className="card">
        <div className="row"><h2 style={{margin:0}}>Vendas por mês</h2><div className="sp"/><span className="small muted">{t.q} bateria(s) no filtro</span></div>
        {porMes.length ? <>
          <div className="bars">{porMes.map(m=>
            <div className="b" key={m.k} title={`${MESES[+m.k.slice(5,7)-1]}/${m.k.slice(0,4)}\nVenda: ${brl(m.venda)}\nQtd: ${m.q}${isAdmin?`\nLucro líquido: ${brl(m.ll)}`:''}`}>
              <div className="bv">{brl0(m.venda/1000).replace(/\s?R\$\s?/,'R$ ')}k</div>
              <div className="bf" style={{height:Math.max(2,(m.venda/maxMes)*150)+'px'}}/>
            </div>)}</div>
          <div className="bars-x">{porMes.map(m=><div key={m.k}>{MESES[+m.k.slice(5,7)-1]}/{m.k.slice(2,4)}</div>)}</div>
        </> : <div className="empty">Sem vendas no período.</div>}
      </div>
      <div className="card">
        <h2>Atenção</h2>
        <div style={{display:'grid',gap:8}}>
          <a href="#" onClick={e=>{e.preventDefault();irPara('vendas','aberto');}} className="row" style={{textDecoration:'none',color:'inherit'}}><span className="pill p-warn">{abertos.length}</span> comissões a receber</a>
          <div className="row"><span className="pill p-gray">{aDefinir.length}</span> com condição de pagamento “A definir”</div>
          {isAdmin && <div className="row"><span className={'pill '+(baixas.length?'p-bad':'p-ok')}>{baixas.length}</span> abaixo de {pct(cfg.metaMargem*0.75)} de margem</div>}
          {isAdmin && baixas.slice(0,5).map(v=>{ const c=calc(v,cfg.imposto); return <div key={v.id} className="small muted">• {dataBR(v.data)} · {v.cliente} · {v.modelo} — <span className={margemClasse(c.margem,cfg.metaMargem)}>{pct(c.margem)}</span></div>; })}
        </div>
      </div>
    </div>

    <div className="two">
      <div className="card">
        <h2>Por cliente</h2>
        <div className="scroll"><table><thead><tr><th>Cliente</th><th className="n">Qtd</th><th>Venda</th><th className="n">Valor</th>{isAdmin&&<th className="n">Lucro líq.</th>}{isAdmin&&<th className="n">Margem</th>}</tr></thead>
        <tbody>{porCli.map(x=><tr key={x.k}><td><b>{x.k}</b></td><td className="n">{x.q}</td><td style={{width:'30%'}}><div className="hbar"><i style={{width:(x.venda/maxCli*100)+'%'}}/></div></td><td className="n">{brl(x.venda)}</td>{isAdmin&&<td className="n">{brl(x.ll)}</td>}{isAdmin&&<td className={'n '+margemClasse(x.ll/x.venda,cfg.metaMargem)}>{pct(x.ll/x.venda)}</td>}</tr>)}</tbody></table></div>
      </div>
      <div className="card">
        <h2>Por modelo</h2>
        <table><thead><tr><th>Modelo</th><th className="n">Qtd</th><th className="n">Valor</th>{isAdmin&&<th className="n">Margem</th>}</tr></thead>
        <tbody>{porMod.map(x=><tr key={x.k}><td><b>{x.k}</b></td><td className="n">{x.q}</td><td className="n">{brl(x.venda)}</td>{isAdmin&&<td className={'n '+margemClasse(x.ll/x.venda,cfg.metaMargem)}>{pct(x.ll/x.venda)}</td>}</tr>)}</tbody></table>
      </div>
    </div>
  </>;
}

/* ================= SELETOR DE CLIENTE (busca "contém") ================= */
function ClientePicker({value, cadastro, extras, onChange, onPick, onCadastrar, autoFocus}){
  const [aberto,setAberto]=useState(false); const [ix,setIx]=useState(0); const boxRef=useRef();
  useEffect(()=>{ const h=e=>{ if(boxRef.current&&!boxRef.current.contains(e.target)) setAberto(false); }; document.addEventListener('mousedown',h); return ()=>document.removeEventListener('mousedown',h); },[]);
  const nomesCad = new Set(cadastro.map(c=>normaliza(c.nome)));
  const itens = useMemo(()=>{
    const base = [...cadastro.map(c=>({c, nome:c.nome, sub:[c.razao&&c.razao!==c.nome?c.razao:'', c.doc, [c.cidade,c.uf].filter(Boolean).join('/')].filter(Boolean).join(' · ')})),
      ...extras.filter(n=>!nomesCad.has(normaliza(n))).map(n=>({c:null, nome:n, sub:'usado em vendas · não cadastrado'}))];
    const f = base.filter(i=>casaBusca([i.nome, i.c?.razao, i.c?.doc, i.c?.contato], value));
    const vq = normaliza(value);
    f.sort((a,b)=>{ const pa=normaliza(a.nome).startsWith(vq)?0:1, pb=normaliza(b.nome).startsWith(vq)?0:1; return pa-pb || a.nome.localeCompare(b.nome); });
    return f.slice(0,40);
  },[value,cadastro,extras]);
  useEffect(()=>setIx(0),[value]);
  const realce = t => { const termos=normaliza(value).split(/\s+/).filter(Boolean); if(!termos.length) return t; const n=normaliza(t); const marks=new Array(t.length).fill(false);
    termos.forEach(term=>{ let p=n.indexOf(term); while(p>=0){ for(let i=p;i<p+term.length;i++) marks[i]=true; p=n.indexOf(term,p+1);} });
    const out=[]; let i=0; while(i<t.length){ const m=marks[i]; let j=i; while(j<t.length&&marks[j]===m) j++; out.push(m?<mark key={i} style={{background:'#ffe2bf',padding:0}}>{t.slice(i,j)}</mark>:t.slice(i,j)); i=j; } return out; };
  function escolher(i){ onPick(i); setAberto(false); }
  function tecla(e){
    if(!aberto && (e.key==='ArrowDown')) { setAberto(true); return; }
    if(!aberto) return;
    if(e.key==='ArrowDown'){ e.preventDefault(); setIx(x=>Math.min(x+1,itens.length-1)); }
    else if(e.key==='ArrowUp'){ e.preventDefault(); setIx(x=>Math.max(x-1,0)); }
    else if(e.key==='Enter' && itens[ix]){ e.preventDefault(); escolher(itens[ix]); }
    else if(e.key==='Escape'){ setAberto(false); }
  }
  return <div ref={boxRef} style={{position:'relative'}}>
    <input className="f" value={value} autoFocus={autoFocus} autoComplete="off" placeholder="🔍 Digite parte do nome, razão social ou CNPJ…"
      onFocus={()=>setAberto(true)} onKeyDown={tecla} onChange={e=>{onChange(e.target.value); setAberto(true);}}/>
    {aberto && value.trim().length>0 && <div style={{position:'absolute',left:0,right:0,top:'100%',marginTop:4,background:'#fff',border:'1px solid var(--line)',borderRadius:10,boxShadow:'0 10px 30px rgba(0,0,0,.15)',zIndex:40,maxHeight:320,overflow:'auto'}}>
      <div className="small muted" style={{padding:'6px 10px',borderBottom:'1px solid var(--line)'}}>{itens.length?`${itens.length}${itens.length===40?'+':''} cliente(s) encontrado(s)`:'Nenhum cliente encontrado'}</div>
      {itens.map((i,k)=><div key={(i.c?.id||'x')+i.nome} onMouseDown={e=>{e.preventDefault();escolher(i);}} onMouseEnter={()=>setIx(k)}
        style={{padding:'7px 10px',cursor:'pointer',background:k===ix?'var(--accent2)':'#fff',borderBottom:'1px solid #f3f4f7'}}>
        <div style={{fontWeight:600}}>{realce(i.nome)}</div>{i.sub&&<div className="small muted">{realce(i.sub)}</div>}</div>)}
      {onCadastrar && !nomesCad.has(normaliza(value)) && <div onMouseDown={e=>{e.preventDefault();onCadastrar();setAberto(false);}} style={{padding:'8px 10px',cursor:'pointer',color:'var(--blue)',fontWeight:600}}>＋ Cadastrar “{value.trim()}” como novo cliente</div>}
    </div>}
  </div>;
}

/* ================= FORMULÁRIO DE VENDA (entrada rápida) ================= */
function VendaForm({inicial, precos, vendas, clientes:cadastro=[], cfg, isAdmin, onSalvar, onCancel, clienteInicial}){
  const bats = precos.filter(p=>p.categoria==='Bateria').sort((a,b)=>a.modelo.localeCompare(b.modelo));
  const cars = precos.filter(p=>p.categoria==='Carregador');
  const inds = precos.filter(p=>p.categoria==='Indicador');
  const precoDe = (lista, nome) => { const k=chaveModelo(nome); const p = lista.find(x=>x.modelo===nome) || lista.find(x=>chaveModelo(x.modelo)===k); return p? p.valor : 0; };
  const novo = () => ({ data:hoje(), nf:'', cliente:clienteInicial?.nome||'', clienteId:clienteInicial?.id||null, modelo:bats[0]?.modelo||'', qtd:1,
    indicadorNome: inds[0]?.modelo||'', indicador: inds[0]?.valor||0,
    carregadorNome:'', carregador:0, bateria: bats[0]?.valor||0, venda:'', condPgto:'30/60/90', status:'aberto', obs:'' });
  const [v,setV] = useState(()=> inicial ? {...inicial} : novo());
  const set = (k,val) => setV(o=>({...o,[k]:val}));
  const clientes = useMemo(()=>[...new Set(vendas.map(x=>x.cliente).filter(Boolean))],[vendas]);
  const cliSel = cadastro.find(c=>c.id===v.clienteId) || (v.cliente.trim() ? cadastro.find(c=>normaliza(c.nome)===normaliza(v.cliente)) : null);
  const [nfFiles,setNfFiles] = useState([]); const nfRef = useRef();
  function escolheCliente(nome){ const c = cadastro.find(x=>normaliza(x.nome)===normaliza(nome)) || cadastro.find(x=>x.razao&&normaliza(x.razao)===normaliza(nome)) || cadastro.find(x=>x.doc&&x.doc.replace(/\D/g,'')===nome.replace(/\D/g,'')&&nome.replace(/\D/g,'').length>=11); setV(o=>({...o, cliente: c? c.nome : nome, clienteId: c? c.id : null})); }
  async function cadastrarRapido(){ if(!v.cliente.trim()) return; const n={id:uid(), nome:v.cliente.trim(), atualizadoEm:Date.now()}; await store.put('clientes', n); setV(o=>({...o, clienteId:n.id})); toast('Cliente cadastrado — complete os dados na aba Clientes'); }
  const c = calc(v, cfg.imposto);
  const sug = precoSugerido(c.custoUn, cfg.metaMargem, cfg.imposto);
  const ultima = useMemo(()=>{ const k=chaveModelo(v.modelo); return vendas.filter(x=>chaveModelo(x.modelo)===k && x.id!==v.id).sort((a,b)=>(b.data||'').localeCompare(a.data||''))[0]; },[v.modelo,vendas]);

  function escolheModelo(m){ setV(o=>({...o, modelo:m, bateria: precoDe(bats,m) || o.bateria })); }
  function escolheCar(m){ setV(o=>({...o, carregadorNome:m, carregador: m? precoDe(cars,m) : 0 })); }
  function escolheInd(m){ setV(o=>({...o, indicadorNome:m, indicador: m? precoDe(inds,m) : 0 })); }
  function salvar(e, continuar){
    e && e.preventDefault();
    if(!v.cliente.trim()) return toast('Informe o cliente');
    if(!v.modelo.trim()) return toast('Informe o modelo da bateria');
    if(!num(v.venda)) return toast('Informe o valor de venda');
    onSalvar({...v, nf:String(v.nf||'').trim(), clienteId: cliSel?.id || null, valorRecebido: v.status==='ok' && v.valorRecebido!=='' && v.valorRecebido!=null ? num(v.valorRecebido) : null, dataRecebimento: v.status==='ok' ? (v.dataRecebimento||hoje()) : null, cliente:v.cliente.trim(), qtd:Math.max(1,num(v.qtd)||1), indicador:num(v.indicador), carregador:num(v.carregador), bateria:num(v.bateria), venda:num(v.venda)}, continuar, nfFiles);
    setNfFiles([]);
    if (continuar) setV(o=>({...novo(), data:o.data, cliente:o.cliente, clienteId:o.clienteId, condPgto:o.condPgto}));
  }
  const modelosLista = [...new Set([...bats.map(b=>b.modelo), ...(v.modelo&&!bats.some(b=>b.modelo===v.modelo)?[v.modelo]:[])])];

  return <form onSubmit={salvar}>
    <div className={isAdmin?'two':''}>
      <div>
        <div className="fg">
          <div><label className="lb">Data do pedido</label><input className="f" type="date" value={v.data} onChange={e=>set('data',e.target.value)}/></div>
          <div className="c3"><label className="lb">Cliente</label><ClientePicker value={v.cliente} cadastro={cadastro} extras={clientes} autoFocus={!inicial&&!clienteInicial}
              onChange={t=>setV(o=>({...o, cliente:t, clienteId:null}))} onPick={i=>setV(o=>({...o, cliente:i.nome, clienteId:i.c?.id||null}))} onCadastrar={cadastrarRapido}/>
            {cliSel ? <div className="small" style={{marginTop:4,color:'var(--ok)'}}>✔ {[cliSel.razao&&cliSel.razao!==cliSel.nome?cliSel.razao:'', cliSel.doc, [cliSel.cidade,cliSel.uf].filter(Boolean).join('/')].filter(Boolean).join(' · ')||'Cliente cadastrado'}</div>
             : v.cliente.trim() ? <div className="small muted" style={{marginTop:4}}>Escolha um cliente da lista ou cadastre um novo</div> : null}</div>
          <div className="c2"><label className="lb">Modelo da bateria</label>
            <input className="f" list="dl-mod" value={v.modelo} onChange={e=>escolheModelo(e.target.value)} placeholder="Ex.: 24V230AH"/>
            <datalist id="dl-mod">{modelosLista.map(m=><option key={m} value={m}/>)}</datalist>
            <div className="chips" style={{marginTop:6}}>{bats.map(b=><button type="button" key={b.id} className={'chip'+(chaveModelo(v.modelo)===chaveModelo(b.modelo)?' on':'')} onClick={()=>escolheModelo(b.modelo)}>{b.modelo}</button>)}</div>
          </div>
          <div><label className="lb">Quantidade</label><input className="f" type="number" min="1" value={v.qtd} onChange={e=>set('qtd',e.target.value)}/></div>
          <div><label className="lb">Nº da NF</label><input className="f" value={v.nf||''} onChange={e=>set('nf',e.target.value)} placeholder="Ex.: 1234" inputMode="numeric"/>
            <div className="small" style={{marginTop:5}}><a href="#" onClick={e=>{e.preventDefault();nfRef.current.click();}}>📎 {nfFiles.length?`${nfFiles.length} arquivo(s)`:'Anexar NF'}</a>{nfFiles.length>0&&<a href="#" className="muted" style={{marginLeft:6}} onClick={e=>{e.preventDefault();setNfFiles([]);}}>✕</a>}</div>
            <input ref={nfRef} type="file" multiple hidden onChange={e=>{setNfFiles([...e.target.files]); e.target.value='';}}/></div>
          <div className="c2"><label className="lb">Valor de venda (unitário)</label><Money value={v.venda} onChange={x=>set('venda',x)} placeholder="0,00" style={{fontSize:18,fontWeight:700}}/>
            {isAdmin && isFinite(sug) && <div className="small" style={{marginTop:5}}>Sugerido p/ margem {pct(cfg.metaMargem)}: <a href="#" onClick={e=>{e.preventDefault();set('venda',Math.ceil(sug/50)*50);}}><b>{brl(Math.ceil(sug/50)*50)}</b></a></div>}
            {isAdmin && num(v.venda)>0 && <div className="mobonly small" style={{marginTop:4}}>Lucro líq. <b>{brl(c.lucroLiq)}</b> · Margem <b className={margemClasse(c.margem,cfg.metaMargem)}>{pct(c.margem)}</b></div>}
            {ultima && <div className="small muted">Última venda deste modelo: {brl(ultima.venda)} ({ultima.cliente}, {dataBR(ultima.data)})</div>}
          </div>
          <div className="c2"><label className="lb">Carregador</label>
            <select className="f" value={v.carregadorNome||''} onChange={e=>escolheCar(e.target.value)}><option value="">Sem carregador</option>{cars.map(x=><option key={x.id} value={x.modelo}>{x.modelo}{isAdmin?` — ${brl(x.valor)}`:''}</option>)}</select></div>
          <div className="c2"><label className="lb">Indicador</label>
            <select className="f" value={v.indicadorNome==null?(inds[0]?.modelo||''):v.indicadorNome} onChange={e=>escolheInd(e.target.value)}><option value="">Sem indicador</option>{inds.map(x=><option key={x.id} value={x.modelo}>{x.modelo}{isAdmin?` — ${brl(x.valor)}`:''}</option>)}</select></div>
          {isAdmin && <>
            <div><label className="lb">Custo bateria</label><Money value={v.bateria} onChange={x=>set('bateria',x)}/></div>
            <div><label className="lb">Custo carregador</label><Money value={v.carregador} onChange={x=>set('carregador',x)}/></div>
            <div><label className="lb">Custo indicador</label><Money value={v.indicador} onChange={x=>set('indicador',x)}/></div>
            <div/>
          </>}
          <div className="c2"><label className="lb">Condição de pagamento</label>
            <input className="f" list="dl-pg" value={v.condPgto} onChange={e=>set('condPgto',e.target.value)}/><datalist id="dl-pg">{COND_PGTO.map(x=><option key={x} value={x}/>)}</datalist>
            <div className="chips" style={{marginTop:6}}>{COND_PGTO.map(x=><button type="button" key={x} className={'chip'+(v.condPgto===x?' on':'')} onClick={()=>set('condPgto',x)}>{x}</button>)}</div></div>
          <div className="c2"><label className="lb">Comissão</label>
            <div className="chips"><button type="button" className={'chip'+(v.status!=='ok'?' on':'')} onClick={()=>set('status','aberto')}>⏳ A receber</button><button type="button" className={'chip'+(v.status==='ok'?' on':'')} onClick={()=>setV(o=>({...o,status:'ok',dataRecebimento:o.dataRecebimento||hoje()}))}>✅ Recebido</button></div></div>
          {v.status==='ok' && <>
            <div><label className="lb">Recebido em</label><input className="f" type="date" value={v.dataRecebimento||''} onChange={e=>set('dataRecebimento',e.target.value)}/></div>
            {isAdmin && <div><label className="lb">Valor recebido</label><Money value={v.valorRecebido==null?'':v.valorRecebido} onChange={x=>set('valorRecebido',x)} placeholder={String(Math.round(c.lucroLiq*100)/100).replace('.',',')}/><div className="small muted">vazio = {brl(c.lucroLiq)}</div></div>}
          </>}
          <div className="c4"><label className="lb">Observações</label><textarea className="f" rows="2" value={v.obs||''} onChange={e=>set('obs',e.target.value)}/></div>
        </div>
      </div>
      {isAdmin && <div className="calc">
        <div className="small" style={{opacity:.7,marginBottom:6}}>CÁLCULO {c.q>1?`(× ${c.q} unidades)`:''}</div>
        <div className="ln"><span>Custo Tecnopemt</span><b>{brl(c.custo)}</b></div>
        <div className="ln"><span>Valor da venda</span><b>{brl(c.venda)}</b></div>
        <div className="ln"><span>Lucro s/ imposto</span><b>{brl(c.lucroBruto)}</b></div>
        <div className="ln"><span>Imposto ({pct(cfg.imposto)})</span><b>{brl(-c.imposto)}</b></div>
        <div className="ln"><span>Lucro c/ imposto</span><b>{brl(c.lucroLiq)}</b></div>
        <div style={{marginTop:12}}><div className="small" style={{opacity:.7}}>Margem de lucro</div>
          <div className="big" style={{color: !isFinite(c.margem)?'#fff': c.margem<=0?'#ff8a80': c.margem<cfg.metaMargem*0.75?'#ffd180':'#9be7b4'}}>{pct(c.margem)}</div>
          <div className="small" style={{opacity:.7}}>meta {pct(cfg.metaMargem)}</div></div>
      </div>}
    </div>
    <div className="row" style={{marginTop:16,justifyContent:'flex-end'}}>
      {onCancel && <button type="button" className="btn" onClick={onCancel}>Cancelar</button>}
      {!inicial && <button type="button" className="btn" onClick={e=>salvar(e,true)}>Salvar e lançar outra</button>}
      <button className="btn pri">{inicial?'Salvar alterações':'Salvar venda'}</button>
    </div>
  </form>;
}


/* ================= NF DA VENDA (anexos) ================= */
function NFModal({venda, docs, isAdmin, onClose, onDocsModelo}){
  const lista = docs.filter(d=>d.vendaId===venda.id).sort((a,b)=>(a.criadoEm||0)-(b.criadoEm||0));
  const ref = useRef(); const [busy,setBusy]=useState(null); const [prev,setPrev]=useState(null);
  async function enviar(files){
    files=[...files]; if(!files.length) return; setBusy(0);
    try{ const n = await anexarArquivos(files, {tipo:'Nota fiscal', vendaId:venda.id, modelos:[venda.modelo], nf:venda.nf||'', cliente:venda.cliente}, p=>setBusy(p)); if(n) toast('NF anexada ✔'); }
    catch(e){ toast('Erro ao anexar: '+e.message); }
    setBusy(null);
  }
  async function ver(d){ setBusy(.5); try{ const f=await arquivoDe(d); setPrev({d,url:URL.createObjectURL(f)}); }catch(e){ toast(e.message); } setBusy(null); }
  async function excluir(d){ if(confirm(`Excluir o anexo "${d.nome}"?`)){ await store.delFile(d); toast('Anexo excluído'); } }
  const texto = `Segue a NF${venda.nf?' nº '+venda.nf:''} referente à bateria ${venda.modelo}${venda.qtd>1?` (${venda.qtd} un.)`:''}.`;
  return <Modal title={`📎 NF da venda — ${venda.cliente}`} onClose={onClose}>
    <div className="small muted" style={{marginBottom:12}}>{dataBR(venda.data)} · {venda.modelo}{venda.qtd>1?` × ${venda.qtd}`:''} · NF nº <b style={{color:'var(--ink)'}}>{venda.nf||'— (não informado)'}</b></div>
    {lista.length ? <div style={{display:'grid',gap:8,marginBottom:12}}>{lista.map(d=>{ const [lbl,cor]=corTipo(d.mime,d.nome);
      return <div key={d.id} className="row" style={{border:'1px solid var(--line)',borderRadius:10,padding:'8px 10px',gap:10,flexWrap:'nowrap'}}>
        <div className="fi" style={{background:cor,width:34,height:38,borderRadius:6,display:'grid',placeItems:'center',color:'#fff',fontSize:10,fontWeight:700,flex:'none'}}>{lbl}</div>
        <div style={{minWidth:0,flex:1}}><div style={{fontWeight:600,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{d.nome}</div><div className="small muted">{fmtSize(d.tamanho||0)} · {new Date(d.criadoEm).toLocaleDateString('pt-BR')}</div></div>
        <button className="btn sm" onClick={()=>ver(d)}>👁</button>
        <button className="btn sm" onClick={async()=>baixarFile(await arquivoDe(d))}>⬇</button>
        <button className="btn sm pri" onClick={()=>compartilharArquivos([d], `NF ${venda.nf||''} – ${venda.cliente}`, texto)}>📤</button>
        {isAdmin && <button className="ib" onClick={()=>excluir(d)}>🗑️</button>}
      </div>; })}</div>
    : <div className="empty" style={{padding:16}}>Nenhuma NF anexada a esta venda.</div>}
    <div className="drop" onClick={()=>ref.current.click()} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();enviar(e.dataTransfer.files);}}>📎 Clique ou arraste aqui o PDF/XML/foto da NF</div>
    <input ref={ref} type="file" multiple hidden onChange={e=>{enviar(e.target.files); e.target.value='';}}/>
    {busy!=null && <div className="prog" style={{marginTop:10}}><i style={{width:(busy*100)+'%'}}/></div>}
    <div className="row" style={{marginTop:14}}>
      <a href="#" className="small" onClick={e=>{e.preventDefault();onDocsModelo(venda.modelo);}}>📄 Ficha técnica / documentos da bateria {venda.modelo} →</a><div className="sp"/>
      {lista.length>1 && <button className="btn sm pri" onClick={()=>compartilharArquivos(lista, `NF ${venda.nf||''} – ${venda.cliente}`, texto)}>📤 Enviar todos</button>}
    </div>
    {prev && <Modal title={prev.d.nome} wide onClose={()=>{URL.revokeObjectURL(prev.url);setPrev(null);}}>
      {/^image\//.test(prev.d.mime) ? <img src={prev.url} style={{maxWidth:'100%'}}/> : prev.d.mime==='application/pdf' ? <iframe src={prev.url} style={{width:'100%',height:'70vh',border:0}}/> : <div className="empty">Pré-visualização indisponível. Use ⬇ para baixar.</div>}
    </Modal>}
  </Modal>;
}

/* ================= LISTA DE VENDAS ================= */
function Vendas({vendas, precos, clientes, docs, cfg, isAdmin, user, filtroInicial, onDocs}){
  const [q,setQ]=useState(''); const [st,setSt]=useState(filtroInicial||'todos'); const [edit,setEdit]=useState(null); const [nfDe,setNfDe]=useState(null);
  const [ord,setOrd]=useState({k:'data',d:-1});
  useEffect(()=>{ if(filtroInicial) setSt(filtroInicial); },[filtroInicial]);
  const nAnexos = useMemo(()=>{ const m={}; docs.forEach(d=>{ if(d.vendaId) m[d.vendaId]=(m[d.vendaId]||0)+1; }); return m; },[docs]);
  const qn = normaliza(q);
  const lista = vendas.filter(v=>(st==='todos'||(st==='ok'?v.status==='ok':v.status!=='ok')) &&
    casaBusca([v.cliente,v.modelo,v.condPgto,v.obs,v.nf,dataBR(v.data)],q))
    .map(v=>({v,c:calc(v,cfg.imposto)}))
    .sort((a,b)=>{ const g=x=>({data:x.v.data||'',cliente:x.v.cliente||'',modelo:x.v.modelo||'',nf:x.v.nf||'',venda:x.c.venda,custo:x.c.custo,ll:x.c.lucroLiq,margem:x.c.margem}[ord.k]); const A=g(a),B=g(b); return (A>B?1:A<B?-1:(a.v.criadoEm||0)-(b.v.criadoEm||0))*ord.d; });
  const tot = lista.reduce((a,{c})=>({custo:a.custo+c.custo,venda:a.venda+c.venda,lb:a.lb+c.lucroBruto,ll:a.ll+c.lucroLiq,q:a.q+c.q}),{custo:0,venda:0,lb:0,ll:0,q:0});
  const podeEditar = v => isAdmin || v.criadoPor===user?.uid;
  const Th = ({k,children,n}) => <th className={n?'n':''} style={{cursor:'pointer'}} onClick={()=>setOrd(o=>({k,d:o.k===k?-o.d:-1}))}>{children}{ord.k===k?(ord.d>0?' ▲':' ▼'):''}</th>;
  async function toggle(v){ if(!podeEditar(v)) return; const rec=v.status!=='ok'; await store.put('vendas',{...v,status:rec?'ok':'aberto',dataRecebimento:rec?hoje():null,valorRecebido:rec?(v.valorRecebido??null):null}); toast(rec?'Comissão marcada como recebida ✅ — venda finalizada':'Voltou para a receber ⏳'); }
  async function excluir(v){ if(confirm(`Excluir a venda de ${v.cliente} (${v.modelo}, ${dataBR(v.data)})?`)){ await store.del('vendas',v.id); toast('Venda excluída'); } }
  async function duplicar(v){ const n={...v,id:uid(),data:hoje(),status:'aberto',dataRecebimento:null,valorRecebido:null,nf:'',criadoEm:Date.now(),criadoPor:user?.uid||null,obs:''}; await store.put('vendas',n); toast('Venda duplicada com a data de hoje'); }
  function exportar(){
    const rows = lista.map(({v,c})=>({ 'Data Pedido':dataBR(v.data), 'Nº NF':v.nf||'', 'Cliente':v.cliente, 'Modelo bateria':v.modelo, 'Qtd':c.q,
      ...(isAdmin?{'Indicador':num(v.indicador),'Carregador':num(v.carregador),'Bateria':num(v.bateria),'Custo Tecnopemt':c.custo}:{}),
      'Valor da Venda':c.venda, ...(isAdmin?{'Lucro S/ imposto':c.lucroBruto,[`Lucro C/ Imposto de ${Math.round(cfg.imposto*100)}%`]:c.lucroLiq,'Margem de Lucro':isFinite(c.margem)?c.margem:''}:{}),
      'Cond. Pgto':v.condPgto, 'Comissão':v.status==='ok'?'Recebida':'A receber', 'Recebido em':dataBR(v.dataRecebimento), ...(isAdmin?{'Valor comissão':comissao(v,cfg.imposto)[v.status==='ok'?'recebida':'aReceber']}:{}), 'Obs':v.obs||'' }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Vendas');
    if (isAdmin) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(precos.map(p=>({Categoria:p.categoria,Modelo:p.modelo,'Valor Antigo':p.valorAntigo,'Valor Atual':p.valor}))), 'Preços');
    XLSX.writeFile(wb, `vendas-baterias-${hoje()}.xlsx`);
  }
  const Pill = ({v}) => <button className={'pill '+(v.status==='ok'?'p-ok':'p-warn')} style={{border:0,cursor:podeEditar(v)?'pointer':'default'}} onClick={e=>{e.stopPropagation();toggle(v);}} title={v.status==='ok'?`Comissão recebida em ${dataBR(v.dataRecebimento)||'—'} — clique para voltar a "a receber"`:'Clique quando receber a comissão'}>{v.status==='ok'?'✅ Recebido':'⏳ A receber'}</button>;
  const Clip = ({v}) => <button className="ib" title={nAnexos[v.id]?`${nAnexos[v.id]} anexo(s) de NF`:'Anexar NF'} onClick={e=>{e.stopPropagation();setNfDe(v);}} style={{position:'relative',opacity:nAnexos[v.id]?1:.45}}>📎{nAnexos[v.id]>0&&<span style={{position:'absolute',top:-2,right:-3,background:'var(--accent)',color:'#fff',borderRadius:9,fontSize:9,padding:'0 4px',fontWeight:700}}>{nAnexos[v.id]}</span>}</button>;
  return <>
    <div className="row" style={{marginBottom:14}}>
      <div><h1>Vendas</h1><div className="sub" style={{margin:0}}>{lista.length} lançamento(s) · {tot.q} bateria(s){isAdmin&&<> · a receber <b style={{color:'var(--warn)'}}>{brl(lista.reduce((a,{v})=>a+comissao(v,cfg.imposto).aReceber,0))}</b></>}</div></div><div className="sp"/>
      <input className="f" style={{maxWidth:260}} placeholder="🔍 Cliente, modelo ou nº da NF…" value={q} onChange={e=>setQ(e.target.value)}/>
      <div className="chips">{[['todos','Todas'],['aberto','⏳ A receber'],['ok','✅ Recebidas']].map(([k,l])=><button key={k} className={'chip'+(st===k?' on':'')} onClick={()=>setSt(k)}>{l}</button>)}</div>
      <button className="btn" onClick={exportar}>⬇ Excel</button>
    </div>
    <div className="card desk" style={{padding:6}}><table className="tv">
      <thead><tr><th>Comissão</th><Th k="data">Data</Th><Th k="cliente">Cliente</Th><Th k="nf">NF</Th><Th k="modelo">Modelo</Th><th className="n">Qtd</th>
        {isAdmin&&<Th k="custo" n>Custo</Th>}<Th k="venda" n>Venda</Th>{isAdmin&&<><Th k="ll" n>Lucro c/ imp.</Th><Th k="margem" n>Margem</Th></>}<th>Pgto</th><th></th></tr></thead>
      <tbody>{lista.map(({v,c})=><tr key={v.id}>
        <td><Pill v={v}/>{v.status==='ok'&&v.dataRecebimento&&<div className="small muted" style={{marginTop:2}}>{dataBR(v.dataRecebimento)}</div>}</td>
        <td>{dataBR(v.data)}</td>
        <td title={v.obs||''}><b>{v.cliente}</b></td>
        <td>{v.nf||<span className="muted">—</span>}</td>
        <td>{v.modelo}</td><td className="n">{c.q}</td>
        {isAdmin&&<td className="n" title={`Indicador ${brl(v.indicador)}\nCarregador ${brl(v.carregador)}\nBateria ${brl(v.bateria)}`}>{brl(c.custo)}</td>}
        <td className="n"><b>{brl(c.venda)}</b></td>
        {isAdmin&&<><td className="n" title={`Lucro s/ imposto ${brl(c.lucroBruto)}`}>{brl(c.lucroLiq)}</td><td className={'n '+margemClasse(c.margem,cfg.metaMargem)}>{pct(c.margem)}</td></>}
        <td>{v.condPgto}</td>
        <td style={{whiteSpace:'nowrap'}}>
          <Clip v={v}/>
          {podeEditar(v)&&<button className="ib" title="Editar" onClick={()=>setEdit(v)}>✏️</button>}
          <button className="ib" title="Duplicar" onClick={()=>duplicar(v)}>⧉</button>
          {podeEditar(v)&&<button className="ib" title="Excluir" onClick={()=>excluir(v)}>🗑️</button>}
        </td></tr>)}</tbody>
      <tfoot><tr style={{fontWeight:700}}><td/><td colSpan="4">Total</td><td className="n">{tot.q}</td>{isAdmin&&<td className="n">{brl(tot.custo)}</td>}<td className="n">{brl(tot.venda)}</td>{isAdmin&&<><td className="n">{brl(tot.ll)}</td><td className="n">{pct(tot.venda?tot.ll/tot.venda:NaN)}</td></>}<td colSpan="2"/></tr></tfoot>
    </table>{!lista.length&&<div className="empty">Nenhuma venda encontrada.</div>}</div>
    <div className="mcards">{lista.map(({v,c})=><div className="mc" key={v.id} onClick={()=>podeEditar(v)&&setEdit(v)}>
      <div className="r1"><span>{v.cliente}</span><span>{brl(c.venda)}</span></div>
      <div className="r2"><span>{dataBR(v.data)} · {v.modelo}{c.q>1?` ×${c.q}`:''}{v.nf?` · NF ${v.nf}`:''}</span>{isAdmin&&<span className={margemClasse(c.margem,cfg.metaMargem)}>{pct(c.margem)}</span>}</div>
      <div className="r2"><span>{v.condPgto}</span><span><Pill v={v}/> <Clip v={v}/></span></div>
    </div>)}{!lista.length&&<div className="empty">Nenhuma venda encontrada.</div>}</div>
    {edit && <Modal title="Editar venda" onClose={()=>setEdit(null)} wide>
      <VendaForm inicial={edit} precos={precos} vendas={vendas} clientes={clientes} cfg={cfg} isAdmin={isAdmin} onCancel={()=>setEdit(null)}
        onSalvar={async (n,_c,files)=>{ await store.put('vendas',n); if(files?.length) await anexarArquivos(files,{tipo:'Nota fiscal',vendaId:n.id,modelos:[n.modelo],nf:n.nf||'',cliente:n.cliente}); setEdit(null); toast('Venda atualizada'); }}/>
    </Modal>}
    {nfDe && <NFModal venda={nfDe} docs={docs} isAdmin={isAdmin} onClose={()=>setNfDe(null)} onDocsModelo={m=>{setNfDe(null);onDocs(m);}}/>}
  </>;
}

/* ================= CLIENTES ================= */
const CAMPOS_CLI = [['nome','Nome / apelido'],['razao','Razão social'],['doc','CNPJ / CPF'],['ie','Inscrição estadual'],['contato','Contato'],['telefone','Telefone'],['email','E-mail'],['endereco','Endereço'],['bairro','Bairro'],['cidade','Cidade'],['uf','UF'],['cep','CEP'],['obs','Observações']];
function mapearColuna(h){
  const k = normaliza(h);
  if (/fantasia|apelido/.test(k)) return 'nome';
  if (/razao|nome do cliente|cliente\/fornecedor/.test(k)) return 'razao';
  if (/cnpj|cpf|documento/.test(k)) return 'doc';
  if (/^ie$|inscri|insc\.? ?est/.test(k)) return 'ie';
  if (/contato|responsavel|comprador/.test(k)) return 'contato';
  if (/e-?mail/.test(k)) return 'email';
  if (/fone|celular|whats/.test(k)) return 'telefone';
  if (/^numero$|^n[oº°]$|^num$/.test(k)) return 'numero';
  if (/complemento/.test(k)) return 'complemento';
  if (/endere|logradouro|^rua/.test(k)) return 'endereco';
  if (/bairro/.test(k)) return 'bairro';
  if (/cidade|municipio/.test(k)) return 'cidade';
  if (/^uf$|estado/.test(k)) return 'uf';
  if (/cep/.test(k)) return 'cep';
  if (/obs/.test(k)) return 'obs';
  if (/nome|cliente/.test(k)) return 'nome';
  return null;
}
function lerClientesPlanilha(rows){
  return rows.map(r=>{ const c={}; Object.entries(r).forEach(([h,val])=>{ const k=mapearColuna(h); const s=String(val??'').trim(); if(k&&s&&!c[k]) c[k]=s; });
    if (c.numero) c.endereco = [c.endereco, c.numero].filter(Boolean).join(', '); if (c.complemento) c.endereco = [c.endereco, c.complemento].filter(Boolean).join(' – ');
    delete c.numero; delete c.complemento; if(!c.nome && c.razao) c.nome=c.razao; return c; }).filter(c=>c.nome && /[a-zà-ú]/i.test(c.nome) && !/^total d/i.test(normaliza(c.nome)));
}
function ClienteForm({c, onSalvar, onExcluir}){
  const [v,setV]=useState(c);
  return <form onSubmit={e=>{e.preventDefault(); if(!String(v.nome||'').trim()) return toast('Informe o nome'); onSalvar({...v,nome:v.nome.trim()});}}>
    <div className="fg">{CAMPOS_CLI.map(([k,l])=><div key={k} className={['nome','razao','endereco','email','obs'].includes(k)?'c2':''}><label className="lb">{l}</label>
      {k==='obs'?<textarea className="f" rows="2" value={v[k]||''} onChange={e=>setV({...v,[k]:e.target.value})}/>:<input className="f" value={v[k]||''} onChange={e=>setV({...v,[k]:e.target.value})} autoFocus={k==='nome'}/>}</div>)}</div>
    <div className="row" style={{marginTop:16}}>{onExcluir&&<button type="button" className="btn danger" onClick={onExcluir}>Excluir cliente</button>}<div className="sp"/><button className="btn pri">Salvar</button></div>
  </form>;
}
function Clientes({clientes, vendas, cfg, isAdmin, onNovaVenda}){
  const [q,setQ]=useState(''); const [edit,setEdit]=useState(null); const [imp,setImp]=useState(null); const ref=useRef();
  const resumo = useMemo(()=>{ const m={}; vendas.forEach(v=>{ const key = v.clienteId || ('n:'+normaliza(v.cliente)); const c=calc(v,cfg.imposto); m[key]=m[key]||{q:0,venda:0,ult:''}; m[key].q+=c.q; m[key].venda+=c.venda; if((v.data||'')>m[key].ult) m[key].ult=v.data; }); return m; },[vendas,cfg]);
  const resDe = c => { const a=resumo[c.id], b=resumo['n:'+normaliza(c.nome)]; if(!a&&!b) return null; return {q:(a?.q||0)+(b?.q||0), venda:(a?.venda||0)+(b?.venda||0), ult:[a?.ult||'',b?.ult||''].sort().pop()}; };
  const qn=normaliza(q);
  const lista = clientes.filter(c=>casaBusca([c.nome,c.razao,c.doc,c.cidade,c.contato,c.telefone,c.email],q)).sort((a,b)=>a.nome.localeCompare(b.nome));
  async function salvar(c){ await store.put('clientes',{...c,id:c.id||uid(),atualizadoEm:Date.now()}); setEdit(null); toast('Cliente salvo'); }
  async function excluir(c){ if(confirm(`Excluir o cliente ${c.nome}? As vendas dele não são apagadas.`)){ await store.del('clientes',c.id); setEdit(null); } }
  async function lerArquivo(f){
    try{ const wb = /\.html?$/i.test(f.name) ? XLSX.read(await f.text(), {type:'string'}) : XLSX.read(await f.arrayBuffer(), {type:'array'}); const ws = wb.Sheets[wb.SheetNames[0]];
      let rows = XLSX.utils.sheet_to_json(ws,{defval:''});
      // se o cabeçalho não está na 1ª linha, procura a linha com "nome"/"razão"/"cnpj"
      if (!rows.length || Object.keys(rows[0]).filter(mapearColuna).length<2) { const aoa = XLSX.utils.sheet_to_json(ws,{header:1,defval:''}); const hi = aoa.findIndex(r=>r.filter(c=>mapearColuna(String(c))).length>=2); if(hi>=0){ const hd=aoa[hi].map(String); rows = aoa.slice(hi+1).map(r=>Object.fromEntries(hd.map((h,i)=>[h,r[i]]))); } }
      const lidos = lerClientesPlanilha(rows);
      const chave = c => c.doc ? 'd:'+String(c.doc).replace(/\D/g,'') : 'n:'+normaliza(c.nome);
      const exist = new Map(clientes.map(c=>[chave(c),c]));
      const novos=[], atualiza=[], vistos=new Set();
      lidos.forEach(c=>{ const k=chave(c); if(vistos.has(k)) return; vistos.add(k); const e=exist.get(k); if(e&&e.id) atualiza.push({...e,...c}); else { novos.push({...c,id:uid()}); exist.set(k,c); } });
      const usadosEmVenda = new Set(vendas.map(v=>v.clienteId).filter(Boolean));
      const fora = clientes.filter(c=>!vistos.has(chave(c)));
      setImp({arquivo:f.name, novos, atualiza, remover: fora.filter(c=>!usadosEmVenda.has(c.id)), manter: fora.filter(c=>usadosEmVenda.has(c.id)), modo: clientes.length?'substituir':'somar'});
    }catch(e){ toast('Não consegui ler o arquivo: '+e.message); }
  }
  async function confirmarImport(){
    setImp(o=>({...o,busy:true}));
    await store.putMany('clientes',[...imp.novos,...imp.atualiza].map(c=>({...c,atualizadoEm:Date.now()})));
    let rem=0; if(imp.modo==='substituir'){ for(const c of imp.remover){ await store.del('clientes',c.id); rem++; } }
    toast(`${imp.novos.length} novo(s), ${imp.atualiza.length} atualizado(s)${rem?`, ${rem} removido(s)`:''}`); setImp(null); }
  return <>
    <div className="row" style={{marginBottom:14}}><div><h1>Clientes</h1><div className="sub" style={{margin:0}}>{clientes.length} cadastrado(s) — aparecem para seleção ao lançar uma venda</div></div><div className="sp"/>
      <input className="f" style={{maxWidth:240}} placeholder="🔍 Qualquer parte do nome, CNPJ, cidade…" value={q} onChange={e=>setQ(e.target.value)}/>
      <button className="btn" onClick={()=>ref.current.click()}>⬆ Importar planilha</button><input ref={ref} type="file" accept=".xlsx,.xls,.csv,.html,.htm" hidden onChange={e=>{e.target.files[0]&&lerArquivo(e.target.files[0]); e.target.value='';}}/>
      <button className="btn pri" onClick={()=>setEdit({nome:''})}>+ Novo cliente</button></div>
    {lista.length ? <div className="card desk" style={{padding:6}}><table className="tc"><thead><tr><th>Cliente</th><th>CNPJ / CPF</th><th>Telefone / e-mail</th><th>Cidade</th><th className="n">Baterias</th><th className="n">Comprado</th><th>Última</th><th/></tr></thead>
      <tbody>{lista.map(c=>{ const r=resDe(c); return <tr key={c.id}>
        <td><b>{c.nome}</b>{c.razao&&c.razao!==c.nome&&<div className="small muted">{c.razao}</div>}</td><td style={{whiteSpace:'nowrap'}}>{c.doc||'—'}</td><td className="small">{c.contato&&<div>{c.contato}</div>}{c.telefone&&<div>{c.telefone}</div>}{c.email&&<div className="muted" style={{wordBreak:'break-all'}}>{c.email}</div>}{!c.telefone&&!c.email&&!c.contato&&'—'}</td><td>{[c.cidade,c.uf].filter(Boolean).join('/')||'—'}</td>
        <td className="n">{r?.q||0}</td><td className="n" style={{whiteSpace:'nowrap'}}>{r?brl(r.venda):'—'}</td><td style={{whiteSpace:'nowrap'}}>{r?.ult?dataBR(r.ult):'—'}</td>
        <td style={{whiteSpace:'nowrap'}}><button className="ib" title="Nova venda para este cliente" onClick={()=>onNovaVenda(c)}>➕</button><button className="ib" title="Editar" onClick={()=>setEdit(c)}>✏️</button></td></tr>; })}</tbody></table></div>
    : <div className="card empty">{clientes.length?'Nenhum cliente encontrado.':'Nenhum cliente cadastrado. Use “Importar planilha” para trazer sua lista de clientes ou “+ Novo cliente”.'}</div>}
    <div className="mcards">{lista.map(c=>{ const r=resDe(c); return <div className="mc" key={c.id} onClick={()=>setEdit(c)}>
      <div className="r1"><span>{c.nome}</span><span>{r?brl(r.venda):''}</span></div>
      <div className="r2"><span>{c.doc||''} {[c.cidade,c.uf].filter(Boolean).join('/')}</span><span>{c.telefone||''}</span></div></div>; })}</div>
    {edit && <Modal title={edit.id?'Editar cliente':'Novo cliente'} onClose={()=>setEdit(null)} wide><ClienteForm c={edit} onSalvar={salvar} onExcluir={edit.id?()=>excluir(edit):null}/></Modal>}
    {imp && <Modal title={`Importar clientes — ${imp.arquivo}`} onClose={()=>setImp(null)} wide>
      <p><b>{imp.novos.length}</b> cliente(s) novo(s) · <b>{imp.atualiza.length}</b> já cadastrado(s) serão atualizados (sem duplicar).</p>
      {(imp.remover.length+imp.manter.length)>0 && <div className="card" style={{background:'#fafbfd',boxShadow:'none',border:'1px solid var(--line)'}}>
        <div className="small" style={{marginBottom:8}}><b>{imp.remover.length+imp.manter.length}</b> cliente(s) cadastrado(s) <b>não estão</b> neste arquivo. O que fazer com eles?</div>
        <label className="row small" style={{gap:6,marginBottom:6,cursor:'pointer'}}><input type="radio" checked={imp.modo==='substituir'} onChange={()=>setImp({...imp,modo:'substituir'})}/> <b>Substituir a lista</b> — remover os {imp.remover.length} que não estão no arquivo{imp.manter.length>0&&<span className="muted"> ({imp.manter.length} com vendas lançadas serão mantidos)</span>}</label>
        <label className="row small" style={{gap:6,cursor:'pointer'}}><input type="radio" checked={imp.modo==='somar'} onChange={()=>setImp({...imp,modo:'somar'})}/> <b>Manter todos</b> — só adicionar os novos e atualizar os existentes</label>
      </div>}
      <div style={{maxHeight:'50vh',overflow:'auto'}}><table><thead><tr><th>Nome</th><th>CNPJ/CPF</th><th>Cidade</th><th>Telefone</th><th></th></tr></thead>
        <tbody>{[...imp.novos.map(c=>[c,'novo']),...imp.atualiza.map(c=>[c,'atualiza'])].slice(0,500).map(([c,t],i)=><tr key={i}><td>{c.nome}</td><td>{c.doc||''}</td><td>{[c.cidade,c.uf].filter(Boolean).join('/')}</td><td>{c.telefone||''}</td><td><span className={'pill '+(t==='novo'?'p-ok':'p-gray')}>{t}</span></td></tr>)}</tbody></table></div>
      <div className="row" style={{marginTop:14,justifyContent:'flex-end'}}><button className="btn" onClick={()=>setImp(null)}>Cancelar</button><button className="btn pri" disabled={imp.busy||(!imp.novos.length&&!imp.atualiza.length&&!(imp.modo==='substituir'&&imp.remover.length))} onClick={confirmarImport}>{imp.busy?'Importando…':imp.modo==='substituir'&&imp.remover.length?'Importar e substituir':'Importar'}</button></div>
    </Modal>}
  </>;
}

/* ================= TABELA DE PREÇOS ================= */
function Precos({precos, vendas, cfg, isAdmin}){
  const [edit,setEdit]=useState(null);
  const cats = ['Bateria','Carregador','Indicador'];
  const outras = [...new Set(precos.map(p=>p.categoria))].filter(c=>!cats.includes(c));
  const ultimaVenda = m => { const k=chaveModelo(m); return vendas.filter(v=>chaveModelo(v.modelo)===k).sort((a,b)=>(b.data||'').localeCompare(a.data||''))[0]; };
  async function salvar(p){
    const ant = precos.find(x=>x.id===p.id);
    let n = {...p, valor:num(p.valor), valorAntigo: p.valorAntigo===''||p.valorAntigo==null ? null : num(p.valorAntigo)};
    if (ant && num(ant.valor)!==n.valor){ n.valorAntigo = num(ant.valor); n.historico=[...(ant.historico||[]),{valor:num(ant.valor),ate:hoje()}].slice(-20); }
    n.atualizadoEm = hoje();
    await store.put('precos', n); setEdit(null); toast('Preço salvo');
  }
  async function excluir(p){ if(confirm(`Excluir ${p.categoria} ${p.modelo} da tabela?`)) { await store.del('precos',p.id); setEdit(null); } }
  return <>
    <div className="row" style={{marginBottom:14}}><div><h1>Tabela de preços</h1><div className="sub" style={{margin:0}}>Custo atual dos itens (Tecnopemt). Usado automaticamente ao lançar vendas.</div></div><div className="sp"/>
      {isAdmin&&<button className="btn pri" onClick={()=>setEdit({id:'',categoria:'Bateria',modelo:'',valorAntigo:'',valor:''})}>+ Novo item</button>}</div>
    {[...cats,...outras].map(cat=>{ const itens = precos.filter(p=>p.categoria===cat).sort((a,b)=>a.modelo.localeCompare(b.modelo)); if(!itens.length) return null;
      return <div className="card" key={cat} style={{padding:6}}>
        <h2 style={{padding:'8px 8px 0'}}>{cat==='Bateria'?'🔋':cat==='Carregador'?'🔌':cat==='Indicador'?'📟':'📦'} {cat}</h2>
        <div className="scroll"><table><thead><tr><th>Modelo</th><th className="n">Preço atual</th><th className="n">Preço antigo</th><th className="n">Variação</th><th>Aplicação</th>
          {cat==='Bateria'&&<th className="n">Venda sugerida*</th>}{cat==='Bateria'&&<th>Última venda</th>}<th>Atualizado</th><th/></tr></thead>
        <tbody>{itens.map(p=>{ const varr = num(p.valorAntigo)? (p.valor-num(p.valorAntigo))/num(p.valorAntigo) : 0; const uv = cat==='Bateria'&&ultimaVenda(p.modelo);
          const ind = precos.find(x=>x.categoria==='Indicador'); const sug = precoSugerido(num(p.valor)+num(ind?.valor), cfg.metaMargem, cfg.imposto);
          return <tr key={p.id}><td style={{whiteSpace:'nowrap'}}><b>{p.modelo}</b></td><td className="n"><b>{brl(p.valor)}</b></td><td className="n muted">{p.valorAntigo!=null&&p.valorAntigo!==''?brl(p.valorAntigo):'—'}</td>
          <td className="n"><span className={'pill '+(varr>0?'p-bad':varr<0?'p-ok':'p-gray')}>{varr>0?'▲':varr<0?'▼':''} {pct(Math.abs(varr))}</span></td>
          <td className="small" style={{minWidth:140,maxWidth:280,color:'var(--ink2)'}}>{p.aplicacao||<span className="muted">—</span>}</td>
          {cat==='Bateria'&&<td className="n">{brl(Math.ceil(sug/50)*50)}</td>}
          {cat==='Bateria'&&<td className="small">{uv?<>{brl(uv.venda)} <span className="muted">· {uv.cliente} · {dataBR(uv.data)}</span></>:'—'}</td>}
          <td className="small muted">{p.atualizadoEm?dataBR(p.atualizadoEm):'planilha'}</td>
          <td>{isAdmin&&<button className="ib" onClick={()=>setEdit(p)}>✏️</button>}</td></tr>; })}</tbody></table></div>
      </div>; })}
    <p className="small muted">* Venda sugerida = (bateria + indicador) para atingir a meta de margem líquida de {pct(cfg.metaMargem)} com imposto de {pct(cfg.imposto)} sobre o lucro. Sem carregador.</p>
    {edit && <Modal title={edit.id?'Atualizar preço':'Novo item'} onClose={()=>setEdit(null)}>
      <PrecoForm p={edit} categorias={precos.map(x=>x.categoria)} onSalvar={p=>salvar({...p,id:p.id||(p.categoria.slice(0,3).toLowerCase()+'-'+p.modelo.toLowerCase().replace(/[^a-z0-9]+/g,''))})} onExcluir={edit.id?()=>excluir(edit):null}/>
    </Modal>}
  </>;
}
function PrecoForm({p,onSalvar,onExcluir,categorias=[]}){
  const [v,setV]=useState(p); const [outra,setOutra]=useState(false);
  const cats = [...new Set(['Bateria','Carregador','Indicador',...categorias])];
  return <form onSubmit={e=>{e.preventDefault(); if(!String(v.categoria||'').trim()) return toast('Informe a categoria'); if(!v.modelo.trim()||!num(v.valor)) return toast('Preencha modelo e valor'); onSalvar({...v,categoria:v.categoria.trim(),modelo:v.modelo.trim()});}}>
    <div className="fg">
      <div className="c2"><label className="lb">Categoria</label>
        {p.id ? <input className="f" value={v.categoria} disabled/> : <>
          <select className="f" value={outra?'__outra':v.categoria} onChange={e=>{ if(e.target.value==='__outra'){ setOutra(true); setV({...v,categoria:''}); } else { setOutra(false); setV({...v,categoria:e.target.value}); } }}>
            {cats.map(c=><option key={c} value={c}>{c}</option>)}
            <option value="__outra">+ Outra categoria…</option>
          </select>
          {outra && <input className="f" style={{marginTop:6}} autoFocus value={v.categoria} onChange={e=>setV({...v,categoria:e.target.value})} placeholder="Nome da nova categoria (ex.: Cabo, Conector)"/>}
        </>}</div>
      <div className="c2"><label className="lb">Modelo</label><input className="f" value={v.modelo} onChange={e=>setV({...v,modelo:e.target.value})} disabled={!!p.id} placeholder="Ex.: 24V230AH"/></div>
      <div className="c2"><label className="lb">{p.id?'Novo preço atual (custo)':'Preço atual'}</label><Money value={v.valor} onChange={x=>setV({...v,valor:x})} autoFocus={!!p.id} placeholder="0,00"/></div>
      {!p.id&&<div className="c2"><label className="lb">Preço antigo</label><Money value={v.valorAntigo??''} onChange={x=>setV({...v,valorAntigo:x})} placeholder="0,00"/></div>}
      {p.id&&<div className="c2"><label className="lb">Preço atual hoje</label><div style={{padding:'9px 0'}}>{brl(p.valor)} <span className="small muted">→ se mudar, passa a ser o “preço antigo”</span></div></div>}
      <div className="c4"><label className="lb">Aplicação</label><textarea className="f" rows="2" value={v.aplicacao||''} onChange={e=>setV({...v,aplicacao:e.target.value})} placeholder="Ex.: Genie GS-1932 / GS-2632, JLG 1930ES, Skyjack SJIII 3219…"/></div>
    </div>
    {p.historico?.length>0&&<div className="small muted" style={{marginTop:10}}>Histórico: {p.historico.slice().reverse().map(h=>`${brl(h.valor)} (até ${dataBR(h.ate)})`).join(' · ')}</div>}
    <div className="row" style={{marginTop:16}}>{onExcluir&&<button type="button" className="btn danger" onClick={onExcluir}>Excluir item</button>}<div className="sp"/><button className="btn pri">Salvar</button></div>
  </form>;
}

/* ================= DOCUMENTOS ================= */

function Documentos({docs:todosDocs, precos, isAdmin, modeloInicial}){
  const docs = useMemo(()=>todosDocs.filter(d=>!d.vendaId),[todosDocs]);
  const modelos = useMemo(()=>[...new Set([...precos.filter(p=>p.categoria==='Bateria').map(p=>p.modelo), ...precos.filter(p=>p.categoria!=='Bateria').map(p=>p.modelo), ...docs.flatMap(d=>d.modelos||[])])],[precos,docs]);
  const [filtro,setFiltro]=useState(modeloInicial||'todos'); const [tipo,setTipo]=useState('todos'); const [q,setQ]=useState('');
  const [sel,setSel]=useState([]); const [up,setUp]=useState(null); const [busy,setBusy]=useState(null); const [drag,setDrag]=useState(false);
  const [preview,setPreview]=useState(null);
  const fileRef = useRef();
  useEffect(()=>{ if(modeloInicial){ setFiltro(modeloInicial); } },[modeloInicial]);
  const fkey = filtro==='todos'?null:chaveModelo(filtro);
  const lista = docs.filter(d=>(!fkey || d.geral || (d.modelos||[]).some(m=>chaveModelo(m)===fkey)) && (tipo==='todos'||d.tipo===tipo) && (!q||[d.nome,d.descricao,d.tipo,...(d.modelos||[])].join(' ').toLowerCase().includes(q.toLowerCase())))
    .sort((a,b)=>(b.criadoEm||0)-(a.criadoEm||0));
  const selDocs = docs.filter(d=>sel.includes(d.id));

  function escolher(files){ files=[...files]; if(!files.length) return; const grandes=files.filter(f=>f.size>MAX_FILE); if(grandes.length) toast(`Arquivo acima de ${fmtSize(MAX_FILE)} ignorado: ${grandes.map(f=>f.name).join(', ')}`);
    files=files.filter(f=>f.size<=MAX_FILE); if(files.length) setUp({files, tipo:'Ficha técnica', modelos: fkey? [filtro]:[], descricao:'', geral:false}); }
  async function enviar(){
    if(!up.modelos.length && !up.geral) return toast('Vincule a pelo menos um modelo (ou marque “documento geral”)');
    for (let i=0;i<up.files.length;i++){ const f=up.files[i];
      const meta = {id:uid(), nome:f.name, mime:f.type||'application/octet-stream', tamanho:f.size, tipo:up.tipo, modelos:up.modelos, geral:up.geral, descricao:up.descricao, criadoEm:Date.now()};
      setBusy({nome:f.name, i:i+1, n:up.files.length, p:0});
      try { await store.saveFile(meta, f, p=>setBusy(b=>({...b,p}))); } catch(e){ console.error(e); toast('Falha ao enviar '+f.name+': '+e.message); }
    }
    setBusy(null); setUp(null); toast('Documento(s) anexado(s)');
  }
  async function blobDe(d){ setBusy({nome:d.nome,i:1,n:1,p:.5}); try{ const b = await store.getFile(d); if(!b) throw new Error('Arquivo não encontrado'); return new File([b], d.nome, {type:d.mime}); } finally { setBusy(null); } }
  async function baixar(list){ for (const d of list){ const f = await blobDe(d); const a=document.createElement('a'); a.href=URL.createObjectURL(f); a.download=d.nome; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),5000); } }
  async function ver(d){ const f = await blobDe(d); setPreview({d, url:URL.createObjectURL(f)}); }
  async function compartilhar(list){
    if(!list.length) return;
    try{
      const files = []; for (const d of list) files.push(await blobDe(d));
      const modelosTxt = [...new Set(list.flatMap(d=>d.modelos||[]))].join(', ');
      const texto = `Segue documentação da(s) bateria(s) ${modelosTxt}:\n` + list.map(d=>`• ${d.tipo} – ${d.nome}`).join('\n');
      if (navigator.canShare && navigator.canShare({files})) { await navigator.share({files, title:'Documentação de baterias', text:texto}); return; }
      // Sem compartilhamento nativo (ex.: alguns PCs): baixa os arquivos e abre o e-mail com o texto pronto
      for (const f of files){ const a=document.createElement('a'); a.href=URL.createObjectURL(f); a.download=f.name; document.body.appendChild(a); a.click(); a.remove(); }
      toast('Arquivos baixados — anexe-os no e-mail/WhatsApp que vai abrir');
      setTimeout(()=>{ location.href = `mailto:?subject=${encodeURIComponent('Documentação de baterias '+modelosTxt)}&body=${encodeURIComponent(texto+'\n\n(arquivos em anexo)')}`; }, 800);
    }catch(e){ if(e.name!=='AbortError') toast('Não foi possível compartilhar: '+e.message); }
  }
  async function excluir(d){ if(confirm(`Excluir o documento "${d.nome}"?`)){ await store.delFile(d); setSel(s=>s.filter(x=>x!==d.id)); toast('Documento excluído'); } }
  async function editarMeta(d, patch){ await store.put('documentos', {...d, ...patch}); }
  const kitModelo = () => { if(!fkey) return; setSel(lista.map(d=>d.id)); };

  return <>
    <div className="row" style={{marginBottom:14}}><div><h1>Documentos das baterias</h1><div className="sub" style={{margin:0}}>Fichas técnicas, certificados, manuais e garantias — prontos para enviar ao cliente.</div></div><div className="sp"/>
      <button className="btn pri" onClick={()=>fileRef.current.click()}>+ Anexar documento</button>
      <input ref={fileRef} type="file" multiple hidden onChange={e=>{escolher(e.target.files); e.target.value='';}}/>
    </div>
    <div className={'drop'+(drag?' on':'')} style={{marginBottom:14}} onClick={()=>fileRef.current.click()}
      onDragOver={e=>{e.preventDefault();setDrag(true);}} onDragLeave={()=>setDrag(false)} onDrop={e=>{e.preventDefault();setDrag(false);escolher(e.dataTransfer.files);}}>
      📎 Arraste arquivos aqui ou clique para anexar (PDF, fotos, Word, Excel — até {fmtSize(MAX_FILE)} cada)
    </div>
    <div className="card">
      <div className="row" style={{marginBottom:10}}>
        <b className="small">Modelo:</b>
        <div className="chips">
          <button className={'chip'+(filtro==='todos'?' on':'')} onClick={()=>{setFiltro('todos');setSel([]);}}>Todos</button>
          {modelos.map(m=><button key={m} className={'chip'+(filtro===m?' on':'')} onClick={()=>{setFiltro(m);setSel([]);}}>{m} <span className="muted">({docs.filter(d=>(d.modelos||[]).some(x=>chaveModelo(x)===chaveModelo(m))).length})</span></button>)}
          {filtro!=='todos' && !modelos.includes(filtro) && <button className="chip on">{filtro}</button>}
        </div>
      </div>
      <div className="row">
        <select className="f" style={{width:'auto'}} value={tipo} onChange={e=>setTipo(e.target.value)}><option value="todos">Todos os tipos</option>{TIPOS_DOC.map(t=><option key={t}>{t}</option>)}</select>
        <input className="f" style={{maxWidth:240}} placeholder="Buscar…" value={q} onChange={e=>setQ(e.target.value)}/>
        <div className="sp"/>
        {fkey && lista.length>0 && <button className="btn dark" onClick={()=>compartilhar(lista)}>📤 Enviar kit {filtro} ({lista.length})</button>}
      </div>
    </div>
    {sel.length>0 && <div className="banner" style={{background:'var(--brand)',color:'#fff',position:'sticky',top:64,zIndex:10}}>
      <b>{sel.length} selecionado(s)</b> · {fmtSize(selDocs.reduce((a,d)=>a+(d.tamanho||0),0))}<div className="sp"/>
      <button className="btn sm pri" onClick={()=>compartilhar(selDocs)}>📤 Enviar ao cliente</button>
      <button className="btn sm" onClick={()=>baixar(selDocs)}>⬇ Baixar</button>
      <button className="btn sm" onClick={()=>setSel([])}>Limpar</button>
    </div>}
    {lista.length ? <div className="docs">{lista.map(d=>{ const [lbl,cor]=corTipo(d.mime,d.nome); const on=sel.includes(d.id);
      return <div className={'doc'+(on?' sel':'')} key={d.id}>
        <div className="hd">
          <input type="checkbox" checked={on} onChange={()=>setSel(s=>on?s.filter(x=>x!==d.id):[...s,d.id])} style={{marginTop:4}}/>
          <div className="fi" style={{background:cor}}>{lbl}</div>
          <div style={{minWidth:0}}><div className="nm">{d.nome}</div><div className="mt">{d.tipo} · {fmtSize(d.tamanho||0)} · {new Date(d.criadoEm).toLocaleDateString('pt-BR')}</div></div>
        </div>
        {d.descricao && <div className="small" style={{color:'var(--ink2)'}}>{d.descricao}</div>}
        <div className="tags">{d.geral&&<span className="tag">Geral</span>}{(d.modelos||[]).map(m=><span className="tag" key={m}>{m}</span>)}</div>
        <div className="row" style={{gap:4}}>
          <button className="btn sm" onClick={()=>ver(d)}>👁 Ver</button>
          <button className="btn sm" onClick={()=>baixar([d])}>⬇</button>
          <button className="btn sm pri" onClick={()=>compartilhar([d])}>📤 Enviar</button>
          <div className="sp"/>
          {isAdmin && <button className="ib" title="Editar vínculos" onClick={()=>setUp({edit:d, tipo:d.tipo, modelos:d.modelos||[], descricao:d.descricao||'', geral:!!d.geral})}>✏️</button>}
          {isAdmin && <button className="ib" title="Excluir" onClick={()=>excluir(d)}>🗑️</button>}
        </div>
      </div>; })}</div>
    : <div className="card empty">{docs.length? 'Nenhum documento para este filtro.' : 'Nenhum documento anexado ainda. Comece pelas fichas técnicas de cada modelo de bateria.'}</div>}

    {up && <Modal title={up.edit?'Editar documento':`Anexar ${up.files.length} arquivo(s)`} onClose={()=>!busy&&setUp(null)}>
      {!up.edit && <div className="small muted" style={{marginBottom:10}}>{up.files.map(f=>`${f.name} (${fmtSize(f.size)})`).join(' · ')}</div>}
      <label className="lb">Tipo de documento</label>
      <div className="chips" style={{marginBottom:12}}>{TIPOS_DOC.map(t=><button type="button" key={t} className={'chip'+(up.tipo===t?' on':'')} onClick={()=>setUp({...up,tipo:t})}>{t}</button>)}</div>
      <label className="lb">Vincular aos modelos</label>
      <div className="chips" style={{marginBottom:6}}>{modelos.map(m=>{ const on=up.modelos.includes(m); return <button type="button" key={m} className={'chip'+(on?' on':'')} onClick={()=>setUp({...up,modelos:on?up.modelos.filter(x=>x!==m):[...up.modelos,m]})}>{on?'✓ ':''}{m}</button>; })}</div>
      <label className="small" style={{display:'flex',gap:6,alignItems:'center',marginBottom:12}}><input type="checkbox" checked={up.geral} onChange={e=>setUp({...up,geral:e.target.checked})}/> Documento geral (aparece em todos os modelos — ex.: certificado da empresa)</label>
      <label className="lb">Descrição (opcional)</label>
      <input className="f" value={up.descricao} onChange={e=>setUp({...up,descricao:e.target.value})} placeholder="Ex.: Ficha técnica fabricante Star, rev. 2026"/>
      {busy && <div style={{marginTop:14}}><div className="small">Enviando {busy.nome} ({busy.i}/{busy.n})…</div><div className="prog"><i style={{width:(busy.p*100)+'%'}}/></div></div>}
      <div className="row" style={{marginTop:16,justifyContent:'flex-end'}}>
        <button className="btn" disabled={!!busy} onClick={()=>setUp(null)}>Cancelar</button>
        <button className="btn pri" disabled={!!busy} onClick={async()=>{ if(up.edit){ await editarMeta(up.edit,{tipo:up.tipo,modelos:up.modelos,descricao:up.descricao,geral:up.geral}); setUp(null); toast('Documento atualizado'); } else enviar(); }}>{up.edit?'Salvar':'Anexar'}</button>
      </div>
    </Modal>}
    {busy && !up && <div className="toast">Abrindo {busy.nome}…</div>}
    {preview && <Modal title={preview.d.nome} wide onClose={()=>{URL.revokeObjectURL(preview.url);setPreview(null);}}>
      {/^image\//.test(preview.d.mime) ? <img src={preview.url} style={{maxWidth:'100%'}}/>
       : preview.d.mime==='application/pdf' ? <iframe src={preview.url} style={{width:'100%',height:'70vh',border:0}}/>
       : <div className="empty">Pré-visualização indisponível para este tipo. Use “Baixar”.</div>}
      <div className="row" style={{marginTop:12,justifyContent:'flex-end'}}><button className="btn" onClick={()=>baixar([preview.d])}>⬇ Baixar</button><button className="btn pri" onClick={()=>compartilhar([preview.d])}>📤 Enviar ao cliente</button></div>
    </Modal>}
  </>;
}


/* ================= CONFIGURAÇÕES ================= */
function Config({cfg, vendas, precos, clientes, docs, dados, isAdmin, onSeed}){
  const [c,setC]=useState({imp:(cfg.imposto*100).toString().replace('.',','), meta:(cfg.metaMargem*100).toString().replace('.',',')});
  const impRef=useRef();
  async function salvar(){ await store.put('config',{...cfg, imposto:num(c.imp)/100, metaMargem:num(c.meta)/100}); toast('Configurações salvas'); }
  return <>
    <h1>Configurações</h1><div className="sub">Parâmetros de cálculo das baterias, backup e modo de armazenamento</div>
    {isAdmin && <div className="card"><h2>Cálculo</h2><div className="fg">
      <div><label className="lb">Imposto sobre o lucro (%)</label><input className="f" inputMode="decimal" value={c.imp} onChange={e=>setC({...c,imp:e.target.value})}/></div>
      <div><label className="lb">Meta de margem líquida (%)</label><input className="f" inputMode="decimal" value={c.meta} onChange={e=>setC({...c,meta:e.target.value})}/></div>
      <div className="c2" style={{alignSelf:'end'}}><button className="btn pri" onClick={salvar}>Salvar</button></div>
    </div><p className="small muted">Fórmulas iguais às da planilha: Custo = Indicador + Carregador + Bateria · Lucro s/ imposto = Venda − Custo · Lucro c/ imposto = Lucro × (1 − imposto) · Margem = Lucro c/ imposto ÷ Venda.</p></div>}
    <div className="card"><h2>Armazenamento</h2>
      {CLOUD ? <p>☁️ <b>Modo nuvem (Firebase)</b> — {LOGIN?'dados compartilhados em tempo real entre todos os usuários.':'uso pessoal protegido por código de acesso; os dados aparecem em qualquer aparelho em que você digitar o código.'} Projeto: <code>{CFG.projectId}</code></p>
      : <><p>💾 <b>Modo local</b> — os dados ficam salvos somente neste navegador/aparelho.</p><p className="small muted">Para dar acesso a outros usuários, configure o Firebase no arquivo <code>firebase-config.js</code> (passo a passo no README do repositório). Antes de trocar, faça um backup aqui e importe-o depois no modo nuvem.</p></>}
      <div className="small muted">{vendas.length} vendas · {clientes.length} clientes · {precos.length} itens de preço · {docs.length} documentos</div>
    </div>
    {isAdmin && <div className="card"><h2>Backup</h2><div className="row">
      <button className="btn" onClick={()=>exportarBackup(dados)}>⬇ Exportar backup (JSON)</button>
      <button className="btn" onClick={()=>impRef.current.click()}>⬆ Importar backup</button><input ref={impRef} type="file" accept=".json" hidden onChange={e=>{e.target.files[0]&&restaurarBackup(e.target.files[0]); e.target.value='';}}/>
      <button className="btn" onClick={onSeed}>Reimportar dados da planilha (aba Jun.)</button>
    </div><p className="small muted">O backup é geral: inclui as baterias (vendas, clientes, preços, configurações) e também a Reforma Casa e a Planilha financeira. Os arquivos anexados não entram no backup (ficam no armazenamento do sistema).</p></div>}
  </>;
}

/* ================= MÓDULO: navegação interna, botão + e nova venda ================= */
function ModuloBaterias({aba, irAba, navSeq, dados, isAdmin, authUser}){
  const vendasR=dados.vendas, precosR=dados.precos, clientesR=dados.clientes, docsR=dados.documentos;
  const cfg = {...CONFIG_PADRAO, ...((dados.config||[]).find(c=>c.id==='geral')||{})};
  const [filtroV,setFiltroV]=useState(null); const [docModelo,setDocModelo]=useState(null);
  const [novaAberta,setNovaAberta]=useState(false); // false | true | {cliente}
  useEffect(()=>{ setFiltroV(null); setDocModelo(null); },[navSeq]);
  const seededRef = useRef(false);
  const user = {uid:authUser.uid};

  async function seed(force){
    if (force && !confirm('Importar as 17 vendas e a tabela de preços da planilha (aba Jun.)? Registros com o mesmo ID serão substituídos.')) return;
    await store.putMany('precos', SEED_PRECOS.map(p=>({...p, atualizadoEm:null})));
    await store.putMany('vendas', SEED_VENDAS.map(v=>({...v, criadoPor:authUser?.uid||null})));
    await store.put('config', CONFIG_PADRAO);
    toast('Dados da planilha importados');
  }
  // Primeiro uso no modo local: carrega a planilha automaticamente
  useEffect(()=>{ if(!CLOUD && vendasR && precosR && !vendasR.length && !precosR.length && !seededRef.current && !localStorage.getItem('cb-seeded')){ seededRef.current=true; localStorage.setItem('cb-seeded','1'); seed(false); } },[vendasR,precosR]);

  async function salvarVenda(v, continuar, files){
    const n = {...v, id:v.id||uid(), criadoEm:v.criadoEm||Date.now(), criadoPor:v.criadoPor||authUser.uid||null};
    await store.put('vendas', n); toast('Venda salva ✔');
    if (files?.length) { try { await anexarArquivos(files, {tipo:'Nota fiscal', vendaId:n.id, modelos:[n.modelo], nf:n.nf||'', cliente:n.cliente}); toast('Venda salva ✔ — NF anexada'); } catch(e){ toast('Venda salva, mas a NF não foi anexada: '+e.message); } }
    if(!continuar){ setNovaAberta(false); if(aba==='nova') irAba('vendas'); }
  }
  const irPara = (t,f) => { if(t==='vendas') setFiltroV(f||null); irAba(t); };
  const abrirDocs = m => { setDocModelo(m); irAba('docs'); };

  return <>
    {aba==='painel' && <Painel vendas={vendasR} cfg={cfg} isAdmin={isAdmin} irPara={irPara}/>}
    {aba==='vendas' && <Vendas vendas={vendasR} precos={precosR} clientes={clientesR} docs={docsR} cfg={cfg} isAdmin={isAdmin} user={user} filtroInicial={filtroV} onDocs={abrirDocs}/>}
    {aba==='nova' && <><h1>Nova venda</h1><div className="sub">Entrada rápida — custos preenchidos pela tabela de preços</div><div className="card"><VendaForm precos={precosR} vendas={vendasR} clientes={clientesR} cfg={cfg} isAdmin={isAdmin} onSalvar={salvarVenda}/></div></>}
    {aba==='clientes' && <Clientes clientes={clientesR} vendas={vendasR} cfg={cfg} isAdmin={isAdmin} onNovaVenda={c=>setNovaAberta({cliente:c})}/>}
    {aba==='precos' && isAdmin && <Precos precos={precosR} vendas={vendasR} cfg={cfg} isAdmin={isAdmin}/>}
    {aba==='docs' && <Documentos docs={docsR} precos={precosR} isAdmin={isAdmin} modeloInicial={docModelo}/>}
    {aba==='usuarios' && LOGIN && isAdmin && <Usuarios me={user}/>}
    {aba==='config' && LOGIN && isAdmin && <div className="mobonly" style={{marginBottom:12}}><button className="btn" onClick={()=>irAba('usuarios')}>👥 Gerenciar usuários</button></div>}
    {aba==='config' && isAdmin && <div className="mobonly" style={{marginBottom:12}}><button className="btn" onClick={()=>irAba('precos')}>🏷️ Tabela de preços</button></div>}
    {aba==='config' && <Config cfg={cfg} vendas={vendasR} precos={precosR} clientes={clientesR} docs={docsR} dados={dados} isAdmin={isAdmin} onSeed={()=>seed(true)}/>}
    {CLOUD && isAdmin && !vendasR.length && !precosR.length && aba!=='config' && <div className="card row"><span>O banco está vazio.</span><div className="sp"/><button className="btn pri" onClick={()=>seed(false)}>Importar dados da planilha (aba Jun.)</button></div>}
    {aba!=='nova' && <button className="fab" onClick={()=>setNovaAberta(true)} aria-label="Nova venda">+</button>}
    {novaAberta && <Modal title="Nova venda" wide onClose={()=>setNovaAberta(false)}><VendaForm clienteInicial={novaAberta.cliente} clientes={clientesR} precos={precosR} vendas={vendasR} cfg={cfg} isAdmin={isAdmin} onSalvar={salvarVenda} onCancel={()=>setNovaAberta(false)}/></Modal>}
  </>;
}

const MOD_BAT = {
  id:'bat', num:1, nome:'Controle de Bateria', icone:'⚡', cor:'#f08a24',
  desc:'Vendas de baterias, comissões, margem, preços e documentos',
  privado:false, colecoes:COLS_BAT,
  abas: ({isAdmin}) => [
    ['painel','Painel','📊'], ['vendas','Vendas','🧾'], ['nova','Nova venda','➕'], ['clientes','Clientes','🏢'],
    ...(isAdmin?[['precos','Preços','🏷️']]:[]), ['docs','Documentos','📄'],
    ...(LOGIN&&isAdmin?[['usuarios','Usuários','👥']]:[]), ['config','Config.','⚙️'],
  ],
  abasCelular: ['painel','vendas','nova','clientes','docs','config'],
  Componente: ModuloBaterias,
  resumo: dados => {
    const cfg = {...CONFIG_PADRAO, ...((dados.config||[]).find(c=>c.id==='geral')||{})};
    const vs = dados.vendas||[]; const mes = mesDe(hoje());
    const abertas = vs.filter(v=>v.status!=='ok');
    const aRec = abertas.reduce((a,v)=>a+comissao(v,cfg.imposto).aReceber,0);
    const doMes = vs.filter(v=>mesDe(v.data)===mes).reduce((a,v)=>a+calc(v,cfg.imposto).venda,0);
    return [
      {l:`⏳ Comissão a receber (${abertas.length})`, v:brl(aRec), cor:'var(--warn)', aba:'vendas'},
      {l:`Vendido em ${mesNome(mes)}`, v:brl(doMes)},
      {l:'Vendas lançadas', v:String(vs.length)},
    ];
  },
};
