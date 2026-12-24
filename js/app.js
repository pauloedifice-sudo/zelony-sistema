// APP.JS
// Relatorio, detalhe de venda, anexos, exportacoes

let histObsSalvando=false;
let pendComercialSalvando=false;
let pendComercialModo='fechado';

function setHistObsLoading(loading){
  histObsSalvando=loading;
  const campo=document.getElementById('vh-obs-input');
  const botao=document.getElementById('vh-obs-btn');
  const status=document.getElementById('vh-obs-status');
  if(campo) campo.disabled=loading;
  if(botao){
    botao.disabled=loading;
    botao.textContent=loading?zUiText('⏳ Registrando observação...'):zUiText('📝 Registrar observação');
    botao.style.opacity=loading?'0.8':'1';
    botao.style.cursor=loading?'wait':'pointer';
  }
  if(status) status.style.display=loading?'flex':'none';
}

async function salvarObsHistorico(){
  if(typeof appPodePersistirNoSupabase==='function'&&!appPodePersistirNoSupabase({mensagem:'Sem conexão com o Supabase. O histórico da venda está em modo consulta.'})) return;
  if(histObsSalvando) return;
  const v=VENDAS.find(x=>x.id===curVId);
  if(!v) return;
  const campo=document.getElementById('vh-obs-input');
  if(!campo) return;
  const obs=campo.value.trim();
  if(!obs){
    campo.focus();
    showToast(zUiText('⚠️'),zUiText('Digite uma observação para registrar no histórico.'));
    return;
  }
  const original=JSON.parse(JSON.stringify(v));
  const quem=usuarioLogado?usuarioLogado.nome.split(' ')[0]:'Sistema';
  v.hist.push(criarRegistroHistorico({e:v.etapa,u:quem,o:obs,tipo:'obs'}));
  setHistObsLoading(true);
  try{
    await dbAtualizarVenda(v);
    salvarLS();
    setHistObsLoading(false);
    showVDetail(v.id);
    showToast(zUiText('📝'),zUiText('Observação registrada no histórico.'));
  }catch(e){
    Object.assign(v, original);
    setHistObsLoading(false);
    showVDetail(v.id);
    console.error('Erro ao registrar observação no histórico:', e);
    showToast(zUiText('❌'),zUiText('Falha ao registrar observação no banco. Tente novamente.'));
  }
}

function setPendenciaComercialLoading(loading){
  pendComercialSalvando=loading;
  const editando=pendComercialModo==='editar';
  const campo=document.getElementById('pc-obs-input');
  const status=document.getElementById('pc-status');
  const salvar=document.getElementById('pc-btn-save');
  const cancelar=document.getElementById('pc-btn-cancel');
  const editar=document.getElementById('pc-btn-edit');
  const abrir=document.getElementById('pc-btn-open');
  const resolver=document.getElementById('pc-btn-resolver');
  if(campo) campo.disabled=loading;
  if(status) status.style.display=loading?'flex':'none';
  if(salvar){
    salvar.disabled=loading;
    salvar.textContent=loading?zUiText(editando?'⏳ Atualizando pendência...':'⏳ Registrando pendência...'):zUiText(editando?'✏️ Salvar pendência':'🟠 Registrar pendência');
    salvar.style.opacity=loading?'0.8':'1';
    salvar.style.cursor=loading?'wait':'pointer';
  }
  if(cancelar) cancelar.disabled=loading;
  if(editar) editar.disabled=loading;
  if(abrir) abrir.disabled=loading;
  if(resolver){
    resolver.disabled=loading;
    resolver.textContent=loading?zUiText('⏳ Processando...'):zUiText('✅ Resolver pendência');
    resolver.style.opacity=loading?'0.8':'1';
    resolver.style.cursor=loading?'wait':'pointer';
  }
}

function togglePendenciaComercialForm(modo='nova'){
  pendComercialModo=modo;
  if(curVId) showVDetail(curVId);
  setTimeout(()=>{
    const campo=document.getElementById('pc-obs-input');
    if(campo){
      campo.focus();
      campo.setSelectionRange(campo.value.length,campo.value.length);
    }
  },0);
}

function fecharPendenciaComercialForm(){
  pendComercialModo='fechado';
  if(curVId) showVDetail(curVId);
}

async function salvarPendenciaComercial(){
  if(typeof appPodePersistirNoSupabase==='function'&&!appPodePersistirNoSupabase({mensagem:'Sem conexão com o Supabase. A pendência comercial está bloqueada no modo consulta.'})) return;
  if(pendComercialSalvando) return;
  const v=VENDAS.find(x=>x.id===curVId);
  if(!v) return;
  const campo=document.getElementById('pc-obs-input');
  if(!campo) return;
  const obs=campo.value.trim();
  if(!obs){
    campo.focus();
    showToast(zUiText('⚠️'),zUiText('Descreva a pendência comercial antes de registrar.'));
    return;
  }
  const original=JSON.parse(JSON.stringify(v));
  const quem=usuarioLogado?usuarioLogado.nome.split(' ')[0]:'Sistema';
  const jaExiste=typeof temPendenciaComercial==='function'&&temPendenciaComercial(v);
  v.hist=v.hist||[];
  v.hist.push(criarRegistroHistorico({e:v.etapa,u:quem,o:obs,tipo:jaExiste?'pend_comercial_editada':'pend_comercial'}));
  setPendenciaComercialLoading(true);
  try{
    await dbAtualizarVenda(v);
    salvarLS();
    pendComercialModo='fechado';
    setPendenciaComercialLoading(false);
    renderFiltros();
    renderVList();
    showVDetail(v.id);
    showToast(zUiText('🟠'),zUiText(jaExiste?'Pendência comercial atualizada com sucesso.':'Pendência comercial registrada com sucesso.'));
  }catch(e){
    Object.assign(v,original);
    pendComercialModo='fechado';
    setPendenciaComercialLoading(false);
    renderFiltros();
    renderVList();
    showVDetail(v.id);
    console.error('Erro ao salvar pendência comercial:', e);
    showToast(zUiText('❌'),zUiText('Falha ao salvar a pendência comercial no banco. Tente novamente.'));
  }
}

async function resolverPendenciaComercial(){
  if(typeof appPodePersistirNoSupabase==='function'&&!appPodePersistirNoSupabase({mensagem:'Sem conexão com o Supabase. A pendência comercial está bloqueada no modo consulta.'})) return;
  if(pendComercialSalvando) return;
  const v=VENDAS.find(x=>x.id===curVId);
  if(!v||(typeof temPendenciaComercial==='function'&&!temPendenciaComercial(v))) return;
  if(!confirm(zUiText('Resolver a pendência comercial desta venda?'))) return;
  const original=JSON.parse(JSON.stringify(v));
  const quem=usuarioLogado?usuarioLogado.nome.split(' ')[0]:'Sistema';
  v.hist=v.hist||[];
  v.hist.push(criarRegistroHistorico({e:v.etapa,u:quem,o:'Pendência comercial resolvida.',tipo:'pend_comercial_resolvida'}));
  setPendenciaComercialLoading(true);
  try{
    await dbAtualizarVenda(v);
    salvarLS();
    pendComercialModo='fechado';
    setPendenciaComercialLoading(false);
    renderFiltros();
    renderVList();
    showVDetail(v.id);
    showToast(zUiText('✅'),zUiText('Pendência comercial resolvida.'));
  }catch(e){
    Object.assign(v,original);
    pendComercialModo='fechado';
    setPendenciaComercialLoading(false);
    renderFiltros();
    renderVList();
    showVDetail(v.id);
    console.error('Erro ao resolver pendência comercial:', e);
    showToast(zUiText('❌'),zUiText('Falha ao resolver a pendência comercial no banco. Tente novamente.'));
  }
}

function getHistVisual(h){
  if(h.tipo==='edicao') return {label:'✏️ Edição registrada',color:'#3060B8'};
  if(h.tipo==='distrato') return {label:'⚠️ Distrato',color:'#C05030'};
  if(h.tipo==='reversao') return {label:'↩ Etapa revertida',color:'#C08020'};
  if(h.tipo==='reversao_distrato') return {label:'↩️ Distrato revertido',color:'#2E7E5E'};
  if(h.tipo==='bonus_gestao'){
    const meta=typeof bonusStatusMeta==='function'?bonusStatusMeta(h.bonusStatus||'pendente'):{label:'Gestão do bonus',color:'#2E7E5E'};
    return {label:`🎁 Gestão do bonus${meta.label?`: ${zUiText(meta.label)}`:''}`,color:meta.color||'#2E7E5E'};
  }
  if(h.tipo==='obs') return {label:'📝 Observação registrada',color:'#7A5AC8'};
  if(h.tipo==='pend_comercial') return {label:'🟠 Pendência comercial aberta',color:'#C08020'};
  if(h.tipo==='pend_comercial_editada') return {label:'🟠 Pendência comercial atualizada',color:'#C08020'};
  if(h.tipo==='pend_comercial_resolvida') return {label:'✅ Pendência comercial resolvida',color:'#2E7E5E'};
  if(h.tipo==='corretor_vinculo') return {label:'🧑‍💼 Corretor marcado como externo',color:'#2E7E5E'};
  if(h.tipo==='corretor_troca') return {label:'🔁 Corretor da venda alterado',color:'#3060B8'};
  if(h.tipo==='prev_receb_manual') return {label:`📅 Previsão manual: ${zUiText(h.prevData||'—')}`,color:'#2E7E5E'};
  if(h.tipo==='prev_receb_editada') return {label:`📅 Previsão atualizada: ${zUiText(h.prevAnterior?`${h.prevAnterior} → ${h.prevData||'—'}`:(h.prevData||'—'))}`,color:'#3060B8'};
  return {label:ETAPAS[h.e],color:'var(--gold)'};
}

