/* =====================================================================
   MÓDULO 2 — REFORMA CASA (controle de obra)
   Etapas da reforma, gastos (mão de obra, material, arquiteto…),
   profissionais e dados da obra.  Coleções: obra_etapas, obra_gastos,
   obra_profissionais, pessoal_config (doc "obra"), pessoal_docs (anexos)
   ===================================================================== */
const CATS_OBRA = [
  ['Mão de obra','#2f6fb3'], ['Material','#f08a24'], ['Projeto / Arquiteto','#7c3aed'],
  ['Documentação / Taxas','#6b7280'], ['Locação / Equipamentos','#0e9384'], ['Frete / Entulho','#b26a00'], ['Outros','#94a3b8'],
];
const corCatObra = c => (CATS_OBRA.find(x=>x[0]===c)||[0,'#94a3b8'])[1];
const FUNCOES_OBRA = ['Pedreiro','Ajudante','Arquiteto','Engenheiro','Eletricista','Encanador','Pintor','Gesseiro','Azulejista','Serralheiro','Marceneiro','Vidraceiro','Loja de material','Outro'];
const COBRANCA_OBRA = ['Diária','Empreitada','Por m²','Por hora','Valor fechado','—'];
const UNIDADES_OBRA = ['un','diária','m²','m³','m','saco','lata','hora','verba','kg','milheiro'];
const STATUS_ETAPA = [['a_fazer','A fazer','p-gray'],['andamento','Em andamento','p-warn'],['concluida','Concluída','p-ok']];
const OBRA_PADRAO = {id:'obra', nome:'Reforma da casa', endereco:'', orcamento:0, inicio:'', previsaoFim:'', obs:''};
const ETAPAS_SUGERIDAS = [
  'Projeto e aprovações (arquiteto / Prefeitura)',
  'Remoção das árvores da calçada (pedido à Prefeitura)',
  'Demolição e retirada de entulho',
  'Nova garagem na frente — fundação e estrutura',
  'Alvenaria',
  'Telhado / cobertura',
  'Instalação elétrica',
  'Instalação hidráulica e esgoto',
  'Impermeabilização',
  'Reboco e contrapiso',
  'Pisos e revestimentos',
  'Gesso / forro',
  'Esquadrias (portas, janelas e portão)',
  'Pintura',
  'Louças, metais e acabamentos',
  'Calçada e área externa',
  'Limpeza final e entrega',
];

/* ---------- cálculos ---------- */
// diária = lançamento de mão de obra de um profissional por dia (pedreiro, ajudante…)
const ehDiaria = g => !!g.profissionalId && (g.tipo==='diaria' || /^di[aá]ria/i.test(g.unidade||''));
const fmtDias = n => n===1 ? '1 dia' : n===0.5 ? '½ dia' : `${String(r2(n)).replace('.',',')} dias`;
const fazDiaria = (p, data, qtd, extra={}) => ({id:uid(), data, descricao:`Diária — ${p.nome}`, categoria:'Mão de obra', etapaId:'', profissionalId:p.id, fornecedor:'',
  qtd, unidade:'diária', valorUnit:num(p.valor), valor:r2(qtd*num(p.valor)), pago:false, vencimento:'', dataPagamento:'', formaPgto:'', nf:'', obs:'', tipo:'diaria', criadoEm:Date.now(), ...extra});
const equipeDiaria = profs => profs.filter(p=>p.ativo!==false && !/loja/i.test(p.funcao||'') && (p.cobranca==='Diária' || /pedreiro|ajudante/i.test(p.funcao||'')))
  .sort((a,b)=>(/pedreiro/i.test(b.funcao)-/pedreiro/i.test(a.funcao)) || a.nome.localeCompare(b.nome));
const progEtapa = e => e.status==='concluida' ? 100 : Math.max(0, Math.min(100, num(e.progresso)));
function calcObra(dados){
  const cfg = {...OBRA_PADRAO, ...((dados.pessoal_config||[]).find(c=>c.id==='obra')||{})};
  const gastos = dados.obra_gastos||[], etapas = [...(dados.obra_etapas||[])].sort((a,b)=>(a.ordem||0)-(b.ordem||0)), profs = dados.obra_profissionais||[];
  const total = gastos.reduce((a,g)=>a+num(g.valor),0);
  const pago = gastos.filter(g=>g.pago).reduce((a,g)=>a+num(g.valor),0);
  const orcEtapas = etapas.reduce((a,e)=>a+num(e.orcamento),0);
  const orc = num(cfg.orcamento) || orcEtapas;
  const prog = etapas.length ? etapas.reduce((a,e)=>a+progEtapa(e),0)/etapas.length : 0;
  const gastoEtapa = somaPor(gastos, g=>g.etapaId||'—', g=>num(g.valor));
  return {cfg, gastos, etapas, profs, total, pago, aPagar: total-pago, orc, orcEtapas, saldo: orc-total, prog, gastoEtapa};
}

