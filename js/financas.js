/* =====================================================================
   MÓDULO 3 — PLANILHA FINANCEIRA
   Contas a pagar (avulsas, parceladas, fixas mensais) e empréstimos a
   receber (parcelas, recebimentos, saldo).
   Coleções: fin_contas, fin_emprestimos, pessoal_docs (anexos)
   ===================================================================== */
const CATS_FIN = [
  ['Casa','#2f6fb3'], ['Cartão de crédito','#d64545'], ['Financiamento / Empréstimo','#7c3aed'], ['Impostos e taxas','#6b7280'],
  ['Água / Luz / Internet','#0e9384'], ['Veículos','#f08a24'], ['Educação','#1f8a4c'], ['Saúde','#e11d74'],
  ['Seguros','#475569'], ['Empresa','#14213d'], ['Pessoal','#b26a00'], ['Outros','#94a3b8'],
];
const corCatFin = c => (CATS_FIN.find(x=>x[0]===c)||[0,'#94a3b8'])[1];
const TIPOS_CONTA = [['avulsa','Única'],['parcela','Parcelada'],['fixa','Fixa mensal']];
const r2 = v => Math.round(v*100)/100;

/* ---------- cálculos ---------- */
const contaVencida = c => c.status!=='pago' && c.vencimento && diasAte(c.vencimento)<0;
const valorConta = c => c.status==='pago' && c.valorPago!=null && c.valorPago!=='' ? num(c.valorPago) : num(c.valor);
// parcela pelo sistema Price (juros compostos)
const parcelaPrice = (pv, i, n) => n>0 ? (i>0 ? pv*i/(1-Math.pow(1+i,-n)) : pv/n) : 0;
function calcEmp(e){
  const n = Math.max(0, Math.round(num(e.totalParcelas)));
  const vp = num(e.valorParcela);
  const total = n && vp ? r2(n*vp) : (num(e.valorTotal) || num(e.valor));
  const recebido = r2((e.recebimentos||[]).reduce((a,r)=>a+num(r.valor),0));
  const saldo = Math.max(0, r2(total-recebido));
  const parcelas = (n && vp && e.primeiroVenc) ? Array.from({length:n},(_,i)=>{
    const venc = addMeses(e.primeiroVenc,i); const coberto = recebido - i*vp;
    const st = coberto>=vp-0.005 ? 'ok' : coberto>0.005 ? 'parcial' : 'aberta';
    return {i:i+1, venc, valor:vp, falta:r2(Math.max(0, vp-Math.max(0,coberto))), st, atrasada: st!=='ok' && diasAte(venc)<0};
  }) : [];
  const atrasadas = parcelas.filter(p=>p.atrasada);
  const proxima = parcelas.find(p=>p.st!=='ok') || null;
  const quitado = !!e.quitado || (total>0 && saldo<=0.005);
  const atrasoSemParcela = !parcelas.length && !quitado && e.previsao && diasAte(e.previsao)<0;
  return {n, vp, total, recebido, saldo, parcelas, atrasadas, valorAtrasado:r2(atrasadas.reduce((a,p)=>a+p.falta,0)) + (atrasoSemParcela?saldo:0), proxima, quitado};
}
// parcelas de empréstimo previstas (a receber) — para o fluxo e a agenda
function parcelasAReceber(emps){
  const out=[];
  emps.forEach(e=>{ const c=calcEmp(e); if(c.quitado) return;
    if (c.parcelas.length) c.parcelas.filter(p=>p.st!=='ok').forEach(p=>out.push({tipo:'receber', data:p.venc, valor:p.falta, desc:`${e.devedor} — parcela ${p.i}/${c.n}`, emp:e, atrasada:p.atrasada}));
    else if (c.saldo>0) out.push({tipo:'receber', data:e.previsao||'', valor:c.saldo, desc:`${e.devedor} — saldo do empréstimo`, emp:e, atrasada:!!(e.previsao&&diasAte(e.previsao)<0)});
  });
  return out;
}
function calcFin(dados){
  const contas = dados.fin_contas||[], emps = dados.fin_emprestimos||[];
  const mes = mesDe(hoje());
  const abertas = contas.filter(c=>c.status!=='pago');
  const vencidas = abertas.filter(contaVencida);
  const doMes = contas.filter(c=>mesDe(c.vencimento)===mes);
  const receber = parcelasAReceber(emps);
  const calcs = emps.map(e=>({e, c:calcEmp(e)}));
  return {
    contas, emps, mes, abertas, vencidas, receber, calcs,
    vencidoValor: vencidas.reduce((a,c)=>a+num(c.valor),0),
    mesAPagar: doMes.filter(c=>c.status!=='pago').reduce((a,c)=>a+num(c.valor),0),
    mesPago: contas.filter(c=>c.status==='pago' && mesDe(c.dataPagamento||c.vencimento)===mes).reduce((a,c)=>a+valorConta(c),0),
    mesReceber: receber.filter(r=>mesDe(r.data)===mes).reduce((a,r)=>a+r.valor,0),
    saldoReceber: calcs.reduce((a,{c})=>a+(c.quitado?0:c.saldo),0),
    recebidoTotal: calcs.reduce((a,{c})=>a+c.recebido,0),
    emprestadoAberto: calcs.filter(x=>!x.c.quitado).reduce((a,{e})=>a+num(e.valor),0),
    atrasadoReceber: calcs.reduce((a,{c})=>a+(c.quitado?0:c.valorAtrasado),0),
  };
}