function limparDetalheVenda(mensagem='Selecione uma venda'){
  curVId=null;
  zSetState('state.ui.curVId', curVId);
  document.querySelectorAll('.vrow').forEach(r=>r.classList.remove('active'));
  const vazio=document.getElementById('vd-empty');
  const corpo=document.getElementById('vd-body');
  if(vazio) vazio.innerHTML=`<div style="font-size:28px;opacity:0.25;color:var(--gold);">◈</div><div style="font-size:13px;color:var(--tm);">${zUiText(mensagem)}</div>`;
  if(corpo){
    corpo.innerHTML='';
    corpo.classList.add('hidden');
  }
  if(vazio) vazio.classList.remove('hidden');
}

function showVDetail(id){
  const vendasVisiveis=typeof vendasU==='function'?vendasU(VENDAS):VENDAS;
  const v=vendasVisiveis.find(x=>x.id===id);
  if(!v){ limparDetalheVenda(); return; }
  const mudouVenda=curVId!==id;
  if(mudouVenda) pendComercialModo='fechado';
  curVId=id;
  zSetState('state.ui.curVId', curVId);
  normalizarVendaNumeros(v);
  const pendencia=typeof getPendenciaComercial==='function'?getPendenciaComercial(v):null;
  if(!pendencia&&pendComercialModo==='editar') pendComercialModo='fechado';
  const podeGerirPendencia=role!=='rh'&&!v.distratada;
  const formPendAberto=(pendComercialModo==='nova'||pendComercialModo==='editar')&&podeGerirPendencia;
  document.querySelectorAll('.vrow').forEach(r=>r.classList.remove('active'));
  const row=document.getElementById('vr-'+id);
  if(row) row.classList.add('active');
  document.getElementById('vd-empty').classList.add('hidden');
  document.getElementById('vd-body').classList.remove('hidden');
  const isFinal=v.etapa>=ETAPAS.length-1;

  const podeAdm=['fin','dir','dono'].includes(role);
  const ultimoHist=v.hist.slice(-1)[0];
  const steps=ETAPAS.map((e,i)=>{
    const done=i<v.etapa, cur=i===v.etapa;
    const label=zUiText(e);
    return`<div class="vx-sp${done?' done':''}${cur?' cur':''}"><div class="vx-sp-b" title="${label}">${done?zUiText('✓'):i+1}</div><div class="vx-sp-t">${label}</div></div>`;
  }).join('');

  const podeVerImposto=['dir','fin','dono'].includes(role);
  const valorImposto=impostoComissao(v);
  const miniCard=(l,val,d,extra='')=>`<div class="vx-mini ${extra}"><div class="vx-mini-l">${zUiText(l)}</div><div class="vx-mini-v">${val}</div>${d?`<div class="vx-mini-d">${d}</div>`:''}</div>`;
  let mH='';
  if(role==='cor'){
    mH=miniCard('Valor de venda',fmt(v.valor),zUiText(v.mes||''))+miniCard('Minha comissão',`<span class="vx-gold">${fmt(comC(v))}</span>`,`${pctSeguro(v.pct_cor,1)} ${zUiText('líq.')}`,'acc')+miniCard('Etapa',`${v.etapa+1}/${ETAPAS.length}`,zUiText(ETAPAS[v.etapa]))+miniCard('Status',zUiText(isFinal?'Pago':'Em andamento'),'');
  }else if(role==='cap'){
    mH=miniCard('Valor venda',fmt(v.valor),zUiText(v.mes||''))+miniCard('Com. corretor',fmt(comC(v)),'')+miniCard('Com. capitão',`<span class="vx-gold">${fmt(comCap(v))}</span>`,'','acc')+miniCard('Total visível',fmt(comCap(v)+comC(v)),'');
  }else if(role==='ger'){
    mH=miniCard('Valor venda',fmt(v.valor),zUiText(v.mes||''))+miniCard('Com. corretor',fmt(comC(v)),'')+miniCard('Com. capitão',fmt(comCap(v)),'')+miniCard('Com. gerente',`<span class="vx-gold">${fmt(comG(v))}</span>`,'','acc');
  }else{
    mH=miniCard('Valor da venda',fmt(v.valor),zUiText(v.mes||''))+miniCard('Comissão bruta',fmt(comBruta(v)),`${vxPct(v.pct)} ${zUiText('da venda')}`)+miniCard('Imposto',`<span class="vx-amb">− ${fmt(valorImposto)}</span>`,`${vxPct(v.imp)} ${zUiText('da comissão')}`)+miniCard('Comissão líquida',`<span class="vx-gold">${fmt(comTotal(v))}</span>`,`${zUiText('Zelony fica com')} ${fmt(comZ(v))}`,'acc');
  }

  const mbs=[];
  mbs.push({n:v.corretor,c:'Corretor',val:comC(v),pct:v.pct_cor});
  if(['cap','ger','dir','fin','dono'].includes(role)&&v.capitao) mbs.push({n:v.capitao,p:'capitao',c:'Capitão',val:comCap(v),pct:v.pct_cap});
  if(['ger','dir','fin','dono'].includes(role)) mbs.push({n:v.gerente,p:'gerente',c:'Gerente',val:comG(v),pct:v.pct_ger});
  if(['dir','fin','dono'].includes(role)) mbs.push({n:v.diretor,p:'diretor',c:'Diretor',val:comD(v),pct:v.pct_dir});
  if(['dir','fin','dono'].includes(role)&&v.diretor2) mbs.push({n:v.diretor2,p:'diretor2',c:'Diretor 2',val:comD2(v),pct:v.pct_dir2});
  if(['fin','dono'].includes(role)) mbs.push({n:'Zelony',c:'Imobiliária',val:comZ(v),pct:pctZelony(v)});

  const rhRow=(['dir','fin','dono','rh'].includes(role)&&v.pct_rh>0)?`<div class="vx-crow vx-crow-rh"><div class="vx-av sm">${zUiText('RH')}</div><div class="vx-crow-n"><b>${zUiText('RH — Comissão preservada')}</b><small>${pctSeguro(v.pct_rh,1)}</small></div><div class="vx-crow-pg"></div><b class="vx-crow-v">${fmt(comRH(v))}</b></div>`:'';
  const resumoContaComissao=podeVerImposto?`<div class="vx-conta"><span>${zUiText('Comissão bruta')} <b>${fmt(comBruta(v))}</b> (${vxPct(v.pct)}) ${zUiText('−')} ${zUiText('imposto')} <b class="vx-amb">${fmt(valorImposto)}</b> (${vxPct(v.imp)})</span><span>= ${zUiText('Líquida')} <b class="vx-gold vx-big">${fmt(comTotal(v))}</b></span></div>`:'';
  const bonusBruto=bonusBrutoTotal(v);
  const bonusLiquido=bonusLiquidoTotal(v);
  const bonusImposto=impostoBonusTotal(v);
  const bonusForma=typeof bonusFormaVenda==='function'?bonusFormaVenda(v):'';
  const bonusStatus=typeof bonusStatusVenda==='function'?bonusStatusVenda(v):'';
  const bonusStatusInfo=bonusTemGestao(v)&&typeof bonusStatusMeta==='function'?bonusStatusMeta(bonusStatus):null;
  const bonusFormaInfo=bonusTemGestao(v)&&typeof bonusFormaMeta==='function'?bonusFormaMeta(bonusForma):null;
  const bonusHistorico=typeof bonusUltimoHistorico==='function'?bonusUltimoHistorico(v):null;
  const podeGerirBonus=typeof podeGerirBonusVenda==='function'&&podeGerirBonusVenda(v);
  const corStatusBonus={pendente:'amb',nota_gerada:'blu',pago:'grn'};
  const corFormaBonus={antecipado:'red',comissao:'gold'};

  const distH=`<div class="vx-card-in">
    ${['fin','dono'].includes(role)?`<div class="vx-between"><div class="vx-sec-t">${zUiText('Como a comissão líquida é dividida')}</div><div class="vx-muted">${zUiText('Total líquido')} <b class="vx-gold vx-big">${fmt(comTotal(v))}</b></div></div>${typeof vxBarraDivisaoHTML==='function'?vxBarraDivisaoHTML(mbs,comTotal(v)):''}`:`<div class="vx-sec-t">${zUiText('Distribuição da comissão')}</div>`}
    <div class="vx-ctable"><div class="vx-crow vx-crow-h"><span>${zUiText('Pessoa')}</span><span>${zUiText('Pagamento')}</span><span class="vx-r">${zUiText('Valor')}</span></div>${mbs.map(m=>{
    const corretorExterno=typeof corretorVendaEhExterno==='function'&&corretorVendaEhExterno(v);
    const usuario=m.c==='Corretor'
      ? (typeof getUsuarioCorretorDaVenda==='function'?getUsuarioCorretorDaVenda(v,{permitirAproximado:false}):USUARIOS.find(u=>campoVendaBatePessoa(m.n,u,{exato:true})))
      : (m.p&&typeof getUsuarioVendaPorCampo==='function'?getUsuarioVendaPorCampo(v,m.p):null)
        ||(m.c==='Imobiliária'?null:(USUARIOS.find(u=>campoVendaBatePessoa(m.n,u,{exato:true}))||USUARIOS.find(u=>campoVendaBatePessoa(m.n,u))));
    const pixCopyArg=encodeURIComponent(String((usuario&&usuario.pix)||''));
    let pagamento='';
    if(m.c==='Imobiliária') pagamento=`<span class="vx-muted">—</span>`;
    else if(corretorExterno&&m.c==='Corretor') pagamento=`<span class="vx-chip blu">${zUiText('Corretor externo')}</span>`;
    else if(usuario&&usuario.pix) pagamento=`<button class="vx-chip vx-pix" type="button" title="${zUiText('Copiar chave Pix')}" onmousedown="event.preventDefault()" onclick="event.preventDefault();event.stopPropagation();copiarTexto(decodeURIComponent('${pixCopyArg}'),'Chave Pix');return false;">${vxIcon('chave','s')}${zUiText(usuario.pixTipo||'Pix')}: ${zUiText(usuario.pix)} ${vxIcon('copiar','s')}</button>${usuario.banco?`<span class="vx-banco">${zUiText(usuario.banco)}</span>`:''}`;
    else if(usuario&&usuario.banco) pagamento=`<span class="vx-chip">${zUiText(usuario.banco)}</span>`;
    else pagamento=`<span class="vx-chip amb">${vxIcon('alerta','s')}${zUiText('Sem dados bancários')}</span>`;
    return`<div class="vx-crow"><div class="vx-av sm">${ini(m.n)}</div><div class="vx-crow-n"><b>${zUiText(m.n||'—')}</b><small>${zUiText(m.c)} ${zUiText('·')} ${pctSeguro(m.pct,2)}</small></div><div class="vx-crow-pg">${pagamento}</div><b class="vx-crow-v${m.c==='Imobiliária'?'':' vx-gold'}">${fmt(m.val)}</b></div>`;
  }).join('')}${rhRow}</div>
    ${resumoContaComissao}
  </div>`;

  const bonusDist=(()=>{
    if(!v.bonus||v.bonus<=0) return [];
    if(role==='cor') return [{n:v.corretor,c:'Corretor',val:bonusCor(v),pct:v.bonus_pct_cor}];
    if(role==='cap'){
      const atuaComoCorretor=!!usuarioLogado&&typeof corretorVendaPertenceAoUsuario==='function'&&corretorVendaPertenceAoUsuario(v,usuarioLogado);
      return atuaComoCorretor?[{n:v.corretor,c:'Corretor',val:bonusCor(v),pct:v.bonus_pct_cor}]:[];
    }
    if(role==='ger') return [{n:v.gerente,c:'Gerente',val:bonusGer(v),pct:v.bonus_pct_ger},{n:v.corretor,c:'Corretor',val:bonusCor(v),pct:v.bonus_pct_cor}];
    if(['dir','fin','dono'].includes(role)){
      const itens=[
        {n:v.diretor,c:'Diretor',val:bonusDir(v),pct:v.bonus_pct_dir}
      ];
      if(v.diretor2) itens.push({n:v.diretor2,c:'Diretor 2',val:bonusDir2(v),pct:v.bonus_pct_dir2});
      itens.push({n:v.gerente,c:'Gerente',val:bonusGer(v),pct:v.bonus_pct_ger},{n:v.corretor,c:'Corretor',val:bonusCor(v),pct:v.bonus_pct_cor});
      return itens;
    }
    return [];
  })().filter(b=>b.pct>0);
  const bonusH=bonusDist.length?`<div class="vx-card-in"><div class="vx-sec-t vx-grn">${zUiText('Bônus da construtora')}</div><div class="vx-row-chips"><span class="vx-chip grn">${fmt(bonusLiquido)} ${zUiText('líquido')}</span><span class="vx-chip">${fmt(bonusBruto)} ${zUiText('bruto')}</span>${bonusImposto>0?`<span class="vx-chip amb">− ${fmt(bonusImposto)} ${zUiText('imposto')} (${vxPct(v.imp)})</span>`:''}</div><div class="vx-ctable">${bonusDist.map(b=>`<div class="vx-crow"><div class="vx-av sm">${ini(b.n)}</div><div class="vx-crow-n"><b>${zUiText(b.n)}</b><small>${zUiText(b.c)} ${zUiText('·')} ${b.pct}% ${zUiText('do bônus líquido')}</small></div><div class="vx-crow-pg"></div><b class="vx-crow-v vx-grn">${fmt(b.val)}</b></div>`).join('')}</div></div>`:'';
  const bonusGestaoH=bonusTemGestao(v)?`<div class="vx-card-in"><div class="vx-sec-t vx-grn">${zUiText('Gestão operacional do bônus')}</div><div class="vx-row-chips">${bonusStatusInfo?`<span class="vx-chip ${corStatusBonus[bonusStatus]||'amb'}">${vxIcon('presente','s')}${zUiText(bonusStatusInfo.label)}</span>`:''}${bonusFormaInfo?`<span class="vx-chip ${corFormaBonus[bonusForma]||''}">${zUiText(bonusFormaInfo.label)}</span>`:''}</div><div class="vx-texto">${zUiText(bonusEntraNoRepasseComissao(v)?'Esse bônus deve ser incluído manualmente na saída de comissão. Marcar a venda como Comissão recebida não gera lançamentos no financeiro.':'Esse bônus deve ser controlado/pago em separado e registrado manualmente no financeiro.')}</div>${String(v.bonus_obs||'').trim()?`<div class="vx-nota"><div class="vx-sec-t">${zUiText('Observação / nota')}</div>${zUiText(String(v.bonus_obs||'').trim())}</div>`:''}${bonusHistorico?`<div class="vx-muted vx-small">${zUiText('Última atualização')}: ${zUiText(formatarMomentoHistorico(bonusHistorico))} ${zUiText('· por')} ${zUiText(bonusHistorico.u||'Sistema')}</div>`:''}${podeGerirBonus?`<div><button type="button" class="vx-btn grn" onclick="abrirGestaoBonus(${v.id})">${vxIcon('presente','s')}${zUiText('Gestão do bônus')}</button></div>`:''}</div>`:'';

  if(!v.anexos) v.anexos=[];
  const anexosH=renderAnexosSec(v);
  const corHistClara={'#3060B8':'#7FA8F0','#C05030':'#E0705A','#C08020':'#E5B04A','#2E7E5E':'#4CC38A','#7A5AC8':'#B49CF0'};
  const hH=[...v.hist].reverse().map(h=>{
    const hv=getHistVisual(h);
    const cor=corHistClara[hv.color]||hv.color;
    const categoriaDistrato=h.tipo==='distrato'&&h.categoriaDistrato?`<div class="vx-row-chips"><span class="vx-chip red">${zUiText('Categoria')}: ${zUiText(h.categoriaDistrato)}</span></div>`:'';
    const bonusGestaoMeta=h.tipo==='bonus_gestao'?(()=>{
      const statusMeta=typeof bonusStatusMeta==='function'?bonusStatusMeta(h.bonusStatus||'pendente'):null;
      const formaMeta=typeof bonusFormaMeta==='function'?bonusFormaMeta(h.bonusForma||'comissao'):null;
      return `<div class="vx-row-chips">${statusMeta?`<span class="vx-chip ${corStatusBonus[h.bonusStatus||'pendente']||'amb'}">${zUiText('Status')}: ${zUiText(statusMeta.label)}</span>`:''}${formaMeta?`<span class="vx-chip ${corFormaBonus[h.bonusForma||'comissao']||''}">${zUiText('Forma')}: ${zUiText(formaMeta.label)}</span>`:''}</div>`;
    })():'';
    return`<div class="hist-item"><div class="hlw"><div class="hd" style="background:${cor};"></div><div class="hl"></div></div><div style="flex:1;padding-bottom:3px;"><div style="font-size:12px;font-weight:600;color:${cor};">${zUiText(hv.label)}</div><div style="font-size:10px;color:var(--tm);margin-top:1px;">${zUiText(formatarMomentoHistorico(h))} ${zUiText('·')} ${zUiText('por')} ${zUiText(h.u)}</div>${categoriaDistrato}${bonusGestaoMeta}${h.o?`<div class="hobs">"${zUiText(h.o)}"</div>`:''}</div></div>`;
  }).join('');
  const obsComposer=`<div class="vx-obs"><div class="vx-sec-t">${zUiText('Registrar observação')}</div><textarea id="vh-obs-input" class="vx-textarea" placeholder="${zUiText('Escreva uma observação para ficar registrada no histórico desta venda...')}" onkeydown="if((event.ctrlKey||event.metaKey)&&event.key==='Enter'){salvarObsHistorico();}"></textarea><div id="vh-obs-status" style="display:none;font-size:11px;color:var(--tm);align-items:center;gap:8px;"><span style="font-size:13px;">⏳</span><span>${zUiText('Registrando observação no banco de dados...')}</span></div><div class="vx-between"><div class="vx-muted vx-small">${zUiText('Dica')}: ${zUiText('use Ctrl+Enter para registrar mais rápido.')}</div><button id="vh-obs-btn" type="button" class="vx-btn gold" onclick="salvarObsHistorico()">${zUiText('Registrar observação')}</button></div></div>`;

  const prevCard=(()=>{
    const prev=calcPrevisao(v);
    if(!prev) return '';
    const podeEditarPrevReceb=['fin','dir','dono'].includes(role)&&v.etapa>=ETAPAS.indexOf('Nota emitida')&&v.etapa<ETAPAS.length-1&&!v.distratada;
    const temAtraso=prev.totalAtraso>0;
    const origemCopy=prev.manual
      ? `${zUiText('Previsão manual')} ${prev.definidaPor?zUiText(`· definida por ${prev.definidaPor}`):''}${prev.registradaEm?zUiText(` em ${prev.registradaEm}`):''}`
      : zUiText('Estimativa automática usada até a etapa Nota emitida.');
    let situacao='';
    if(temAtraso){
      const detalhes=[];
      if(prev.atrasosAcumulados>0) detalhes.push(`${prev.atrasosAcumulados}d ${zUiText('em etapas anteriores')}`);
      if(prev.atrasoCorrente>0) detalhes.push(`${prev.atrasoCorrente}d ${zUiText(prev.manual?'desde a previsão manual':'na etapa atual')}`);
      if(prev.antecipacoes>0) detalhes.push(`−${prev.antecipacoes}d ${zUiText('antecipados')}`);
      situacao=`<div class="vx-red vx-small vx-strong">${prev.totalAtraso} ${zUiText(prev.manual?`dia${prev.totalAtraso!==1?'s':''} de atraso na previsão manual`:`dia${prev.totalAtraso!==1?'s':''} de atraso acumulado`)}</div>${detalhes.length?`<div class="vx-muted vx-small">${detalhes.join(' · ')}</div>`:''}`;
    }else if(prev.manual){
      situacao=`<div class="vx-grn vx-small">${zUiText('Dentro da previsão manual')}</div>`;
    }else if(prev.antecipacoes>0){
      situacao=`<div class="vx-grn vx-small vx-strong">${prev.antecipacoes} ${zUiText(`dia${prev.antecipacoes!==1?'s':''} antecipados`)}</div>`;
    }else{
      situacao=`<div class="vx-grn vx-small">${zUiText('No prazo estimado')}</div>`;
    }
    const acaoPrev=podeEditarPrevReceb?`<button type="button" class="vx-btn ${prev.manual?'':'gold'} sm" onclick="abrirModalPrevisaoRecebimento(${v.id})">${vxIcon('calendario','s')}${zUiText(prev.manual?'Editar previsão':'Definir previsão')}</button>`:'';
    return`<div class="vx-box${temAtraso?' warn':''}"><div class="vx-mini-l">${zUiText('Previsão de recebimento')}</div><div class="vx-prev-data">${zUiText(prev.data)}</div><div class="vx-muted vx-small">${origemCopy}</div>${situacao}${acaoPrev?`<div class="vx-acts">${acaoPrev}</div>`:''}</div>`;
  })();

  const etapaAtualCard=(()=>{
    const a=v.distratada?null:labelAtraso(v);
    const prazo=PRAZOS_ETAPA[v.etapa];
    const chip=a?(a.tipo==='atrasada'?`<span class="vx-chip red">${zUiText(a.label)}</span>`:a.tipo==='alerta'?`<span class="vx-chip amb">${zUiText(a.label)}</span>`:`<span class="vx-chip grn">${zUiText(a.label)}</span>`):(isFinal?`<span class="vx-chip grn">${zUiText('Concluída')}</span>`:'');
    const textoPrazo=prazo?`${zUiText('Prazo desta etapa')}: ${prazo} ${zUiText(`dia${prazo!==1?'s':''}`)}. `:'';
    const desde=ultimoHist&&ultimoHist.d?`${zUiText('Nesta etapa desde')} ${zUiText(ultimoHist.d)}.`:'';
    const botoes=[];
    if(podeAdm&&!isFinal) botoes.push(`<button class="vx-btn gold" onclick="abrirM(${v.id})">${zUiText('Avançar para')} ${zUiText(ETAPAS[v.etapa+1])} ${vxIcon('seta','s')}</button>`);
    if(podeAdm&&v.etapa>0) botoes.push(`<button class="vx-btn" onclick="voltarEtapa(${v.id})">${vxIcon('voltar','s')}${zUiText('Voltar etapa')}</button>`);
    const aviso=!podeAdm?`<div class="vx-muted vx-small">${zUiText('Apenas Financeiro ou Diretor podem avançar etapas.')}</div>`:'';
    return`<div class="vx-box${a&&a.tipo==='atrasada'?' warn':''}"><div class="vx-between"><div class="vx-mini-l${a&&a.tipo==='atrasada'?' vx-red':''}">${zUiText('Etapa atual')} ${zUiText('·')} ${v.etapa+1}/${ETAPAS.length}</div>${chip}</div><div class="vx-etapa-nome">${zUiText(ETAPAS[v.etapa])}</div><div class="vx-muted vx-small">${textoPrazo}${desde}</div>${botoes.length?`<div class="vx-acts">${botoes.join('')}</div>`:''}${aviso}</div>`;
  })();

  const pendenciaBox=(()=>{
    if(!podeGerirPendencia&&!pendencia) return '';
    return`<div class="pend-comercial-box ${pendencia?'active':''}">
      <div class="pend-comercial-head">
        <div>
          <div class="pend-comercial-kicker">${zUiText('Pendência comercial')}</div>
          <div class="pend-comercial-title">${pendencia?zUiText('Pendência comercial em aberto'):zUiText('Fluxo comercial sem pendências ativas')}</div>
        </div>
        ${pendencia?`<span class="pend-comercial-badge">${zUiText('🟠 Ativa')}</span>`:''}
      </div>
      ${pendencia?`<div class="pend-comercial-copy">${zUiText(pendencia.obs||'Sem descrição registrada para esta pendência.')}</div><div class="pend-comercial-meta">${zUiText('Aberta por')} ${zUiText(pendencia.por||'Sistema')} ${zUiText('em')} ${zUiText(pendencia.em||'—')}</div>`:`<div class="pend-comercial-meta">${zUiText('Use esta sinalização quando o comercial ainda precisar resolver alguma pendência antes de a venda seguir com segurança.')}</div>`}
      ${podeGerirPendencia?`<div class="pend-comercial-actions">${!pendencia?`<button id="pc-btn-open" type="button" class="btn-pend-primary" onclick="togglePendenciaComercialForm('nova')">${zUiText('🟠 Marcar pendência comercial')}</button>`:`${pendComercialModo!=='editar'?`<button id="pc-btn-edit" type="button" class="btn-pend-secondary" onclick="togglePendenciaComercialForm('editar')">${zUiText('✏️ Editar pendência')}</button>`:''}<button id="pc-btn-resolver" type="button" class="btn-pend-primary" onclick="resolverPendenciaComercial()">${zUiText('✅ Resolver pendência')}</button>`}</div>`:''}
      ${formPendAberto?`<div class="pend-comercial-form"><textarea id="pc-obs-input" placeholder="${zUiText('Ex.: documento pendente, ajuste comercial, retorno do cliente, divergência de informação...')}" onkeydown="if((event.ctrlKey||event.metaKey)&&event.key==='Enter'){salvarPendenciaComercial();}"></textarea><div id="pc-status" class="pend-comercial-status" style="display:none;"><span style="font-size:13px;">⏳</span><span>${zUiText('Salvando pendência comercial no banco de dados...')}</span></div><div class="pend-comercial-help">${zUiText('Dica')}: ${zUiText('registre aqui o que falta resolver e use Ctrl+Enter para salvar mais rápido.')}</div><div class="pend-comercial-actions"><button id="pc-btn-cancel" type="button" class="btn-pend-secondary" onclick="fecharPendenciaComercialForm()">${zUiText('Cancelar')}</button><button id="pc-btn-save" type="button" class="btn-pend-primary" onclick="salvarPendenciaComercial()">${zUiText(pendComercialModo==='editar'?'✏️ Salvar pendência':'🟠 Registrar pendência')}</button></div></div>`:''}
    </div>`;
  })();

  const abas=[{id:'resumo',label:'Resumo'},{id:'comissao',label:'Comissão'}];
  if(bonusH||bonusGestaoH) abas.push({id:'bonus',label:'Bônus'});
  abas.push({id:'historico',label:'Histórico',badge:v.hist.length||''});
  if(anexosH) abas.push({id:'anexos',label:'Anexos',badge:v.anexos.length||''});
  const acoesAdm=['dir','fin','dono'].includes(role)
    ? (!v.distratada
      ? `<div class="vx-acoes"><button class="vx-ibtn" type="button" title="${zUiText('Editar venda')}" aria-label="${zUiText('Editar venda')}" onclick="abrirEditVenda(${v.id})">${vxIcon('editar')}</button><button class="vx-ibtn" type="button" title="${zUiText('Trocar corretor')}" aria-label="${zUiText('Trocar corretor')}" onclick="abrirTrocarCorretor(${v.id})">${vxIcon('trocar')}</button><button class="vx-ibtn red" type="button" title="${zUiText('Registrar distrato')}" aria-label="${zUiText('Registrar distrato')}" onclick="abrirDistrato(${v.id})">${vxIcon('distrato')}</button></div>`
      : `<div class="vx-acoes"><button class="vx-btn grn sm" type="button" onclick="reverterDistrato(${v.id})">${vxIcon('reverter','s')}${zUiText('Reverter distrato')}</button></div>`)
    : '';
  const chipsTopo=[
    v.unidade?`<span class="vx-chip">${vxIcon('pin','s')}${zUiText(v.unidade)}</span>`:'',
    v.corretor?`<span class="vx-chip">${vxIcon('pessoa','s')}${zUiText(v.corretor)}</span>`:'',
    vxTelefonesClienteHTML(v),
    v.cca?`<span class="vx-chip blu">CCA: ${zUiText(v.cca)}</span>`:'',
    v.bonus>0?`<span class="vx-chip grn">${vxIcon('presente','s')}${zUiText('Bônus líq.')} ${fmt(bonusLiquido)}${bonusStatusInfo?` · ${zUiText(bonusStatusInfo.label)}`:''}</span>`:'',
    pendencia?`<span class="vx-chip amb">${vxIcon('bandeira','s')}${zUiText('Pendência comercial')}</span>`:''
  ].join('');

  document.getElementById('vd-body').innerHTML=`
  <div class="vx-det-head">
    <div class="vx-between vx-top">
      <div class="vx-det-id"><div class="vx-av lg${v.distratada?' red':''}">${ini(v.cliente)}</div><div><div class="vx-det-nome">${zUiHtml(clienteVendaTexto(v.cliente) || 'Sem cliente')}${v.distratada?` <span class="vx-chip red">${zUiText('DISTRATADA')}</span>`:''}</div><div class="vx-muted">${zUiHtml(v.produto)} ${zUiText('·')} ${zUiHtml(v.construtora)} ${zUiText('·')} ${zUiText('vendida em')} ${zUiText(v.data)}</div></div></div>
      <div class="vx-top-acoes">${acoesAdm}${vxBotaoFocoHTML()}</div>
    </div>
    ${chipsTopo?`<div class="vx-row-chips">${chipsTopo}</div>`:''}
    ${vxAbasDetalheHTML(abas)}
  </div>
  ${vxPaneHTML('resumo',`
    <div class="vx-mets">${mH}</div>
    <div class="vx-stepper">${steps}</div>
    <div class="vx-grid2">${etapaAtualCard}${prevCard||''}</div>
    ${pendenciaBox}
  `)}
  ${vxPaneHTML('comissao',distH)}
  ${abas.some(a=>a.id==='bonus')?vxPaneHTML('bonus',`${bonusH}${bonusGestaoH}`):''}
  ${vxPaneHTML('historico',`<div class="vx-card-in">${obsComposer}${hH||`<div class="vx-empty-sm">${zUiText('Nenhum registro no histórico ainda.')}</div>`}</div>`)}
  ${anexosH?vxPaneHTML('anexos',anexosH):''}`;

  const inp=document.getElementById('anexo-input-'+v.id);
  if(inp) inp.addEventListener('change',e=>handleAnexoUpload(e,v.id));
  const drop=document.getElementById('anexo-drop-'+v.id);
  if(drop){
    drop.addEventListener('dragover',e=>{e.preventDefault();drop.style.borderColor='var(--gold)';drop.style.background='var(--gold-bg)';});
    drop.addEventListener('dragleave',()=>{drop.style.borderColor='';drop.style.background='';});
    drop.addEventListener('drop',e=>{e.preventDefault();drop.style.borderColor='';drop.style.background='';const files=e.dataTransfer.files;if(files.length)processAnexoFiles(files,v.id);});
  }
  const pcInput=document.getElementById('pc-obs-input');
  if(pcInput&&pendencia&&pendComercialModo==='editar') pcInput.value=pendencia.obs||'';
  if(['dir','fin','dono'].includes(role)&&!v.anexosCarregados) carregarAnexosVenda(v.id);
  if(mudouVenda&&window.matchMedia&&window.matchMedia('(max-width: 760px)').matches){
    const detalhe=document.getElementById('vd-body');
    if(detalhe){
      setTimeout(()=>{
        detalhe.scrollIntoView({behavior:'smooth',block:'start'});
      },40);
    }
  }
}