/* ---------- formulário de gasto (entrada rápida) ---------- */
function GastoForm({inicial, padrao={}, dados, onSalvar, onCancel}){
  const etapas = [...(dados.obra_etapas||[])].sort((a,b)=>(a.ordem||0)-(b.ordem||0));
  const profs = [...(dados.obra_profissionais||[])].sort((a,b)=>a.nome.localeCompare(b.nome));
  const fornecedores = useMemo(()=>[...new Set((dados.obra_gastos||[]).map(g=>g.fornecedor).filter(Boolean))].sort(),[dados.obra_gastos]);
  const novo = () => ({data:hoje(), descricao:'', categoria:'Material', etapaId:'', profissionalId:'', fornecedor:'', qtd:1, unidade:'un', valorUnit:'', pago:true, vencimento:'', dataPagamento:'', formaPgto:'Pix', nf:'', obs:'', ...padrao});
  const [g,setG] = useState(()=> inicial ? {...inicial} : aplicaProf(novo(), padrao.profissionalId));
  const [files,setFiles] = useState([]); const fRef = useRef();
  const [np,setNp] = useState(null); // cadastro rápido de profissional
  const set = (k,v) => setG(o=>({...o,[k]:v}));
  const total = Math.round(num(g.qtd||1)*num(g.valorUnit)*100)/100;

  function aplicaProf(o, id){
    const p = profs.find(x=>x.id===id); if(!p) return {...o, profissionalId:id||''};
    const cat = /arquiteto|engenheiro/i.test(p.funcao) ? 'Projeto / Arquiteto' : /loja/i.test(p.funcao) ? 'Material' : 'Mão de obra';
    const n = {...o, profissionalId:id, categoria:cat};
    if (p.cobranca==='Diária' && num(p.valor)) { n.unidade='diária'; if(!num(o.valorUnit)) n.valorUnit=num(p.valor); if(!o.descricao) n.descricao=`Diária — ${p.nome}`; }
    else if (!o.descricao && cat==='Mão de obra') n.descricao = `Pagamento — ${p.nome}`;
    if (/loja/i.test(p.funcao) && !o.fornecedor) n.fornecedor = p.nome;
    return n;
  }
  async function salvaProf(){
    if(!np.nome.trim()) return toast('Informe o nome');
    const p = {id:uid(), nome:np.nome.trim(), funcao:np.funcao, telefone:'', pix:'', cobranca:np.funcao==='Ajudante'||np.funcao==='Pedreiro'?'Diária':'—', valor:num(np.valor), obs:'', criadoEm:Date.now()};
    await store.put('obra_profissionais', p); setNp(null);
    setG(o=>aplicaProf({...o}, p.id)); toast('Profissional cadastrado — complete os dados na aba Profissionais');
  }
  function salvar(e, continuar){
    e && e.preventDefault();
    if(!g.descricao.trim()) return toast('Descreva o gasto');
    if(!total) return toast('Informe o valor');
    onSalvar({...g, descricao:g.descricao.trim(), qtd:num(g.qtd)||1, valorUnit:num(g.valorUnit), valor:total,
      dataPagamento: g.pago ? (g.dataPagamento||g.data) : '', vencimento: g.pago ? (g.vencimento||'') : g.vencimento}, continuar, files);
    setFiles([]);
    if (continuar) setG(o=>({...novo(), data:o.data, etapaId:o.etapaId, categoria:o.categoria, fornecedor:o.fornecedor, formaPgto:o.formaPgto}));
  }
  return <form onSubmit={salvar}>
    <div className="fg">
      <div><label className="lb">Data</label><input className="f" type="date" value={g.data} onChange={e=>set('data',e.target.value)}/></div>
      <div className="c3"><label className="lb">Descrição</label><input className="f" autoFocus={!inicial} value={g.descricao} onChange={e=>set('descricao',e.target.value)} placeholder="Ex.: 20 sacos de cimento, diária do pedreiro, projeto da garagem…"/></div>
      <div className="c4"><label className="lb">Categoria</label><div className="chips">{CATS_OBRA.map(([c,cor])=><button type="button" key={c} className={'chip'+(g.categoria===c?' on':'')} onClick={()=>set('categoria',c)}><span style={{color:g.categoria===c?'#fff':cor}}>●</span> {c}</button>)}</div></div>
      <div className="c2"><label className="lb">Etapa da obra</label><select className="f" value={g.etapaId||''} onChange={e=>set('etapaId',e.target.value)}><option value="">— sem etapa —</option>{etapas.map(x=><option key={x.id} value={x.id}>{x.ordem}. {x.nome}</option>)}</select></div>
      <div className="c2"><label className="lb">Profissional</label>
        {np ? <div className="row" style={{gap:6,flexWrap:'nowrap'}}><input className="f" autoFocus placeholder="Nome" value={np.nome} onChange={e=>setNp({...np,nome:e.target.value})}/><select className="f" style={{maxWidth:130}} value={np.funcao} onChange={e=>setNp({...np,funcao:e.target.value})}>{FUNCOES_OBRA.map(f=><option key={f}>{f}</option>)}</select><button type="button" className="btn sm pri" onClick={salvaProf}>OK</button><button type="button" className="ib" onClick={()=>setNp(null)}>✕</button></div>
        : <select className="f" value={g.profissionalId||''} onChange={e=>e.target.value==='__novo'?setNp({nome:'',funcao:'Pedreiro'}):setG(o=>aplicaProf(o, e.target.value))}>
            <option value="">— nenhum —</option>{profs.map(p=><option key={p.id} value={p.id}>{p.nome} ({p.funcao})</option>)}<option value="__novo">＋ Cadastrar novo profissional…</option></select>}</div>
      <div className="c2"><label className="lb">Fornecedor / loja</label><input className="f" list="dl-forn" value={g.fornecedor||''} onChange={e=>set('fornecedor',e.target.value)} placeholder="Ex.: depósito de material"/><datalist id="dl-forn">{fornecedores.map(f=><option key={f} value={f}/>)}</datalist></div>
      <div><label className="lb">Quantidade</label><input className="f" inputMode="decimal" value={g.qtd} onChange={e=>set('qtd',e.target.value)}/></div>
      <div><label className="lb">Unidade</label><input className="f" list="dl-un" value={g.unidade||''} onChange={e=>set('unidade',e.target.value)}/><datalist id="dl-un">{UNIDADES_OBRA.map(u=><option key={u} value={u}/>)}</datalist></div>
      <div className="c2"><label className="lb">{num(g.qtd)>1?`Valor unitário (por ${g.unidade||'un'})`:'Valor'}</label><Money value={g.valorUnit} onChange={x=>set('valorUnit',x)} placeholder="0,00" style={{fontSize:18,fontWeight:700}}/></div>
      <div className="c2" style={{alignSelf:'end'}}><div className="calc" style={{padding:'10px 14px'}}><div className="small" style={{opacity:.7}}>TOTAL {num(g.qtd)>1?`(${String(g.qtd).replace('.',',')} ${g.unidade} × ${brl(g.valorUnit)})`:''}</div><div className="big" style={{fontSize:22}}>{brl(total)}</div></div></div>
      <div className="c2"><label className="lb">Pagamento</label><div className="chips">
        <button type="button" className={'chip'+(g.pago?' on':'')} onClick={()=>set('pago',true)}>✅ Pago</button>
        <button type="button" className={'chip'+(!g.pago?' on':'')} onClick={()=>set('pago',false)}>⏳ A pagar</button></div></div>
      {g.pago ? <div><label className="lb">Pago em</label><input className="f" type="date" value={g.dataPagamento||g.data} onChange={e=>set('dataPagamento',e.target.value)}/></div>
              : <div><label className="lb">Vencimento (opcional)</label><input className="f" type="date" value={g.vencimento||''} onChange={e=>set('vencimento',e.target.value)}/></div>}
      <div><label className="lb">Nº NF / recibo</label><input className="f" value={g.nf||''} onChange={e=>set('nf',e.target.value)}/>
        <div className="small" style={{marginTop:5}}><a href="#" onClick={e=>{e.preventDefault();fRef.current.click();}}>📎 {files.length?`${files.length} arquivo(s)`:'Anexar comprovante'}</a>{files.length>0&&<a href="#" className="muted" style={{marginLeft:6}} onClick={e=>{e.preventDefault();setFiles([]);}}>✕</a>}</div>
        <input ref={fRef} type="file" multiple hidden onChange={e=>{setFiles([...e.target.files]); e.target.value='';}}/></div>
      <div className="c4"><label className="lb">Forma de pagamento</label><div className="chips">{FORMAS_PGTO.map(x=><button type="button" key={x} className={'chip'+(g.formaPgto===x?' on':'')} onClick={()=>set('formaPgto',x)}>{x}</button>)}</div></div>
      <div className="c4"><label className="lb">Observações</label><textarea className="f" rows="2" value={g.obs||''} onChange={e=>set('obs',e.target.value)}/></div>
    </div>
    <div className="row" style={{marginTop:16,justifyContent:'flex-end'}}>
      {onCancel && <button type="button" className="btn" onClick={onCancel}>Cancelar</button>}
      {!inicial && <button type="button" className="btn" onClick={e=>salvar(e,true)}>Salvar e lançar outro</button>}
      <button className="btn pri">{inicial?'Salvar alterações':'Salvar gasto'}</button>
    </div>
  </form>;
}

