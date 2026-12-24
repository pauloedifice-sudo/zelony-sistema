// Vendas / Comissao - novo visual (cartoes de resumo, icones, abas do detalhe e graficos do relatorio).
// Classes vx-* para nao interferir em outros modulos.

const VX_ICONES={
  casa:'<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/>',
  dinheiro:'<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="3"/>',
  moedas:'<circle cx="9" cy="9" r="6"/><path d="M15.5 9.5a6 6 0 1 1-6 6"/>',
  relogio:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  presente:'<rect x="3" y="8" width="18" height="13" rx="1"/><path d="M12 8v13M3 12h18M12 8S10 3 7.5 4.5 9 8 12 8zM12 8s2-5 4.5-3.5S15 8 12 8z"/>',
  check:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  carteira:'<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 10h18M16 15h2"/>',
  editar:'<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  trocar:'<path d="M7 4 3 8l4 4M3 8h13M17 20l4-4-4-4M21 16H8"/>',
  distrato:'<circle cx="12" cy="12" r="9"/><path d="m15 9-6 6M9 9l6 6"/>',
  reverter:'<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  pin:'<path d="M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  pessoa:'<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4.5-6 8-6s7 2 8 6"/>',
  seta:'<path d="M5 12h14M13 6l6 6-6 6"/>',
  ampliar:'<path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/>',
  reduzir:'<path d="M20 10h-6V4M14 10l6-6M4 14h6v6M10 14l-6 6"/>',
  voltar:'<path d="M19 12H5M11 6l-6 6 6 6"/>',
  bandeira:'<path d="M5 21V4h11l-2 4 2 4H5"/>',
  alerta:'<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/>',
  chave:'<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l3 3"/>',
  copiar:'<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>',
  telefone:'<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
  calendario:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>'
};

function vxIcon(nome,classe=''){
  return `<svg class="vx-i ${classe}" viewBox="0 0 24 24" aria-hidden="true">${VX_ICONES[nome]||''}</svg>`;
}

// Telefones do cliente no topo do detalhe da venda, cada um com botao de copiar.
function vxTelefoneFormatado(valor){
  const txt=String(valor||'').trim();
  if(!txt) return '';
  return typeof agFormatarTelefone==='function'?(agFormatarTelefone(txt)||txt):txt;
}

function vxTelefonesClienteHTML(v){
  const lista=[
    {nome:String(v.proponente1||'').trim(),tel:vxTelefoneFormatado(v.telefone1)},
    {nome:String(v.proponente2||'').trim(),tel:vxTelefoneFormatado(v.telefone2)}
  ].filter(t=>t.tel);
  const comNome=lista.length>1;
  return lista.map(t=>{
    const primeiro=t.nome.split(/\s+/)[0]||'';
    const rotulo=comNome&&primeiro?`${zEscapeHtml(primeiro)}: `:'';
    const dica=zEscapeHtml(t.nome?`Copiar telefone de ${t.nome}`:'Copiar telefone do cliente');
    return `<button type="button" class="vx-chip vx-tel" data-tel="${zEscapeHtml(t.tel)}" title="${dica}" aria-label="${dica}" onclick="vxCopiarTelefone(this)">${vxIcon('telefone','s')}${rotulo}<span class="vx-tel-num">${zEscapeHtml(t.tel)}</span>${vxIcon('copiar','s')}</button>`;
  }).join('');
}

async function vxCopiarTelefone(btn){
  const tel=btn?.dataset?.tel||'';
  if(!tel) return;
  let ok=false;
  try{
    if(navigator.clipboard&&window.isSecureContext){ await navigator.clipboard.writeText(tel); ok=true; }
  }catch(e){ ok=false; }
  if(!ok){
    const area=document.createElement('textarea');
    area.value=tel; area.setAttribute('readonly','');
    area.style.position='fixed'; area.style.opacity='0';
    document.body.appendChild(area); area.select();
    try{ ok=document.execCommand('copy'); }catch(e){ ok=false; }
    document.body.removeChild(area);
  }
  if(ok){
    showToast('✅',zUiText('Telefone copiado:')+' '+tel);
    btn.classList.add('ok');
    setTimeout(()=>btn.classList.remove('ok'),1500);
  }else{
    showToast('❌',zUiText('Não foi possível copiar o telefone'));
  }
}

