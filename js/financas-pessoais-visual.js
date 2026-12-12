// FINANÇAS PESSOAIS - telas (HTML). Lógica e dados em financas-pessoais.js.

function pfOpcoesCategorias(tipo, selecionada) {
  const cats = pfDados.categorias.filter(c => c.tipo === tipo && (c.ativa !== false || Number(c.id) === Number(selecionada)));
  const grupos = [];
  cats.forEach(c => { if (!grupos.includes(c.grupo)) grupos.push(c.grupo); });
  return '<option value="">Sem categoria</option>' + grupos.map(g => `<optgroup label="${pfEsc(g)}">${cats.filter(c => c.grupo === g).map(c => `<option value="${c.id}" ${Number(c.id) === Number(selecionada) ? 'selected' : ''}>${pfEsc(c.nome)}</option>`).join('')}</optgroup>`).join('');
}

function pfOpcoesContas(selecionada) {
  return '<option value="">Não informar</option>' + pfDados.contas.filter(c => c.ativa !== false || Number(c.id) === Number(selecionada)).map(c => `<option value="${c.id}" ${Number(c.id) === Number(selecionada) ? 'selected' : ''}>${pfEsc(c.nome)}</option>`).join('');
}

function pfCatHtml(l) {
  const c = pfCategoria(l.categoria_id);
  if (!c) return '<span class="pf-cat"><small>—</small>Sem categoria</span>';
  return `<span class="pf-cat"><small>${pfEsc(c.grupo)}</small>${pfEsc(c.nome)}</span>`;
}

function pfTipoChip(l) {
  if (l.origem === 'banco') return `<span class="pf-chip">${pfIcone('banco')}Banco</span>`;
  if (l.recorrencia_id) return `<span class="pf-chip gold">${pfIcone('repeat')}Fixa</span>`;
  if (l.parcela_total) return `<span class="pf-chip blu">Parcela ${l.parcela_num}/${l.parcela_total}</span>`;
  return '<span class="pf-chip">Variável</span>';
}

function pfSituacaoChip(l) {
  const hoje = pfHoje();
  if (pfEhPago(l)) return `<span class="pf-chip grn">${l.tipo === 'entrada' ? 'Recebido' : 'Pago'}</span>`;
  if (l.situacao === 'a_revisar') return '<span class="pf-chip blu">A revisar</span>';
  if (String(l.data) < hoje) return '<span class="pf-chip red">Vencida</span>';
  return `<span class="pf-chip amb">${l.tipo === 'entrada' ? 'A receber' : 'A pagar'}</span>`;
}

function pfVazio(texto, acao = '') {
  return `<div class="pf-vazio">${texto}${acao ? `<div style="margin-top:10px">${acao}</div>` : ''}</div>`;
}

// ---------- topo ----------
function pfTopoHtml() {
  const titulo = pfAba === 'relatorios' ? 'Relatórios' : pfAba === 'config' ? 'Categorias e contas fixas' : pfAba === 'invest' ? 'Investimentos' : pfAba === 'reserva' ? 'Reserva de emergência' : pfNomeMes(pfMes);
  const mostraMes = ['visao', 'contas', 'calendario'].includes(pfAba);
  return `<div class="pf-top">
    <div><div class="pf-kick">Finanças pessoais</div><div class="pf-h1">${pfEsc(titulo)}</div></div>
    <div class="pf-top-acoes">
      ${mostraMes ? `<div class="pf-mnav"><button type="button" onclick="pfMudarMes(-1)" title="Mês anterior">${pfIcone('voltar')}</button><b>${pfEsc(pfNomeMes(pfMes, true))}</b><button type="button" onclick="pfMudarMes(1)" title="Próximo mês">${pfIcone('seta')}</button></div>
      ${pfMes !== pfMesAtual() ? '<button type="button" class="pf-btn sm" onclick="pfMudarMes(0)">Hoje</button>' : ''}` : ''}
      <button type="button" class="pf-btn sm ${pfSincronizando ? 'pf-girando' : ''}" onclick="${pfPluggyItens().length ? 'pfSincronizarBancos()' : 'pfCarregar()'}" title="${pfPluggyItens().length ? 'Buscar lançamentos novos nos bancos' : 'Atualizar'}" ${pfSincronizando ? 'disabled' : ''}>${pfIcone('atualizar')}</button>
      <button type="button" class="pf-btn" onclick="pfAbrirExcel()">${pfIcone('xls')}Exportar Excel</button>
      <button type="button" class="pf-btn gold" onclick="pfAbrirNovoLancamento()">${pfIcone('mais')}Novo lançamento</button>
    </div>
  </div>
  <div class="pf-privbar">${pfIcone('lock')}Área privada: só quem foi liberado enxerga estes dados. Nada aqui aparece no Financeiro da empresa.</div>
  <div class="pf-tabs">${PF_ABAS.map(a => `<button type="button" class="${pfAba === a.id ? 'on' : ''} ${a.direita ? 'dir' : ''}" onclick="pfSetAba('${a.id}')">${pfIcone(a.icone)}${pfEsc(a.nome)}</button>`).join('')}</div>`;
}