/* ---------- painel ---------- */
function ObraPainel({dados, irAba, onFiltro, onNovoGasto}){
  const o = calcObra(dados);
  const porCat = Object.entries(somaPor(o.gastos,'categoria',g=>num(g.valor))).sort((a,b)=>b[1]-a[1]);
  const maxCat = Math.max(1,...porCat.map(x=>x[1]));
  const porProf = Object.entries(somaPor(o.gastos.filter(g=>g.profissionalId),'profissionalId',g=>num(g.valor))).map(([id,v])=>({p:o.profs.find(x=>x.id===id),v})).filter(x=>x.p).sort((a,b)=>b.v-a.v);
  const porMes = Object.entries(somaPor(o.gastos, g=>mesDe(g.data), g=>num(g.valor))).sort().slice(-12).map(([k,v])=>({k, rotulo:MESES[+k.slice(5,7)-1]+'/'+k.slice(2,4), v, dica:`${mesNome(k)}: ${brl(v)}`}));
  const nAPagar = o.gastos.filter(g=>!g.pago).length;
  const aPagar = o.gastos.filter(g=>!g.pago && !ehDiaria(g)).sort((a,b)=>(a.vencimento||'zz').localeCompare(b.vencimento||'zz'));
  const diariasAPagar = Object.entries(somaPor(o.gastos.filter(g=>!g.pago && ehDiaria(g)),'profissionalId',g=>num(g.valor))).map(([id,v])=>({p:o.profs.find(x=>x.id===id), v, dias:o.gastos.filter(g=>!g.pago&&ehDiaria(g)&&g.profissionalId===id).reduce((a,g)=>a+num(g.qtd||1),0)})).filter(x=>x.p);
  const ultimos = [...o.gastos].sort((a,b)=>(b.data||'').localeCompare(a.data||'')||(b.criadoEm||0)-(a.criadoEm||0)).slice(0,6);
  const vazio = !o.etapas.length && !o.gastos.length;
  return <>
    <div className="row" style={{marginBottom:14}}>
      <div><h1>{o.cfg.nome}</h1><div className="sub" style={{margin:0}}>{[o.cfg.endereco, o.cfg.inicio&&`início ${dataBR(o.cfg.inicio)}`, o.cfg.previsaoFim&&`previsão ${dataBR(o.cfg.previsaoFim)}`].filter(Boolean).join(' · ')||'Controle da reforma: etapas, custos e profissionais'}</div></div>
      <div className="sp"/><button className="btn" onClick={()=>irAba('obra')}>✏️ Dados da obra</button><button className="btn pri" onClick={onNovoGasto}>＋ Lançar gasto</button>
    </div>
    {vazio && <div className="card" style={{borderLeft:'4px solid var(--accent)'}}><h2>Comece por aqui 👇</h2>
      <ol style={{margin:'0 0 0 18px',padding:0,lineHeight:1.9}}>
        <li><a href="#" onClick={e=>{e.preventDefault();irAba('obra');}}>Dados da obra</a> — nome, endereço e orçamento total previsto</li>
        <li><a href="#" onClick={e=>{e.preventDefault();irAba('etapas');}}>Etapas</a> — carregue a lista sugerida e ajuste (com o valor orçado de cada uma)</li>
        <li><a href="#" onClick={e=>{e.preventDefault();irAba('profissionais');}}>Profissionais</a> — pedreiro, ajudante, arquiteto, eletricista, lojas…</li>
        <li><a href="#" onClick={e=>{e.preventDefault();onNovoGasto();}}>Lançar gastos</a> — diárias, materiais, projeto, taxas, com foto do comprovante</li>
      </ol></div>}
    <div className="kgrid">
      <Kpi l={num(o.cfg.orcamento)?'Orçamento':'Orçamento (soma das etapas)'} v={brl(o.orc)} onClick={()=>irAba(num(o.cfg.orcamento)?'obra':'etapas')}/>
      <Kpi l="Gasto total" v={brl(o.total)} sub={o.orc?`${pct(o.total/o.orc)} do orçamento`:null} onClick={()=>onFiltro({})}/>
      <Kpi l="✅ Pago" v={brl(o.pago)} cor="var(--ok)" onClick={()=>onFiltro({st:'pago'})}/>
      <Kpi l={`⏳ A pagar (${nAPagar})`} v={brl(o.aPagar)} cor="var(--warn)" onClick={()=>onFiltro({st:'apagar'})}/>
      <Kpi l="Saldo do orçamento" v={brl(o.saldo)} cor={o.saldo<0?'var(--bad)':undefined}/>
      <Kpi l="Andamento da obra" v={Math.round(o.prog)+'%'} hl sub={`${o.etapas.filter(e=>e.status==='concluida').length} de ${o.etapas.length} etapas concluídas`} onClick={()=>irAba('etapas')}/>
    </div>
    <div className="two">
      <div className="card"><div className="row"><h2 style={{margin:0}}>Orçado × gasto por etapa</h2><div className="sp"/><a href="#" className="small" onClick={e=>{e.preventDefault();irAba('etapas');}}>ver etapas →</a></div>
        {o.etapas.length ? <div className="scroll"><table><thead><tr><th>Etapa</th><th>Status</th><th className="n">Orçado</th><th className="n">Gasto</th><th style={{width:'22%'}}></th></tr></thead>
          <tbody>{o.etapas.map(e=>{ const gs=o.gastoEtapa[e.id]||0, orc=num(e.orcamento); const st=STATUS_ETAPA.find(s=>s[0]===e.status)||STATUS_ETAPA[0];
            return <tr key={e.id} style={{cursor:'pointer'}} onClick={()=>onFiltro({etapa:e.id})}><td><b>{e.ordem}.</b> {e.nome}</td><td><span className={'pill '+st[2]}>{st[1]}{e.status==='andamento'?` ${progEtapa(e)}%`:''}</span></td>
              <td className="n">{orc?brl(orc):<span className="muted">—</span>}</td><td className="n">{gs?brl(gs):<span className="muted">—</span>}</td>
              <td>{orc>0 && <div className="cmp" title={pct(gs/orc)}><i className={gs>orc?'over':''} style={{width:Math.min(100,gs/orc*100)+'%'}}/></div>}</td></tr>; })}
            {(o.gastoEtapa['—']||0)>0 && <tr onClick={()=>onFiltro({etapa:'—'})} style={{cursor:'pointer'}}><td className="muted">Sem etapa</td><td/><td/><td className="n">{brl(o.gastoEtapa['—'])}</td><td/></tr>}
          </tbody></table></div> : <div className="empty">Nenhuma etapa cadastrada. <a href="#" onClick={e=>{e.preventDefault();irAba('etapas');}}>Cadastrar etapas</a></div>}
      </div>
      <div className="card"><h2>Por categoria</h2>
        {porCat.length ? <div style={{display:'grid',gap:9}}>{porCat.map(([c,v])=><div key={c} style={{cursor:'pointer'}} onClick={()=>onFiltro({cat:c})}>
          <div className="row small" style={{justifyContent:'space-between'}}><span><span style={{color:corCatObra(c)}}>●</span> {c}</span><b>{brl(v)} <span className="muted" style={{fontWeight:400}}>· {pct(v/(o.total||1))}</span></b></div>
          <div className="hbar"><i style={{width:(v/maxCat*100)+'%',background:corCatObra(c)}}/></div></div>)}</div> : <div className="empty">Sem gastos lançados.</div>}
        {porProf.length>0 && <><h2 style={{marginTop:18}}>Por profissional</h2>
          {porProf.map(x=><div key={x.p.id} className="row small" style={{justifyContent:'space-between',padding:'5px 0',borderBottom:'1px solid #f0f2f6',cursor:'pointer'}} onClick={()=>onFiltro({prof:x.p.id})}><span>👷 {x.p.nome} <span className="muted">({x.p.funcao})</span></span><b>{brl(x.v)}</b></div>)}</>}
      </div>
    </div>
    <div className="two">
      <div className="card"><h2>Gastos por mês</h2><Barras itens={porMes} vazio="Sem gastos lançados."/></div>
      <div className="card"><h2>⏳ Próximos pagamentos</h2>
        {diariasAPagar.map(x=><div key={x.p.id} className="row small" style={{justifyContent:'space-between',padding:'6px 0',borderBottom:'1px solid #f0f2f6',flexWrap:'nowrap',cursor:'pointer'}} onClick={()=>irAba('diarias')}>
          <span>👷 Diárias — {x.p.nome}<br/><span className="muted">{fmtDias(x.dias)} para acertar</span></span><b>{brl(x.v)}</b></div>)}
        {aPagar.length ? aPagar.slice(0,6).map(g=>{ const d=diasAte(g.vencimento); return <div key={g.id} className="row small" style={{justifyContent:'space-between',padding:'6px 0',borderBottom:'1px solid #f0f2f6',flexWrap:'nowrap'}}>
          <span>{g.descricao}<br/><span className={d<0?'m-bad':'muted'}>{g.vencimento?`vence ${dataBR(g.vencimento)}${d<0?' (vencido)':d===0?' (hoje)':''}`:'sem vencimento'}</span></span><b>{brl(g.valor)}</b></div>; })
        : !diariasAPagar.length && <div className="empty" style={{padding:16}}>Nada a pagar 🎉</div>}
        <h2 style={{marginTop:16}}>Últimos lançamentos</h2>
        {ultimos.length ? ultimos.map(g=><div key={g.id} className="row small" style={{justifyContent:'space-between',padding:'5px 0',borderBottom:'1px solid #f0f2f6',flexWrap:'nowrap'}}><span><span style={{color:corCatObra(g.categoria)}}>●</span> {dataBR(g.data)} · {g.descricao}</span><b>{brl(g.valor)}</b></div>) : <div className="muted small">—</div>}
      </div>
    </div>
  </>;
}