function vxValorCurto(valor){
  const n=Number(valor)||0;
  if(Math.abs(n)>=1e6) return 'R$ '+(n/1e6).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1})+' mi';
  if(Math.abs(n)>=1e4) return 'R$ '+Math.round(n/1000).toLocaleString('pt-BR')+' mil';
  return fmt(n);
}

function vxEtapaCurta(nome){
  const curtos={'Aguardando demanda':'Aguard. demanda','Comissão recebida':'Com. recebida'};
  const txt=zUiText(nome);
  return curtos[txt]||txt;
}

function vxPodeAdministrar(){
  return ['dir','fin','dono'].includes(role);
}

function vxVendaAtrasada(v){
  if(!v||v.distratada) return false;
  if(PRAZOS_ETAPA[v.etapa]===null||v.etapa>=ETAPAS.length-1) return false;
  const a=calcAtraso(v);
  return a!==null&&a>0;
}

// Cartoes de resumo no topo do Acompanhamento (seguem os filtros aplicados).
function renderVendasResumo(lista){
  const alvo=document.getElementById('vx-kpis');
  if(!alvo) return;
  const vendas=Array.isArray(lista)?lista:[];
  const ativas=vendas.filter(v=>!v.distratada);
  const distratos=vendas.length-ativas.length;
  const finalIdx=ETAPAS.length-1;
  const vgv=ativas.reduce((s,v)=>s+(Number(v.valor)||0),0);
  const aReceber=ativas.filter(v=>v.etapa<finalIdx).reduce((s,v)=>s+comVis(v),0);
  const recebida=ativas.filter(v=>v.etapa>=finalIdx).reduce((s,v)=>s+comVis(v),0);
  const atrasadas=ativas.filter(vxVendaAtrasada).length;
  const filtroAtrasoAtivo=typeof fPrazo!=='undefined'&&fPrazo==='atrasada';
  const cards=[
    {ic:'casa',l:'Vendas ativas',v:String(ativas.length),d:distratos?`${distratos} distrato${distratos!==1?'s':''} na lista`:'nenhum distrato na lista'},
    {ic:'dinheiro',l:'VGV',v:vxValorCurto(vgv),d:'valor total vendido'},
    {ic:'moedas',l:'Comissão a receber',v:vxValorCurto(aReceber),d:zUiText(lblCom()),acc:true},
    {ic:'relogio',l:'Atrasadas',v:String(atrasadas),d:filtroAtrasoAtivo?'clique para ver todas':'clique para filtrar',warn:atrasadas>0,click:`setFiltroPrazoRapido('atrasada')`,on:filtroAtrasoAtivo}
  ];
  if(vxPodeAdministrar()){
    const bonusPend=ativas.filter(v=>bonusTemGestao(v)&&bonusStatusVenda(v)!=='pago');
    const bonusValor=bonusPend.reduce((s,v)=>s+bonusLiquidoTotal(v),0);
    cards.push({ic:'presente',l:'Bônus pendentes',v:String(bonusPend.length),d:bonusPend.length?`${vxValorCurto(bonusValor)} líquidos`:'nada pendente'});
  }else{
    cards.push({ic:'check',l:'Comissão recebida',v:vxValorCurto(recebida),d:'vendas concluídas'});
  }
  alvo.innerHTML=cards.map(c=>`<div class="vx-kpi${c.acc?' acc':''}${c.warn?' warn':''}${c.on?' on':''}${c.click?' click':''}"${c.click?` onclick="${c.click}" role="button" tabindex="0"`:''}><div class="vx-kpi-ic">${vxIcon(c.ic)}</div><div class="vx-kpi-tx"><div class="vx-kpi-l">${zUiText(c.l)}</div><div class="vx-kpi-v">${c.v}</div><div class="vx-kpi-d">${zUiText(c.d)}</div></div></div>`).join('');
}

// Abas do detalhe da venda. A aba escolhida fica guardada ao trocar de venda.
let vxAbaDetalhe='resumo';
// Venda em foco: o topo do módulo recolhe e o card usa a altura toda da tela.
// A lista continua ao lado. No celular (até 820px) o CSS não muda nada.
function vxEmFoco(){
  return !!document.getElementById('mod-vendas')?.classList.contains('vx-foco');
}