// ---------- Visão 360 ----------
function pfGraficoBarras12(mesFinal) {
  const meses = Array.from({ length: 12 }, (_, i) => pfSomarMeses(mesFinal, i - 11));
  const dados = meses.map(m => { const s = pfResumoMes(m); return { m, e: pfSoma(s.entradas), s: s.saidaTotal }; });
  const max = Math.max(1, ...dados.map(d => Math.max(d.e, d.s)));
  const W = 680, H = 200, base = 165, alt = 145, x0 = 54, gx = (W - x0 - 6) / 12, bw = Math.min(16, gx / 2 - 3);
  const passos = [0, 0.5, 1].map(f => max * f);
  let svg = passos.map(v => { const y = base - v / max * alt; return `<line x1="${x0}" x2="${W}" y1="${y}" y2="${y}" class="pf-grade"/><text x="${x0 - 6}" y="${y + 3}" class="pf-eixo" text-anchor="end">${pfMoedaCurta(v)}</text>`; }).join('');
  dados.forEach((d, k) => {
    const x = x0 + k * gx + gx / 2 - bw - 1;
    const he = d.e / max * alt, hs = d.s / max * alt;
    svg += `<rect x="${x}" y="${base - he}" width="${bw}" height="${he}" rx="3" class="pf-b-in"><title>${pfNomeMes(d.m, true)} · entrou ${pfMoeda(d.e)}</title></rect>`;
    svg += `<rect x="${x + bw + 2}" y="${base - hs}" width="${bw}" height="${hs}" rx="3" class="pf-b-out"><title>${pfNomeMes(d.m, true)} · saiu ${pfMoeda(d.s)}</title></rect>`;
    svg += `<text x="${x + bw + 1}" y="${base + 16}" class="pf-eixo" text-anchor="middle">${PF_MESES_CURTOS[Number(d.m.slice(5, 7)) - 1]}</text>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" preserveAspectRatio="xMidYMid meet">${svg}</svg>`;
}

function pfDonut(partes, centro, sub) {
  const tot = partes.reduce((t, p) => t + Math.max(p.v, 0), 0);
  let ang = -90, arcs = '';
  if (tot > 0) {
    partes.forEach(p => {
      if (p.v <= 0) return;
      const da = p.v / tot * 360;
      const r = 58, cx = 70, cy = 70;
      const a1 = ang * Math.PI / 180, a2 = (ang + Math.max(da - 1, 0.5)) * Math.PI / 180;
      if (da >= 359.9) arcs += `<circle cx="${cx}" cy="${cy}" r="${r}" stroke="${p.c}" stroke-width="18" fill="none"/>`;
      else arcs += `<path d="M${(cx + r * Math.cos(a1)).toFixed(1)} ${(cy + r * Math.sin(a1)).toFixed(1)} A${r} ${r} 0 ${da > 180 ? 1 : 0} 1 ${(cx + r * Math.cos(a2)).toFixed(1)} ${(cy + r * Math.sin(a2)).toFixed(1)}" stroke="${p.c}" stroke-width="18" fill="none"/>`;
      ang += da;
    });
  } else arcs = '<circle cx="70" cy="70" r="58" stroke="#262626" stroke-width="18" fill="none"/>';
  return `<svg width="140" height="140" viewBox="0 0 140 140" class="pf-donut">${arcs}<text x="70" y="64" text-anchor="middle" class="pf-donut-s">${pfEsc(sub)}</text><text x="70" y="83" text-anchor="middle" class="pf-donut-v">${pfEsc(centro)}</text></svg>`;
}

function pfProximasHtml(limite = 4) {
  const hoje = pfHoje();
  const ate = pfSomarDias(hoje, 10);
  const todas = pfLancamentosValidos()
    .filter(l => l.tipo === 'saida' && !pfEhPago(l) && String(l.data) <= ate)
    .sort((a, b) => String(a.data).localeCompare(String(b.data)));
  const lista = todas.slice(0, limite);
  if (!lista.length) return pfVazio('Nenhuma conta vencida ou vencendo nos próximos 10 dias.');
  const resto = todas.length - lista.length;
  return lista.map(l => {
    const atraso = pfDiasEntre(String(l.data), hoje);
    const cat = pfCategoria(l.categoria_id);
    const sub = `${l.recorrencia_id ? 'Fixa' : l.parcela_total ? `Parcela ${l.parcela_num}/${l.parcela_total}` : 'Variável'}${cat ? ' · ' + pfEsc(cat.grupo) : ''}${atraso > 0 ? ` · <span class="red">vencida há ${atraso} dia${atraso > 1 ? 's' : ''}</span>` : atraso === 0 ? ' · vence hoje' : ''}`;
    return `<div class="pf-ag-it"><div class="pf-ag-dt ${atraso > 0 ? 'late' : ''}"><b>${String(l.data).slice(8, 10)}</b><small>${PF_MESES_CURTOS[Number(String(l.data).slice(5, 7)) - 1]}</small></div>
      <div class="pf-ag-tx" onclick="pfEditarLancamento(${l.id})"><div class="nm">${pfEsc(l.descricao)}</div><div class="sb">${sub}</div></div>
      <div class="pf-ag-vl"><b>− ${pfMoeda(l.valor, { semRS: true })}</b><button type="button" class="pf-btn xs" onclick="pfAlternarPago(${l.id})">Paguei</button></div></div>`;
  }).join('') + (resto > 0 ? `<button type="button" class="pf-ver-todas" onclick="pfFiltro='apagar';pfMes=pfMesAtual();pfSetAba('contas')">Ver mais ${resto} conta${resto > 1 ? 's' : ''} a pagar</button>` : '');
}

function pfVisaoHtml() {
  const hoje = pfHoje();
  const s = pfResumoMes(pfMes);
  const p = pfPatrimonioEm(hoje);
  const pAnt = pfPatrimonioEm(pfUltimoDia(pfSomarMeses(pfMesAtual(), -1)));
  const variacao = p.total - pAnt.total;
  const r = pfReserva();
  const renda = s.rendaTotal;
  const pct = v => renda > 0 ? Math.max(0, v / renda * 100) : 0;
  const livre = Math.max(renda - s.fixasTotal - s.variaveisTotal - Math.max(s.investido, 0), 0);
  const partes = [
    { n: 'Fixas', v: s.fixasTotal, c: '#C99A2E', cls: '' },
    { n: 'Variáveis', v: s.variaveisTotal, c: '#8C6D27', cls: 'cl' },
    { n: 'Investido', v: Math.max(s.investido, 0), c: '#4CC38A', cls: '' },
    { n: 'Livre', v: livre, c: '#7FA8F0', cls: '' }
  ];
  const barra = renda > 0 ? partes.filter(x => x.v > 0).map(x => `<i class="${x.cls}" style="width:${Math.min(pct(x.v), 100).toFixed(1)}%;background:${x.c}">${pct(x.v) >= 9 ? `${x.n} ${pct(x.v).toFixed(0)}%` : ''}</i>`).join('') : '<i style="width:100%;background:#262626;color:var(--tm)">Lance as entradas do mês para ver a divisão</i>';
  const pagasFixas = s.fixas.filter(pfEhPago).length;
  let dica = '';
  if (renda > 0) {
    const pf = pct(s.fixasTotal);
    dica = `As contas fixas comem <b>${pf.toFixed(0)}%</b> da renda do mês ${pf <= 50 ? '(dentro da meta de até 50%)' : '<span class="red">(acima da meta de 50%)</span>'}.`;
    if (livre > 0 && r.custo > 0) dica += ` Se os ${pfMoeda(livre, { inteiro: true })} livres forem para a reserva, ela chega a <b>${((r.valor + livre) / r.custo).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} meses</b>.`;
  } else dica = 'Comece lançando o que entrou no mês (pró-labore, lucros, aluguéis) e cadastre as contas fixas em <b>Categorias e contas fixas</b>.';
  const donutPartes = [
    { n: 'Investimentos', v: p.investimentos, c: '#C99A2E' },
    { n: 'Reserva de emergência', v: p.reserva, c: '#4CC38A' },
    { n: 'Contas e carteira', v: Math.max(p.contas, 0), c: '#7FA8F0' },
    { n: 'Imóveis e veículos', v: p.bens, c: '#6B5A35' }
  ];
  const brutoTotal = donutPartes.reduce((t, x) => t + x.v, 0);
  return `
  <div class="pf-kpis">
    <div class="pf-kpi acc"><div class="l">Patrimônio líquido</div><div class="v gold">${pfMoeda(p.total, { inteiro: true })}</div><div class="f">Tudo que tem menos o que deve · <span class="${variacao >= 0 ? 'grn' : 'red'}">${pfMoeda(variacao, { inteiro: true, sinal: true })} no mês</span></div></div>
    <div class="pf-kpi"><div class="l">Entrou no mês</div><div class="v grn">${pfMoeda(s.entrou)}</div><div class="f">${s.aReceber > 0 ? `${pfMoeda(s.aReceber)} a receber` : `${s.entradas.length} entrada${s.entradas.length === 1 ? '' : 's'}`}</div></div>
    <div class="pf-kpi"><div class="l">Saiu no mês</div><div class="v">${pfMoeda(s.saiu)}</div><div class="f">de ${pfMoeda(s.saidaTotal, { inteiro: true })} previstos${s.aPagar > 0 ? ` · <span class="red">${pfMoeda(s.aPagar, { inteiro: true })} a pagar</span>` : ''}</div></div>
    <div class="pf-kpi"><div class="l">Sobrou no mês</div><div class="v ${s.sobrou >= 0 ? 'grn' : 'red'}">${pfMoeda(s.sobrou, { sinal: true })}</div><div class="f">${s.entrou > 0 ? `Guardou ${(s.sobrou / s.entrou * 100).toFixed(1).replace('.', ',')}% do que entrou` : 'Entradas pagas − saídas pagas'}</div></div>
    <div class="pf-kpi"><div class="l">Reserva de emergência</div><div class="v gold">${r.meses.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} de ${r.metaMeses} meses</div><div class="pf-prog sm"><i style="width:${Math.min(r.metaMeses ? r.meses / r.metaMeses * 100 : 0, 100).toFixed(0)}%"></i></div><div class="f">${r.falta > 0 ? `Faltam ${pfMoeda(r.falta, { inteiro: true })} para a meta` : r.valor > 0 ? 'Meta atingida' : 'Cadastre onde a reserva está guardada'}</div></div>
  </div>
  <div class="pf-grid2">
    <div class="pf-card"><div class="pf-hd"><div><div class="t">Para onde vai o dinheiro deste mês</div><div class="s">De cada R$ 100 que entraram, quanto foi para cada lugar</div></div></div>
      <div class="pf-pad">
        <div class="pf-mbar">${barra}</div>
        <div class="pf-mleg">
          <div><small><span class="pf-dot" style="background:#C99A2E"></span>Contas fixas</small><b>${pfMoeda(s.fixasTotal, { inteiro: true })}</b><span>${s.fixas.length} conta${s.fixas.length === 1 ? '' : 's'} · ${pagasFixas} paga${pagasFixas === 1 ? '' : 's'}</span></div>
          <div><small><span class="pf-dot" style="background:#8C6D27"></span>Variáveis</small><b>${pfMoeda(s.variaveisTotal, { inteiro: true })}</b><span>${s.variaveis.length} lançamento${s.variaveis.length === 1 ? '' : 's'}</span></div>
          <div><small><span class="pf-dot" style="background:#4CC38A"></span>Investido</small><b>${pfMoeda(s.investido, { inteiro: true })}</b><span>Aportes do mês</span></div>
          <div><small><span class="pf-dot" style="background:#7FA8F0"></span>Livre</small><b>${pfMoeda(livre, { inteiro: true })}</b><span>Ainda sem destino</span></div>
        </div>
        <div class="pf-tip">${pfIcone('flag')}<div><b>Leitura rápida:</b> ${dica}</div></div>
      </div></div>
    <div class="pf-card"><div class="pf-hd"><div><div class="t">Patrimônio em um olhar</div><div class="s">Onde está tudo o que tem hoje</div></div></div>
      <div class="pf-pad pf-ring">${pfDonut(donutPartes, pfMoedaCurta(brutoTotal).startsWith('R$') ? pfMoedaCurta(brutoTotal) : 'R$ ' + pfMoedaCurta(brutoTotal), 'BENS E APLICAÇÕES')}
        <div class="pf-ring-lg">${donutPartes.map(x => `<div><span><i style="background:${x.c}"></i>${x.n}</span><b>${pfMoeda(x.v, { inteiro: true })}</b></div>`).join('')}
          <div class="div"><span><i style="background:#E0705A"></i>Dívidas</span><b class="red">${pfMoeda(-p.dividas, { inteiro: true })}</b></div></div>
      </div></div>
  </div>
  <div class="pf-grid2">
    <div class="pf-card"><div class="pf-hd"><div><div class="t">Entradas x saídas, últimos 12 meses</div><div class="s">Verde entrou, dourado saiu. A distância entre as barras é o que sobrou.</div></div>
      <div class="pf-legend"><span><i style="background:#4CC38A"></i>Entradas</span><span><i style="background:#8C6D27"></i>Saídas</span></div></div>
      <div class="pf-pad">${pfGraficoBarras12(pfMes)}</div></div>
    <div class="pf-card"><div class="pf-hd"><div><div class="t">Próximas contas</div><div class="s">Vencidas e próximos 10 dias</div></div></div>${pfProximasHtml()}</div>
  </div>`;
}

// ---------- Contas do mês ----------
function pfLinhaLanc(l) {
  const valor = l.tipo === 'entrada' ? `<span class="grn">+ ${pfMoeda(l.valor, { semRS: true })}</span>` : `− ${pfMoeda(l.valor, { semRS: true })}`;
  return `<tr class="${pfEhPago(l) ? '' : 'pend'}">
    <td><button type="button" class="pf-ck ${pfEhPago(l) ? 'on' : ''}" onclick="pfAlternarPago(${l.id})" title="${pfEhPago(l) ? 'Desfazer baixa' : (l.tipo === 'entrada' ? 'Marcar como recebido' : 'Marcar como pago')}"></button></td>
    <td>${pfDataBR(l.data)}</td>
    <td class="pf-desc" onclick="pfEditarLancamento(${l.id})"><b>${pfEsc(l.descricao)}</b>${l.observacao ? `<small>${pfEsc(l.observacao)}</small>` : ''}</td>
    <td>${pfCatHtml(l)}</td>
    <td>${pfTipoChip(l)}</td>
    <td class="r ${pfEhPago(l) ? '' : 'muted'}">${pfEhPago(l) ? valor : pfMoeda(l.valor, { semRS: true })}</td>
    <td>${pfSituacaoChip(l)}</td>
    <td class="r"><button type="button" class="pf-ibtn" onclick="pfEditarLancamento(${l.id})" title="Editar">${pfIcone('edit')}</button></td>
  </tr>`;
}

function pfContasHtml() {
  const s = pfResumoMes(pfMes);
  const busca = pfBusca.trim().toLowerCase();
  const filtrar = lista => lista
    .filter(l => !busca || String(l.descricao).toLowerCase().includes(busca) || String((pfCategoria(l.categoria_id) || {}).nome || '').toLowerCase().includes(busca))
    .filter(l => pfFiltro !== 'apagar' || !pfEhPago(l))
    .sort((a, b) => String(a.data).localeCompare(String(b.data)) || Number(a.id) - Number(b.id));
  const blocos = [
    ['entradas', `Entradas · ${pfMoeda(pfSoma(s.entradas))}`, s.entradas],
    ['fixas', `Contas fixas · ${pfMoeda(s.fixasTotal)} · ${s.fixas.filter(pfEhPago).length} de ${s.fixas.length} pagas`, s.fixas],
    ['variaveis', `Gastos variáveis · ${pfMoeda(s.variaveisTotal)}`, s.variaveis]
  ].filter(b => pfFiltro === 'tudo' || pfFiltro === 'apagar' || pfFiltro === b[0]);
  let linhas = '';
  blocos.forEach(([, titulo, lista]) => {
    const f = filtrar(lista);
    if (!f.length) return;
    linhas += `<tr class="pf-grp"><td colspan="8">${pfEsc(titulo)}</td></tr>` + f.map(pfLinhaLanc).join('');
  });
  const orcs = pfDados.categorias.filter(c => c.tipo === 'saida' && c.orcamento > 0).map(c => {
    const gasto = pfSoma(s.saidas.filter(l => Number(l.categoria_id) === Number(c.id)));
    return { c, gasto, lim: pfNum(c.orcamento) };
  }).sort((a, b) => b.gasto / b.lim - a.gasto / a.lim);
  const estourados = orcs.filter(o => o.gasto > o.lim);
  const filtros = [['tudo', 'Tudo'], ['entradas', 'Entradas'], ['fixas', 'Contas fixas'], ['variaveis', 'Variáveis'], ['apagar', 'A pagar']];
  const semCat = pfSemCategoriaDoBanco(pfMes);
  return `
  ${semCat.length ? `<div class="pf-tip pf-tip-acao">${pfIcone('banco')}<div><b>${semCat.length} lançamento${semCat.length === 1 ? '' : 's'} do banco sem categoria.</b> Escolha a categoria uma vez e os próximos iguais já chegam certos.</div><button type="button" class="pf-btn gold xs" onclick="pfCategorizarProximo()">Categorizar</button></div>` : ''}
  <div class="pf-between">
    <div class="pf-seg">${filtros.map(([id, n]) => `<button type="button" class="${pfFiltro === id ? 'on' : ''}" onclick="pfSetFiltro('${id}')">${n}</button>`).join('')}</div>
    <label class="pf-input pf-busca">${pfIcone('busca')}<input id="pf-busca" type="text" placeholder="Buscar conta ou categoria…" value="${pfEsc(pfBusca)}" oninput="pfSetBusca(this.value)"></label>
  </div>
  <div class="pf-grid-contas">
    <div class="pf-card pf-tbl-wrap">${linhas ? `<table class="pf-tbl"><thead><tr><th></th><th>Vence</th><th>Descrição</th><th>Categoria</th><th>Tipo</th><th class="r">Valor</th><th>Situação</th><th></th></tr></thead><tbody>${linhas}</tbody></table>` : pfVazio(busca ? 'Nada encontrado com essa busca.' : 'Nenhum lançamento neste mês.', `<button type="button" class="pf-btn gold sm" onclick="pfAbrirNovoLancamento()">${pfIcone('mais')}Novo lançamento</button>`)}</div>
    <div class="pf-col">
      <div class="pf-card"><div class="pf-hd"><div><div class="t">Resumo do mês</div><div class="s">Previsto x realizado</div></div></div>
        <div class="pf-pad pf-resumo">
          <div><span class="muted">Entrou</span><b class="grn">${pfMoeda(s.entrou)}</b></div>
          ${s.aReceber > 0 ? `<div><span class="muted">Ainda a receber</span><b>${pfMoeda(s.aReceber)}</b></div>` : ''}
          <div><span class="muted">Já pago</span><b>${pfMoeda(s.saiu)}</b></div>
          <div><span class="muted">Ainda a pagar</span><b class="amb">${pfMoeda(s.aPagar)}</b></div>
          ${s.investido ? `<div><span class="muted">Investido</span><b>${pfMoeda(s.investido)}</b></div>` : ''}
          <div class="sep"></div>
          <div><span>Vai sobrar no fim do mês</span><b class="${s.vaiSobrar >= 0 ? 'gold' : 'red'} big">${pfMoeda(s.vaiSobrar)}</b></div>
        </div></div>
      <div class="pf-card"><div class="pf-hd"><div><div class="t">Orçamento por categoria</div><div class="s">Quanto gastou do limite que definiu</div></div><button type="button" class="pf-btn xs" onclick="pfSetAba('config')">Definir limites</button></div>
        ${orcs.length ? `<div class="pf-pad pf-hb">${orcs.map(o => `<div><div class="ln"><span>${pfEsc(o.c.nome)}</span><span><b>${pfMoeda(o.gasto, { inteiro: true, semRS: true })}</b> <span class="muted">de ${pfMoeda(o.lim, { inteiro: true, semRS: true })}</span></span></div><div class="tr"><i class="${o.gasto > o.lim ? 'over' : o.gasto / o.lim >= 0.85 ? '' : 'ok'}" style="width:${Math.min(o.gasto / o.lim * 100, 100).toFixed(0)}%"></i></div></div>`).join('')}</div>
        ${estourados.length ? `<div class="pf-pad" style="padding-top:0"><div class="pf-tip">${pfIcone('alerta')}<div>${estourados.map(o => `${pfEsc(o.c.nome)} passou <b>${pfMoeda(o.gasto - o.lim, { inteiro: true })}</b> do limite.`).join(' ')}</div></div></div>` : ''}` : pfVazio('Defina um limite mensal nas categorias para acompanhar aqui.')}
      </div>
      <div class="pf-tip">${pfIcone('repeat')}<div><b>Contas fixas se lançam sozinhas.</b> Cadastrada uma vez, a conta aparece todo mês como "a pagar". É só marcar o ✓ quando pagar e ajustar o valor se mudou.</div></div>
    </div>
  </div>`;
}

// ---------- Calendário ----------
function pfCalendarioHtml() {
  const mes = pfMes;
  const lista = pfDoMes(mes);
  const hoje = pfHoje();
  const [a, m] = mes.split('-').map(Number);
  const primeiroDia = new Date(Date.UTC(a, m - 1, 1)).getUTCDay();
  const ultimo = Number(pfUltimoDia(mes).slice(8, 10));
  const porDia = {};
  lista.forEach(l => { const d = String(l.data); (porDia[d] = porDia[d] || []).push(l); });
  let cel = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map(d => `<div class="pf-cal-h">${d}</div>`).join('');
  for (let i = 0; i < primeiroDia; i++) cel += '<div class="pf-cal-d vazio"></div>';
  for (let d = 1; d <= ultimo; d++) {
    const data = `${mes}-${String(d).padStart(2, '0')}`;
    const itens = porDia[data] || [];
    const ent = pfSoma(itens.filter(l => l.tipo === 'entrada'));
    const sai = pfSoma(itens.filter(l => l.tipo === 'saida'));
    const atrasado = itens.some(l => l.tipo === 'saida' && !pfEhPago(l) && data < hoje);
    cel += `<button type="button" class="pf-cal-d ${data === hoje ? 'hoje' : ''} ${data === pfDiaSel ? 'sel' : ''} ${atrasado ? 'late' : ''}" onclick="pfSelecionarDia('${data}')">
      <span class="n">${d}</span>
      ${ent ? `<span class="e">+ ${pfMoedaCurta(ent)}</span>` : ''}${sai ? `<span class="s">− ${pfMoedaCurta(sai)}</span>` : ''}
      ${itens.length ? `<span class="q">${itens.length} item${itens.length > 1 ? 's' : ''}</span>` : ''}</button>`;
  }
  const dia = pfDiaSel && pfDiaSel.slice(0, 7) === mes ? pfDiaSel : '';
  const doDia = dia ? (porDia[dia] || []) : lista.filter(l => !pfEhPago(l) && String(l.data) < hoje && l.tipo === 'saida');
  const s = pfResumoMes(mes);
  return `
  <div class="pf-kpis k4">
    <div class="pf-kpi"><div class="l">Entradas do mês</div><div class="v grn">${pfMoeda(pfSoma(s.entradas))}</div><div class="f">${pfMoeda(s.entrou)} já recebido</div></div>
    <div class="pf-kpi"><div class="l">Saídas do mês</div><div class="v">${pfMoeda(s.saidaTotal)}</div><div class="f">${pfMoeda(s.saiu)} já pago</div></div>
    <div class="pf-kpi"><div class="l">A pagar</div><div class="v amb">${pfMoeda(s.aPagar)}</div><div class="f">${s.saidas.filter(l => !pfEhPago(l)).length} conta(s)</div></div>
    <div class="pf-kpi"><div class="l">Vai sobrar</div><div class="v ${s.vaiSobrar >= 0 ? 'gold' : 'red'}">${pfMoeda(s.vaiSobrar)}</div><div class="f">Se tudo for pago como previsto</div></div>
  </div>
  <div class="pf-grid-cal">
    <div class="pf-card pf-pad"><div class="pf-cal">${cel}</div></div>
    <div class="pf-card"><div class="pf-hd"><div><div class="t">${dia ? `Dia ${pfDataBR(dia, true)}` : 'Vencidas do mês'}</div><div class="s">${dia ? 'Clique de novo no dia para voltar às vencidas' : 'Clique num dia para ver o que entra e sai'}</div></div>
      ${dia ? `<button type="button" class="pf-btn xs" onclick="pfAbrirNovoLancamento('saida','${dia}')">${pfIcone('mais')}Lançar neste dia</button>` : ''}</div>
      ${doDia.length ? doDia.map(l => `<div class="pf-ag-it"><button type="button" class="pf-ck ${pfEhPago(l) ? 'on' : ''}" onclick="pfAlternarPago(${l.id})"></button>
        <div class="pf-ag-tx" onclick="pfEditarLancamento(${l.id})"><div class="nm">${pfEsc(l.descricao)}</div><div class="sb">${pfEsc((pfCategoria(l.categoria_id) || { nome: 'Sem categoria' }).nome)} · ${dia ? '' : pfDataBR(l.data) + ' · '}${pfEhPago(l) ? (l.tipo === 'entrada' ? 'recebido' : 'pago') : 'em aberto'}</div></div>
        <div class="pf-ag-vl"><b class="${l.tipo === 'entrada' ? 'grn' : ''}">${l.tipo === 'entrada' ? '+' : '−'} ${pfMoeda(l.valor, { semRS: true })}</b></div></div>`).join('') : pfVazio(dia ? 'Nada neste dia.' : 'Nenhuma conta vencida neste mês.')}
    </div>
  </div>`;
}

// ---------- Investimentos ----------
function pfLinhaEvolucao(classes, meses) {
  return meses.map(m => {
    const fim = m === pfMesAtual() ? pfHoje() : pfUltimoDia(m);
    let valor = 0, aplicado = 0;
    pfDados.ativos.filter(a => classes.includes(a.classe)).forEach(a => { const v = pfValorAtivoEm(a, fim); valor += v.valor; aplicado += v.aplicado; });
    return { m, valor, aplicado };
  });
}

function pfGraficoEvolucao(pontos) {
  const W = 600, H = 180, x0 = 58, base = 150, alt = 130;
  const vals = pontos.flatMap(p => [p.valor, p.aplicado]);
  const max = Math.max(...vals, 1), min = Math.min(...vals.filter(v => v > 0), max) * 0.9;
  const esc = v => base - (Math.max(v, min) - min) / (max - min || 1) * alt;
  const x = k => x0 + k * (W - x0 - 14) / Math.max(pontos.length - 1, 1);
  const linha = campo => pontos.map((p, k) => `${x(k).toFixed(0)},${esc(p[campo]).toFixed(0)}`).join(' ');
  let svg = [min, (min + max) / 2, max].map(v => `<line x1="${x0}" x2="${W}" y1="${esc(v)}" y2="${esc(v)}" class="pf-grade"/><text x="${x0 - 6}" y="${esc(v) + 3}" class="pf-eixo" text-anchor="end">${pfMoedaCurta(v)}</text>`).join('');
  svg += `<polygon points="${x0},${base} ${linha('valor')} ${x(pontos.length - 1)},${base}" fill="rgba(201,154,46,.12)"/>`;
  svg += `<polyline points="${linha('aplicado')}" fill="none" stroke="#7FA8F0" stroke-width="2" stroke-dasharray="5 4"/>`;
  svg += `<polyline points="${linha('valor')}" fill="none" stroke="#E8C46A" stroke-width="2.5"/>`;
  svg += pontos.map((p, k) => `<text x="${x(k)}" y="${base + 18}" class="pf-eixo" text-anchor="middle">${PF_MESES_CURTOS[Number(p.m.slice(5, 7)) - 1]}</text>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" width="100%">${svg}</svg>`;
}

function pfTabelaAtivos(lista, comAplicado) {
  const hoje = pfHoje();
  const total = lista.reduce((t, a) => t + pfValorAtivoEm(a, hoje).valor, 0);
  return `<table class="pf-tbl"><thead><tr><th>${comAplicado ? 'Aplicação' : 'Nome'}</th><th>Tipo</th>${comAplicado ? '<th>Liquidez</th><th class="r">Quanto colocou</th>' : ''}<th class="r">${comAplicado ? 'Saldo hoje' : 'Valor hoje'}</th>${comAplicado ? '<th class="r">Rendeu</th><th class="r">% carteira</th>' : ''}<th>Atualizado</th><th></th></tr></thead><tbody>
  ${lista.map(a => {
    const v = pfValorAtivoEm(a, hoje);
    const rend = v.valor - v.aplicado;
    const ult = pfUltimaAtualizacao(a);
    const velho = ult && pfDiasEntre(ult, hoje) > 40;
    return `<tr><td class="pf-desc" onclick="pfAbrirHistorico(${a.id})"><b>${pfEsc(a.nome)}</b><small>${pfEsc(a.instituicao || '')}</small></td>
      <td>${a.tipo ? `<span class="pf-chip">${pfEsc(a.tipo)}</span>` : (a.classe === 'divida' ? '<span class="pf-chip red">Dívida</span>' : '')}</td>
      ${comAplicado ? `<td class="muted">${pfEsc(a.liquidez || '—')}</td><td class="r muted">${pfMoeda(v.aplicado, { semRS: true })}</td>` : ''}
      <td class="r"><b class="${a.classe === 'divida' ? 'red' : ''}">${a.classe === 'divida' ? '− ' : ''}${pfMoeda(v.valor, { semRS: true })}</b></td>
      ${comAplicado ? `<td class="r ${rend >= 0 ? 'grn' : 'red'}">${pfMoeda(rend, { semRS: true, sinal: true })} <span class="muted">${v.aplicado > 0 ? `(${(rend / v.aplicado * 100).toFixed(1).replace('.', ',')}%)` : ''}</span></td><td class="r">${total > 0 ? (v.valor / total * 100).toFixed(0) : 0}%</td>` : ''}
      <td class="${velho ? 'amb' : 'muted'}">${ult ? pfDataBR(ult) : '—'}</td>
      <td class="r pf-acoes">${comAplicado ? `<button type="button" class="pf-btn xs" onclick="pfAbrirMovimento(${a.id},'aporte')">Aporte</button><button type="button" class="pf-btn xs" onclick="pfAbrirMovimento(${a.id},'resgate')">Resgate</button>` : ''}<button type="button" class="pf-btn xs" onclick="pfAbrirMovimento(${a.id},'saldo')">${comAplicado ? 'Saldo' : 'Atualizar valor'}</button><button type="button" class="pf-ibtn" onclick="pfAbrirAtivo('${a.classe}',${a.id})" title="Editar">${pfIcone('edit')}</button></td></tr>`;
  }).join('')}</tbody></table>`;
}

function pfInvestHtml() {
  const hoje = pfHoje();
  const lista = pfAtivosAtivos('investimento');
  const ano = hoje.slice(0, 4);
  let total = 0, aplicado = 0, liquido = 0;
  lista.forEach(a => { const v = pfValorAtivoEm(a, hoje); total += v.valor; aplicado += v.aplicado; if (/di[aá]ria|d\+?[0-2]\b|hora/i.test(a.liquidez || '')) liquido += v.valor; });
  const movsAno = pfDados.movimentos.filter(m => String(m.data).slice(0, 4) === ano && lista.some(a => Number(a.id) === Number(m.ativo_id)));
  const aportesAno = movsAno.filter(m => m.tipo === 'aporte').reduce((t, m) => t + pfNum(m.valor), 0) - movsAno.filter(m => m.tipo === 'resgate').reduce((t, m) => t + pfNum(m.valor), 0);
  const inicioAno = lista.reduce((t, a) => t + pfValorAtivoEm(a, `${Number(ano) - 1}-12-31`).valor, 0);
  const rendAno = total - inicioAno - aportesAno;
  const mesesAno = Number(hoje.slice(5, 7));
  const porTipo = {};
  lista.forEach(a => { const k = a.tipo || 'Outros'; porTipo[k] = (porTipo[k] || 0) + pfValorAtivoEm(a, hoje).valor; });
  const tipos = Object.entries(porTipo).sort((a, b) => b[1] - a[1]);
  const bens = pfAtivosAtivos('bem'), dividas = pfAtivosAtivos('divida');
  const pontos = pfLinhaEvolucao(['investimento'], Array.from({ length: 12 }, (_, i) => pfSomarMeses(pfMesAtual(), i - 11)));
  return `
  <div class="pf-kpis k4">
    <div class="pf-kpi acc"><div class="l">Total investido hoje</div><div class="v gold">${pfMoeda(total, { inteiro: true })}</div><div class="f">${lista.length} aplicaç${lista.length === 1 ? 'ão' : 'ões'} · fora a reserva de emergência</div></div>
    <div class="pf-kpi"><div class="l">Quanto aportou em ${ano}</div><div class="v">${pfMoeda(aportesAno, { inteiro: true })}</div><div class="f">Média de ${pfMoeda(aportesAno / mesesAno, { inteiro: true })} por mês</div></div>
    <div class="pf-kpi"><div class="l">Quanto rendeu em ${ano}</div><div class="v ${rendAno >= 0 ? 'grn' : 'red'}">${pfMoeda(rendAno, { inteiro: true, sinal: true })}</div><div class="f">${inicioAno + aportesAno > 0 ? `${(rendAno / (inicioAno + Math.max(aportesAno, 0)) * 100).toFixed(1).replace('.', ',')}% no ano` : 'Atualize os saldos para calcular'}</div></div>
    <div class="pf-kpi"><div class="l">Pode sacar em até 2 dias</div><div class="v">${pfMoeda(liquido, { inteiro: true })}</div><div class="f">${total > 0 ? (liquido / total * 100).toFixed(0) : 0}% da carteira tem liquidez rápida</div></div>
  </div>
  <div class="pf-grid2">
    <div class="pf-card"><div class="pf-hd"><div><div class="t">Evolução do patrimônio investido</div><div class="s">Linha dourada é o saldo; tracejada é só o que foi colocado. A diferença é o rendimento.</div></div></div><div class="pf-pad">${lista.length ? pfGraficoEvolucao(pontos) : pfVazio('Cadastre as aplicações para ver a evolução.')}</div></div>
    <div class="pf-card"><div class="pf-hd"><div><div class="t">Como está dividido</div><div class="s">Por tipo de investimento</div></div></div>
      ${tipos.length ? `<div class="pf-pad pf-hb">${tipos.map(([k, v], i) => `<div><div class="ln"><span><span class="pf-dot" style="background:${PF_CORES[i % PF_CORES.length]}"></span>${pfEsc(k)}</span><span><b>${pfMoeda(v, { inteiro: true })}</b> <span class="muted">${total > 0 ? (v / total * 100).toFixed(0) : 0}%</span></span></div><div class="tr"><i style="width:${total > 0 ? (v / total * 100).toFixed(0) : 0}%;background:${PF_CORES[i % PF_CORES.length]}"></i></div></div>`).join('')}</div>` : pfVazio('Nada cadastrado ainda.')}</div>
  </div>
  <div class="pf-card pf-tbl-wrap">
    <div class="pf-hd"><div><div class="t">Minhas aplicações</div><div class="s">Uma vez por mês, atualize o saldo de cada uma olhando o app do banco. Leva 2 minutos.</div></div>
      <div class="pf-row">${lista.length ? `<button type="button" class="pf-btn sm" onclick="pfAbrirAtualizarSaldos('investimento')">${pfIcone('edit')}Atualizar saldos do mês</button>` : ''}<button type="button" class="pf-btn gold sm" onclick="pfAbrirAtivo('investimento')">${pfIcone('mais')}Nova aplicação</button></div></div>
    ${lista.length ? pfTabelaAtivos(lista, true) : pfVazio('Nenhuma aplicação cadastrada. Cadastre cada investimento uma vez (CDB, Tesouro, ações, previdência…) com o valor de hoje.')}
  </div>
  <div class="pf-card pf-tbl-wrap">
    <div class="pf-hd"><div><div class="t">Bens e dívidas</div><div class="s">Imóveis, veículos e financiamentos entram no patrimônio líquido. Atualize o valor quando mudar.</div></div>
      <div class="pf-row"><button type="button" class="pf-btn sm" onclick="pfAbrirAtivo('bem')">${pfIcone('mais')}Bem</button><button type="button" class="pf-btn sm" onclick="pfAbrirAtivo('divida')">${pfIcone('mais')}Dívida</button></div></div>
    ${bens.length || dividas.length ? pfTabelaAtivos([...bens, ...dividas], false) : pfVazio('Nenhum bem ou dívida cadastrado.')}
  </div>`;
}

// ---------- Reserva ----------
function pfReservaHtml() {
  const r = pfReserva();
  const lista = pfAtivosAtivos('reserva');
  const hoje = pfHoje();
  const pct = r.metaMeses > 0 ? Math.min(r.meses / r.metaMeses * 100, 100) : 0;
  const pontos = pfLinhaEvolucao(['reserva'], Array.from({ length: 6 }, (_, i) => pfSomarMeses(pfMesAtual(), i - 5)));
  const ritmo = (() => {
    const p0 = pontos[0].valor, p1 = pontos[pontos.length - 1].valor;
    return (p1 - p0) / Math.max(pontos.length - 1, 1);
  })();
  const mesesParaMeta = ritmo > 0 && r.falta > 0 ? Math.ceil(r.falta / ritmo) : 0;
  const max = Math.max(r.meta, ...pontos.map(p => p.valor), 1);
  let barras = '';
  pontos.forEach((p, k) => {
    const h = p.valor / max * 130, X = 46 + k * 78;
    barras += `<rect x="${X}" y="${150 - h}" width="38" height="${h}" rx="4" class="pf-b-in" opacity="${0.55 + k * 0.08}"/><text x="${X + 19}" y="${144 - h}" class="pf-eixo2" text-anchor="middle">${pfMoedaCurta(p.valor)}</text><text x="${X + 19}" y="166" class="pf-eixo" text-anchor="middle">${PF_MESES_CURTOS[Number(p.m.slice(5, 7)) - 1]}</text>`;
  });
  if (r.meta > 0) { const y = 150 - r.meta / max * 130; barras += `<line x1="36" x2="520" y1="${y}" y2="${y}" stroke="#E8C46A" stroke-dasharray="5 4"/>`; }
  const marcas = [0, 0.25, 0.5, 0.75, 1].map(f => f === 1 ? `Meta ${r.metaMeses} meses` : f === 0 ? '0' : `${(r.metaMeses * f).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} meses`);
  return `
  <div class="pf-grid2 g15">
    <div class="pf-card pf-res-main">
      <div class="pf-sec-t">Reserva de emergência</div>
      <div class="pf-between end"><div><div class="pf-big gold">${pfMoeda(r.valor, { inteiro: true })}</div><div class="muted">guardados para imprevistos</div></div>
        <div class="r"><div class="pf-big">${r.meses.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} <span class="muted pf-big-s">de ${r.metaMeses} meses</span></div><div class="muted">de vida coberta se a renda parar hoje</div></div></div>
      <div><div class="pf-prog"><i style="width:${pct.toFixed(0)}%"></i></div><div class="pf-marks">${marcas.map(m => `<span>${m}</span>`).join('')}</div></div>
      <div class="pf-mleg c3">
        <div><small>Custo de vida por mês</small><b>${pfMoeda(r.custo, { inteiro: true })}</b><span>${r.custoMeses ? `média dos últimos ${r.custoMeses} meses (fixas + variáveis)` : 'saídas previstas deste mês'}</span></div>
        <div><small>Falta para a meta</small><b>${pfMoeda(r.falta, { inteiro: true })}</b><span>${r.metaMeses} × ${pfMoeda(r.custo, { inteiro: true, semRS: true })} − ${pfMoeda(r.valor, { inteiro: true, semRS: true })}</span></div>
        <div><small>Chega na meta em</small><b>${r.falta <= 0 && r.valor > 0 ? 'Meta atingida' : mesesParaMeta ? pfNomeMes(pfSomarMeses(pfMesAtual(), mesesParaMeta), true) : '—'}</b><span>${mesesParaMeta ? `no ritmo de ${pfMoeda(ritmo, { inteiro: true })} por mês` : 'guarde todo mês para calcular'}</span></div>
      </div>
      <div class="pf-tip">${pfIcone('flag')}<div><b>Como ler:</b> reserva de emergência é o dinheiro que cobre o custo de vida se a renda parar (doença, crise, imprevisto). Precisa estar em aplicação segura e com saque rápido, por isso <b>só entram aqui aplicações com saque em até 1 dia</b>.</div></div>
    </div>
    <div class="pf-card"><div class="pf-hd"><div><div class="t">Onde está guardada</div><div class="s">Aplicações marcadas como reserva</div></div><button type="button" class="pf-btn sm" onclick="pfAbrirAtivo('reserva')">${pfIcone('mais')}Guardar na reserva</button></div>
      ${lista.length ? lista.map(a => { const v = pfValorAtivoEm(a, hoje).valor; return `<div class="pf-ag-it"><div class="pf-ag-ic">${pfIcone('banco')}</div><div class="pf-ag-tx" onclick="pfAbrirHistorico(${a.id})"><div class="nm">${pfEsc(a.nome)}</div><div class="sb">${pfEsc([a.instituicao, a.liquidez ? 'saque ' + (/^d\+/i.test(a.liquidez) ? a.liquidez.toUpperCase() : a.liquidez.toLowerCase()) : ''].filter(Boolean).join(' · '))}</div></div><div class="pf-ag-vl"><b>${pfMoeda(v, { inteiro: true })}</b><div class="pf-row-xs"><button type="button" class="pf-btn xs" onclick="pfAbrirMovimento(${a.id},'aporte')">+ Guardar</button><button type="button" class="pf-btn xs" onclick="pfAbrirMovimento(${a.id},'saldo')">Saldo</button></div></div></div>`; }).join('') : pfVazio('Nenhuma aplicação marcada como reserva. Cadastre onde o dinheiro da reserva está (CDB de liquidez diária, Tesouro Selic, poupança).')}
      ${lista.some(a => /poupan/i.test(a.nome + ' ' + (a.tipo || ''))) ? `<div class="pf-pad"><div class="pf-tip red">${pfIcone('alerta')}<div>A poupança costuma render menos que um CDB de liquidez diária ou o Tesouro Selic, com o mesmo saque rápido.</div></div></div>` : ''}
    </div>
  </div>
  <div class="pf-grid2 g15">
    <div class="pf-card"><div class="pf-hd"><div><div class="t">Como a reserva cresceu</div><div class="s">Saldo no fim de cada mês e a linha da meta</div></div>${r.meta > 0 ? `<div class="pf-legend"><span><i style="background:#E8C46A;height:2px;width:14px"></i>Meta ${pfMoeda(r.meta, { inteiro: true })} (${r.metaMeses} meses)</span></div>` : ''}</div><div class="pf-pad"><svg viewBox="0 -16 530 188" width="100%">${barras}</svg></div></div>
    <div class="pf-card"><div class="pf-hd"><div><div class="t">Meta da reserva</div><div class="s">Quantos meses de custo de vida quer ter guardado</div></div></div>
      <div class="pf-pad pf-col">
        <div class="pf-seg">${[3, 6, 9, 12].map(n => `<button type="button" class="${r.metaMeses === n ? 'on' : ''}" onclick="pfSalvarMetaReserva(${n})">${n} meses</button>`).join('')}</div>
        <div class="pf-txt">Regra comum: <b>6 meses</b> para quem tem renda estável; <b>12 meses</b> para renda que varia muito.</div>
        <div class="pf-between"><span class="muted">Custo mensal usado no cálculo</span><span class="pf-row"><b>${pfMoeda(r.custo, { inteiro: true })}</b><span class="pf-chip">automático</span></span></div>
      </div></div>
  </div>`;
}

// ---------- Relatórios ----------
function pfRelatoriosHtml() {
  const ano = pfAnoRel || Number(pfMesAtual().slice(0, 4));
  const meses = Array.from({ length: 12 }, (_, i) => `${ano}-${String(i + 1).padStart(2, '0')}`);
  const linhas = pfLinhasMesAMes(meses).slice(1);
  const fmt = v => typeof v === 'number' ? (v ? pfMoeda(v, { inteiro: true, semRS: true }) : '—') : pfEsc(v);
  let corpo = '';
  let ultimoTipo = '';
  linhas.forEach(l => {
    const [tipo, grupo, cat, ...vals] = l;
    if (String(tipo).startsWith('Total') || tipo === 'Sobrou') {
      corpo += `<tr class="pf-tot ${tipo === 'Sobrou' ? 'sobra' : ''}"><td colspan="2"><b>${pfEsc(tipo)}</b></td>${vals.map((v, i) => `<td class="r ${tipo === 'Sobrou' ? (v >= 0 ? 'grn' : 'red') : ''} ${i >= 12 ? 'muted' : ''}"><b>${fmt(v)}</b></td>`).join('')}</tr>`;
      return;
    }
    if (tipo !== ultimoTipo) { corpo += `<tr class="pf-grp"><td colspan="16">${pfEsc(tipo)}</td></tr>`; ultimoTipo = tipo; }
    corpo += `<tr><td class="muted">${pfEsc(grupo)}</td><td>${pfEsc(cat)}</td>${vals.map((v, i) => `<td class="r ${i >= 12 ? 'muted' : ''}">${fmt(v)}</td>`).join('')}</tr>`;
  });
  return `
  <div class="pf-between">
    <div class="pf-mnav"><button type="button" onclick="pfMudarAnoRel(-1)">${pfIcone('voltar')}</button><b>${ano}</b><button type="button" onclick="pfMudarAnoRel(1)">${pfIcone('seta')}</button></div>
    <button type="button" class="pf-btn gold sm" onclick="pfAbrirExcel()">${pfIcone('xls')}Exportar Excel</button>
  </div>
  <div class="pf-card pf-tbl-wrap"><div class="pf-hd"><div><div class="t">Mês a mês por categoria</div><div class="s">Tudo o que entrou e saiu em ${ano}, com total e média por mês</div></div></div>
    <div class="pf-scroll"><table class="pf-tbl pf-rel"><thead><tr><th>Grupo</th><th>Categoria</th>${meses.map(m => `<th class="r">${PF_MESES_CURTOS[Number(m.slice(5, 7)) - 1]}</th>`).join('')}<th class="r">Total</th><th class="r">Média</th></tr></thead><tbody>${corpo}</tbody></table></div></div>`;
}

// ---------- Configurações ----------
function pfConfigHtml() {
  const recs = pfDados.recorrencias.slice().sort((a, b) => (a.ativa === false) - (b.ativa === false) || Number(a.dia) - Number(b.dia));
  const totalFixas = recs.filter(r => r.ativa !== false && r.tipo === 'saida').reduce((t, r) => t + pfNum(r.valor), 0);
  const cats = pfDados.categorias.filter(c => c.ativa !== false);
  const grupos = [];
  cats.forEach(c => { const k = `${c.tipo}|${c.grupo}`; if (!grupos.includes(k)) grupos.push(k); });
  const contas = pfDados.contas.filter(c => c.ativa !== false);
  return `
  <div class="pf-card pf-tbl-wrap">
    <div class="pf-hd"><div><div class="t">Contas fixas</div><div class="s">Repetem todo mês e aparecem sozinhas em Contas do mês · saídas fixas somam ${pfMoeda(totalFixas)} por mês</div></div><button type="button" class="pf-btn gold sm" onclick="pfAbrirRecorrencia()">${pfIcone('mais')}Nova conta fixa</button></div>
    ${recs.length ? `<table class="pf-tbl"><thead><tr><th>Descrição</th><th>Categoria</th><th>Dia</th><th class="r">Valor</th><th>Desde</th><th>Situação</th><th></th></tr></thead><tbody>${recs.map(r => `<tr class="${r.ativa === false ? 'off' : ''}"><td class="pf-desc" onclick="pfAbrirRecorrencia(${r.id})"><b>${pfEsc(r.descricao)}</b><small>${r.tipo === 'entrada' ? 'Entrada' : 'Saída'}</small></td><td>${pfCatHtml(r)}</td><td>Dia ${r.dia}</td><td class="r"><b class="${r.tipo === 'entrada' ? 'grn' : ''}">${pfMoeda(r.valor)}</b></td><td class="muted">${pfNomeMes(String(r.inicio).slice(0, 7), true)}</td><td>${r.ativa === false ? `<span class="pf-chip">Encerrada${r.fim ? ' em ' + pfNomeMes(String(r.fim).slice(0, 7), true) : ''}</span>` : '<span class="pf-chip grn">Ativa</span>'}</td><td class="r pf-acoes"><button type="button" class="pf-ibtn" onclick="pfAbrirRecorrencia(${r.id})" title="Editar">${pfIcone('edit')}</button>${r.ativa !== false ? `<button type="button" class="pf-btn xs" onclick="pfEncerrarRecorrencia(${r.id})">Encerrar</button>` : ''}</td></tr>`).join('')}</tbody></table>` : pfVazio('Nenhuma conta fixa ainda. Cadastre condomínio, escola, plano de saúde, financiamento, pró-labore…')}
  </div>
  <div class="pf-grid2e">
    <div class="pf-card"><div class="pf-hd"><div><div class="t">Categorias e limites</div><div class="s">Clique numa categoria para mudar o nome ou o limite do mês</div></div><div class="pf-row"><button type="button" class="pf-btn xs" onclick="pfAbrirCategoria(null,'entrada')">${pfIcone('mais')}Entrada</button><button type="button" class="pf-btn xs" onclick="pfAbrirCategoria(null,'saida')">${pfIcone('mais')}Saída</button></div></div>
      <div class="pf-cats">${grupos.map(k => { const [tipo, g] = k.split('|'); return `<div class="pf-cat-g"><div class="pf-cat-gt">${pfEsc(g)} <span class="muted">· ${tipo === 'entrada' ? 'entrada' : 'saída'}</span></div><div class="pf-cat-pills">${cats.filter(c => c.tipo === tipo && c.grupo === g).map(c => `<button type="button" class="pf-cat-pill" onclick="pfAbrirCategoria(${c.id})" title="Editar">${pfEsc(c.nome)}${c.orcamento > 0 ? `<small>até ${pfMoeda(c.orcamento, { inteiro: true })}</small>` : ''}</button>`).join('')}</div></div>`; }).join('')}</div></div>
    <div class="pf-card"><div class="pf-hd"><div><div class="t">Contas bancárias e cartões</div><div class="s">Para saber de onde saiu e o saldo de cada conta</div></div><button type="button" class="pf-btn xs" onclick="pfAbrirConta()">${pfIcone('mais')}Conta</button></div>
      ${contas.length ? contas.map(c => `<div class="pf-ag-it"><div class="pf-ag-ic">${pfIcone('banco')}</div><div class="pf-ag-tx" onclick="pfAbrirConta(${c.id})"><div class="nm">${pfEsc(c.nome)}</div><div class="sb">${pfEsc([PF_TIPOS_CONTA[c.tipo], c.instituicao, c.pluggy_account_id ? 'Open Finance' : ''].filter(Boolean).join(' · '))}</div></div><div class="pf-ag-vl">${pfSaldoContaHtml(c)}</div><button type="button" class="pf-ibtn" onclick="pfExcluirConta(${c.id})" title="Remover">${pfIcone('lixo')}</button></div>`).join('') : pfVazio('Nenhuma conta cadastrada. É opcional: serve para ver o saldo de cada banco.')}
      ${pfOpenFinanceHtml()}
    </div>
  </div>`;
}

function pfSaldoContaHtml(c) {
  const doBanco = c.saldo_banco !== null && c.saldo_banco !== undefined && c.saldo_banco !== '';
  if (c.tipo === 'cartao') return doBanco ? `<b>${pfMoeda(c.saldo_banco)}</b><div class="sb">fatura no banco</div>` : '<div class="sb">cartão</div>';
  return `<b>${pfMoeda(pfSaldoContaEm(c, pfHoje()))}</b><div class="sb">${doBanco ? 'saldo no banco' : 'saldo no sistema'}</div>`;
}

function pfOpenFinanceHtml() {
  const itens = pfPluggyItens();
  const ultima = pfPluggyUltimaSync();
  const erro = pfPluggyErro();
  const quando = ultima ? new Date(ultima).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
  return `<div class="pf-pad pf-of">
    <div class="pf-between"><div><b>Open Finance (MeuPluggy)</b><div class="muted">${itens.length ? `Os lançamentos dos bancos chegam sozinhos${quando ? ` · última busca ${pfEsc(quando)}` : ''}` : 'Conecte os bancos no MeuPluggy e cole aqui o código da conexão.'}</div></div>
      <div class="pf-row">${itens.length ? `<button type="button" class="pf-btn xs" onclick="pfSincronizarBancos()" ${pfSincronizando ? 'disabled' : ''}>${pfIcone('atualizar')}${pfSincronizando ? 'Buscando…' : 'Buscar agora'}</button>` : ''}<button type="button" class="pf-btn xs" onclick="pfAbrirConexao()">${pfIcone('mais')}Conexão</button></div></div>
    ${itens.map(i => `<div class="pf-of-it"><span>${pfIcone('banco')}${pfEsc(i.nome || 'Conexão')} <small class="muted">${pfEsc(String(i.id).slice(0, 8))}…</small></span><button type="button" class="pf-ibtn" onclick="pfRemoverConexao('${pfEsc(i.id)}')" title="Parar de buscar">${pfIcone('lixo')}</button></div>`).join('')}
    ${erro ? `<div class="pf-tip">${pfIcone('alerta')}<div><b>A última busca falhou:</b> ${pfEsc(erro)}</div></div>` : ''}
  </div>`;
}

function pfModalConexaoHtml() {
  return pfModalBase('Nova conexão de banco', 'Open Finance', `<form class="pf-form" onsubmit="pfSalvarConexao(event)">
    <div class="pf-txt">No painel da Pluggy, abra a aplicação <b>Demo</b>, conecte pelo conector <b>Meu Pluggy</b> e copie o <b>Item ID</b> que aparece em cima da conexão.</div>
    <div class="pf-fld"><label>Item ID</label><input id="pf-p-item" class="pf-in" maxlength="40" placeholder="ex.: 1e704a8d-99c5-4c97-81ee-54b78118b488" autocomplete="off"></div>
    <div class="pf-txt muted">Na primeira busca chegam os últimos 90 dias. Pagamentos de fatura do cartão ficam escondidos, porque as compras já contam pelo cartão.</div>
    <div class="pf-row end"><button type="button" class="pf-btn" onclick="pfFecharModal()">Cancelar</button><button type="submit" class="pf-btn gold" ${pfSalvando ? 'disabled' : ''}>Conectar</button></div></form>`, 520);
}

// ---------- modais ----------
function pfModalBase(titulo, kick, corpo, largura = 600) {
  return `<div class="pf-modal-bg" onclick="pfFecharModalFundo(event)"><div class="pf-modal" style="max-width:${largura}px">
    <div class="pf-between"><div><div class="pf-kick">${pfEsc(kick)}</div><div class="pf-h1 sm">${pfEsc(titulo)}</div></div><button type="button" class="pf-ibtn" onclick="pfFecharModal()" title="Fechar">${pfIcone('x')}</button></div>
    ${corpo}</div></div>`;
}

function pfModalLancHtml() {
  const m = pfModal;
  const l = m.lanc;
  const editando = !!m.id;
  const investi = l.tipo === 'investi';
  const aplicacoes = pfDados.ativos.filter(a => a.ativo !== false && (a.classe === 'investimento' || a.classe === 'reserva'));
  if (m.confirmarExclusao) {
    const serie = l.recorrencia_id || l.parcela_grupo;
    return pfModalBase('Excluir lançamento?', 'Excluir', `<div class="pf-txt">"${pfEsc(l.descricao)}" de ${pfDataBR(l.data, true)} · ${pfMoeda(l.valor)}</div>
      ${serie ? `<div class="pf-txt muted">${l.recorrencia_id ? 'É uma conta fixa.' : 'É um parcelamento.'} Excluir só este mês ou este e os próximos ainda não pagos?</div>` : ''}
      <div class="pf-row end"><button type="button" class="pf-btn" onclick="pfModal.confirmarExclusao=false;renderFinancasPessoais()">Voltar</button>
      ${serie ? `<button type="button" class="pf-btn red" onclick="pfExcluirLancamento(${m.id},false)" ${pfSalvando ? 'disabled' : ''}>Só este</button><button type="button" class="pf-btn red" onclick="pfExcluirLancamento(${m.id},true)" ${pfSalvando ? 'disabled' : ''}>Este e os próximos</button>` : `<button type="button" class="pf-btn red" onclick="pfExcluirLancamento(${m.id},false)" ${pfSalvando ? 'disabled' : ''}>Excluir</button>`}</div>`, 480);
  }
  const tipos = editando ? '' : `<div class="pf-typ">
    <button type="button" class="${l.tipo === 'saida' ? 'on red' : ''}" onclick="pfSetCampoModal('tipo','saida')"><b class="red">− Saiu</b><span>Conta, compra, despesa</span></button>
    <button type="button" class="${l.tipo === 'entrada' ? 'on grn' : ''}" onclick="pfSetCampoModal('tipo','entrada')"><b class="grn">+ Entrou</b><span>Pró-labore, aluguel, lucro</span></button>
    <button type="button" class="${investi ? 'on gold' : ''}" onclick="pfSetCampoModal('tipo','investi')"><b class="gold">↗ Investi</b><span>Aporte ou reserva</span></button></div>`;
  const freq = editando || investi ? '' : `<div class="pf-fld"><label>Com que frequência?</label><div class="pf-opt">
    <button type="button" class="${m.frequencia === 'unica' ? 'on' : ''}" onclick="pfSetCampoModal('frequencia','unica')">Só esta vez<small>${l.tipo === 'entrada' ? 'Entrada avulsa' : 'Gasto variável'}</small></button>
    <button type="button" class="${m.frequencia === 'mensal' ? 'on' : ''}" onclick="pfSetCampoModal('frequencia','mensal')">Todo mês<small>Vira conta fixa${l.data ? ', dia ' + Number(String(l.data).slice(8, 10)) : ''}</small></button>
    <button type="button" class="${m.frequencia === 'parcelado' ? 'on' : ''}" onclick="pfSetCampoModal('frequencia','parcelado')">Parcelado<small>Em quantas vezes?</small></button></div>
    ${m.frequencia === 'parcelado' ? `<div class="pf-row"><input id="pf-l-parcelas" class="pf-in" type="number" min="2" max="120" value="${m.parcelas || 2}" style="width:90px"><span class="muted">parcelas, uma por mês. O valor acima é o de <b>cada parcela</b>.</span></div>` : ''}</div>`;
  const doBanco = editando && l.origem === 'banco';
  const dica = doBanco
    ? `<label class="pf-check"><input id="pf-l-lembrar" type="checkbox" ${m.lembrar ? 'checked' : ''}> Usar esta categoria sempre que aparecer "${pfEsc(String(l.descricao || '').slice(0, 60))}"</label>
      <div class="pf-tip">${pfIcone('banco')}<div>Veio do banco pelo Open Finance. Ao excluir, ele só some daqui; não volta na próxima busca.</div></div>`
    : editando
    ? (l.recorrencia_id ? `<div class="pf-tip">${pfIcone('repeat')}<div>Isto muda só este mês. Para mudar o valor de todos os meses, edite a conta fixa em <b>Categorias e contas fixas</b>.</div></div>` : '')
    : m.frequencia === 'mensal' && !investi ? `<div class="pf-tip">${pfIcone('repeat')}<div>Como é <b>todo mês</b>, vai aparecer sozinha nos meses seguintes com o mesmo valor. Se o valor mudar, é só editar o mês.</div></div>` : '';
  const corpo = investi ? `
    <div class="pf-g2"><div class="pf-fld"><label>Valor</label><input id="pf-l-valor" class="pf-in big" inputmode="decimal" placeholder="0,00" value="${pfEsc(l.valor ? pfValorCampo(pfParseValor(l.valor)) : '')}"></div>
      <div class="pf-fld"><label>Data</label><input id="pf-l-data" class="pf-in" type="date" value="${pfEsc(l.data)}"></div></div>
    <div class="pf-fld"><label>Em qual aplicação?</label>${aplicacoes.length ? `<select id="pf-l-ativo" class="pf-in">${'<option value="">Escolha…</option>' + aplicacoes.map(a => `<option value="${a.id}" ${Number(m.ativoId) === Number(a.id) ? 'selected' : ''}>${pfEsc(a.nome)}${a.classe === 'reserva' ? ' (reserva)' : ''}</option>`).join('')}</select>` : `<div class="pf-txt muted">Cadastre primeiro a aplicação em <a href="#" onclick="pfSetAba('invest');return false">Investimentos</a> ou na <a href="#" onclick="pfSetAba('reserva');return false">Reserva</a>.</div>`}</div>
    <div class="pf-fld"><label>Observação (opcional)</label><input id="pf-l-descricao" class="pf-in" value="${pfEsc(l.descricao || '')}"></div>`
    : `
    <div class="pf-g2"><div class="pf-fld"><label>Valor</label><input id="pf-l-valor" class="pf-in big" inputmode="decimal" placeholder="0,00" value="${pfEsc(l.valor ? pfValorCampo(pfParseValor(l.valor)) : '')}"></div>
      <div class="pf-fld"><label>${l.tipo === 'entrada' ? 'Data' : 'Vencimento'}</label><input id="pf-l-data" class="pf-in" type="date" value="${pfEsc(l.data)}"></div></div>
    <div class="pf-fld"><label>Descrição</label><input id="pf-l-descricao" class="pf-in" maxlength="160" placeholder="${l.tipo === 'entrada' ? 'Ex.: Pró-labore' : 'Ex.: Escola das crianças'}" value="${pfEsc(l.descricao || '')}"></div>
    <div class="pf-g2"><div class="pf-fld"><label>Categoria</label><select id="pf-l-categoria_id" class="pf-in">${pfOpcoesCategorias(l.tipo, l.categoria_id)}</select></div>
      <div class="pf-fld"><label>${l.tipo === 'entrada' ? 'Caiu em' : 'Pago com'}</label><select id="pf-l-conta_id" class="pf-in">${pfOpcoesContas(l.conta_id)}</select></div></div>
    ${freq}
    <div class="pf-g2"><div class="pf-fld"><label>Situação</label><div class="pf-seg full"><button type="button" class="${l.situacao === 'pago' ? 'on' : ''}" onclick="pfSetCampoModal('situacao','pago')">${l.tipo === 'entrada' ? 'Já recebi' : 'Já paguei'}</button><button type="button" class="${l.situacao !== 'pago' ? 'on' : ''}" onclick="pfSetCampoModal('situacao','previsto')">${l.tipo === 'entrada' ? 'Vou receber' : 'Vou pagar'}</button></div></div>
      <div class="pf-fld"><label>Observação (opcional)</label><input id="pf-l-observacao" class="pf-in" maxlength="500" value="${pfEsc(l.observacao || '')}"></div></div>
    ${dica}`;
  return pfModalBase(editando ? 'Editar lançamento' : 'O que aconteceu com o dinheiro?', editando ? (l.tipo === 'entrada' ? 'Entrada' : 'Saída') : 'Novo lançamento', `<form class="pf-form" onsubmit="pfSalvarLancamento(event)">${tipos}${corpo}
    <div class="pf-row between">${editando ? `<button type="button" class="pf-btn red sm" onclick="pfPedirExclusao(${m.id})">${pfIcone('lixo')}Excluir</button>` : '<span></span>'}<div class="pf-row"><button type="button" class="pf-btn" onclick="pfFecharModal()">Cancelar</button><button type="submit" class="pf-btn gold" ${pfSalvando ? 'disabled' : ''}>${pfSalvando ? 'Salvando…' : 'Salvar'}</button></div></div></form>`);
}

function pfModalAtivoHtml() {
  const m = pfModal, d = m.dados;
  const temTipo = d.classe === 'investimento' || d.classe === 'reserva';
  const rotulo = { investimento: 'Nova aplicação', reserva: 'Guardar na reserva', bem: 'Novo bem', divida: 'Nova dívida' }[d.classe];
  const valorRotulo = d.classe === 'divida' ? 'Quanto deve hoje' : d.classe === 'bem' ? 'Quanto vale hoje' : 'Quanto tem aplicado hoje';
  return pfModalBase(m.id ? 'Editar' : rotulo, PF_CLASSES_ATIVO[d.classe] || 'Patrimônio', `<form class="pf-form" onsubmit="pfSalvarAtivo(event)">
    <div class="pf-g2"><div class="pf-fld"><label>Onde entra</label><select id="pf-a-classe" class="pf-in">${Object.entries(PF_CLASSES_ATIVO).map(([k, v]) => `<option value="${k}" ${d.classe === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
      <div class="pf-fld"><label>Nome</label><input id="pf-a-nome" class="pf-in" maxlength="120" placeholder="${d.classe === 'bem' ? 'Ex.: Apartamento Batel' : d.classe === 'divida' ? 'Ex.: Financiamento da casa' : 'Ex.: CDB Inter 110% CDI'}" value="${pfEsc(d.nome || '')}"></div></div>
    <div class="pf-g2"><div class="pf-fld"><label>Tipo</label>${temTipo ? `<select id="pf-a-tipo" class="pf-in">${PF_TIPOS_INVEST.map(t => `<option ${d.tipo === t ? 'selected' : ''}>${t}</option>`).join('')}</select>` : `<input id="pf-a-tipo" class="pf-in" placeholder="${d.classe === 'bem' ? 'Imóvel, Veículo…' : 'Financiamento, Empréstimo…'}" value="${pfEsc(d.tipo || '')}">`}</div>
      <div class="pf-fld"><label>Instituição</label><input id="pf-a-inst" class="pf-in" maxlength="80" value="${pfEsc(d.instituicao || '')}"></div></div>
    ${temTipo ? `<div class="pf-fld"><label>Liquidez (em quanto tempo consegue sacar)</label><select id="pf-a-liq" class="pf-in">${['Diária', 'D+1', 'D+2', '30 dias', '90 dias', 'No vencimento', 'Resgate 60 dias', 'Outra'].map(o => `<option ${d.liquidez === o ? 'selected' : ''}>${o}</option>`).join('')}</select></div>` : '<input id="pf-a-liq" type="hidden" value="">'}
    ${m.id ? '' : `<div class="pf-g2"><div class="pf-fld"><label>${valorRotulo}</label><input id="pf-a-valor" class="pf-in big" inputmode="decimal" placeholder="0,00"></div><div class="pf-fld"><label>Data</label><input id="pf-a-data" class="pf-in" type="date" value="${pfHoje()}"></div></div>`}
    <div class="pf-row between">${m.id ? `<button type="button" class="pf-btn red sm" onclick="pfExcluirAtivo(${m.id})">${pfIcone('lixo')}Excluir</button>` : '<span></span>'}<div class="pf-row"><button type="button" class="pf-btn" onclick="pfFecharModal()">Cancelar</button><button type="submit" class="pf-btn gold" ${pfSalvando ? 'disabled' : ''}>${pfSalvando ? 'Salvando…' : 'Salvar'}</button></div></div></form>`, 560);
}

function pfModalMovHtml() {
  const a = pfDados.ativos.find(x => Number(x.id) === Number(pfModal.ativoId));
  if (!a) return '';
  const t = pfModal.movTipo;
  const v = pfValorAtivoEm(a, pfHoje()).valor;
  const titulo = { aporte: 'Novo aporte', resgate: 'Resgate', saldo: a.classe === 'divida' ? 'Atualizar saldo devedor' : 'Atualizar valor de hoje' }[t];
  const ajuda = { aporte: 'Dinheiro novo que você colocou nesta aplicação.', resgate: 'Dinheiro que você tirou desta aplicação.', saldo: 'Olhe o valor no app do banco e digite aqui. A diferença para o que foi colocado vira o rendimento.' }[t];
  return pfModalBase(titulo, a.nome, `<form class="pf-form" onsubmit="pfSalvarMovimento(event)">
    <div class="pf-txt muted">${ajuda} Valor atual no sistema: <b>${pfMoeda(v)}</b>.</div>
    <div class="pf-g2"><div class="pf-fld"><label>Valor</label><input id="pf-m-valor" class="pf-in big" inputmode="decimal" placeholder="0,00"></div><div class="pf-fld"><label>Data</label><input id="pf-m-data" class="pf-in" type="date" value="${pfHoje()}"></div></div>
    <div class="pf-fld"><label>Observação (opcional)</label><input id="pf-m-obs" class="pf-in" maxlength="300"></div>
    <div class="pf-row end"><button type="button" class="pf-btn" onclick="pfFecharModal()">Cancelar</button><button type="submit" class="pf-btn gold" ${pfSalvando ? 'disabled' : ''}>${pfSalvando ? 'Salvando…' : 'Salvar'}</button></div></form>`, 480);
}

function pfModalHistHtml() {
  const a = pfDados.ativos.find(x => Number(x.id) === Number(pfModal.ativoId));
  if (!a) return '';
  const movs = pfMovimentosAtivo(a.id).slice().reverse();
  const nomes = { aporte: 'Aporte', resgate: 'Resgate', saldo: 'Saldo atualizado' };
  return pfModalBase(a.nome, 'Histórico', `<div class="pf-hist">${movs.length ? movs.map(mv => `<div class="pf-ag-it"><div class="pf-ag-tx"><div class="nm">${nomes[mv.tipo] || mv.tipo}</div><div class="sb">${pfDataBR(mv.data, true)}${mv.observacao ? ' · ' + pfEsc(mv.observacao) : ''}</div></div><div class="pf-ag-vl"><b class="${mv.tipo === 'aporte' ? 'grn' : mv.tipo === 'resgate' ? 'red' : ''}">${mv.tipo === 'aporte' ? '+ ' : mv.tipo === 'resgate' ? '− ' : ''}${pfMoeda(mv.valor)}</b></div><button type="button" class="pf-ibtn" onclick="pfExcluirMovimento(${mv.id})" title="Excluir">${pfIcone('lixo')}</button></div>`).join('') : pfVazio('Sem registros.')}</div>
    <div class="pf-row end"><button type="button" class="pf-btn" onclick="pfAbrirAtivo('${a.classe}',${a.id})">${pfIcone('edit')}Editar dados</button><button type="button" class="pf-btn gold" onclick="pfAbrirMovimento(${a.id},'saldo')">Atualizar valor</button></div>`, 520);
}

function pfModalSaldosHtml() {
  const lista = pfAtivosAtivos(pfModal.classe);
  return pfModalBase('Atualizar saldos do mês', 'Investimentos', `<form class="pf-form" onsubmit="pfSalvarSaldos(event)">
    <div class="pf-txt muted">Abra o app de cada banco e digite o valor de hoje. Deixe em branco o que não mudou.</div>
    <div class="pf-fld" style="max-width:200px"><label>Data dos saldos</label><input id="pf-s-data" class="pf-in" type="date" value="${pfHoje()}"></div>
    <div class="pf-saldos">${lista.map(a => `<div class="pf-saldo-it"><div><b>${pfEsc(a.nome)}</b><small>${pfEsc(a.instituicao || '')} · hoje no sistema: ${pfMoeda(pfValorAtivoEm(a, pfHoje()).valor)}</small></div><input class="pf-in" inputmode="decimal" placeholder="0,00" data-pf-saldo="${a.id}"></div>`).join('')}</div>
    <div class="pf-row end"><button type="button" class="pf-btn" onclick="pfFecharModal()">Cancelar</button><button type="submit" class="pf-btn gold" ${pfSalvando ? 'disabled' : ''}>${pfSalvando ? 'Salvando…' : 'Salvar saldos'}</button></div></form>`, 620);
}

function pfModalContaHtml() {
  const d = pfModal.dados;
  return pfModalBase(pfModal.id ? 'Editar conta' : 'Nova conta', 'Contas bancárias', `<form class="pf-form" onsubmit="pfSalvarConta(event)">
    <div class="pf-g2"><div class="pf-fld"><label>Nome</label><input id="pf-c-nome" class="pf-in" maxlength="80" placeholder="Ex.: Itaú conta corrente" value="${pfEsc(d.nome || '')}"></div>
      <div class="pf-fld"><label>Tipo</label><select id="pf-c-tipo" class="pf-in">${Object.entries(PF_TIPOS_CONTA).map(([k, v]) => `<option value="${k}" ${d.tipo === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div></div>
    <div class="pf-fld"><label>Instituição</label><input id="pf-c-inst" class="pf-in" maxlength="80" value="${pfEsc(d.instituicao || '')}"></div>
    <div class="pf-g2"><div class="pf-fld"><label>Saldo em</label><input id="pf-c-data" class="pf-in" type="date" value="${pfEsc(d.saldo_inicial_em || pfHoje())}"></div><div class="pf-fld"><label>Saldo nesse dia</label><input id="pf-c-saldo" class="pf-in" inputmode="decimal" placeholder="0,00" value="${pfEsc(d.saldo_inicial ? pfValorCampo(d.saldo_inicial) : '')}"></div></div>
    <div class="pf-txt muted">Daí em diante o saldo muda com os lançamentos pagos nesta conta.</div>
    <div class="pf-row end"><button type="button" class="pf-btn" onclick="pfFecharModal()">Cancelar</button><button type="submit" class="pf-btn gold" ${pfSalvando ? 'disabled' : ''}>Salvar</button></div></form>`, 520);
}

function pfModalCategoriaHtml() {
  const d = pfModal.dados;
  return pfModalBase(pfModal.id ? 'Editar categoria' : 'Nova categoria', 'Categorias', `<form class="pf-form" onsubmit="pfSalvarCategoria(event)">
    <div class="pf-g2"><div class="pf-fld"><label>Tipo</label><select id="pf-k-tipo" class="pf-in"><option value="saida" ${d.tipo === 'saida' ? 'selected' : ''}>Saída</option><option value="entrada" ${d.tipo === 'entrada' ? 'selected' : ''}>Entrada</option></select></div>
      <div class="pf-fld"><label>Grupo</label><input id="pf-k-grupo" class="pf-in" list="pf-grupos" maxlength="60" placeholder="Ex.: Moradia" value="${pfEsc(d.grupo || '')}"><datalist id="pf-grupos">${[...new Set(pfDados.categorias.map(c => c.grupo))].map(g => `<option value="${pfEsc(g)}">`).join('')}</datalist></div></div>
    <div class="pf-g2"><div class="pf-fld"><label>Nome</label><input id="pf-k-nome" class="pf-in" maxlength="80" value="${pfEsc(d.nome || '')}"></div>
      <div class="pf-fld"><label>Limite por mês (opcional)</label><input id="pf-k-orc" class="pf-in" inputmode="decimal" placeholder="Sem limite" value="${pfEsc(d.orcamento ? pfValorCampo(d.orcamento) : '')}"></div></div>
    <div class="pf-row between">${pfModal.id ? `<button type="button" class="pf-btn red sm" onclick="pfExcluirCategoria(${pfModal.id})">${pfIcone('lixo')}Remover</button>` : '<span></span>'}<div class="pf-row"><button type="button" class="pf-btn" onclick="pfFecharModal()">Cancelar</button><button type="submit" class="pf-btn gold" ${pfSalvando ? 'disabled' : ''}>Salvar</button></div></div></form>`, 520);
}

function pfModalRecHtml() {
  const d = pfModal.dados;
  return pfModalBase(pfModal.id ? 'Editar conta fixa' : 'Nova conta fixa', 'Contas fixas', `<form class="pf-form" onsubmit="pfSalvarRecorrencia(event)">
    <div class="pf-g2"><div class="pf-fld"><label>Tipo</label><select id="pf-r-tipo" class="pf-in" onchange="pfModal.dados.tipo=this.value;pfModal.dados.descricao=document.getElementById('pf-r-desc').value;pfModal.dados.valor=document.getElementById('pf-r-valor').value;renderFinancasPessoais()"><option value="saida" ${d.tipo === 'saida' ? 'selected' : ''}>Saída (conta a pagar)</option><option value="entrada" ${d.tipo === 'entrada' ? 'selected' : ''}>Entrada (todo mês)</option></select></div>
      <div class="pf-fld"><label>Descrição</label><input id="pf-r-desc" class="pf-in" maxlength="160" value="${pfEsc(d.descricao || '')}"></div></div>
    <div class="pf-g3"><div class="pf-fld"><label>Valor</label><input id="pf-r-valor" class="pf-in big" inputmode="decimal" placeholder="0,00" value="${pfEsc(d.valor ? pfValorCampo(pfParseValor(d.valor)) : '')}"></div>
      <div class="pf-fld"><label>Dia do vencimento</label><input id="pf-r-dia" class="pf-in" type="number" min="1" max="31" value="${pfEsc(d.dia || 10)}"></div>
      <div class="pf-fld"><label>Categoria</label><select id="pf-r-cat" class="pf-in">${pfOpcoesCategorias(d.tipo, d.categoria_id)}</select></div></div>
    <div class="pf-g3"><div class="pf-fld"><label>Pago com</label><select id="pf-r-conta" class="pf-in">${pfOpcoesContas(d.conta_id)}</select></div>
      <div class="pf-fld"><label>Começa em</label><input id="pf-r-inicio" class="pf-in" type="month" value="${pfEsc(String(d.inicio || '').slice(0, 7))}" ${pfModal.id ? 'disabled' : ''}></div>
      <div class="pf-fld"><label>Termina em (opcional)</label><input id="pf-r-fim" class="pf-in" type="month" value="${pfEsc(String(d.fim || '').slice(0, 7))}"></div></div>
    ${pfModal.id ? `<div class="pf-tip">${pfIcone('repeat')}<div>A mudança vale para este mês e os próximos que ainda não foram pagos. Meses já pagos não mudam.</div></div>` : ''}
    <div class="pf-row end"><button type="button" class="pf-btn" onclick="pfFecharModal()">Cancelar</button><button type="submit" class="pf-btn gold" ${pfSalvando ? 'disabled' : ''}>${pfSalvando ? 'Salvando…' : 'Salvar'}</button></div></form>`, 640);
}

function pfModalExcelHtml() {
  const m = pfModal;
  const periodos = [['mes', 'Este mês'], ['3m', 'Últimos 3 meses'], ['ano', `Ano de ${(pfMes || pfMesAtual()).slice(0, 4)}`], ['12m', 'Últimos 12 meses']];
  const abas = [['resumo', 'Resumo 360', 'patrimônio, reserva e sobra de cada mês'], ['mesames', 'Mês a mês por categoria', 'com totais e média'], ['lanc', 'Todos os lançamentos', 'data, descrição, categoria, valor, situação'], ['fixas', 'Contas fixas', 'lista com valor e dia de vencimento'], ['invest', 'Investimentos e bens', 'saldo, aportes, resgates e rendimento'], ['reserva', 'Reserva de emergência', 'evolução mês a mês']];
  return pfModalBase('Exportar para Excel', 'Relatório', `
    <div class="pf-fld"><label>Período</label><div class="pf-seg wrap">${periodos.map(([id, n]) => `<button type="button" class="${m.periodo === id ? 'on' : ''}" onclick="pfSetPeriodoExcel('${id}')">${n}</button>`).join('')}</div></div>
    <div class="pf-fld"><label>O que vai na planilha (cada item vira uma aba)</label><div class="pf-checks">${abas.map(([id, n, d]) => `<button type="button" class="pf-check" onclick="pfAlternarAbaExcel('${id}')"><span class="pf-ck ${m.abas[id] ? 'on' : ''}"></span><b>${n}</b><span class="muted">${d}</span></button>`).join('')}</div></div>
    <div class="pf-tip">${pfIcone('xls')}<div>Os valores vão como número, então dá para somar e filtrar no Excel.</div></div>
    <div class="pf-row end"><button type="button" class="pf-btn" onclick="pfFecharModal()">Cancelar</button><button type="button" class="pf-btn gold" onclick="pfExportarExcel()">${pfIcone('baixar')}Baixar Excel</button></div>`, 540);
}

function pfModalHtml() {
  if (!pfModal) return '';
  const mapa = { pluggy: pfModalConexaoHtml, lanc: pfModalLancHtml, ativo: pfModalAtivoHtml, mov: pfModalMovHtml, hist: pfModalHistHtml, saldos: pfModalSaldosHtml, conta: pfModalContaHtml, cat: pfModalCategoriaHtml, rec: pfModalRecHtml, excel: pfModalExcelHtml };
  return mapa[pfModal.tipo] ? mapa[pfModal.tipo]() : '';
}

// ---------- render ----------
function pfCapturarFoco() {
  const ativo = document.activeElement;
  if (!ativo || !ativo.id || !String(ativo.id).startsWith('pf-')) return null;
  return { id: ativo.id, pos: ativo.selectionStart };
}

function renderFinancasPessoais() {
  const alvo = typeof document !== 'undefined' && document.getElementById ? document.getElementById('financas-pessoais-content') : null;
  if (!alvo) return;
  if (!pfPodeAcessar()) {
    alvo.innerHTML = `<div class="pf-wrap"><div class="pf-card pf-pad pf-bloq">${pfIcone('lock')}<div><b>Área privada</b><div class="muted">Estas finanças pessoais só aparecem para quem foi liberado.</div></div></div></div>`;
    return;
  }
  if (!pfCarregado) {
    alvo.innerHTML = `<div class="pf-wrap"><div class="pf-carregando">${pfErro ? `<div class="pf-erro">${pfIcone('alerta')}<div><b>Não foi possível carregar.</b><div class="muted">${pfEsc(pfErro)}</div></div><button type="button" class="pf-btn sm" onclick="pfCarregar()">Tentar de novo</button></div>` : '<div class="pf-spinner"></div><div class="muted">Carregando suas finanças…</div>'}</div></div>`;
    return;
  }
  if (!pfMes) pfMes = pfMesAtual();
  const foco = pfCapturarFoco();
  if (pfModal && pfModal.tipo === 'lanc') pfCapturarFormLanc();
  const telas = { visao: pfVisaoHtml, contas: pfContasHtml, calendario: pfCalendarioHtml, invest: pfInvestHtml, reserva: pfReservaHtml, relatorios: pfRelatoriosHtml, config: pfConfigHtml };
  alvo.innerHTML = `<div class="pf-wrap">${pfTopoHtml()}${(telas[pfAba] || pfVisaoHtml)()}</div>${pfModalHtml()}
    <button type="button" class="pf-fab" onclick="pfAbrirNovoLancamento()">${pfIcone('mais')}Lançar</button>`;
  if (foco) {
    const el = document.getElementById(foco.id);
    if (el) { el.focus(); try { if (foco.pos != null) el.setSelectionRange(foco.pos, foco.pos); } catch (e) {} }
  }
}

zRegisterModule('financasPessoais', {
  renderFinancasPessoais,
  pfVerificarAcesso,
  pfAoAbrirModulo,
  pfCarregar,
  pfLimpar,
  pfAbrirNovoLancamento,
  pfAlternarPago,
  pfExportarExcel,
  pfValorAtivoEm,
  pfResumoMes,
  pfReserva,
  pfPatrimonioEm
});