/* ---------- etapas ---------- */
function EtapaForm({e, profs, onSalvar, onExcluir}){
  const [x,setX]=useState({...e}); const set=(k,v)=>setX(o=>({...o,[k]:v}));
  return <form onSubmit={ev=>{ev.preventDefault(); if(!x.nome.trim()) return toast('Informe o nome da etapa'); onSalvar({...x, nome:x.nome.trim(), orcamento:num(x.orcamento), progresso: x.status==='concluida'?100:num(x.progresso)});}}>
    <div className="fg">
      <div className="c3"><label className="lb">Etapa</label><input className="f" autoFocus value={x.nome} onChange={ev=>set('nome',ev.target.value)}/></div>
      <div><label className="lb">Ordem</label><input className="f" type="number" value={x.ordem} onChange={ev=>set('ordem',num(ev.target.value))}/></div>
      <div className="c4"><label className="lb">Status</label><div className="chips">{STATUS_ETAPA.map(([k,l])=><button type="button" key={k} className={'chip'+(x.status===k?' on':'')} onClick={()=>setX(o=>({...o,status:k,progresso:k==='concluida'?100:k==='a_fazer'?0:(num(o.progresso)||10)}))}>{l}</button>)}</div></div>
      <div className="c2"><label className="lb">Andamento: {progEtapa(x)}%</label><input type="range" min="0" max="100" step="5" style={{width:'100%'}} value={progEtapa(x)} onChange={ev=>{ const p=num(ev.target.value); setX(o=>({...o,progresso:p,status:p>=100?'concluida':p>0?'andamento':'a_fazer'})); }}/></div>
      <div className="c2"><label className="lb">Valor orçado para a etapa</label><Money value={x.orcamento} onChange={v=>set('orcamento',v)} placeholder="0,00"/></div>
      <div><label className="lb">Início previsto</label><input className="f" type="date" value={x.inicio||''} onChange={ev=>set('inicio',ev.target.value)}/></div>
      <div><label className="lb">Término previsto</label><input className="f" type="date" value={x.fim||''} onChange={ev=>set('fim',ev.target.value)}/></div>
      <div className="c2"><label className="lb">Responsável</label><select className="f" value={x.responsavelId||''} onChange={ev=>set('responsavelId',ev.target.value)}><option value="">—</option>{profs.map(p=><option key={p.id} value={p.id}>{p.nome} ({p.funcao})</option>)}</select></div>
      <div className="c4"><label className="lb">Observações</label><textarea className="f" rows="2" value={x.obs||''} onChange={ev=>set('obs',ev.target.value)}/></div>
    </div>
    <div className="row" style={{marginTop:16}}>{onExcluir&&<button type="button" className="btn danger" onClick={onExcluir}>Excluir</button>}<div className="sp"/><button className="btn pri">Salvar</button></div>
  </form>;
}
function ObraEtapas({dados, onFiltro, onNovoGasto, onAnexos}){
  const o = calcObra(dados); const [edit,setEdit]=useState(null);
  const nAnexos = useMemo(()=>contaAnexos(dados.pessoal_docs,'etapaId'),[dados.pessoal_docs]);
  async function carregarSugeridas(){
    if(o.etapas.length && !confirm(`Acrescentar ${ETAPAS_SUGERIDAS.length} etapas sugeridas no fim da lista atual?`)) return;
    const base = o.etapas.length ? Math.max(...o.etapas.map(e=>e.ordem||0)) : 0;
    await store.putMany('obra_etapas', ETAPAS_SUGERIDAS.map((nome,i)=>({id:uid()+i, ordem:base+i+1, nome, status:'a_fazer', progresso:0, orcamento:0, inicio:'', fim:'', responsavelId:'', obs:'', criadoEm:Date.now()})));
    toast('Etapas sugeridas carregadas — ajuste à vontade');
  }
  async function salvar(x){ await store.put('obra_etapas', {...x, id:x.id||uid(), criadoEm:x.criadoEm||Date.now()}); setEdit(null); toast('Etapa salva'); }
  async function excluir(x){ const n=(dados.obra_gastos||[]).filter(g=>g.etapaId===x.id).length; if(!confirm(`Excluir a etapa "${x.nome}"?${n?`\n\n${n} gasto(s) ligados a ela ficarão "sem etapa".`:''}`)) return;
    await store.del('obra_etapas', x.id); setEdit(null); toast('Etapa excluída'); }
  async function mover(i, d){ const a=o.etapas[i], b=o.etapas[i+d]; if(!a||!b) return; await store.putMany('obra_etapas',[{...a,ordem:b.ordem},{...b,ordem:a.ordem}]); }
  async function renumerar(){ await store.putMany('obra_etapas', o.etapas.map((e,i)=>({...e, ordem:i+1}))); toast('Etapas renumeradas'); }
  async function ciclo(e){ const ix=STATUS_ETAPA.findIndex(s=>s[0]===e.status); const k=STATUS_ETAPA[(ix+1)%3][0]; await store.put('obra_etapas',{...e,status:k,progresso:k==='concluida'?100:k==='a_fazer'?0:Math.max(10,num(e.progresso)%100)}); }
  const nova = () => setEdit({nome:'', ordem:(o.etapas.length?Math.max(...o.etapas.map(e=>e.ordem||0)):0)+1, status:'a_fazer', progresso:0, orcamento:0, inicio:'', fim:'', responsavelId:'', obs:''});
  return <>
    <div className="row" style={{marginBottom:14}}>
      <div><h1>Etapas da reforma</h1><div className="sub" style={{margin:0}}>{o.etapas.length} etapa(s) · andamento {Math.round(o.prog)}% · orçado {brl(o.orcEtapas)} · gasto {brl(o.total)}</div></div><div className="sp"/>
      {o.etapas.length>0 && <button className="btn" onClick={renumerar} title="Refaz a numeração 1, 2, 3… na ordem atual">🔢 Renumerar</button>}
      <button className="btn" onClick={carregarSugeridas}>📋 {o.etapas.length?'Acrescentar':'Carregar'} etapas sugeridas</button>
      <button className="btn pri" onClick={nova}>＋ Nova etapa</button>
    </div>
    {!o.etapas.length && <div className="card empty">Nenhuma etapa ainda. Use <b>“Carregar etapas sugeridas”</b> para começar com a lista padrão de uma reforma (projeto, demolição, garagem, elétrica, hidráulica, pisos, pintura…) e ajuste depois.</div>}
    {o.etapas.map((e,i)=>{ const st=STATUS_ETAPA.find(s=>s[0]===e.status)||STATUS_ETAPA[0]; const gs=o.gastoEtapa[e.id]||0, orc=num(e.orcamento); const resp=o.profs.find(p=>p.id===e.responsavelId);
      return <div key={e.id} className={'etapa '+(e.status||'a_fazer')}>
        <div className="num">{e.status==='concluida'?'✓':e.ordem}</div>
        <div style={{flex:1,minWidth:0}}>
          <div className="row" style={{gap:8}}><b style={{fontSize:15}}>{e.nome}</b><button className={'pill '+st[2]} style={{border:0,cursor:'pointer'}} title="Clique para mudar o status" onClick={()=>ciclo(e)}>{st[1]}</button>
            {(e.inicio||e.fim)&&<span className="small muted">📅 {e.inicio?dataBR(e.inicio):'?'} → {e.fim?dataBR(e.fim):'?'}{e.status!=='concluida'&&e.fim&&diasAte(e.fim)<0?' (atrasada)':''}</span>}
            {resp&&<span className="small muted">👷 {resp.nome}</span>}</div>
          <div className="row small" style={{marginTop:6,gap:14}}>
            <span style={{minWidth:150}}><span className="muted">Andamento</span> <b>{progEtapa(e)}%</b><div className="prog" style={{marginTop:3}}><i style={{width:progEtapa(e)+'%',background:e.status==='concluida'?'var(--ok)':'var(--accent)'}}/></div></span>
            <span style={{cursor:'pointer'}} onClick={()=>onFiltro({etapa:e.id})}><span className="muted">Gasto</span> <b>{brl(gs)}</b>{orc>0&&<> <span className="muted">de {brl(orc)}</span> <span className={gs>orc?'m-bad':'muted'}>({pct(gs/orc)})</span></>}</span>
          </div>
          {e.obs&&<div className="small muted" style={{marginTop:4}}>{e.obs}</div>}
        </div>
        <div style={{whiteSpace:'nowrap'}}>
          <button className="ib" title="Lançar gasto nesta etapa" onClick={()=>onNovoGasto({etapaId:e.id})}>＋💲</button>
          <ClipBtn n={nAnexos[e.id]} title="Fotos e documentos da etapa" onClick={()=>onAnexos({titulo:`📷 ${e.nome}`, subtitulo:'Fotos do andamento, projetos e documentos desta etapa', filtro:d=>d.etapaId===e.id, metaBase:{modulo:'obra', etapaId:e.id}})}/>
          <button className="ib" title="Subir" disabled={i===0} onClick={()=>mover(i,-1)}>↑</button><button className="ib" title="Descer" disabled={i===o.etapas.length-1} onClick={()=>mover(i,1)}>↓</button>
          <button className="ib" title="Editar" onClick={()=>setEdit(e)}>✏️</button>
        </div>
      </div>; })}
    {edit && <Modal title={edit.id?'Editar etapa':'Nova etapa'} onClose={()=>setEdit(null)}><EtapaForm e={edit} profs={o.profs} onSalvar={salvar} onExcluir={edit.id?()=>excluir(edit):null}/></Modal>}
  </>;
}