function renderAnexosSec(v){
  const podeEditar=['dir','fin','dono'].includes(role);
  const podeVer=['dir','fin','dono'].includes(role);
  if(!podeVer) return '';
  const carregandoAnexos=!v.anexosCarregados&&(!v.anexos||!v.anexos.length);
  const tipos={comprovante:{label:'Comprovante',badge:'badge-comp',icon:'🧾'},contrato:{label:'Contrato',badge:'badge-cont',icon:'📄'},nota:{label:'Nota fiscal',badge:'badge-nota',icon:'📑'},outro:{label:'Outro',badge:'badge-outro',icon:'📎'}};
  const lista=v.anexos&&v.anexos.length?v.anexos.map((a,i)=>{
    const t=tipos[a.tipo]||tipos.outro;
    const ext=a.nome.split('.').pop().toLowerCase();
    const icon=['jpg','jpeg','png','gif','webp'].includes(ext)?'🖼️':ext==='pdf'?'📕':'📎';
    return`<div class="anexo-item"><span class="anexo-icon">${zUiText(icon)}</span><div class="anexo-info"><div class="anexo-nome" title="${zUiHtml(a.nome)}">${zUiHtml(a.nome)}</div><div class="anexo-meta">${zUiHtml(a.tamanho)} ${zUiText('·')} ${zUiText(a.data)} ${zUiText('·')} ${zUiText('por')} ${zUiHtml(a.por)}</div></div><span class="anexo-badge ${t.badge}">${zUiText(t.label)}</span><div class="anexo-btns"><button class="btn-anexo-view" onclick="verAnexo(${v.id},${i})">${zUiText('👁 Ver')}</button>${podeEditar?`<button class="btn-anexo-del" onclick="delAnexo(${v.id},${i})">${zUiText('🗑')}</button>`:''}</div></div>`;
  }).join(''):`<div style="text-align:center;padding:14px;font-size:11px;color:var(--tm);">${zUiText(carregandoAnexos?'Carregando anexos...':'Nenhum anexo ainda.')}</div>`;
  const uploadSection=podeEditar?`<div class="anexo-drop" id="anexo-drop-${v.id}" onclick="document.getElementById('anexo-input-${v.id}').click()"><div class="anexo-drop-icon">${zUiText('📤')}</div><div class="anexo-drop-txt"><strong>${zUiText('Clique para adicionar')}</strong> ${zUiText('ou arraste o arquivo aqui')}<br>${zUiText('PDF, JPG, PNG — máx. 10MB')}</div></div><input type="file" class="anexo-input" id="anexo-input-${v.id}" accept=".pdf,.jpg,.jpeg,.png,.webp" multiple><div style="display:flex;gap:6px;flex-wrap:wrap;margin:-4px 0 2px;"><span style="font-size:10px;color:var(--tm);">${zUiText('Classificar como')}:</span><label style="display:flex;align-items:center;gap:4px;font-size:10px;color:var(--ts);cursor:pointer;"><input type="radio" name="tipo-anexo-${v.id}" value="comprovante" checked style="accent-color:var(--gold);"> ${zUiText('Comprovante')}</label><label style="display:flex;align-items:center;gap:4px;font-size:10px;color:var(--ts);cursor:pointer;"><input type="radio" name="tipo-anexo-${v.id}" value="contrato" style="accent-color:var(--gold);"> ${zUiText('Contrato')}</label><label style="display:flex;align-items:center;gap:4px;font-size:10px;color:var(--ts);cursor:pointer;"><input type="radio" name="tipo-anexo-${v.id}" value="nota" style="accent-color:var(--gold);"> ${zUiText('Nota fiscal')}</label><label style="display:flex;align-items:center;gap:4px;font-size:10px;color:var(--ts);cursor:pointer;"><input type="radio" name="tipo-anexo-${v.id}" value="outro" style="accent-color:var(--gold);"> ${zUiText('Outro')}</label></div>`:'';
  return`<div class="anexos-sec"><div class="anexos-h"><span>${zUiText('📎 Anexos')} <span style="font-weight:400;color:var(--tm);text-transform:none;letter-spacing:0;">(${v.anexos?v.anexos.length:0} ${zUiText(`arquivo${v.anexos&&v.anexos.length!==1?'s':''}`)})</span></span></div><div class="anexos-body">${uploadSection}<div class="anexo-list">${lista}</div></div></div>`;
}