/* ---------- formulário: conta a pagar ---------- */
function ContaForm({inicial, padrao={}, contas, onSalvar, onCancel}){
  const credores = useMemo(()=>[...new Set(contas.map(c=>c.credor).filter(Boolean))].sort(),[contas]);
  const cats = useMemo(()=>[...new Set([...CATS_FIN.map(c=>c[0]), ...contas.map(c=>c.categoria).filter(Boolean)])],[contas]);
  const novo = () => ({descricao:'', credor:'', categoria:'Casa', vencimento:hoje(), valor:'', tipo:'avulsa', vezes:1, status:'aberto', dataPagamento:'', valorPago:'', formaPgto:'Pix', obs:'', ...padrao});
  const [c,setC] = useState(()=> inicial ? {...inicial} : novo());
  const [files,setFiles]=useState([]); const fRef=useRef();
  const set = (k,v) => setC(o=>({...o,[k]:v}));
  const vezes = c.tipo==='avulsa' ? 1 : Math.max(1, Math.round(num(c.vezes)));
  function salvar(e, continuar){
    e && e.preventDefault();
    if(!c.descricao.trim()) return toast('Descreva a conta');
    if(!num(c.valor)) return toast('Informe o valor');
    if(!c.vencimento) return toast('Informe o vencimento');
    const base = {...c, descricao:c.descricao.trim(), credor:(c.credor||'').trim(), valor:num(c.valor),
      dataPagamento: c.status==='pago' ? (c.dataPagamento||hoje()) : '', valorPago: c.status==='pago' && c.valorPago!=='' && c.valorPago!=null ? num(c.valorPago) : null};
    delete base.vezes;
    onSalvar(base, inicial ? 1 : vezes, continuar, files);
    setFiles([]);
    if (continuar) setC(o=>({...novo(), vencimento:o.vencimento, categoria:o.categoria}));
  }
  return <form onSubmit={salvar}>
    <div className="fg">
      <div className="c2"><label className="lb">Descrição</label><input className="f" autoFocus={!inicial} value={c.descricao} onChange={e=>set('descricao',e.target.value)} placeholder="Ex.: IPTU, fatura do cartão, prestação do carro…"/></div>
      <div className="c2"><label className="lb">Credor / a quem pagar</label><input className="f" list="dl-cred" value={c.credor||''} onChange={e=>set('credor',e.target.value)}/><datalist id="dl-cred">{credores.map(x=><option key={x} value={x}/>)}</datalist></div>
      <div className="c4"><label className="lb">Categoria</label><div className="chips">{cats.map(x=><button type="button" key={x} className={'chip'+(c.categoria===x?' on':'')} onClick={()=>set('categoria',x)}><span style={{color:c.categoria===x?'#fff':corCatFin(x)}}>●</span> {x}</button>)}</div></div>
      <div><label className="lb">{inicial||vezes===1?'Vencimento':'1º vencimento'}</label><input className="f" type="date" value={c.vencimento||''} onChange={e=>set('vencimento',e.target.value)}/></div>
      <div><label className="lb">{vezes>1&&c.tipo==='parcela'?'Valor da parcela':'Valor'}</label><Money value={c.valor} onChange={v=>set('valor',v)} placeholder="0,00" style={{fontSize:18,fontWeight:700}}/></div>
      {!inicial ? <>
        <div><label className="lb">Repetição</label><select className="f" value={c.tipo} onChange={e=>setC(o=>({...o,tipo:e.target.value,vezes:e.target.value==='avulsa'?1:Math.max(2,num(o.vezes)||(e.target.value==='fixa'?12:2))}))}>{TIPOS_CONTA.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></div>
        {c.tipo!=='avulsa' ? <div><label className="lb">{c.tipo==='parcela'?'Nº de parcelas':'Repetir por (meses)'}</label><input className="f" type="number" min="2" max="120" value={c.vezes} onChange={e=>set('vezes',e.target.value)}/>
          <div className="small muted">{vezes}× {brl(c.valor)} = <b>{brl(vezes*num(c.valor))}</b> até {dataBR(addMeses(c.vencimento,vezes-1))}</div></div> : <div/>}
      </> : <div className="c2"><label className="lb">Série</label><div className="small muted" style={{paddingTop:8}}>{c.totalParcelas>1?`${c.tipo==='fixa'?'Conta fixa':'Parcela'} ${c.parcela}/${c.totalParcelas} — a alteração vale só para esta`:'Conta única'}</div></div>}
      <div className="c2"><label className="lb">Situação</label><div className="chips">
        <button type="button" className={'chip'+(c.status!=='pago'?' on':'')} onClick={()=>set('status','aberto')}>⏳ A pagar</button>
        <button type="button" className={'chip'+(c.status==='pago'?' on':'')} onClick={()=>setC(o=>({...o,status:'pago',dataPagamento:o.dataPagamento||hoje()}))}>✅ Paga</button></div>
        {!inicial&&vezes>1&&c.status==='pago'&&<div className="small muted">só a 1ª fica como paga</div>}</div>
      {c.status==='pago' ? <>
        <div><label className="lb">Paga em</label><input className="f" type="date" value={c.dataPagamento||''} onChange={e=>set('dataPagamento',e.target.value)}/></div>
        <div><label className="lb">Valor pago</label><Money value={c.valorPago==null?'':c.valorPago} onChange={v=>set('valorPago',v)} placeholder={String(num(c.valor)).replace('.',',')}/><div className="small muted">vazio = {brl(c.valor)} (use se teve juros/desconto)</div></div>
      </> : <div className="c2"/>}
      <div className="c2"><label className="lb">Forma de pagamento</label><div className="chips">{FORMAS_PGTO.map(x=><button type="button" key={x} className={'chip'+(c.formaPgto===x?' on':'')} onClick={()=>set('formaPgto',x)}>{x}</button>)}</div></div>
      <div className="c2"><label className="lb">Boleto / comprovante</label><div className="small" style={{paddingTop:8}}><a href="#" onClick={e=>{e.preventDefault();fRef.current.click();}}>📎 {files.length?`${files.length} arquivo(s)`:'Anexar arquivo'}</a>{files.length>0&&<a href="#" className="muted" style={{marginLeft:6}} onClick={e=>{e.preventDefault();setFiles([]);}}>✕</a>}</div>
        <input ref={fRef} type="file" multiple hidden onChange={e=>{setFiles([...e.target.files]); e.target.value='';}}/></div>
      <div className="c4"><label className="lb">Observações (linha digitável, código de barras, nº do contrato…)</label><textarea className="f" rows="2" value={c.obs||''} onChange={e=>set('obs',e.target.value)}/></div>
    </div>
    <div className="row" style={{marginTop:16,justifyContent:'flex-end'}}>
      {onCancel && <button type="button" className="btn" onClick={onCancel}>Cancelar</button>}
      {!inicial && <button type="button" className="btn" onClick={e=>salvar(e,true)}>Salvar e lançar outra</button>}
      <button className="btn pri">{inicial?'Salvar alterações':vezes>1?`Salvar ${vezes} contas`:'Salvar conta'}</button>
    </div>
  </form>;
}

/* ---------- formulário: empréstimo a receber ---------- */
function EmprestimoForm({inicial, emps, onSalvar, onCancel}){
  const devedores = useMemo(()=>[...new Set(emps.map(e=>e.devedor).filter(Boolean))].sort(),[emps]);
  const [e,setE] = useState(()=> inicial ? {...inicial} : {devedor:'', telefone:'', data:hoje(), valor:'', jurosMes:'', totalParcelas:'', valorParcela:'', primeiroVenc:addMeses(hoje(),1), valorTotal:'', previsao:'', obs:'', recebimentos:[]});
  const set = (k,v) => setE(o=>({...o,[k]:v}));
  const n = Math.max(0, Math.round(num(e.totalParcelas)));
  const sug = n ? r2(parcelaPrice(num(e.valor), num(e.jurosMes)/100, n)) : 0;
  const c = calcEmp({...e, valor:num(e.valor), valorParcela:num(e.valorParcela), valorTotal:num(e.valorTotal)});
  function salvar(ev){
    ev.preventDefault();
    if(!e.devedor.trim()) return toast('Informe quem pegou emprestado');
    if(!num(e.valor)) return toast('Informe o valor emprestado');
    if(n && !num(e.valorParcela)) return toast('Informe o valor da parcela');
    onSalvar({...e, devedor:e.devedor.trim(), valor:num(e.valor), jurosMes:num(e.jurosMes), totalParcelas:n, valorParcela:n?num(e.valorParcela):0, valorTotal:n?0:num(e.valorTotal), primeiroVenc:n?e.primeiroVenc:'', previsao:n?'':e.previsao, recebimentos:e.recebimentos||[]});
  }
  return <form onSubmit={salvar}>
    <div className="fg">
      <div className="c2"><label className="lb">Quem pegou emprestado</label><input className="f" autoFocus={!inicial} list="dl-dev" value={e.devedor} onChange={ev=>set('devedor',ev.target.value)}/><datalist id="dl-dev">{devedores.map(x=><option key={x} value={x}/>)}</datalist></div>
      <div><label className="lb">Telefone / WhatsApp</label><input className="f" inputMode="tel" value={e.telefone||''} onChange={ev=>set('telefone',ev.target.value)}/></div>
      <div><label className="lb">Data do empréstimo</label><input className="f" type="date" value={e.data||''} onChange={ev=>set('data',ev.target.value)}/></div>
      <div><label className="lb">Valor emprestado</label><Money value={e.valor} onChange={v=>set('valor',v)} placeholder="0,00" style={{fontSize:18,fontWeight:700}}/></div>
      <div><label className="lb">Juros (% ao mês)</label><input className="f" inputMode="decimal" value={e.jurosMes} onChange={ev=>set('jurosMes',ev.target.value)} placeholder="0 = sem juros"/></div>
      <div><label className="lb">Nº de parcelas</label><input className="f" type="number" min="0" value={e.totalParcelas} onChange={ev=>set('totalParcelas',ev.target.value)} placeholder="0 = sem parcelas"/></div>
      <div/>
      {n>0 ? <>
        <div><label className="lb">Valor da parcela</label><Money value={e.valorParcela} onChange={v=>set('valorParcela',v)} placeholder="0,00"/>
          {sug>0 && <div className="small" style={{marginTop:4}}>Sugerido{num(e.jurosMes)?` c/ ${String(e.jurosMes).replace('.',',')}% a.m.`:''}: <a href="#" onClick={ev=>{ev.preventDefault();set('valorParcela',sug);}}><b>{brl(sug)}</b></a></div>}</div>
        <div><label className="lb">1º vencimento</label><input className="f" type="date" value={e.primeiroVenc||''} onChange={ev=>set('primeiroVenc',ev.target.value)}/></div>
        <div className="c2" style={{alignSelf:'end'}}><div className="calc" style={{padding:'10px 14px'}}><div className="small" style={{opacity:.7}}>TOTAL A RECEBER ({n}× {brl(e.valorParcela)})</div><div className="big" style={{fontSize:22}}>{brl(c.total)}</div>{num(e.valor)>0&&<div className="small" style={{opacity:.7}}>juros: {brl(c.total-num(e.valor))} · último venc. {dataBR(addMeses(e.primeiroVenc,n-1))}</div>}</div></div>
      </> : <>
        <div><label className="lb">Total a receber</label><Money value={e.valorTotal} onChange={v=>set('valorTotal',v)} placeholder={String(num(e.valor)||'').replace('.',',')}/><div className="small muted">vazio = valor emprestado</div></div>
        <div><label className="lb">Previsão de pagamento</label><input className="f" type="date" value={e.previsao||''} onChange={ev=>set('previsao',ev.target.value)}/></div>
        <div className="c2"/>
      </>}
      <div className="c4"><label className="lb">Observações (combinado, garantia, forma de pagamento…)</label><textarea className="f" rows="2" value={e.obs||''} onChange={ev=>set('obs',ev.target.value)}/></div>
    </div>
    <div className="row" style={{marginTop:16,justifyContent:'flex-end'}}>
      {onCancel && <button type="button" className="btn" onClick={onCancel}>Cancelar</button>}
      <button className="btn pri">{inicial?'Salvar alterações':'Salvar empréstimo'}</button>
    </div>
  </form>;
}

/* ---------- resumo ---------- */
function FinResumo({dados, irAba, onNovaConta, onNovoEmp}){
  const f = calcFin(dados);
  const lim = addMeses(hoje(), 1);
  const agenda = [
    ...f.abertas.filter(c=>!c.vencimento || c.vencimento<=lim).map(c=>({tipo:'pagar', data:c.vencimento, valor:num(c.valor), desc:c.descricao+(c.totalParcelas>1?` (${c.parcela}/${c.totalParcelas})`:''), sub:c.credor, atrasada:contaVencida(c)})),
    ...f.receber.filter(r=>r.data && r.data<=lim),
  ].sort((a,b)=>(a.data||'').localeCompare(b.data||''));
  const meses = Array.from({length:6},(_,i)=>mesDe(addMeses(hoje(),i)));
  const fluxo = meses.map(m=>({m, pagar:f.contas.filter(c=>c.status!=='pago'&&mesDe(c.vencimento)===m).reduce((a,c)=>a+num(c.valor),0), receber:f.receber.filter(r=>mesDe(r.data)===m).reduce((a,r)=>a+r.valor,0)}));
  const maxFl = Math.max(1,...fluxo.flatMap(x=>[x.pagar,x.receber]));
  const catMes = Object.entries(somaPor(f.contas.filter(c=>mesDe(c.vencimento)===f.mes),'categoria',c=>num(c.valor))).sort((a,b)=>b[1]-a[1]);
  const porPessoa = Object.entries(somaPor(f.calcs.filter(x=>!x.c.quitado),x=>x.e.devedor,x=>x.c.saldo)).sort((a,b)=>b[1]-a[1]);
  const obraAPagar = (dados.obra_gastos||[]).filter(g=>!g.pago);
  const vazio = !f.contas.length && !f.emps.length;
  return <>
    <div className="row" style={{marginBottom:14}}>
      <div><h1>Planilha financeira</h1><div className="sub" style={{margin:0}}>Contas a pagar e empréstimos a receber — {mesNome(f.mes)}</div></div><div className="sp"/>
      <button className="btn" onClick={onNovoEmp}>＋ Empréstimo</button><button className="btn pri" onClick={onNovaConta}>＋ Conta a pagar</button>
    </div>
    {vazio && <div className="card" style={{borderLeft:'4px solid var(--accent)'}}><h2>Comece por aqui 👇</h2>
      <div className="small">Lance as <a href="#" onClick={e=>{e.preventDefault();onNovaConta();}}>contas a pagar</a> (com parcelas ou contas fixas mensais) e os <a href="#" onClick={e=>{e.preventDefault();onNovoEmp();}}>empréstimos que você tem a receber</a>. Quando enviar as suas planilhas, os dados delas podem ser importados para cá.</div></div>}
    <div className="kgrid">
      <Kpi l={`⚠ Contas vencidas (${f.vencidas.length})`} v={brl(f.vencidoValor)} cor={f.vencidas.length?'var(--bad)':undefined} onClick={()=>irAba('contas','vencidas')}/>
      <Kpi l={`A pagar em ${mesNome(f.mes)}`} v={brl(f.mesAPagar)} cor="var(--warn)" onClick={()=>irAba('contas')}/>
      <Kpi l={`Pago em ${mesNome(f.mes)}`} v={brl(f.mesPago)} cor="var(--ok)" onClick={()=>irAba('contas')}/>
      <Kpi l={`A receber em ${mesNome(f.mes)}`} v={brl(f.mesReceber)} onClick={()=>irAba('emprestimos')}/>
      <Kpi l="Saldo total a receber" v={brl(f.saldoReceber)} hl sub={f.atrasadoReceber?`${brl(f.atrasadoReceber)} em atraso`:'nenhuma parcela em atraso'} onClick={()=>irAba('emprestimos')}/>
    </div>
    <div className="two">
      <div className="card"><h2>📅 Próximos 30 dias (e atrasados)</h2>
        {agenda.length ? <div className="scroll"><table><thead><tr><th>Data</th><th>Descrição</th><th className="n">Pagar</th><th className="n">Receber</th></tr></thead>
          <tbody>{agenda.map((x,i)=><tr key={i} className={x.atrasada?'venc':''}><td className={x.atrasada?'m-bad':''}>{x.data?dataBR(x.data):'—'}{x.atrasada?' ⚠':''}</td><td>{x.desc}{x.sub&&<span className="small muted"> · {x.sub}</span>}</td>
            <td className="n">{x.tipo==='pagar'?<b style={{color:'var(--bad)'}}>{brl(x.valor)}</b>:''}</td><td className="n">{x.tipo==='receber'?<b style={{color:'var(--ok)'}}>{brl(x.valor)}</b>:''}</td></tr>)}</tbody></table></div>
        : <div className="empty">Nada vencendo nos próximos 30 dias.</div>}
        {obraAPagar.length>0 && <a href="#obra/gastos" className="row small" style={{marginTop:12,textDecoration:'none',color:'inherit',background:'#f4f7fb',borderRadius:8,padding:'8px 10px'}}>🏗️ Reforma Casa: <b>{brl(obraAPagar.reduce((a,g)=>a+num(g.valor),0))}</b> a pagar em {obraAPagar.length} lançamento(s) da obra →</a>}
      </div>
      <div className="card"><h2>Fluxo dos próximos 6 meses</h2>
        <table><thead><tr><th>Mês</th><th>A pagar</th><th>A receber</th><th className="n">Saldo</th></tr></thead>
          <tbody>{fluxo.map(x=><tr key={x.m}><td><b>{mesNome(x.m)}</b></td>
            <td><div className="small">{brl(x.pagar)}</div><div className="hbar"><i style={{width:(x.pagar/maxFl*100)+'%',background:'var(--bad)'}}/></div></td>
            <td><div className="small">{brl(x.receber)}</div><div className="hbar"><i style={{width:(x.receber/maxFl*100)+'%',background:'var(--ok)'}}/></div></td>
            <td className={'n '+(x.receber-x.pagar<0?'m-bad':'m-ok')}>{brl(x.receber-x.pagar)}</td></tr>)}</tbody></table>
        <div className="small muted" style={{marginTop:6}}>Contas em aberto × parcelas de empréstimos previstas.</div>
      </div>
    </div>
    <div className="two">
      <div className="card"><h2>Contas de {mesNome(f.mes)} por categoria</h2>
        {catMes.length ? catMes.map(([c,v])=><div key={c} className="row small" style={{justifyContent:'space-between',padding:'5px 0',borderBottom:'1px solid #f0f2f6'}}><span><span style={{color:corCatFin(c)}}>●</span> {c}</span><b>{brl(v)}</b></div>) : <div className="empty">Sem contas neste mês.</div>}</div>
      <div className="card"><h2>🤝 A receber por pessoa</h2>
        {porPessoa.length ? porPessoa.map(([p,v])=><div key={p} className="row small" style={{justifyContent:'space-between',padding:'5px 0',borderBottom:'1px solid #f0f2f6',cursor:'pointer'}} onClick={()=>irAba('emprestimos')}><span>{p}</span><b>{brl(v)}</b></div>) : <div className="empty">Nenhum empréstimo em aberto.</div>}</div>
    </div>
  </>;
}

/* ---------- contas a pagar ---------- */
function FinContas({dados, filtroIni, onNova, onEditar, onAnexos}){
  const contas = dados.fin_contas||[];
  const [mes,setMes]=useState(mesDe(hoje())); const [todos,setTodos]=useState(false);
  const [st,setSt]=useState(filtroIni||'todas'); const [cat,setCat]=useState('todas'); const [q,setQ]=useState('');
  useEffect(()=>{ if(filtroIni){ setSt(filtroIni); if(filtroIni==='vencidas') setTodos(true); } },[filtroIni]);
  const nAnexos = useMemo(()=>contaAnexos(dados.pessoal_docs,'contaId'),[dados.pessoal_docs]);
  const cats = [...new Set(contas.map(c=>c.categoria).filter(Boolean))].sort();
  const lista = contas.filter(c=>(todos||st==='vencidas'||mesDe(c.vencimento)===mes)
      && (st==='todas'||(st==='pagas'?c.status==='pago':st==='vencidas'?contaVencida(c):c.status!=='pago'))
      && (cat==='todas'||c.categoria===cat) && casaBusca([c.descricao,c.credor,c.categoria,c.obs,dataBR(c.vencimento)],q))
    .sort((a,b)=>(a.vencimento||'').localeCompare(b.vencimento||'')||(a.descricao||'').localeCompare(b.descricao||''));
  const tot = lista.reduce((a,c)=>({t:a.t+num(c.valor), p:a.p+(c.status==='pago'?valorConta(c):0), ab:a.ab+(c.status!=='pago'?num(c.valor):0)}),{t:0,p:0,ab:0});
  async function pagar(c){ const p=c.status!=='pago'; await store.put('fin_contas',{...c,status:p?'pago':'aberto',dataPagamento:p?hoje():'',valorPago:p?(c.valorPago??null):null}); toast(p?'Conta paga ✅':'Voltou para a pagar ⏳'); }
  async function excluir(c){
    if(!confirm(`Excluir "${c.descricao}" (${brl(c.valor)}, venc. ${dataBR(c.vencimento)})?`)) return;
    await store.del('fin_contas', c.id);
    const prox = c.grupoId ? contas.filter(x=>x.grupoId===c.grupoId && x.id!==c.id && (x.vencimento||'')>(c.vencimento||'') && x.status!=='pago') : [];
    if (prox.length && confirm(`Excluir também as ${prox.length} próximas (em aberto) desta série?`)) for (const x of prox) await store.del('fin_contas', x.id);
    toast('Conta excluída');
  }
  function exportar(){
    const rows = lista.map(c=>({'Vencimento':dataBR(c.vencimento),'Descrição':c.descricao,'Parcela':c.totalParcelas>1?`${c.parcela}/${c.totalParcelas}`:'','Credor':c.credor||'','Categoria':c.categoria||'','Valor':num(c.valor),'Situação':c.status==='pago'?'Paga':contaVencida(c)?'Vencida':'A pagar','Paga em':dataBR(c.dataPagamento),'Valor pago':c.status==='pago'?valorConta(c):'','Forma de pagamento':c.formaPgto||'','Obs':c.obs||''}));
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Contas a pagar');
    XLSX.writeFile(wb, `contas-a-pagar-${todos?'todas':mes}-${hoje()}.xlsx`);
  }
  const Pill = ({c}) => <button className={'pill '+(c.status==='pago'?'p-ok':contaVencida(c)?'p-bad':'p-warn')} style={{border:0,cursor:'pointer'}} onClick={e=>{e.stopPropagation();pagar(c);}} title={c.status==='pago'?`Paga em ${dataBR(c.dataPagamento)} — clique para desfazer`:'Clique quando pagar'}>{c.status==='pago'?'✅ Paga':contaVencida(c)?'⚠ Vencida':'⏳ A pagar'}</button>;
  const anexos = c => onAnexos({titulo:`📎 ${c.descricao}`, subtitulo:`Venc. ${dataBR(c.vencimento)} · ${brl(c.valor)}${c.credor?` · ${c.credor}`:''}`, filtro:d=>d.contaId===c.id, metaBase:{modulo:'fin', contaId:c.id}});
  const parc = c => c.totalParcelas>1 ? <span className="tag" style={{marginLeft:6}}>{c.tipo==='fixa'?'fixa ':''}{c.parcela}/{c.totalParcelas}</span> : null;
  return <>
    <div className="row" style={{marginBottom:10}}>
      <div><h1>Contas a pagar</h1><div className="sub" style={{margin:0}}>{lista.length} conta(s) · total {brl(tot.t)} · pago <b style={{color:'var(--ok)'}}>{brl(tot.p)}</b> · em aberto <b style={{color:'var(--warn)'}}>{brl(tot.ab)}</b></div></div><div className="sp"/>
      <input className="f" style={{maxWidth:220}} placeholder="🔍 Descrição, credor…" value={q} onChange={e=>setQ(e.target.value)}/>
      <button className="btn" onClick={exportar}>⬇ Excel</button><button className="btn pri" onClick={onNova}>＋ Nova conta</button>
    </div>
    <div className="row" style={{marginBottom:12}}>
      <div className="mesnav">{!todos&&st!=='vencidas' ? <><button className="btn sm" onClick={()=>setMes(mesDe(addMeses(mes+'-01',-1)))}>◀</button><b>{mesNome(mes)}</b><button className="btn sm" onClick={()=>setMes(mesDe(addMeses(mes+'-01',1)))}>▶</button>
        {mes!==mesDe(hoje())&&<a href="#" className="small" onClick={e=>{e.preventDefault();setMes(mesDe(hoje()));}}>hoje</a>}</> : <b>Todos os meses</b>}
        <label className="small" style={{marginLeft:6,display:'flex',gap:4,alignItems:'center'}}><input type="checkbox" checked={todos} onChange={e=>setTodos(e.target.checked)}/> todos</label></div>
      <div className="chips">{[['todas','Todas'],['abertas','⏳ A pagar'],['vencidas','⚠ Vencidas'],['pagas','✅ Pagas']].map(([k,l])=><button key={k} className={'chip'+(st===k?' on':'')} onClick={()=>setSt(k)}>{l}</button>)}</div>
      <select className="f" style={{width:'auto'}} value={cat} onChange={e=>setCat(e.target.value)}><option value="todas">Todas as categorias</option>{cats.map(c=><option key={c}>{c}</option>)}</select>
    </div>
    <div className="card desk" style={{padding:6}}><div className="scroll"><table>
      <thead><tr><th>Situação</th><th>Vencimento</th><th>Descrição</th><th>Credor</th><th>Categoria</th><th className="n">Valor</th><th>Pagamento</th><th></th></tr></thead>
      <tbody>{lista.map(c=><tr key={c.id} className={c.status==='pago'?'pago':contaVencida(c)?'venc':''}>
        <td><Pill c={c}/></td>
        <td className={contaVencida(c)?'m-bad':''}>{dataBR(c.vencimento)}</td>
        <td title={c.obs||''}><b>{c.descricao}</b>{parc(c)}</td>
        <td>{c.credor||<span className="muted">—</span>}</td>
        <td><span style={{color:corCatFin(c.categoria)}}>●</span> {c.categoria}</td>
        <td className="n"><b>{brl(c.valor)}</b></td>
        <td className="small">{c.status==='pago'?<>{dataBR(c.dataPagamento)}{valorConta(c)!==num(c.valor)?` · ${brl(valorConta(c))}`:''}{c.formaPgto?` · ${c.formaPgto}`:''}</>:<span className="muted">—</span>}</td>
        <td style={{whiteSpace:'nowrap'}}><ClipBtn n={nAnexos[c.id]} title="Boleto / comprovante" onClick={()=>anexos(c)}/><button className="ib" title="Editar" onClick={()=>onEditar(c)}>✏️</button><button className="ib" title="Excluir" onClick={()=>excluir(c)}>🗑️</button></td>
      </tr>)}</tbody>
      {lista.length>0&&<tfoot><tr style={{fontWeight:700}}><td colSpan="5">Total ({lista.length})</td><td className="n">{brl(tot.t)}</td><td colSpan="2"/></tr></tfoot>}
    </table></div>{!lista.length&&<div className="empty">Nenhuma conta {todos?'':`em ${mesNome(mes)} `}com esse filtro.</div>}</div>
    <div className="mcards">{lista.map(c=><div className="mc" key={c.id} onClick={()=>onEditar(c)} style={contaVencida(c)?{borderColor:'#f3b4ac'}:null}>
      <div className="r1"><span>{c.descricao}{parc(c)}</span><span>{brl(c.valor)}</span></div>
      <div className="r2"><span className={contaVencida(c)?'m-bad':''}>venc. {dataBR(c.vencimento)}{c.credor?` · ${c.credor}`:''}</span></div>
      <div className="r2"><span><span style={{color:corCatFin(c.categoria)}}>●</span> {c.categoria}</span><span><Pill c={c}/> <ClipBtn n={nAnexos[c.id]} onClick={()=>anexos(c)}/></span></div>
    </div>)}{!lista.length&&<div className="empty">Nenhuma conta com esse filtro.</div>}</div>
  </>;
}

/* ---------- empréstimos a receber ---------- */
function FinEmprestimos({dados, onNovo, onEditar, onAnexos}){
  const emps = dados.fin_emprestimos||[];
  const [st,setSt]=useState('aberto'); const [q,setQ]=useState(''); const [rec,setRec]=useState(null); const [hist,setHist]=useState(null);
  const nAnexos = useMemo(()=>contaAnexos(dados.pessoal_docs,'emprestimoId'),[dados.pessoal_docs]);
  const itens = emps.map(e=>({e,c:calcEmp(e)}));
  const lista = itens.filter(({e,c})=>(st==='todos'||(st==='quitado'?c.quitado:!c.quitado)) && casaBusca([e.devedor,e.obs,e.telefone],q))
    .sort((a,b)=>(a.c.quitado-b.c.quitado) || (b.c.valorAtrasado-a.c.valorAtrasado) || (a.c.proxima?.venc||'9').localeCompare(b.c.proxima?.venc||'9'));
  const abertos = itens.filter(x=>!x.c.quitado);
  const T = {emp:abertos.reduce((a,{e})=>a+num(e.valor),0), total:abertos.reduce((a,{c})=>a+c.total,0), rec:abertos.reduce((a,{c})=>a+c.recebido,0), saldo:abertos.reduce((a,{c})=>a+c.saldo,0), atr:abertos.reduce((a,{c})=>a+c.valorAtrasado,0)};
  async function registrar(r){
    const e = emps.find(x=>x.id===r.empId); if(!num(r.valor)) return toast('Informe o valor recebido');
    const recebimentos = [...(e.recebimentos||[]), {id:uid(), data:r.data||hoje(), valor:num(r.valor), obs:r.obs||''}];
    const c = calcEmp({...e, recebimentos});
    await store.put('fin_emprestimos', {...e, recebimentos}); setRec(null);
    toast(c.quitado ? `Recebido ✔ — empréstimo de ${e.devedor} quitado 🎉` : `Recebido ✔ — saldo ${brl(c.saldo)}`);
  }
  async function apagaRec(e, rid){ if(!confirm('Excluir este recebimento?')) return; const n={...e, recebimentos:(e.recebimentos||[]).filter(r=>r.id!==rid)}; await store.put('fin_emprestimos', n); setHist(n); toast('Recebimento excluído'); }
  async function excluir(e){ if(confirm(`Excluir o empréstimo de ${e.devedor} (${brl(e.valor)}) e todo o histórico de recebimentos?`)){ await store.del('fin_emprestimos', e.id); toast('Empréstimo excluído'); } }
  async function quitar(e, c){ const q=!e.quitado; if(q && c.saldo>0 && !confirm(`Marcar como quitado mesmo com saldo de ${brl(c.saldo)}? (ex.: desconto ou perdão do restante)`)) return; await store.put('fin_emprestimos',{...e,quitado:q}); toast(q?'Marcado como quitado':'Reaberto'); }
  function exportar(){
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(itens.map(({e,c})=>({'Devedor':e.devedor,'Telefone':e.telefone||'','Data':dataBR(e.data),'Valor emprestado':num(e.valor),'Juros % a.m.':num(e.jurosMes)||'','Parcelas':c.n||'','Valor parcela':c.vp||'','Total a receber':c.total,'Recebido':c.recebido,'Saldo':c.saldo,'Em atraso':c.valorAtrasado,'Próximo vencimento':dataBR(c.proxima?.venc||e.previsao),'Situação':c.quitado?'Quitado':'Em aberto','Obs':e.obs||''}))), 'Empréstimos');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(emps.flatMap(e=>(e.recebimentos||[]).map(r=>({'Devedor':e.devedor,'Data':dataBR(r.data),'Valor':num(r.valor),'Obs':r.obs||''})))), 'Recebimentos');
    XLSX.writeFile(wb, `emprestimos-a-receber-${hoje()}.xlsx`);
  }
  const zap = t => { const d=String(t||'').replace(/\D/g,''); return d.length>=10 ? 'https://wa.me/'+(d.length<=11?'55'+d:d) : null; };
  return <>
    <div className="row" style={{marginBottom:10}}>
      <div><h1>Empréstimos a receber</h1><div className="sub" style={{margin:0}}>Dinheiro emprestado, parcelas e o que já voltou</div></div><div className="sp"/>
      <input className="f" style={{maxWidth:200}} placeholder="🔍 Nome…" value={q} onChange={e=>setQ(e.target.value)}/>
      <button className="btn" onClick={exportar}>⬇ Excel</button><button className="btn pri" onClick={onNovo}>＋ Novo empréstimo</button>
    </div>
    <div className="kgrid">
      <Kpi l={`Emprestado (${abertos.length} em aberto)`} v={brl(T.emp)}/>
      <Kpi l="Total a receber" v={brl(T.total)} sub={T.total>T.emp?`${brl(T.total-T.emp)} de juros`:null}/>
      <Kpi l="✅ Já recebido" v={brl(T.rec)} cor="var(--ok)"/>
      <Kpi l="⚠ Em atraso" v={brl(T.atr)} cor={T.atr?'var(--bad)':undefined}/>
      <Kpi l="Saldo a receber" v={brl(T.saldo)} hl/>
    </div>
    <div className="chips" style={{marginBottom:12}}>{[['aberto','Em aberto'],['quitado','✅ Quitados'],['todos','Todos']].map(([k,l])=><button key={k} className={'chip'+(st===k?' on':'')} onClick={()=>setSt(k)}>{l}</button>)}</div>
    {!lista.length && <div className="card empty">{emps.length?'Nenhum empréstimo com esse filtro.':'Nenhum empréstimo cadastrado ainda.'}</div>}
    {lista.map(({e,c})=>{ const w=zap(e.telefone); const pr=c.total?Math.min(100,c.recebido/c.total*100):0;
      return <div key={e.id} className="loan" style={c.valorAtrasado>0?{borderLeft:'4px solid var(--bad)'}:c.quitado?{opacity:.8}:null}>
        <div className="row" style={{alignItems:'flex-start'}}>
          <div style={{minWidth:0}}><div style={{fontWeight:700,fontSize:16}}>🤝 {e.devedor} {c.quitado&&<span className="pill p-ok">Quitado</span>}{c.valorAtrasado>0&&<span className="pill p-bad">⚠ {brl(c.valorAtrasado)} em atraso</span>}</div>
            <div className="small muted">Emprestado {brl(e.valor)} em {dataBR(e.data)}{num(e.jurosMes)?` · juros ${String(e.jurosMes).replace('.',',')}% a.m.`:''}{c.n?` · ${c.n}× ${brl(c.vp)}`:e.previsao?` · previsão ${dataBR(e.previsao)}`:''}{e.telefone&&<> · 📞 <a href={'tel:'+e.telefone.replace(/[^\d+]/g,'')}>{e.telefone}</a>{w&&<> · <a href={w} target="_blank" rel="noopener">WhatsApp</a></>}</>}</div></div>
          <div className="sp"/>
          <div style={{textAlign:'right'}}><div className="small muted">Saldo</div><div style={{fontSize:20,fontWeight:700,color:c.quitado?'var(--ok)':'var(--ink)'}}>{brl(c.saldo)}</div></div>
        </div>
        <div style={{margin:'10px 0 4px'}}><div className="prog" style={{height:8}}><i style={{width:pr+'%',background:'var(--ok)'}}/></div>
          <div className="row small" style={{justifyContent:'space-between',marginTop:4}}><span>Recebido <b>{brl(c.recebido)}</b> de {brl(c.total)} ({Math.round(pr)}%)</span>{c.proxima&&!c.quitado&&<span className={c.proxima.atrasada?'m-bad':''}>Próxima: parcela {c.proxima.i} · {dataBR(c.proxima.venc)} · {brl(c.proxima.falta)}</span>}</div></div>
        {c.parcelas.length>0 && <div className="parcs">{c.parcelas.map(p=><span key={p.i} className={p.st==='ok'?'ok':p.atrasada?'at':p===c.proxima?'px':''} title={`Parcela ${p.i} · ${dataBR(p.venc)} · ${brl(p.valor)}${p.st==='parcial'?` (falta ${brl(p.falta)})`:''}`}>{p.i} {p.st==='ok'?'✓':MESES[+p.venc.slice(5,7)-1]+'/'+p.venc.slice(2,4)}</span>)}</div>}
        {e.obs&&<div className="small muted" style={{marginTop:6}}>{e.obs}</div>}
        <div className="row" style={{marginTop:10,gap:6}}>
          {!c.quitado && <button className="btn sm pri" onClick={()=>setRec({empId:e.id, data:hoje(), valor:c.proxima?c.proxima.falta:c.saldo, obs:''})}>＋ Registrar recebimento</button>}
          <button className="btn sm" onClick={()=>setHist(e)}>📜 Recebimentos ({(e.recebimentos||[]).length})</button>
          <div className="sp"/>
          <ClipBtn n={nAnexos[e.id]} title="Contrato, comprovantes" onClick={()=>onAnexos({titulo:`📎 Empréstimo — ${e.devedor}`, subtitulo:'Contrato, comprovantes de transferência e de recebimento', filtro:d=>d.emprestimoId===e.id, metaBase:{modulo:'fin', emprestimoId:e.id}})}/>
          <button className="ib" title={c.quitado?'Reabrir':'Marcar como quitado'} onClick={()=>quitar(e,c)}>{c.quitado?'↩️':'✔️'}</button>
          <button className="ib" title="Editar" onClick={()=>onEditar(e)}>✏️</button><button className="ib" title="Excluir" onClick={()=>excluir(e)}>🗑️</button>
        </div>
      </div>; })}
    {rec && <Modal title={`Registrar recebimento — ${emps.find(x=>x.id===rec.empId)?.devedor}`} onClose={()=>setRec(null)}>
      <form onSubmit={ev=>{ev.preventDefault();registrar(rec);}}><div className="fg">
        <div className="c2"><label className="lb">Data</label><input className="f" type="date" value={rec.data} onChange={ev=>setRec({...rec,data:ev.target.value})}/></div>
        <div className="c2"><label className="lb">Valor recebido</label><Money autoFocus value={rec.valor} onChange={v=>setRec({...rec,valor:v})} style={{fontSize:18,fontWeight:700}}/></div>
        <div className="c4"><label className="lb">Observação</label><input className="f" value={rec.obs} onChange={ev=>setRec({...rec,obs:ev.target.value})} placeholder="Ex.: Pix, dinheiro, parcela 3…"/></div>
      </div><div className="row" style={{marginTop:14,justifyContent:'flex-end'}}><button type="button" className="btn" onClick={()=>setRec(null)}>Cancelar</button><button className="btn pri">Registrar</button></div></form>
    </Modal>}
    {hist && <Modal title={`Recebimentos — ${hist.devedor}`} onClose={()=>setHist(null)}>
      {(hist.recebimentos||[]).length ? <table><thead><tr><th>Data</th><th className="n">Valor</th><th>Obs</th><th/></tr></thead>
        <tbody>{[...hist.recebimentos].sort((a,b)=>(a.data||'').localeCompare(b.data||'')).map(r=><tr key={r.id}><td>{dataBR(r.data)}</td><td className="n"><b>{brl(r.valor)}</b></td><td className="small">{r.obs}</td><td><button className="ib" onClick={()=>apagaRec(hist,r.id)}>🗑️</button></td></tr>)}</tbody>
        <tfoot><tr style={{fontWeight:700}}><td>Total</td><td className="n">{brl(calcEmp(hist).recebido)}</td><td colSpan="2"/></tr></tfoot></table>
      : <div className="empty">Nenhum recebimento registrado.</div>}
    </Modal>}
  </>;
}