/* ---------- gastos ---------- */
function ObraGastos({dados, filtro, onEditar, onNovoGasto, onAnexos}){
  const o = calcObra(dados);
  const [q,setQ]=useState(''); const [st,setSt]=useState(filtro?.st||'todos'); const [cat,setCat]=useState(filtro?.cat||'todas');
  const [et,setEt]=useState(filtro?.etapa||'todas'); const [pf,setPf]=useState(filtro?.prof||'todos');
  useEffect(()=>{ if(!filtro) return; setSt(filtro.st||'todos'); setCat(filtro.cat||'todas'); setEt(filtro.etapa||'todas'); setPf(filtro.prof||'todos'); },[filtro]);
  const nAnexos = useMemo(()=>contaAnexos(dados.pessoal_docs,'gastoId'),[dados.pessoal_docs]);
  const nomeEtapa = id => { const e=o.etapas.find(x=>x.id===id); return e?`${e.ordem}. ${e.nome}`:''; };
  const nomeProf = id => o.profs.find(x=>x.id===id)?.nome || '';
  const lista = o.gastos.filter(g=>(st==='todos'||(st==='pago'?g.pago:!g.pago)) && (cat==='todas'||g.categoria===cat) && (et==='todas'||(et==='—'?!g.etapaId:g.etapaId===et)) && (pf==='todos'||g.profissionalId===pf)
      && casaBusca([g.descricao,g.fornecedor,g.categoria,g.nf,g.obs,nomeProf(g.profissionalId),nomeEtapa(g.etapaId),dataBR(g.data)],q))
    .sort((a,b)=>(b.data||'').localeCompare(a.data||'')||(b.criadoEm||0)-(a.criadoEm||0));
  const tot = lista.reduce((a,g)=>({t:a.t+num(g.valor), p:a.p+(g.pago?num(g.valor):0)}),{t:0,p:0});
  async function togglePago(g){ const p=!g.pago; await store.put('obra_gastos',{...g,pago:p,dataPagamento:p?hoje():'',vencimento:g.vencimento||(p?'':hoje())}); toast(p?'Marcado como pago ✅':'Voltou para a pagar ⏳'); }
  async function excluir(g){ if(confirm(`Excluir "${g.descricao}" (${brl(g.valor)})?`)){ await store.del('obra_gastos',g.id); toast('Gasto excluído'); } }
  async function duplicar(g){ await store.put('obra_gastos',{...g,id:uid(),data:hoje(),dataPagamento:g.pago?hoje():'',nf:'',criadoEm:Date.now()}); toast('Gasto duplicado com a data de hoje'); }
  function exportar(){
    const rows = lista.map(g=>({'Data':dataBR(g.data),'Descrição':g.descricao,'Categoria':g.categoria,'Etapa':nomeEtapa(g.etapaId),'Profissional':nomeProf(g.profissionalId),'Fornecedor':g.fornecedor||'','Qtd':num(g.qtd),'Unidade':g.unidade||'','Valor unitário':num(g.valorUnit),'Total':num(g.valor),'Situação':g.pago?'Pago':'A pagar','Pago em':dataBR(g.dataPagamento),'Vencimento':dataBR(g.vencimento),'Forma de pagamento':g.formaPgto||'','NF / recibo':g.nf||'','Obs':g.obs||''}));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Gastos');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(o.etapas.map(e=>({'Ordem':e.ordem,'Etapa':e.nome,'Status':(STATUS_ETAPA.find(s=>s[0]===e.status)||STATUS_ETAPA[0])[1],'Andamento %':progEtapa(e),'Orçado':num(e.orcamento),'Gasto':o.gastoEtapa[e.id]||0,'Início':dataBR(e.inicio),'Término':dataBR(e.fim)}))), 'Etapas');
    XLSX.writeFile(wb, `reforma-gastos-${hoje()}.xlsx`);
  }
  const Pill = ({g}) => <button className={'pill '+(g.pago?'p-ok':(g.vencimento&&diasAte(g.vencimento)<0?'p-bad':'p-warn'))} style={{border:0,cursor:'pointer'}} onClick={e=>{e.stopPropagation();togglePago(g);}} title={g.pago?'Clique para voltar para “a pagar”':'Clique quando pagar'}>{g.pago?'✅ Pago':g.vencimento&&diasAte(g.vencimento)<0?'⚠ Vencido':'⏳ A pagar'}</button>;
  const anexos = g => onAnexos({titulo:`📎 ${g.descricao}`, subtitulo:`${dataBR(g.data)} · ${brl(g.valor)}${g.nf?` · NF/recibo ${g.nf}`:''}`, filtro:d=>d.gastoId===g.id, metaBase:{modulo:'obra', gastoId:g.id}, textoEnvio:`Comprovante: ${g.descricao} — ${brl(g.valor)}`});
  return <>
    <div className="row" style={{marginBottom:10}}>
      <div><h1>Gastos da obra</h1><div className="sub" style={{margin:0}}>{lista.length} lançamento(s) · total <b>{brl(tot.t)}</b> · pago {brl(tot.p)} · a pagar <b style={{color:'var(--warn)'}}>{brl(tot.t-tot.p)}</b></div></div><div className="sp"/>
      <input className="f" style={{maxWidth:240}} placeholder="🔍 Descrição, loja, profissional…" value={q} onChange={e=>setQ(e.target.value)}/>
      <button className="btn" onClick={exportar}>⬇ Excel</button><button className="btn pri" onClick={()=>onNovoGasto({etapaId:et!=='todas'&&et!=='—'?et:'', profissionalId:pf!=='todos'?pf:''})}>＋ Novo gasto</button>
    </div>
    <div className="row" style={{marginBottom:12}}>
      <div className="chips">{[['todos','Todos'],['pago','✅ Pagos'],['apagar','⏳ A pagar']].map(([k,l])=><button key={k} className={'chip'+(st===k?' on':'')} onClick={()=>setSt(k)}>{l}</button>)}</div>
      <select className="f" style={{width:'auto'}} value={cat} onChange={e=>setCat(e.target.value)}><option value="todas">Todas as categorias</option>{CATS_OBRA.map(([c])=><option key={c}>{c}</option>)}</select>
      <select className="f" style={{width:'auto',maxWidth:260}} value={et} onChange={e=>setEt(e.target.value)}><option value="todas">Todas as etapas</option><option value="—">Sem etapa</option>{o.etapas.map(e=><option key={e.id} value={e.id}>{e.ordem}. {e.nome}</option>)}</select>
      <select className="f" style={{width:'auto'}} value={pf} onChange={e=>setPf(e.target.value)}><option value="todos">Todos os profissionais</option>{o.profs.map(p=><option key={p.id} value={p.id}>{p.nome}</option>)}</select>
      {(st!=='todos'||cat!=='todas'||et!=='todas'||pf!=='todos'||q)&&<a href="#" className="small" onClick={e=>{e.preventDefault();setSt('todos');setCat('todas');setEt('todas');setPf('todos');setQ('');}}>limpar filtros</a>}
    </div>
    <div className="card desk" style={{padding:6}}><div className="scroll"><table>
      <thead><tr><th>Situação</th><th>Data</th><th>Descrição</th><th>Categoria</th><th>Etapa</th><th>Profissional / loja</th><th className="n">Qtd × unit.</th><th className="n">Total</th><th></th></tr></thead>
      <tbody>{lista.map(g=><tr key={g.id}>
        <td><Pill g={g}/>{!g.pago&&g.vencimento&&<div className="small muted" style={{marginTop:2}}>vence {dataBR(g.vencimento)}</div>}</td>
        <td>{dataBR(g.data)}</td>
        <td title={g.obs||''}><b>{g.descricao}</b>{g.nf&&<div className="small muted">NF/recibo {g.nf}</div>}</td>
        <td><span style={{color:corCatObra(g.categoria)}}>●</span> {g.categoria}</td>
        <td className="small">{nomeEtapa(g.etapaId)||<span className="muted">—</span>}</td>
        <td className="small">{[nomeProf(g.profissionalId), g.fornecedor].filter(Boolean).join(' · ')||<span className="muted">—</span>}</td>
        <td className="n small">{num(g.qtd)!==1?`${String(g.qtd).replace('.',',')} ${g.unidade||''} × ${brl(g.valorUnit)}`:<span className="muted">—</span>}</td>
        <td className="n"><b>{brl(g.valor)}</b></td>
        <td style={{whiteSpace:'nowrap'}}><ClipBtn n={nAnexos[g.id]} title="Comprovantes / fotos" onClick={()=>anexos(g)}/><button className="ib" title="Editar" onClick={()=>onEditar(g)}>✏️</button><button className="ib" title="Duplicar" onClick={()=>duplicar(g)}>⧉</button><button className="ib" title="Excluir" onClick={()=>excluir(g)}>🗑️</button></td>
      </tr>)}</tbody>
      {lista.length>0&&<tfoot><tr style={{fontWeight:700}}><td colSpan="7">Total ({lista.length})</td><td className="n">{brl(tot.t)}</td><td/></tr></tfoot>}
    </table></div>{!lista.length&&<div className="empty">Nenhum gasto encontrado.</div>}</div>
    <div className="mcards">{lista.map(g=><div className="mc" key={g.id} onClick={()=>onEditar(g)}>
      <div className="r1"><span>{g.descricao}</span><span>{brl(g.valor)}</span></div>
      <div className="r2"><span>{dataBR(g.data)} · <span style={{color:corCatObra(g.categoria)}}>●</span> {g.categoria}{nomeProf(g.profissionalId)?` · ${nomeProf(g.profissionalId)}`:''}</span></div>
      <div className="r2"><span className="small">{nomeEtapa(g.etapaId)}</span><span><Pill g={g}/> <ClipBtn n={nAnexos[g.id]} onClick={()=>anexos(g)}/></span></div>
    </div>)}{!lista.length&&<div className="empty">Nenhum gasto encontrado.</div>}</div>
  </>;
}