function getTipoAnexo(vendaId){const radios=document.querySelectorAll(`input[name="tipo-anexo-${vendaId}"]`);for(const r of radios){if(r.checked)return r.value;}return'outro';}
function handleAnexoUpload(e,vendaId){processAnexoFiles(e.target.files,vendaId);e.target.value='';}
function processAnexoFiles(files,vendaId){
  if(typeof appPodePersistirNoSupabase==='function'&&!appPodePersistirNoSupabase({mensagem:'Sem conexão com o Supabase. O envio de anexos está bloqueado no modo consulta.'})) return;
  const v=VENDAS.find(x=>x.id===vendaId);
  if(!v)return;
  if(!v.anexos) v.anexos=[];
  const tipo=getTipoAnexo(vendaId);
  let processados=0;const total=files.length;
  Array.from(files).forEach(file=>{
    if(file.size>10*1024*1024){showToast(zUiText('⚠️'),zUiText(`"${file.name}" é maior que 10MB.`));processados++;return;}
    const reader=new FileReader();
    reader.onload=e=>{
      v.anexos.push({nome:file.name,tipo,tamanho:fmtTamanho(file.size),data:hoje().slice(0,5),por:usuarioLogado?usuarioLogado.nome.split(' ')[0]:'Sistema',dataUrl:e.target.result,mime:file.type});
      processados++;
      if(processados===total){dbAtualizarVenda(v).catch(err=>console.error(err));salvarLS();showVDetail(vendaId);showToast(zUiText('✅'),zUiText(`${total} arquivo${total>1?'s':''} adicionado${total>1?'s':''}!`));}
    };
    reader.readAsDataURL(file);
  });
}
function delAnexo(vendaId,idx){if(typeof appPodePersistirNoSupabase==='function'&&!appPodePersistirNoSupabase({mensagem:'Sem conexão com o Supabase. A remoção de anexos está bloqueada no modo consulta.'}))return;const v=VENDAS.find(x=>x.id===vendaId);if(!v||!v.anexos)return;if(!confirm(zUiText(`Remover "${v.anexos[idx].nome}"?`)))return;v.anexos.splice(idx,1);dbAtualizarVenda(v).catch(err=>console.error(err));salvarLS();showVDetail(vendaId);showToast(zUiText('🗑'),zUiText('Anexo removido.'));}
function verAnexo(vendaId,idx){const v=VENDAS.find(x=>x.id===vendaId);if(!v||!v.anexos||!v.anexos[idx])return;const a=v.anexos[idx];document.getElementById('av-nome').textContent=zUiText(a.nome);const cont=document.getElementById('av-content');if(a.mime&&a.mime.startsWith('image/')){cont.innerHTML=`<img src="${a.dataUrl}" alt="${zUiHtml(a.nome)}">`;}else if(a.mime==='application/pdf'){cont.innerHTML=`<iframe src="${a.dataUrl}" title="${zUiHtml(a.nome)}"></iframe>`;}else{cont.innerHTML=`<div style="color:#fff;font-size:13px;padding:20px;background:rgba(255,255,255,0.1);border-radius:8px;">${zUiText('Pré-visualização não disponível.')}<br><a href="${a.dataUrl}" download="${zUiHtml(a.nome)}" style="color:var(--gold-l);margin-top:10px;display:inline-block;">${zUiText('⬇ Baixar arquivo')}</a></div>`;}document.getElementById('anexo-viewer').classList.add('show');}
function fecharViewer(){document.getElementById('anexo-viewer').classList.remove('show');document.getElementById('av-content').innerHTML='';}
function aplicarFiltroCorretorRel(lista){
  const vfCorretor=document.getElementById('vf-corretor')?.value;
  return vfCorretor?lista.filter(v=>v.corretor===vfCorretor):lista;
}