function vxBotaoFocoHTML(){
  const foco=vxEmFoco();
  const texto=zUiText(foco?'Reduzir venda':'Ampliar venda');
  return `<button class="vx-ibtn vx-btn-foco" type="button" title="${texto}" aria-label="${texto}" onclick="vxDefinirFoco(${!foco})">${vxIcon(foco?'reduzir':'ampliar')}</button>`;
}

function vxDefinirFoco(ligado){
  const pagina=document.getElementById('mod-vendas');
  if(!pagina||pagina.classList.contains('vx-foco')===!!ligado) return;
  pagina.classList.toggle('vx-foco',!!ligado);
  pagina.scrollTop=0;
  const botao=pagina.querySelector('.vx-btn-foco');
  if(botao) botao.outerHTML=vxBotaoFocoHTML();
  if(curVId) document.getElementById('vr-'+curVId)?.scrollIntoView({block:'nearest'});
}

function vxAbrirVenda(id){
  const mudou=curVId!==id;
  showVDetail(id);
  vxDefinirFoco(true);
  const corpo=document.getElementById('vd-body');
  if(mudou&&corpo) corpo.scrollTop=0;
}

document.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||!vxEmFoco()) return;
  if(document.getElementById('mod-vendas').classList.contains('hidden')) return;
  if(document.querySelector('.modal-backdrop.show')||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName||'')) return;
  vxDefinirFoco(false);
});

function setVxAbaDetalhe(aba){
  vxAbaDetalhe=aba||'resumo';
  const corpo=document.getElementById('vd-body');
  if(!corpo) return;
  corpo.querySelectorAll('[data-vx-tab]').forEach(b=>b.classList.toggle('on',b.dataset.vxTab===vxAbaDetalhe));
  corpo.querySelectorAll('[data-vx-pane]').forEach(p=>p.classList.toggle('hidden',p.dataset.vxPane!==vxAbaDetalhe));
}

function vxAbasDetalheHTML(abas){
  const existe=abas.some(a=>a.id===vxAbaDetalhe);
  if(!existe) vxAbaDetalhe='resumo';
  return `<div class="vx-tabs" role="tablist">${abas.map(a=>`<button type="button" role="tab" class="vx-tab${a.id===vxAbaDetalhe?' on':''}" data-vx-tab="${a.id}" onclick="setVxAbaDetalhe('${a.id}')">${zUiText(a.label)}${a.badge?`<b>${a.badge}</b>`:''}</button>`).join('')}</div>`;
}

function vxPaneHTML(id,conteudo){
  return `<div class="vx-pane${id===vxAbaDetalhe?'':' hidden'}" data-vx-pane="${id}">${conteudo}</div>`;
}

// Barra que mostra quanto da comissao liquida fica com cada pessoa.
function vxBarraDivisaoHTML(membros,total){
  const cores=['#E8C46A','#C99A2E','#9C7622','#7A5C1C','#5E4716','#4A4A4A','#6B6B6B'];
  const itens=membros.filter(m=>m.val>0);
  if(!itens.length||!(total>0)) return '';
  const partes=itens.map((m,i)=>{
    const pct=m.val/total*100;
    const cor=m.c==='Imobiliária'?'#4A4A4A':cores[i%cores.length];
    return {pct,cor,label:`${zUiText(m.c)} ${Math.round(pct)}%`};
  });
  return `<div class="vx-split-bar">${partes.map(p=>`<i style="width:${p.pct.toFixed(2)}%;background:${p.cor}"></i>`).join('')}</div><div class="vx-split-leg">${partes.map(p=>`<span><span class="vx-dot" style="background:${p.cor}"></span>${p.label}</span>`).join('')}</div>`;
}

// Graficos do relatorio: VGV por mes, etapas e ranking de corretores.
function vxDataVendaTs(v){
  const m=String(v&&v.data||'').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if(m) return new Date(+m[3],+m[2]-1,+m[1]).getTime();
  const iso=Date.parse(String(v&&v.data||''));
  return Number.isFinite(iso)?iso:0;
}