/* ---------- profissionais ---------- */
function ProfForm({p, onSalvar, onExcluir}){
  const [x,setX]=useState({...p}); const set=(k,v)=>setX(o=>({...o,[k]:v}));
  return <form onSubmit={e=>{e.preventDefault(); if(!x.nome.trim()) return toast('Informe o nome'); onSalvar({...x,nome:x.nome.trim(),valor:num(x.valor)});}}>
    <div className="fg">
      <div className="c2"><label className="lb">Nome</label><input className="f" autoFocus value={x.nome} onChange={e=>set('nome',e.target.value)}/></div>
      <div className="c2"><label className="lb">Função</label><select className="f" value={x.funcao} onChange={e=>set('funcao',e.target.value)}>{FUNCOES_OBRA.map(f=><option key={f}>{f}</option>)}</select></div>
      <div className="c2"><label className="lb">Telefone / WhatsApp</label><input className="f" inputMode="tel" value={x.telefone||''} onChange={e=>set('telefone',e.target.value)} placeholder="(11) 9…"/></div>
      <div className="c2"><label className="lb">Chave Pix</label><input className="f" value={x.pix||''} onChange={e=>set('pix',e.target.value)}/></div>
      <div className="c2"><label className="lb">Forma de cobrança</label><div className="chips">{COBRANCA_OBRA.map(c=><button type="button" key={c} className={'chip'+(x.cobranca===c?' on':'')} onClick={()=>set('cobranca',c)}>{c}</button>)}</div></div>
      <div className="c2"><label className="lb">Valor combinado {x.cobranca==='Diária'?'(por dia)':x.cobranca==='Por m²'?'(por m²)':x.cobranca==='Por hora'?'(por hora)':''}</label><Money value={x.valor} onChange={v=>set('valor',v)} placeholder="0,00"/></div>
      <div className="c4"><label className="lb">Situação na obra</label><div className="chips">
        <button type="button" className={'chip'+(x.ativo!==false?' on':'')} onClick={()=>set('ativo',true)}>✅ Trabalhando na obra</button>
        <button type="button" className={'chip'+(x.ativo===false?' on':'')} onClick={()=>set('ativo',false)}>⏸ Fora da obra (some da lista de diárias)</button></div></div>
      <div className="c4"><label className="lb">Observações (serviços combinados, documentos, indicação…)</label><textarea className="f" rows="2" value={x.obs||''} onChange={e=>set('obs',e.target.value)}/></div>
    </div>
    <div className="row" style={{marginTop:16}}>{onExcluir&&<button type="button" className="btn danger" onClick={onExcluir}>Excluir</button>}<div className="sp"/><button className="btn pri">Salvar</button></div>
  </form>;
}
function ObraProfissionais({dados, onFiltro, onNovoGasto, onAnexos}){
  const o = calcObra(dados); const [edit,setEdit]=useState(null); const [q,setQ]=useState('');
  const nAnexos = useMemo(()=>contaAnexos(dados.pessoal_docs,'profissionalId'),[dados.pessoal_docs]);
  const lista = [...o.profs].filter(p=>casaBusca([p.nome,p.funcao,p.telefone,p.obs],q)).sort((a,b)=>a.funcao.localeCompare(b.funcao)||a.nome.localeCompare(b.nome));
  const tot = id => { const gs=o.gastos.filter(g=>g.profissionalId===id); return {n:gs.length, pago:gs.filter(g=>g.pago).reduce((a,g)=>a+num(g.valor),0), aPagar:gs.filter(g=>!g.pago).reduce((a,g)=>a+num(g.valor),0), ult:gs.map(g=>g.data).sort().pop()}; };
  async function salvar(x){ await store.put('obra_profissionais',{...x,id:x.id||uid(),criadoEm:x.criadoEm||Date.now()}); setEdit(null); toast('Profissional salvo'); }
  async function excluir(x){ const n=o.gastos.filter(g=>g.profissionalId===x.id).length; if(!confirm(`Excluir ${x.nome}?${n?`\n\n${n} gasto(s) ligados a ele continuam lançados, mas sem o nome.`:''}`)) return; await store.del('obra_profissionais',x.id); setEdit(null); toast('Profissional excluído'); }
  const zap = t => { const d=String(t||'').replace(/\D/g,''); return d.length>=10 ? 'https://wa.me/'+(d.length<=11?'55'+d:d) : null; };
  return <>
    <div className="row" style={{marginBottom:14}}>
      <div><h1>Profissionais e fornecedores</h1><div className="sub" style={{margin:0}}>Pedreiro, ajudante, arquiteto, eletricista, lojas de material… · {o.profs.length} cadastrado(s)</div></div><div className="sp"/>
      <input className="f" style={{maxWidth:220}} placeholder="🔍 Buscar…" value={q} onChange={e=>setQ(e.target.value)}/>
      <button className="btn pri" onClick={()=>setEdit({nome:'',funcao:'Pedreiro',telefone:'',pix:'',cobranca:'Diária',valor:0,obs:''})}>＋ Novo profissional</button>
    </div>
    {!lista.length && <div className="card empty">Nenhum profissional cadastrado.</div>}
    <div className="docs">{lista.map(p=>{ const t=tot(p.id); const w=zap(p.telefone);
      return <div key={p.id} className="doc">
        <div className="hd"><span className="mi" style={{background:'#2f6fb3'}}>👷</span><div style={{flex:1,minWidth:0}}><div className="nm">{p.nome}</div><div className="mt">{p.funcao}{p.cobranca&&p.cobranca!=='—'?` · ${p.cobranca}${num(p.valor)?` ${brl(p.valor)}`:''}`:''}</div></div>
          <button className="ib" onClick={()=>setEdit(p)}>✏️</button></div>
        <div className="small" style={{display:'grid',gap:3}}>
          {p.telefone&&<div>📞 <a href={'tel:'+p.telefone.replace(/[^\d+]/g,'')}>{p.telefone}</a>{w&&<> · <a href={w} target="_blank" rel="noopener">WhatsApp</a></>}</div>}
          {p.pix&&<div>💠 Pix: <b>{p.pix}</b> <a href="#" onClick={e=>{e.preventDefault();navigator.clipboard?.writeText(p.pix).then(()=>toast('Chave Pix copiada'));}}>copiar</a></div>}
          {p.obs&&<div className="muted">{p.obs}</div>}
        </div>
        <div className="row small" style={{justifyContent:'space-between',borderTop:'1px solid var(--line)',paddingTop:8,cursor:'pointer'}} onClick={()=>onFiltro({prof:p.id})}>
          <span>{t.n} lançamento(s){t.ult?` · último ${dataBR(t.ult)}`:''}</span><span><b className="m-ok">{brl(t.pago)}</b>{t.aPagar>0&&<> · <b className="m-warn">{brl(t.aPagar)} a pagar</b></>}</span></div>
        <div className="row" style={{gap:6}}><button className="btn sm pri" onClick={()=>onNovoGasto({profissionalId:p.id})}>＋ Lançar {p.cobranca==='Diária'?'diária':'pagamento'}</button>
          <ClipBtn n={nAnexos[p.id]} title="Contrato, orçamento, documentos" onClick={()=>onAnexos({titulo:`📎 ${p.nome}`, subtitulo:'Orçamentos, contratos, recibos e documentos', filtro:d=>d.profissionalId===p.id, metaBase:{modulo:'obra', profissionalId:p.id}})}/></div>
      </div>; })}</div>
    {edit && <Modal title={edit.id?'Editar profissional':'Novo profissional'} onClose={()=>setEdit(null)}><ProfForm p={edit} onSalvar={salvar} onExcluir={edit.id?()=>excluir(edit):null}/></Modal>}
  </>;
}