function renderRel(){
  const meses=['TODOS',...new Set(VENDAS.map(v=>v.mes).filter(Boolean))];
  document.getElementById('rel-filters').innerHTML=meses.map(m=>`<button class="rf ${relMes===m?'active':''}" onclick="setRM('${m}',this)">${zUiText(m)}</button>`).join('');
  let l=aplicarFiltroCorretorRel(vendasU(relMes==='TODOS'?VENDAS:VENDAS.filter(v=>v.mes===relMes)));
  const ativas=l.filter(v=>!v.distratada);
  const distratadas=l.filter(v=>v.distratada);
  const conc=ativas.filter(v=>v.etapa===ETAPAS.length-1);
  const emAnd=ativas.filter(v=>v.etapa<ETAPAS.length-1);
  const vgv=ativas.reduce((s,v)=>s+v.valor,0);
  const comBrutaTotal=ativas.reduce((s,v)=>s+comBruta(v),0);
  const comLiq=ativas.reduce((s,v)=>s+comTotal(v),0);
  const comZel=ativas.reduce((s,v)=>s+comZ(v),0);
  const mc=ativas.reduce((s,v)=>s+comVis(v),0);
  const totalBonus=ativas.reduce((s,v)=>s+bonusLiquidoTotal(v),0);
  const isAdmin=['dir','fin','dono'].includes(role);
  const porOrigem={};ativas.forEach(v=>{const o=v.origem||'Outros';porOrigem[o]=(porOrigem[o]||0)+1;});
  const porConst={};ativas.forEach(v=>{const c=v.construtora||'Ã¢â‚¬â€';if(!porConst[c])porConst[c]={n:0,vgv:0};porConst[c].n++;porConst[c].vgv+=v.valor;});

  document.getElementById('rel-mets').innerHTML=`
    <div class="mc a"><div class="mc-l">VGV Total</div><div class="mc-v g">${fmtK(vgv)}</div><div class="mc-s">${ativas.length} ${zUiText(`venda${ativas.length!==1?'s':''}`)} ${zUiText('ativas')}</div></div>
    ${isAdmin?`<div class="mc"><div class="mc-l">${zUiText('Com. Bruta')}</div><div class="mc-v g">${fmtK(comBrutaTotal)}</div><div class="mc-s">${zUiText('antes do imposto')}</div></div>`:''}
    ${isAdmin?`<div class="mc"><div class="mc-l">${zUiText('Com. LÃ­quida')}</div><div class="mc-v g">${fmtK(comLiq)}</div><div class="mc-s">${zUiText('apÃ³s imposto')}</div></div>`:''}
    ${isAdmin?`<div class="mc"><div class="mc-l">${zUiText('Zelony')}</div><div class="mc-v g">${fmtK(comZel)}</div><div class="mc-s">${zUiText('lucro lÃ­quido')}</div></div>`:''}
    ${!isAdmin?`<div class="mc"><div class="mc-l">${zUiText(lblCom())}</div><div class="mc-v g">${fmtK(mc)}</div><div class="mc-s">${zUiText('total perÃ­odo')}</div></div>`:''}
    <div class="mc"><div class="mc-l">${zUiText('ConcluÃ­das')}</div><div class="mc-v" style="color:#2E9E6E;">${conc.length}</div><div class="mc-s">${zUiText('comissÃ£o recebida')}</div></div>
    <div class="mc"><div class="mc-l">${zUiText('Em andamento')}</div><div class="mc-v">${emAnd.length}</div><div class="mc-s">${zUiText('em processo')}</div></div>
    ${distratadas.length>0?`<div class="mc"><div class="mc-l">${zUiText('Distratos')}</div><div class="mc-v" style="color:#C05030;">${distratadas.length}</div></div>`:''}
    ${totalBonus>0&&isAdmin?`<div class="mc"><div class="mc-l">${zUiText('BÃ´nus LÃ­quido')}</div><div class="mc-v g">${fmtK(totalBonus)}</div><div class="mc-s">${zUiText('apÃ³s imposto')}</div></div>`:''}`;

  const origemHTML=Object.entries(porOrigem).sort((a,b)=>b[1]-a[1]).map(([o,n])=>{const pct=ativas.length>0?Math.round(n/ativas.length*100):0;return`<div style="display:flex;align-items:center;gap:8px;padding:5px 0;border-bottom:1px solid var(--bd);"><div style="width:80px;font-size:10px;color:var(--ts);">${zUiText(o)}</div><div style="flex:1;height:6px;background:var(--bg2);border-radius:3px;overflow:hidden;"><div style="height:100%;background:var(--gold);border-radius:3px;width:${pct}%;"></div></div><div style="font-size:10px;font-weight:600;color:var(--gold);width:20px;text-align:right;">${n}</div><div style="font-size:9px;color:var(--tm);width:30px;">${pct}%</div></div>`;}).join('');
  const constHTML=Object.entries(porConst).sort((a,b)=>b[1].vgv-a[1].vgv).slice(0,6).map(([c,d])=>`<div style="display:flex;justify-content:space-between;align-items:center;padding:5px 0;border-bottom:1px solid var(--bd);"><div style="font-size:10px;color:var(--ts);">${zUiText(c)}</div><div style="display:flex;gap:12px;align-items:center;"><span style="font-size:9px;color:var(--tm);">${d.n} ${zUiText(`venda${d.n!==1?'s':''}`)}</span><span style="font-size:11px;font-weight:600;color:var(--gold);">${fmtK(d.vgv)}</span></div></div>`).join('');

  document.getElementById('rel-n').textContent=zUiText(`${l.length} venda${l.length!==1?'s':''}`);
  document.getElementById('rel-thead').innerHTML=`<th>${zUiText('Data')}</th><th>${zUiText('MÃªs')}</th><th>${zUiText('Cliente')}</th><th>${zUiText('Produto')}</th><th>${zUiText('Construtora')}</th><th>${zUiText('Origem')}</th><th>${zUiText('Corretor')}</th><th>${zUiText('Gerente')}</th>${isAdmin?`<th>${zUiText('CCA')}</th>`:''}<th>${zUiText('Valor')}</th>${isAdmin?`<th>${zUiText('Com. Bruta')}</th><th>${zUiText('Com. LÃ­quida')}</th><th>${zUiText('Zelony')}</th>`:''}${!isAdmin?`<th>${zUiText(lblCom())}</th>`:''} ${totalBonus>0&&isAdmin?`<th>${zUiText('BÃ´nus LÃ­q.')}</th>`:''}<th>${zUiText('Etapa')}</th><th>${zUiText('Unidade')}</th>`;
  document.getElementById('rel-body').innerHTML=l.map(v=>`<tr style="${v.distratada?'opacity:0.5;text-decoration:line-through;':''}"><td>${zUiText(v.data)}</td><td><span class="zbg bg-b" style="font-size:8px;">${zUiText(v.mes)}</span></td><td style="max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${zUiHtml(clienteVendaTexto(v.cliente) || '—')}</td><td>${zUiHtml(v.produto)}</td><td>${zUiHtml(v.construtora)}</td><td><span style="font-size:9px;background:var(--bg2);border:1px solid var(--bd);border-radius:3px;padding:1px 5px;">${zUiHtml(v.origem||'—')}</span></td><td>${zUiHtml(v.corretor)}</td><td>${zUiHtml(v.gerente||'—')}</td>${isAdmin?`<td style="font-size:9px;">${zUiHtml(v.cca||'—')}</td>`:''}<td class="pos">${fmt(v.valor)}</td>${isAdmin?`<td class="pos">${fmt(comBruta(v))}</td><td class="pos">${fmt(comTotal(v))}</td><td class="pos" style="color:var(--gold);">${fmt(comZ(v))}</td>`:''} ${!isAdmin?`<td class="pos">${fmt(comVis(v))}</td>`:''}${totalBonus>0&&isAdmin?`<td class="pos" style="color:#2E9E6E;">${bonusLiquidoTotal(v)>0?fmt(bonusLiquidoTotal(v)):zUiText('—')}</td>`:''}<td><span class="spill${v.etapa===ETAPAS.length-1?' f':''}">${zUiText(ETAPAS[v.etapa])}</span>${v.distratada?`<span style="font-size:8px;color:#C05030;margin-left:3px;">${zUiText('⚠️')}</span>`:''}</td><td style="font-size:9px;">${zUiHtml(v.unidade||'—')}</td></tr>`).join('');

  const relMets=document.getElementById('rel-mets');
  const existing=document.getElementById('rel-analises');if(existing)existing.remove();
  if(ativas.length>0){
    const div=document.createElement('div');div.id='rel-analises';div.className='vx-rel-analises';
    div.innerHTML=(typeof vxRelatorioAnalisesHTML==='function'?vxRelatorioAnalisesHTML(l,relMes):'')+`<div class="vx-rel-grid2">`+`<div style="background:var(--bg);border:1px solid var(--bd);border-radius:9px;padding:12px 14px;"><div style="font-size:9px;text-transform:uppercase;letter-spacing:0.08em;color:var(--tm);font-weight:600;margin-bottom:8px;">${zUiText('📌 Origem dos leads')}</div>${origemHTML||`<div style="font-size:11px;color:var(--tm);">${zUiText('Sem dados')}</div>`}</div><div style="background:var(--bg);border:1px solid var(--bd);border-radius:9px;padding:12px 14px;"><div style="font-size:9px;text-transform:uppercase;letter-spacing:0.08em;color:var(--tm);font-weight:600;margin-bottom:8px;">${zUiText('🏗️ Top construtoras (VGV)')}</div>${constHTML||`<div style="font-size:11px;color:var(--tm);">${zUiText('Sem dados')}</div>`}</div></div>`;
    relMets.after(div);
  }
}
function setRM(m,el){relMes=m;zSetState('state.ui.relMes', relMes);document.querySelectorAll('.rf').forEach(b=>b.classList.remove('active'));el.classList.add('active');renderRel();}