function vxRelatorioAnalisesHTML(lista,mesSelecionado){
  const ativas=lista.filter(v=>!v.distratada);
  const todasVisiveis=vendasU(VENDAS).filter(v=>!v.distratada);
  const porMes={};
  todasVisiveis.forEach(v=>{
    const m=v.mes||'—';
    if(!porMes[m]) porMes[m]={vgv:0,n:0,ts:0};
    porMes[m].vgv+=Number(v.valor)||0;
    porMes[m].n++;
    porMes[m].ts=Math.max(porMes[m].ts,vxDataVendaTs(v));
  });
  // Ordena pelo dia mais recente de cada mes (o campo mes nao traz o ano).
  const meses=Object.keys(porMes).sort((a,b)=>porMes[a].ts-porMes[b].ts).slice(-6);
  const maxVgv=Math.max(1,...meses.map(m=>porMes[m].vgv));
  const barras=meses.map(m=>{
    const d=porMes[m];
    const h=Math.max(4,Math.round(d.vgv/maxVgv*100));
    const on=mesSelecionado&&mesSelecionado!=='TODOS'?m===mesSelecionado:m===meses[meses.length-1];
    const nomeMes=zUiText(m).split(/\s+/)[0];
    return `<div class="vx-bar${on?' on':''}"><span class="vx-bar-v">${vxValorCurto(d.vgv)}</span><div class="vx-bar-track"><i style="height:${h}%"></i></div><span class="vx-bar-m">${nomeMes.charAt(0)+nomeMes.slice(1,3).toLowerCase()}</span><span class="vx-bar-n">${d.n} venda${d.n!==1?'s':''}</span></div>`;
  }).join('');

  const porEtapa=ETAPAS.map((_,i)=>ativas.filter(v=>v.etapa===i).length);
  const maxEtapa=Math.max(1,...porEtapa);
  const etapasHTML=ETAPAS.map((e,i)=>`<div class="vx-hbar"><span class="vx-hbar-l" title="${zUiText(e)}">${vxEtapaCurta(e)}</span><span class="vx-hbar-t"><i style="width:${Math.round(porEtapa[i]/maxEtapa*100)}%"></i></span><b>${porEtapa[i]}</b></div>`).join('');

  const porCorretor={};
  ativas.forEach(v=>{
    const c=v.corretor||'—';
    if(!porCorretor[c]) porCorretor[c]={n:0,vgv:0,com:0};
    porCorretor[c].n++;
    porCorretor[c].vgv+=Number(v.valor)||0;
    porCorretor[c].com+=comC(v);
  });
  const ranking=Object.entries(porCorretor).sort((a,b)=>b[1].vgv-a[1].vgv).slice(0,5);
  const rankingHTML=ranking.length?ranking.map(([nome,d],i)=>`<div class="vx-rank"><span class="vx-rank-p">${i+1}º</span><div class="vx-av sm">${ini(nome)}</div><div class="vx-rank-n"><b>${zUiText(nome)}</b><small>${d.n} venda${d.n!==1?'s':''} · ${vxValorCurto(d.vgv)}</small></div><b class="vx-gold">${vxValorCurto(d.com)}</b></div>`).join(''):`<div class="vx-empty-sm">${zUiText('Sem vendas no período.')}</div>`;

  return `<div class="vx-rel-grid">
    <div class="vx-card"><div class="vx-sec-t">${zUiText('VGV dos últimos meses')}</div><div class="vx-bars">${barras||`<div class="vx-empty-sm">${zUiText('Sem vendas.')}</div>`}</div></div>
    <div class="vx-card"><div class="vx-sec-t">${zUiText('Onde as vendas estão agora')}</div><div class="vx-hbars">${etapasHTML}</div></div>
    <div class="vx-card"><div class="vx-sec-t">${zUiText('Ranking de corretores (VGV)')}</div>${rankingHTML}<div class="vx-rank-nota">${zUiText('Valor em dourado: comissão do corretor.')}</div></div>
  </div>`;
}

function vxPct(valor){
  const n=(Number(valor)||0)*100;
  return n.toLocaleString('pt-BR',{maximumFractionDigits:2})+'%';
}