/* ---------- diárias: lançamento rápido dia a dia + quadro da semana + acerto ---------- */
function AcertoDiarias({p, diarias, onClose}){
  const abertas = diarias.filter(g=>g.profissionalId===p.id && !g.pago).sort((a,b)=>(a.data||'').localeCompare(b.data||''));
  const [sel,setSel]=useState(()=>new Set(abertas.map(g=>g.id)));
  const [dataPg,setDataPg]=useState(hoje()); const [forma,setForma]=useState('Pix');
  const esc = abertas.filter(g=>sel.has(g.id));
  const total = r2(esc.reduce((a,g)=>a+num(g.valor),0)), dias = esc.reduce((a,g)=>a+num(g.qtd||1),0);
  const resumo = esc.length ? `${p.nome} — diárias de ${dataBR(esc[0].data)} a ${dataBR(esc[esc.length-1].data)}: ${fmtDias(dias)} = ${brl(total)}\n`+esc.map(g=>`• ${diaSem(g.data)} ${dataBR(g.data)} — ${fmtDias(num(g.qtd||1))} ${brl(g.valor)}`).join('\n') : '';
  const tel = String(p.telefone||'').replace(/\D/g,''); const zap = tel.length>=10 ? `https://wa.me/${tel.length<=11?'55'+tel:tel}?text=${encodeURIComponent(resumo)}` : null;
  const tg = id => setSel(o=>{ const n=new Set(o); n.has(id)?n.delete(id):n.add(id); return n; });
  async function pagar(){ if(!esc.length) return toast('Selecione as diárias');
    await store.putMany('obra_gastos', esc.map(g=>({...g, pago:true, dataPagamento:dataPg, formaPgto:forma})));
    toast(`✅ ${fmtDias(dias)} de ${p.nome} pagos — ${brl(total)}`); onClose(); }
  return <Modal title={`💰 Acertar diárias — ${p.nome}`} onClose={onClose}>
    {!abertas.length ? <div className="empty">Nenhuma diária em aberto para {p.nome}. 🎉</div> : <>
      <div className="row small" style={{marginBottom:6}}><span className="muted">{abertas.length} diária(s) em aberto</span><div className="sp"/>
        <a href="#" onClick={e=>{e.preventDefault();setSel(new Set(sel.size===abertas.length?[]:abertas.map(g=>g.id)));}}>{sel.size===abertas.length?'desmarcar todas':'marcar todas'}</a></div>
      <div style={{maxHeight:260,overflow:'auto',border:'1px solid var(--line)',borderRadius:10}}>{abertas.map(g=><label key={g.id} className="row small" style={{padding:'8px 10px',borderBottom:'1px solid #f0f2f6',cursor:'pointer',flexWrap:'nowrap'}}>
        <input type="checkbox" checked={sel.has(g.id)} onChange={()=>tg(g.id)}/><span style={{width:38}} className="muted">{diaSem(g.data)}</span><span>{dataBR(g.data)}</span><span className="muted">{fmtDias(num(g.qtd||1))}</span><div className="sp"/><b>{brl(g.valor)}</b></label>)}</div>
      <div className="calc" style={{margin:'12px 0',padding:'10px 14px'}}><div className="small" style={{opacity:.7}}>TOTAL A PAGAR · {fmtDias(dias)}</div><div className="big" style={{fontSize:24}}>{brl(total)}</div></div>
      {p.pix && <div className="small" style={{marginBottom:10}}>💠 Pix: <b>{p.pix}</b> <a href="#" onClick={e=>{e.preventDefault();navigator.clipboard?.writeText(p.pix).then(()=>toast('Chave Pix copiada'));}}>copiar</a></div>}
      <div className="fg"><div className="c2"><label className="lb">Pago em</label><input className="f" type="date" value={dataPg} onChange={e=>setDataPg(e.target.value)}/></div>
        <div className="c2"><label className="lb">Forma</label><div className="chips">{['Pix','Dinheiro','Transferência'].map(x=><button type="button" key={x} className={'chip'+(forma===x?' on':'')} onClick={()=>setForma(x)}>{x}</button>)}</div></div></div>
      <div className="row" style={{marginTop:14,gap:6}}>
        <button className="btn sm" onClick={()=>navigator.clipboard?.writeText(resumo).then(()=>toast('Resumo copiado'))}>📋 Copiar resumo</button>
        {zap && <a className="btn sm" href={zap} target="_blank" rel="noopener">💬 WhatsApp</a>}
        <div className="sp"/><button className="btn pri" onClick={pagar}>✅ Marcar {brl(total)} como pago</button></div>
    </>}
  </Modal>;
}
function ObraDiarias({dados, onEditar}){
  const o = calcObra(dados);
  const [data,setData] = useState(hoje());
  const [semana,setSemana] = useState(()=>inicioSemana(hoje()));
  const [etapaId,setEtapaId] = useState(()=>{ try{ return localStorage.getItem('cw-diaria-etapa')||''; }catch(e){ return ''; } });
  const [jaPago,setJaPago] = useState(false);
  const [acerto,setAcerto] = useState(null); const [prof,setProf] = useState(null);
  useEffect(()=>{ try{ localStorage.setItem('cw-diaria-etapa', etapaId); }catch(e){} },[etapaId]);
  const diarias = o.gastos.filter(ehDiaria);
  const equipe = equipeDiaria(o.profs);
  const dias = Array.from({length:7},(_,i)=>addDias(semana,i));
  const naSemana = diarias.filter(g=>g.data>=dias[0] && g.data<=dias[6]);
  const linhas = [...equipe, ...o.profs.filter(p=>!equipe.includes(p) && naSemana.some(g=>g.profissionalId===p.id))];
  const doDia = (pid,d) => diarias.filter(g=>g.profissionalId===pid && g.data===d);
  const qtdDia = (pid,d) => doDia(pid,d).reduce((a,g)=>a+num(g.qtd||1),0);
  const extra = () => ({etapaId, pago:jaPago, dataPagamento:'', formaPgto:jaPago?'Pix':''});

  async function lancar(p, qtd, d=data){
    if(!num(p.valor)){ toast(`Defina o valor da diária de ${p.nome}`); return setProf(p); }
    await store.put('obra_gastos', {...fazDiaria(p, d, qtd, extra()), dataPagamento: jaPago?d:''});
    toast(`✔ ${qtd===1?'Diária':'½ diária'} de ${p.nome} — ${diaSem(d)} ${dataBR(d)} · ${brl(qtd*num(p.valor))}`);
  }
  async function lancarTodos(){
    const pend = equipe.filter(p=>num(p.valor) && !qtdDia(p.id,data));
    if(!pend.length) return toast(equipe.some(p=>!num(p.valor)) ? 'Defina o valor da diária no cadastro' : 'Todos já lançados neste dia');
    await store.putMany('obra_gastos', pend.map((p,i)=>({...fazDiaria(p, data, 1, extra()), id:uid()+i, dataPagamento: jaPago?data:''})));
    toast(`✔ ${pend.length} diária(s) lançadas — ${diaSem(data)} ${dataBR(data)}`);
  }
  async function remover(p, d){
    const gs = doDia(p.id,d); if(!gs.length) return;
    if(gs.some(g=>g.pago) && !confirm(`A diária de ${p.nome} em ${dataBR(d)} já está paga. Remover mesmo assim?`)) return;
    for (const g of gs) await store.del('obra_gastos', g.id);
    toast(`Diária de ${p.nome} em ${dataBR(d)} removida`);
  }
  // toque no quadro: vazio → dia inteiro → ½ dia → vazio
  async function celula(p, d){
    const gs = doDia(p.id,d), q = qtdDia(p.id,d);
    if(!gs.length) return lancar(p, 1, d);
    if(gs.length===1 && q===1){ if(gs[0].pago && !confirm('Esta diária já está paga. Mudar para ½ dia?')) return;
      return store.put('obra_gastos', {...gs[0], qtd:0.5, valor:r2(0.5*num(gs[0].valorUnit))}); }
    if(gs.length===1 && q===0.5) return remover(p, d);
    onEditar(gs[0]);   // lançamentos com várias diárias juntas: abre para editar
  }
  async function salvaProf(x){ await store.put('obra_profissionais', {...x, id:x.id||uid(), criadoEm:x.criadoEm||Date.now()}); setProf(null); toast('Profissional salvo'); }

  const semDias = naSemana.reduce((a,g)=>a+num(g.qtd||1),0), semValor = naSemana.reduce((a,g)=>a+num(g.valor),0);
  const abertas = diarias.filter(g=>!g.pago);
  const pagoTotal = diarias.filter(g=>g.pago).reduce((a,g)=>a+num(g.valor),0);
  const ehHoje = data===hoje();
  const celTxt = q => q===0 ? '' : q===1 ? '✓' : q===0.5 ? '½' : String(r2(q)).replace('.',',');
  return <>
    <div className="row" style={{marginBottom:12}}>
      <div><h1>Diárias</h1><div className="sub" style={{margin:0}}>Pedreiro, ajudante e equipe — lance cada dia com um toque e acerte no fim da semana</div></div><div className="sp"/>
      <button className="btn" onClick={()=>setProf({nome:'',funcao:'Ajudante',telefone:'',pix:'',cobranca:'Diária',valor:0,obs:'',ativo:true})}>＋ Pedreiro / ajudante</button>
    </div>

    <div className="card" style={{borderTop:'4px solid var(--accent)'}}>
      <div className="row" style={{marginBottom:6}}>
        <h2 style={{margin:0}}>📅 Lançar dia</h2><div className="sp"/>
        <div className="chips"><button className={'chip'+(data===addDias(hoje(),-1)?' on':'')} onClick={()=>setData(addDias(hoje(),-1))}>Ontem</button><button className={'chip'+(ehHoje?' on':'')} onClick={()=>setData(hoje())}>Hoje</button></div>
        <input className="f" type="date" style={{width:'auto'}} value={data} onChange={e=>e.target.value&&setData(e.target.value)}/>
      </div>
      <div className="small muted" style={{marginBottom:4}}>{new Date(data+'T12:00:00').toLocaleDateString('pt-BR',{weekday:'long', day:'numeric', month:'long'})}{ehHoje?' (hoje)':''}</div>
      {!equipe.length && <div className="empty" style={{padding:14}}>Nenhum pedreiro ou ajudante cadastrado. <a href="#" onClick={e=>{e.preventDefault();setProf({nome:'',funcao:'Pedreiro',telefone:'',pix:'',cobranca:'Diária',valor:0,obs:'',ativo:true});}}>Cadastrar agora</a></div>}
      {equipe.map(p=>{ const q=qtdDia(p.id,data); const pg=doDia(p.id,data).some(g=>g.pago);
        return <div key={p.id} className="drow">
          <span className="mi" style={{background:q?'var(--ok)':'#2f6fb3',width:34,height:34,fontSize:16}}>{q?'✓':'👷'}</span>
          <div style={{flex:1,minWidth:0}}><b>{p.nome}</b><div className="small muted">{p.funcao} · {num(p.valor)?`${brl(p.valor)}/dia`:<a href="#" onClick={e=>{e.preventDefault();setProf(p);}}>definir valor da diária</a>}</div></div>
          {q>0 ? <><span className={'pill '+(pg?'p-ok':'p-warn')}>{q===1?'✓ Dia lançado':q===0.5?'✓ ½ dia':`✓ ${fmtDias(q)}`} · {brl(doDia(p.id,data).reduce((a,g)=>a+num(g.valor),0))}</span>
                   <button className="ib" title="Desfazer" onClick={()=>remover(p,data)}>✕</button></>
               : <><button className="btn sm" title="Meia diária" onClick={()=>lancar(p,0.5)}>½</button><button className="btn pri" onClick={()=>lancar(p,1)}>＋ Dia</button></>}
        </div>; })}
      {equipe.length>0 && <div className="row" style={{marginTop:12,gap:8}}>
        <select className="f" style={{width:'auto',maxWidth:260}} value={etapaId} onChange={e=>setEtapaId(e.target.value)} title="Etapa em que estão trabalhando"><option value="">Etapa: — sem etapa —</option>{o.etapas.map(e=><option key={e.id} value={e.id}>Etapa: {e.ordem}. {e.nome}</option>)}</select>
        <div className="chips"><button className={'chip'+(!jaPago?' on':'')} onClick={()=>setJaPago(false)}>⏳ Pagar no acerto</button><button className={'chip'+(jaPago?' on':'')} onClick={()=>setJaPago(true)}>✅ Pago no dia</button></div>
        <div className="sp"/>
        {equipe.length>1 && <button className="btn dark" onClick={lancarTodos}>✔ Lançar todos ({equipe.filter(p=>num(p.valor) && !qtdDia(p.id,data)).length})</button>}
      </div>}
    </div>

    <div className="kgrid">
      <Kpi l="Dias na semana" v={fmtDias(semDias).replace(' dias','').replace(' dia','')} sub={`${dataBR(dias[0]).slice(0,5)} a ${dataBR(dias[6]).slice(0,5)}`}/>
      <Kpi l="Custo da semana" v={brl(semValor)}/>
      <Kpi l={`⏳ A pagar (${fmtDias(abertas.reduce((a,g)=>a+num(g.qtd||1),0))})`} v={brl(abertas.reduce((a,g)=>a+num(g.valor),0))} cor="var(--warn)"/>
      <Kpi l="✅ Já pago em diárias" v={brl(pagoTotal)} cor="var(--ok)"/>
    </div>

    <div className="card">
      <div className="row" style={{marginBottom:8}}><h2 style={{margin:0}}>Quadro da semana</h2><div className="sp"/>
        <div className="mesnav"><button className="btn sm" onClick={()=>setSemana(addDias(semana,-7))}>◀</button><b style={{minWidth:120}}>{dataBR(dias[0]).slice(0,5)} – {dataBR(dias[6]).slice(0,5)}</b><button className="btn sm" onClick={()=>setSemana(addDias(semana,7))}>▶</button>
          {semana!==inicioSemana(hoje()) && <a href="#" className="small" onClick={e=>{e.preventDefault();setSemana(inicioSemana(hoje()));}}>esta semana</a>}</div></div>
      {linhas.length ? <div className="scroll"><table className="dgrid">
        <thead><tr><th><span className="dg-lbl">Profissional</span></th>{dias.map(d=><th key={d} className={'c'+(d===hoje()?' hj':'')}>{diaSem(d)}<div className="small" style={{fontWeight:400}}>{d.slice(8,10)}</div></th>)}<th className="n dg-sem">Semana</th></tr></thead>
        <tbody>{linhas.map(p=>{ const gs=naSemana.filter(g=>g.profissionalId===p.id); const sd=gs.reduce((a,g)=>a+num(g.qtd||1),0), sv=gs.reduce((a,g)=>a+num(g.valor),0);
          return <tr key={p.id}><td className="nm"><b>{p.nome.split(' ')[0]}</b><div className="small muted">{p.funcao}</div></td>
            {dias.map(d=>{ const q=qtdDia(p.id,d); const pg=q>0 && doDia(p.id,d).every(g=>g.pago);
              return <td key={d} className="c"><button className={'dcb'+(q?(pg?' pg':' on'):'')+(d===hoje()?' hj':'')} title={q?`${fmtDias(q)}${pg?' (pago)':' (a pagar)'} — toque para mudar`:'Toque para lançar a diária'} onClick={()=>celula(p,d)}>{celTxt(q)}</button></td>; })}
            <td className="n dg-sem"><b>{sd?fmtDias(sd):'—'}</b>{sv>0&&<div className="small muted">{brl(sv)}</div>}</td></tr>; })}</tbody>
        <tfoot><tr><td className="small muted">R$/dia</td>{dias.map(d=>{ const v=naSemana.filter(g=>g.data===d).reduce((a,g)=>a+num(g.valor),0); return <td key={d} className="c small">{v?brl0(v).replace(/\s?R\$\s?/,''):''}</td>; })}<td className="n dg-sem"><b>{brl(semValor)}</b></td></tr></tfoot>
      </table></div> : <div className="empty">Nenhum profissional de diária.</div>}
      <div className="small muted" style={{marginTop:8}}>Toque num quadradinho para lançar: vazio → ✓ dia inteiro → ½ dia → apagar. <span style={{color:'var(--warn)'}}>■</span> a pagar · <span style={{color:'var(--ok)'}}>■</span> pago</div>
    </div>

    <div className="card"><h2>💰 Acerto por profissional</h2>
      {linhas.length ? linhas.map(p=>{ const ab=abertas.filter(g=>g.profissionalId===p.id); const v=ab.reduce((a,g)=>a+num(g.valor),0), dd=ab.reduce((a,g)=>a+num(g.qtd||1),0);
        return <div key={p.id} className="drow"><div style={{flex:1}}><b>{p.nome}</b><div className="small muted">{ab.length?`${fmtDias(dd)} em aberto desde ${dataBR(ab.map(g=>g.data).sort()[0])}`:'tudo pago'}</div></div>
          <b style={{color:v?'var(--warn)':'var(--ok)'}}>{brl(v)}</b>
          <button className="btn sm pri" disabled={!ab.length} onClick={()=>setAcerto(p)}>💰 Acertar</button></div>; })
      : <div className="muted small">—</div>}
    </div>

    {acerto && <AcertoDiarias p={acerto} diarias={diarias} onClose={()=>setAcerto(null)}/>}
    {prof && <Modal title={prof.id?'Editar profissional':'Novo pedreiro / ajudante'} onClose={()=>setProf(null)}><ProfForm p={prof} onSalvar={salvaProf}/></Modal>}
  </>;
}