function exportXLSX(){
  const btn=document.getElementById('bxl');btn.classList.add('loading');btn.textContent='Gerando...';
  setTimeout(()=>{
    let l=aplicarFiltroCorretorRel(vendasU(relMes==='TODOS'?VENDAS:VENDAS.filter(v=>v.mes===relMes)));
    const isAdmin=['dir','fin','dono'].includes(role);
    const cabecalho=[zUiText('Data'),zUiText('MÃªs'),zUiText('Cliente'),zUiText('Produto'),zUiText('Construtora'),zUiText('Origem'),zUiText('Corretor'),zUiText('Gerente'),'CCA','Valor (R$)',zUiText('Com. Bruta (R$)'),zUiText('Com. LÃ­quida (R$)'),'Zelony (R$)',zUiText('BÃ´nus lÃ­q. (R$)'),zUiText('Etapa'),zUiText('Unidade'),zUiText('Status')];
    const linhas=l.map(v=>[zUiText(v.data),zUiText(v.mes),zUiText(clienteVendaTexto(v.cliente) || ''),zUiText(v.produto),zUiText(v.construtora),zUiText(v.origem||''),zUiText(v.corretor),zUiText(v.gerente||''),zUiText(v.cca||''),v.valor,Math.round(comBruta(v)),Math.round(comTotal(v)),isAdmin?Math.round(comZ(v)):Math.round(comVis(v)),Math.round(bonusLiquidoTotal(v)),zUiText(ETAPAS[v.etapa]),zUiText(v.unidade||''),zUiText(v.distratada?'Distratada':'Ativa')]);
    const wb=XLSX.utils.book_new();
    const ws=XLSX.utils.aoa_to_sheet([cabecalho,...linhas]);
    ws['!cols']=[{wch:8},{wch:10},{wch:28},{wch:14},{wch:14},{wch:12},{wch:22},{wch:22},{wch:10},{wch:14},{wch:14},{wch:14},{wch:12},{wch:10},{wch:20},{wch:10},{wch:10}];
    XLSX.utils.book_append_sheet(wb,ws,'Vendas');
    const porConst={};l.filter(v=>!v.distratada).forEach(v=>{const c=v.construtora||'Ã¢â‚¬â€';if(!porConst[c])porConst[c]={vendas:0,vgv:0,comBruta:0,comLiq:0};porConst[c].vendas++;porConst[c].vgv+=v.valor;porConst[c].comBruta+=comBruta(v);porConst[c].comLiq+=comTotal(v);});
    const wsConst=XLSX.utils.aoa_to_sheet([[zUiText('Construtora'),zUiText('Vendas'),'VGV (R$)',zUiText('Com. Bruta (R$)'),zUiText('Com. LÃ­quida (R$)')],...Object.entries(porConst).sort((a,b)=>b[1].vgv-a[1].vgv).map(([c,d])=>[zUiText(c),d.vendas,Math.round(d.vgv),Math.round(d.comBruta),Math.round(d.comLiq)])]);
    XLSX.utils.book_append_sheet(wb,wsConst,'Por Construtora');
    const porOrig={};l.filter(v=>!v.distratada).forEach(v=>{const o=v.origem||'Outros';porOrig[o]=(porOrig[o]||0)+1;});
    const wsOrig=XLSX.utils.aoa_to_sheet([[zUiText('Origem'),zUiText('Quantidade'),'%'],...Object.entries(porOrig).sort((a,b)=>b[1]-a[1]).map(([o,n])=>[zUiText(o),n,((n/l.filter(v=>!v.distratada).length)*100).toFixed(1)+'%'])]);
    XLSX.utils.book_append_sheet(wb,wsOrig,'Por Origem');
    XLSX.writeFile(wb,`Zelony_${relMes}_${hoje().replace(/\//g,'-')}.xlsx`);
    showToast(zUiText('✅'),zUiText('Excel exportado com 3 abas!'));
    btn.classList.remove('loading');btn.textContent=zUiText('⬇ Excel');
  },300);
}