/* ---------- módulo ---------- */
function ModuloFinancas({aba, irAba, navSeq, dados}){
  const [novaConta,setNovaConta]=useState(null); const [editConta,setEditConta]=useState(null);
  const [novoEmp,setNovoEmp]=useState(false); const [editEmp,setEditEmp]=useState(null);
  const [anexos,setAnexos]=useState(null); const [filtroC,setFiltroC]=useState(null);
  useEffect(()=>{ setFiltroC(null); },[navSeq]);
  const ir = (a, f) => { if(a==='contas') setFiltroC(f||null); irAba(a); };
  async function salvarConta(c, vezes, continuar, files){
    let primeiro;
    if (c.id) { await store.put('fin_contas', c); primeiro=c; toast('Conta atualizada'); }
    else {
      const grupoId = vezes>1 ? uid() : null;
      const lista = Array.from({length:vezes},(_,i)=>({...c, id:uid()+'-'+i, vencimento:addMeses(c.vencimento,i), parcela:vezes>1?i+1:null, totalParcelas:vezes>1?vezes:null, grupoId,
        status: i===0 ? c.status : 'aberto', dataPagamento: i===0 ? c.dataPagamento : '', valorPago: i===0 ? c.valorPago : null, criadoEm:Date.now()+i}));
      await store.putMany('fin_contas', lista); primeiro=lista[0];
      toast(vezes>1 ? `${vezes} contas lançadas ✔ (até ${dataBR(lista[vezes-1].vencimento)})` : 'Conta salva ✔');
    }
    if (files?.length) { try { await anexarArquivos(files, {modulo:'fin', contaId:primeiro.id}, null, ANEXO_PES); } catch(e){ toast('Conta salva, mas o anexo falhou: '+e.message); } }
    if (!continuar){ setNovaConta(null); setEditConta(null); }
  }
  async function salvarEmp(e){ await store.put('fin_emprestimos', {...e, id:e.id||uid(), criadoEm:e.criadoEm||Date.now()}); setNovoEmp(false); setEditEmp(null); toast(e.id?'Empréstimo atualizado':'Empréstimo salvo ✔'); }
  const contas = dados.fin_contas||[], emps = dados.fin_emprestimos||[];
  return <>
    {aba==='painel' && <FinResumo dados={dados} irAba={ir} onNovaConta={()=>setNovaConta({})} onNovoEmp={()=>setNovoEmp(true)}/>}
    {aba==='contas' && <FinContas dados={dados} filtroIni={filtroC} onNova={()=>setNovaConta({})} onEditar={setEditConta} onAnexos={setAnexos}/>}
    {aba==='emprestimos' && <FinEmprestimos dados={dados} onNovo={()=>setNovoEmp(true)} onEditar={setEditEmp} onAnexos={setAnexos}/>}
    <button className="fab" onClick={()=>aba==='emprestimos'?setNovoEmp(true):setNovaConta({})} aria-label="Novo lançamento">+</button>
    {novaConta && <Modal title="Nova conta a pagar" wide onClose={()=>setNovaConta(null)}><ContaForm padrao={novaConta} contas={contas} onSalvar={salvarConta} onCancel={()=>setNovaConta(null)}/></Modal>}
    {editConta && <Modal title="Editar conta" wide onClose={()=>setEditConta(null)}><ContaForm inicial={editConta} contas={contas} onSalvar={salvarConta} onCancel={()=>setEditConta(null)}/></Modal>}
    {novoEmp && <Modal title="Novo empréstimo a receber" wide onClose={()=>setNovoEmp(false)}><EmprestimoForm emps={emps} onSalvar={salvarEmp} onCancel={()=>setNovoEmp(false)}/></Modal>}
    {editEmp && <Modal title="Editar empréstimo" wide onClose={()=>setEditEmp(null)}><EmprestimoForm inicial={editEmp} emps={emps} onSalvar={salvarEmp} onCancel={()=>setEditEmp(null)}/></Modal>}
    {anexos && <AnexosModal {...anexos} docs={dados.pessoal_docs} a={ANEXO_PES} onClose={()=>setAnexos(null)}/>}
  </>;
}

const MOD_FIN = {
  id:'fin', num:3, nome:'Planilha financeira', icone:'💰', cor:'#1f8a4c',
  desc:'Contas a pagar e empréstimos a receber',
  privado:true, colecoes:[...COLS_FIN, 'pessoal_docs', 'obra_gastos'],
  abas: () => [['painel','Resumo','📊'], ['contas','Contas a pagar','📅'], ['emprestimos','Empréstimos','🤝']],
  abasCelular: ['painel','contas','emprestimos'],
  Componente: ModuloFinancas,
  resumo: dados => {
    const f = calcFin(dados);
    return [
      {l:`⚠ Contas vencidas (${f.vencidas.length})`, v:brl(f.vencidoValor), cor:f.vencidas.length?'var(--bad)':undefined, aba:'contas'},
      {l:`A pagar em ${mesNome(f.mes)}`, v:brl(f.mesAPagar), cor:'var(--warn)', aba:'contas'},
      {l:'Saldo de empréstimos a receber', v:brl(f.saldoReceber), cor:'var(--ok)', aba:'emprestimos'},
    ];
  },
};