/* ---------- dados da obra ---------- */
function ObraDados({dados, onAnexos}){
  const o = calcObra(dados); const [x,setX]=useState({...o.cfg}); const set=(k,v)=>setX(c=>({...c,[k]:v}));
  const nGeral = (dados.pessoal_docs||[]).filter(d=>d.modulo==='obra'&&d.geral).length;
  async function salvar(e){ e.preventDefault(); await store.put('pessoal_config',{...x,id:'obra',orcamento:num(x.orcamento)}); toast('Dados da obra salvos'); }
  return <>
    <h1>Dados da obra</h1><div className="sub">Identificação, orçamento total e documentos gerais da reforma</div>
    <form className="card" onSubmit={salvar}><div className="fg">
      <div className="c2"><label className="lb">Nome da obra</label><input className="f" value={x.nome} onChange={e=>set('nome',e.target.value)} placeholder="Ex.: Reforma casa Arujá"/></div>
      <div className="c2"><label className="lb">Endereço</label><input className="f" value={x.endereco||''} onChange={e=>set('endereco',e.target.value)}/></div>
      <div><label className="lb">Orçamento total previsto</label><Money value={x.orcamento} onChange={v=>set('orcamento',v)} placeholder="0,00"/><div className="small muted">vazio = soma das etapas ({brl(o.orcEtapas)})</div></div>
      <div><label className="lb">Início da obra</label><input className="f" type="date" value={x.inicio||''} onChange={e=>set('inicio',e.target.value)}/></div>
      <div><label className="lb">Previsão de término</label><input className="f" type="date" value={x.previsaoFim||''} onChange={e=>set('previsaoFim',e.target.value)}/></div>
      <div/>
      <div className="c4"><label className="lb">Observações</label><textarea className="f" rows="3" value={x.obs||''} onChange={e=>set('obs',e.target.value)} placeholder="Ex.: pedidos na Prefeitura, alvará, combinados com o arquiteto…"/></div>
    </div><div className="row" style={{marginTop:14}}><div className="sp"/><button className="btn pri">Salvar</button></div></form>
    <div className="card row"><div><h2 style={{margin:0}}>📁 Documentos gerais da obra</h2><div className="small muted">Projeto, plantas, alvará, pedidos à Prefeitura, fotos do “antes”…</div></div><div className="sp"/>
      <button className="btn" onClick={()=>onAnexos({titulo:'📁 Documentos gerais da obra', filtro:d=>d.modulo==='obra'&&d.geral, metaBase:{modulo:'obra', geral:true}})}>📎 Abrir ({nGeral})</button></div>
  </>;
}

/* ---------- módulo ---------- */
function ModuloObra({aba, irAba, navSeq, dados}){
  const [novo,setNovo]=useState(null);       // null | {padrão do formulário}
  const [edit,setEdit]=useState(null);
  const [filtro,setFiltro]=useState(null);
  const [anexos,setAnexos]=useState(null);
  useEffect(()=>{ setFiltro(null); },[navSeq]);
  const verGastos = f => { setFiltro({...f, _:Date.now()}); irAba('gastos'); };
  async function salvarGasto(g, continuar, files){
    const n = {...g, id:g.id||uid(), criadoEm:g.criadoEm||Date.now()};
    await store.put('obra_gastos', n); toast(g.id?'Gasto atualizado':'Gasto salvo ✔');
    if (files?.length) { try { await anexarArquivos(files, {modulo:'obra', gastoId:n.id}, null, ANEXO_PES); toast('Gasto salvo ✔ — comprovante anexado'); } catch(e){ toast('Gasto salvo, mas o anexo falhou: '+e.message); } }
    if (!continuar){ setNovo(null); setEdit(null); }
  }
  return <>
    {aba==='painel' && <ObraPainel dados={dados} irAba={irAba} onFiltro={verGastos} onNovoGasto={()=>setNovo({})}/>}
    {aba==='diarias' && <ObraDiarias dados={dados} onEditar={setEdit}/>}
    {aba==='etapas' && <ObraEtapas dados={dados} onFiltro={verGastos} onNovoGasto={p=>setNovo(p)} onAnexos={setAnexos}/>}
    {aba==='gastos' && <ObraGastos dados={dados} filtro={filtro} onEditar={setEdit} onNovoGasto={p=>setNovo(p||{})} onAnexos={setAnexos}/>}
    {aba==='profissionais' && <ObraProfissionais dados={dados} onFiltro={verGastos} onNovoGasto={p=>setNovo(p)} onAnexos={setAnexos}/>}
    {aba==='obra' && <ObraDados dados={dados} onAnexos={setAnexos}/>}
    {aba!=='diarias' && <button className="fab" onClick={()=>setNovo({})} aria-label="Lançar gasto">+</button>}
    {novo && <Modal title="Lançar gasto da obra" wide onClose={()=>setNovo(null)}><GastoForm padrao={novo} dados={dados} onSalvar={salvarGasto} onCancel={()=>setNovo(null)}/></Modal>}
    {edit && <Modal title="Editar gasto" wide onClose={()=>setEdit(null)}><GastoForm inicial={edit} dados={dados} onSalvar={salvarGasto} onCancel={()=>setEdit(null)}/></Modal>}
    {anexos && <AnexosModal {...anexos} docs={dados.pessoal_docs} a={ANEXO_PES} onClose={()=>setAnexos(null)}/>}
  </>;
}

const MOD_OBRA = {
  id:'obra', num:2, nome:'Reforma Casa', icone:'🏗️', cor:'#2f6fb3',
  desc:'Etapas da reforma, custos da obra, profissionais e materiais',
  privado:true, colecoes:[...COLS_OBRA, 'pessoal_config', 'pessoal_docs'],
  abas: () => [['painel','Painel','📊'], ['diarias','Diárias','📅'], ['etapas','Etapas','🧱'], ['gastos','Gastos','🧾'], ['profissionais','Profissionais','👷'], ['obra','Dados da obra','⚙️']],
  abasCelular: ['painel','diarias','etapas','gastos','profissionais','obra'],
  Componente: ModuloObra,
  resumo: dados => {
    const o = calcObra(dados);
    return [
      {l:'Gasto total', v:brl(o.total)+(o.orc?` (${pct(o.total/o.orc)})`:''), aba:'gastos'},
      {l:`⏳ A pagar`, v:brl(o.aPagar), cor:o.aPagar?'var(--warn)':undefined, aba:'gastos'},
      {l:'📅 Diárias a acertar', v:brl(o.gastos.filter(g=>!g.pago&&ehDiaria(g)).reduce((a,g)=>a+num(g.valor),0)), aba:'diarias'},
      {l:'Andamento', v:o.etapas.length?`${Math.round(o.prog)}% · ${o.etapas.filter(e=>e.status==='concluida').length}/${o.etapas.length} etapas`:'etapas não cadastradas', aba:'etapas'},
    ];
  },
};