function exportPDF(){
  const btn=document.getElementById('bpdf');btn.classList.add('loading');btn.textContent='Gerando...';
  setTimeout(()=>{
    try{
      const{jsPDF}=window.jspdf;
      const doc=new jsPDF({orientation:'landscape',unit:'mm',format:'a4'});
      let l=aplicarFiltroCorretorRel(vendasU(relMes==='TODOS'?VENDAS:VENDAS.filter(v=>v.mes===relMes)));
      const ativas=l.filter(v=>!v.distratada);
      const W=doc.internal.pageSize.getWidth();
      doc.setFillColor(184,144,42);doc.rect(0,0,W,28,'F');
      doc.setFont('helvetica','bold');doc.setFontSize(16);doc.setTextColor(255,255,255);doc.text(zUiText('ZELONY IMÃ“VEIS'),W/2,12,{align:'center'});
      doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(255,248,220);doc.text(zUiText(`RelatÃ³rio ${relMes} Â· Gerado em ${hoje()}`),W/2,20,{align:'center'});
      doc.setDrawColor(255,255,255);doc.setLineWidth(0.3);doc.line(14,25,W-14,25);
      const vgv=ativas.reduce((s,v)=>s+v.valor,0),comBrutaTotal=ativas.reduce((s,v)=>s+comBruta(v),0),comLiq=ativas.reduce((s,v)=>s+comTotal(v),0),zelony=ativas.reduce((s,v)=>s+comZ(v),0),conc=ativas.filter(v=>v.etapa===ETAPAS.length-1).length;
      const kpis=[['VGV TOTAL',fmt(vgv)],[zUiText('COM. BRUTA'),fmt(comBrutaTotal)],[zUiText('COM. LÃQUIDA'),fmt(comLiq)],['ZELONY',fmt(zelony)],[zUiText('VENDAS'),String(ativas.length)],[zUiText('CONCLUÃDAS'),String(conc)]];
      const kw=(W-28)/kpis.length;
      doc.setFillColor(253,248,238);doc.rect(14,27,W-28,18,'F');doc.setDrawColor(184,144,42);doc.rect(14,27,W-28,18);
      kpis.forEach(([lb,val],i)=>{const x=14+i*kw+kw/2;doc.setFont('helvetica','normal');doc.setFontSize(6);doc.setTextColor(138,110,60);doc.text(zUiText(lb),x,32,{align:'center'});doc.setFont('helvetica','bold');doc.setFontSize(9);doc.setTextColor(184,144,42);doc.text(String(val),x,41,{align:'center'});if(i<kpis.length-1){doc.setDrawColor(220,185,100);doc.line(14+(i+1)*kw,28,14+(i+1)*kw,44);}});
      doc.autoTable({startY:49,head:[[zUiText('Data'),zUiText('MÃªs'),zUiText('Cliente'),zUiText('Produto'),zUiText('Construtora'),zUiText('Origem'),zUiText('Corretor'),zUiText('Gerente'),'CCA',zUiText('Valor'),'Com.Bruta',zUiText('Com.LÃ­q.'),'Zelony',zUiText('BÃ´nus lÃ­q.'),zUiText('Etapa'),'Unid.']],body:l.map(v=>[zUiText(v.data),zUiText(v.mes),zUiText((clienteVendaTexto(v.cliente) || '').slice(0,30)),zUiText(v.produto.slice(0,12)),zUiText(v.construtora.slice(0,10)),zUiText(v.origem||''),zUiText(v.corretor.split(' ')[0]),zUiText((v.gerente||'').split(' ')[0]),zUiText(v.cca||'â€”'),fmt(v.valor),fmt(comBruta(v)),fmt(comTotal(v)),fmt(comZ(v)),bonusLiquidoTotal(v)>0?fmt(bonusLiquidoTotal(v)):zUiText('â€”'),zUiText(ETAPAS[v.etapa].slice(0,14))+(v.distratada?' '+zUiText('âš ï¸'):''),zUiText(v.unidade||'â€”')]),theme:'plain',headStyles:{fillColor:[253,248,238],textColor:[184,144,42],fontSize:6,fontStyle:'bold',halign:'center',lineColor:[220,185,100],lineWidth:0.3},bodyStyles:{fontSize:6,textColor:[60,48,30]},alternateRowStyles:{fillColor:[250,245,236]},columnStyles:{0:{cellWidth:10},1:{cellWidth:12},2:{cellWidth:25},3:{cellWidth:16},4:{cellWidth:16},5:{cellWidth:14},6:{cellWidth:16},7:{cellWidth:16},8:{cellWidth:12},9:{cellWidth:17},10:{cellWidth:16},11:{cellWidth:16},12:{cellWidth:14},13:{cellWidth:12},14:{cellWidth:20},15:{cellWidth:10}},margin:{left:7,right:7},didDrawPage:(d)=>{doc.setFont('helvetica','normal');doc.setFontSize(5.5);doc.setTextColor(140,110,60);doc.text(zUiText(`Zelony ImÃ³veis Â· ${hoje()} Â· PÃ¡g. ${d.pageNumber}`),W/2,doc.internal.pageSize.getHeight()-4,{align:'center'});}});
      doc.addPage();doc.setFillColor(184,144,42);doc.rect(0,0,W,14,'F');doc.setFont('helvetica','bold');doc.setFontSize(11);doc.setTextColor(255,255,255);doc.text(zUiText('AnÃ¡lise do PerÃ­odo'),W/2,9,{align:'center'});
      const pC={};ativas.forEach(v=>{const c=v.construtora||'Ã¢â‚¬â€';if(!pC[c])pC[c]={n:0,vgv:0,com:0};pC[c].n++;pC[c].vgv+=v.valor;pC[c].com+=comZ(v);});
      doc.autoTable({startY:18,tableWidth:(W-28)/2,head:[[zUiText('Construtora'),zUiText('Vendas'),'VGV','Zelony']],body:Object.entries(pC).sort((a,b)=>b[1].vgv-a[1].vgv).map(([c,d])=>[zUiText(c),d.n,fmt(d.vgv),fmt(d.com)]),theme:'plain',headStyles:{fillColor:[253,248,238],textColor:[184,144,42],fontSize:7,fontStyle:'bold'},bodyStyles:{fontSize:7,textColor:[60,48,30]},alternateRowStyles:{fillColor:[250,245,236]},margin:{left:14}});
      const pO={};ativas.forEach(v=>{const o=v.origem||'Outros';pO[o]=(pO[o]||0)+1;});
      doc.autoTable({startY:18,tableWidth:(W-28)/2,head:[[zUiText('Origem'),zUiText('Vendas'),'%']],body:Object.entries(pO).sort((a,b)=>b[1]-a[1]).map(([o,n])=>[zUiText(o),n,((n/ativas.length)*100).toFixed(1)+'%']),theme:'plain',headStyles:{fillColor:[253,248,238],textColor:[184,144,42],fontSize:7,fontStyle:'bold'},bodyStyles:{fontSize:7,textColor:[60,48,30]},alternateRowStyles:{fillColor:[250,245,236]},margin:{left:14+(W-28)/2+7}});
      doc.save(`Zelony_${relMes}_${hoje().replace(/\//g,'-')}.pdf`);
      showToast(zUiText('✅'),zUiText('PDF exportado com análises!'));
    }catch(e){console.error(e);showToast(zUiText('❌'),zUiText('Erro ao gerar PDF.'));}
    btn.classList.remove('loading');btn.textContent=zUiText('⬇ PDF');
  },300);
}

zRegisterModule('app', {
  limparDetalheVenda,
  showVDetail,
  salvarObsHistorico,
  togglePendenciaComercialForm,
  fecharPendenciaComercialForm,
  salvarPendenciaComercial,
  resolverPendenciaComercial,
  renderAnexosSec,
  handleAnexoUpload,
  processAnexoFiles,
  delAnexo,
  verAnexo,
  fecharViewer,
  renderRel,
  setRM,
  exportXLSX,
  exportPDF
});
