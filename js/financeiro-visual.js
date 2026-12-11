// FINANCEIRO - novo visual: abas, cabecalho, visao geral (KPIs, fluxo de caixa, grupos,
// ultimos lancamentos, contas a pagar e receber) e tabela de lancamentos.
// Classes fx-* para nao interferir nos estilos antigos (fcal-*, dre-*, fin-*).

let finAba = 'resumo';
let finBuscaLancamentos = '';

const FIN_ABAS = [
  { id: 'resumo', nome: 'Visão geral', icone: 'grid' },
  { id: 'lancamentos', nome: 'Lançamentos', icone: 'lista' },
  { id: 'calendario', nome: 'Calendário', icone: 'cal' },
  { id: 'dre', nome: 'DRE', icone: 'grafico' },
  { id: 'conciliacao', nome: 'Conciliação', icone: 'banco' },
  { id: 'plano', nome: 'Plano de contas', icone: 'engrenagem', direita: true }
];

const FIN_ICONES = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  lista: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  grafico: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  banco: '<path d="M3 10 12 4l9 6M5 10v8M10 10v8M14 10v8M19 10v8M3 21h18"/>',
  engrenagem: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  voltar: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  seta: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  mais: '<path d="M12 5v14M5 12h14"/>',
  baixar: '<path d="M12 4v11m-5-5 5 5 5-5M4 20h16"/>',
  alerta: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  clipe: '<path d="m20 11-8.5 8.5a5 5 0 0 1-7-7L13 4a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L14 7"/>',
  busca: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  chevd: '<path d="m9 6 6 6-6 6"/>'
};

function finIcone(nome, classe = '') {
  return `<svg class="fx-i ${classe}" viewBox="0 0 24 24" aria-hidden="true">${FIN_ICONES[nome] || ''}</svg>`;
}

function finSetAba(aba) {
  const valida = FIN_ABAS.some(item => item.id === aba) ? aba : 'resumo';
  finResetDetalheDiaState();
  finAba = valida;
  if (valida === 'dre') {
    finVisao = 'dre';
    finDreNormalizarCursor();
  } else if (finVisao === 'dre' || !['lancamentos', 'calendario'].includes(valida)) {
    finVisao = 'geral';
  }
  if (valida === 'plano' && typeof finPlanoCarregar === 'function') finPlanoCarregar();
  syncFinState();
  renderFinanceiro();
}

function finSetTipoLista(tipo) {
  finResetDetalheDiaState();
  finVisao = ['entradas', 'saidas'].includes(tipo) ? tipo : 'geral';
  finFiltroCategoria = '';
  syncFinState();
  renderFinanceiro();
}

function finSetBuscaLancamentos(valor) {
  finBuscaLancamentos = String(valor || '');
  renderFinanceiro();
  const campo = document.getElementById('fx-busca-lanc');
  if (campo) { campo.focus(); campo.setSelectionRange(campo.value.length, campo.value.length); }
}

function finFmtValorCurto(valor) {
  const n = Math.abs(finValorSeguro(valor));
  if (n >= 1e6) return `${(n / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`;
  if (n >= 1e3) return `${(n / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil`;
  return n.toLocaleString('pt-BR', { maximumFractionDigits: 0 });
}

function finFmtAssinadoMoeda(valor) {
  const n = finValorSeguro(valor);
  if (!n) return finFmtMoeda(0);
  return `${n > 0 ? '+ ' : '− '}${finFmtMoeda(Math.abs(n))}`;
}

function finDataCurtaItem(data) {
  if (!(data instanceof Date) || Number.isNaN(data.getTime())) return '';
  return `${finPad2(data.getDate())}/${finPad2(data.getMonth() + 1)}`;
}

function finCategoriaItemHtml(item) {
  const tipo = item.natureza === 'saida' ? 'saida' : 'entrada';
  const cat = typeof finPlanoResolver === 'function' ? finPlanoResolver(tipo, item.categoria) : null;
  const grupo = cat ? finPlanoGrupo(cat.grupo).nome : (item.origem === 'venda' ? 'Receitas' : 'Fora do plano');
  const nome = cat ? cat.nome : (item.categoria || '');
  return `<div class="fx-cat-cel"><small${cat ? '' : ' class="alerta"'}>${zEscapeHtmlSafe(grupo)}</small>${zEscapeHtmlSafe(nome)}</div>`;
}

function finSituacaoChip(item) {
  if (item.status === 'realizado') return `<span class="fx-chip grn">${zUiText(item.natureza === 'saida' ? 'Pago' : 'Recebido')}</span>`;
  if (item.status === 'atrasado') return `<span class="fx-chip red">${zUiText(item.natureza === 'saida' ? `Vencido ${item.atraso}d` : `Atrasado ${item.atraso}d`)}</span>`;
  return `<span class="fx-chip amb">${zUiText(item.natureza === 'saida' ? 'A pagar' : 'A receber')}</span>`;
}

function finValorItemHtml(item) {
  const v = finFmtMoeda(item.valorBruto).replace('R$', '').trim();
  return item.natureza === 'saida'
    ? `<span class="fx-out">− ${v}</span>`
    : `<span class="fx-in">+ ${v}</span>`;
}

// ---------- cabecalho e abas ----------

function finVxCabecalho(opcoes) {
  const { titulo, kicker, navegacao, acoes } = opcoes;
  const abas = FIN_ABAS.map(aba => `<button type="button" class="${finAba === aba.id ? 'on' : ''}${aba.direita ? ' dir' : ''}" onclick="finSetAba('${aba.id}')">${finIcone(aba.icone)}${zUiText(aba.nome)}</button>`).join('');
  return `
    <div class="fx-top">
      <div class="fx-top-tit"><div class="fx-kick">${zUiText(kicker)}</div><div class="fx-h1">${titulo}</div></div>
      <div class="fx-top-acoes">
        ${navegacao ? `<div class="fx-mnav"><button type="button" onclick="finAnterior()" title="${finEscapeAttr(zUiText('Anterior'))}">${finIcone('voltar')}</button><b>${navegacao}</b><button type="button" onclick="finProximo()" title="${finEscapeAttr(zUiText('Próximo'))}">${finIcone('seta')}</button></div>
        <button type="button" class="fx-btn sm" onclick="finHoje()">${zUiText('Hoje')}</button>` : ''}
        ${acoes || ''}
      </div>
    </div>
    <div class="fx-tabs">${abas}</div>`;
}

// ---------- visao geral ----------

function finVencidosAteHoje() {
  return (Array.isArray(FINANCEIRO_LANCAMENTOS) ? FINANCEIRO_LANCAMENTOS : [])
    .map(item => finNormalizarLancamentoManual(item))
    .filter(item => item && item.status === 'atrasado' && finMatchCamposItem(item))
    .sort((a, b) => b.atraso - a.atraso || b.valorBruto - a.valorBruto);
}

function finProximosDias(dias = 15) {
  const hoje = finHojeRef();
  const limite = new Date(hoje.getTime());
  limite.setDate(limite.getDate() + dias);
  return (Array.isArray(FINANCEIRO_LANCAMENTOS) ? FINANCEIRO_LANCAMENTOS : [])
    .map(item => finNormalizarLancamentoManual(item))
    .filter(item => item && item.status === 'previsto' && item.dataRef >= new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()) && item.dataRef <= limite && finMatchCamposItem(item))
    .sort((a, b) => a.dataRef - b.dataRef || b.valorBruto - a.valorBruto);
}

function finVxKpis(atual, anterior, anteriorRef, conciliacao) {
  const meses = finMeses();
  const recebido = atual.entradas.totalRealizado;
  const pago = atual.saidas.totalRealizado;
  const resultado = recebido - pago;
  const resultadoAnterior = anterior.entradas.totalRealizado - anterior.saidas.totalRealizado;
  const vencidos = finVencidosAteHoje();
  const vencidasSaida = vencidos.filter(item => item.natureza === 'saida');
  const atrasadasEntrada = vencidos.filter(item => item.natureza !== 'saida');
  const totalVencido = vencidasSaida.reduce((s, item) => s + item.valorBruto, 0);
  let saldoValor = '—';
  let saldoRodape = `<button type="button" class="fx-chip amb fx-chip-btn" onclick="finAbrirModalSaldoBancario('anterior')">${finIcone('alerta')}${zUiText('Informe um saldo do banco para começar')}</button>`;
  if (conciliacao && conciliacao.saldoSistema != null) {
    saldoValor = finFmtMoeda(conciliacao.saldoSistema);
    if (conciliacao.saldoBancarioAtualizado && conciliacao.conciliado) {
      saldoRodape = `<span class="fx-chip grn">${finIcone('check')}${zUiText('Conferido com o banco hoje')}</span>`;
    } else if (conciliacao.saldoBancarioAtualizado) {
      saldoRodape = `<span class="fx-chip red">${finIcone('alerta')}${zUiText(`Diferença de ${finFmtMoeda(Math.abs(conciliacao.diferenca || 0))} com o banco`)}</span>`;
    } else {
      const base = conciliacao.saldoBase;
      saldoRodape = `<button type="button" class="fx-chip amb fx-chip-btn" onclick="finSetAba('conciliacao')">${finIcone('alerta')}${zUiText(`Conferido com o banco em ${base ? finFmtDataCurta(base.dataReferencia) : '—'}`)}</button>`;
    }
  }
  return `
    <div class="fx-kpis">
      <div class="fx-kpi acc"><div class="l">${zUiText('Saldo em conta (sistema)')}</div><div class="v gold">${saldoValor}</div><div class="f">${saldoRodape}</div></div>
      <div class="fx-kpi"><div class="l">${zUiText('Recebido no mês')}</div><div class="v grn">${finFmtMoeda(recebido)}</div><div class="f">${zUiText(`${atual.entradas.realizadas.length} ${atual.entradas.realizadas.length === 1 ? 'recebimento' : 'recebimentos'} · ${finFmtMoeda(atual.entradas.totalPrevisto)} a receber`)}</div></div>
      <div class="fx-kpi"><div class="l">${zUiText('Pago no mês')}</div><div class="v">${finFmtMoeda(pago)}</div><div class="f">${zUiText(`${atual.saidas.realizadas.length} ${atual.saidas.realizadas.length === 1 ? 'pagamento' : 'pagamentos'}`)} &middot; <span class="${atual.saidas.totalPrevisto ? 'red' : ''}">${zUiText(`${finFmtMoeda(atual.saidas.totalPrevisto)} a pagar`)}</span></div></div>
      <div class="fx-kpi"><div class="l">${zUiText('Resultado do mês')}</div><div class="v ${resultado >= 0 ? 'grn' : 'red'}">${finFmtAssinadoMoeda(resultado)}</div><div class="f">${zUiText(meses[anteriorRef.mes])}:&nbsp;<span class="${resultadoAnterior >= 0 ? 'grn' : 'red'}">${finFmtAssinadoMoeda(resultadoAnterior)}</span></div></div>
      <div class="fx-kpi ${vencidasSaida.length ? 'warn' : ''}"><div class="l">${zUiText('Contas vencidas')}</div><div class="v ${vencidasSaida.length ? 'red' : ''}">${finFmtMoeda(totalVencido)}</div><div class="f">${zUiText(vencidasSaida.length
        ? `${vencidasSaida.length} ${vencidasSaida.length === 1 ? 'conta' : 'contas'} · ${finNomeItem(vencidasSaida[0])}${atrasadasEntrada.length ? ` · ${atrasadasEntrada.length} a receber atrasada(s)` : ''}`
        : (atrasadasEntrada.length ? `Nenhuma conta vencida · ${atrasadasEntrada.length} a receber atrasada(s)` : 'Nenhuma conta vencida'))}</div></div>
    </div>`;
}

function finSaldoInicioMes(mes, ano) {
  const inicio = new Date(ano, mes, 1, 12);
  const vespera = new Date(ano, mes, 0, 12);
  const base = finSaldoBancarioAnterior(inicio) || finSaldoBancarioAte(new Date(ano, mes + 1, 0, 12));
  if (!base) return null;
  const dataBase = finDataIsoParaDate(base.dataReferencia);
  if (dataBase.getTime() <= vespera.getTime()) return finValorSeguro(base.saldo) + finFluxoRealizadoEntre(dataBase, vespera);
  return finValorSeguro(base.saldo) - finFluxoRealizadoEntre(vespera, dataBase);
}

function finVxFluxo(atual, mes, ano) {
  const diasNoMes = new Date(ano, mes + 1, 0).getDate();
  const semanas = [];
  for (let ini = 1; ini <= diasNoMes; ini += 7) {
    const fim = Math.min(ini + 6, diasNoMes);
    semanas.push({ ini, fim, ent: 0, sai: 0, entPrev: 0, saiPrev: 0 });
  }
  const semanaDe = dia => semanas[Math.min(semanas.length - 1, Math.floor((dia - 1) / 7))];
  atual.todos.forEach(item => {
    const s = semanaDe(item.dia);
    const realizado = item.status === 'realizado';
    if (item.natureza === 'saida') { if (realizado) s.sai += item.valorBruto; else s.saiPrev += item.valorBruto; }
    else if (realizado) s.ent += item.valorBruto; else s.entPrev += item.valorBruto;
  });
  const saldoInicio = finSaldoInicioMes(mes, ano);
  const temSaldo = saldoInicio != null;
  let acumulado = temSaldo ? saldoInicio : 0;
  const hoje = finHojeRef();
  const pontos = [{ x: 0, v: acumulado, prev: false }];
  semanas.forEach((s, idx) => {
    acumulado += s.ent - s.sai + s.entPrev - s.saiPrev;
    const fimSemana = new Date(ano, mes, s.fim, 12);
    pontos.push({ x: idx + 1, v: acumulado, prev: fimSemana.getTime() > hoje.getTime() });
  });
  const W = 640, H = 210, L = 48, R = 10, T = 18, B = 34;
  const maxBar = Math.max(1, ...semanas.map(s => Math.max(s.ent + s.entPrev, s.sai + s.saiPrev)));
  const valores = pontos.map(p => p.v);
  const maxV = Math.max(maxBar, ...valores, 0);
  const minV = Math.min(0, ...valores);
  const escala = v => T + (H - T - B) * (1 - (v - minV) / ((maxV - minV) || 1));
  const larguraSemana = (W - L - R) / semanas.length;
  const linhasGrade = [0, 0.25, 0.5, 0.75, 1].map(f => minV + (maxV - minV) * f);
  let svg = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${finEscapeAttr(zUiText('Fluxo de caixa por semana'))}">`;
  linhasGrade.forEach(v => {
    const y = escala(v);
    svg += `<line x1="${L}" y1="${y}" x2="${W - R}" y2="${y}" class="fx-grade"/><text x="${L - 6}" y="${y + 3}" class="fx-eixo" text-anchor="end">${finFmtValorCurto(v)}</text>`;
  });
  const y0 = escala(0);
  const barra = (x, w, base, alt, classe) => alt > 0 ? `<rect x="${x}" y="${escala(base + alt)}" width="${w}" height="${Math.max(1, escala(base) - escala(base + alt))}" rx="3" class="${classe}"/>` : '';
  semanas.forEach((s, idx) => {
    const cx = L + larguraSemana * idx + larguraSemana / 2;
    const bw = Math.min(24, larguraSemana / 3.2);
    svg += barra(cx - bw - 2, bw, 0, s.ent, 'fx-b-in');
    svg += barra(cx - bw - 2, bw, s.ent, s.entPrev, 'fx-b-in-prev');
    svg += barra(cx + 2, bw, 0, s.sai, 'fx-b-out');
    svg += barra(cx + 2, bw, s.sai, s.saiPrev, 'fx-b-out-prev');
    svg += `<text x="${cx}" y="${H - 12}" class="fx-eixo" text-anchor="middle">${s.ini}–${s.fim}</text>`;
  });
  svg += `<line x1="${L}" y1="${y0}" x2="${W - R}" y2="${y0}" class="fx-zero"/>`;
  const px = p => L + larguraSemana * p.x;
  const real = pontos.filter(p => !p.prev);
  const prev = pontos.slice(Math.max(0, real.length - 1));
  if (real.length > 1) svg += `<polyline points="${real.map(p => `${px(p)},${escala(p.v)}`).join(' ')}" class="fx-linha"/>`;
  if (prev.length > 1) svg += `<polyline points="${prev.map(p => `${px(p)},${escala(p.v)}`).join(' ')}" class="fx-linha prev"/>`;
  const ultimoReal = real[real.length - 1];
  if (ultimoReal) svg += `<circle cx="${px(ultimoReal)}" cy="${escala(ultimoReal.v)}" r="4" class="fx-ponto"/>`;
  svg += '</svg>';
  const fimMes = pontos[pontos.length - 1].v;
  return `
    <div class="fx-card">
      <div class="fx-hd"><div><div class="t">${zUiText('Fluxo de caixa')}</div><div class="s">${zUiText(temSaldo ? `Entradas e saídas por semana e saldo acumulado · previsão de fim de mês: ${finFmtMoeda(fimMes)}` : 'Entradas e saídas por semana e movimento acumulado (informe um saldo do banco para ver o saldo)')}</div></div>
        <div class="fx-legenda"><span><i class="in"></i>${zUiText('Entradas')}</span><span><i class="out"></i>${zUiText('Saídas')}</span><span><i class="ln"></i>${zUiText(temSaldo ? 'Saldo' : 'Acumulado')}</span><span><i class="prev"></i>${zUiText('Previsto')}</span></div></div>
      <div class="fx-chart">${svg}</div>
    </div>`;
}

function finVxGrupos(atual) {
  const mapa = new Map();
  atual.saidas.realizadas.forEach(item => {
    const nome = typeof finCatGrupoNome === 'function' ? finCatGrupoNome('saida', item.categoria) : 'Saídas';
    mapa.set(nome, (mapa.get(nome) || 0) + item.valorBruto);
  });
  const grupos = Array.from(mapa.entries()).sort((a, b) => b[1] - a[1]);
  const max = grupos.length ? grupos[0][1] : 1;
  const corpo = grupos.length
    ? grupos.slice(0, 7).map(([nome, valor]) => `<div class="fx-hb"><div class="ln"><span>${zEscapeHtmlSafe(nome)}</span><b>${finFmtMoeda(valor)}</b></div><div class="tr"><i style="width:${Math.max(2, Math.round(valor / max * 100))}%"></i></div></div>`).join('')
    : `<div class="fx-vazio">${zUiText('Nenhuma saída paga neste mês.')}</div>`;
  return `
    <div class="fx-card">
      <div class="fx-hd"><div><div class="t">${zUiText('Para onde foi o dinheiro')}</div><div class="s">${zUiText('Saídas pagas no mês por grupo do plano de contas')}</div></div></div>
      <div class="fx-hbs">${corpo}</div>
    </div>`;
}

function finVxLinhaTabela(item, comBaixa = true) {
  const comprovante = item.raw && finTemComprovante(item)
    ? `<button type="button" class="fx-ibtn" title="${finEscapeAttr(zUiText('Ver comprovante'))}" onclick="event.stopPropagation();finVerComprovanteLancamento('${finEscapeAttr(finChaveItem(item))}')">${finIcone('clipe')}</button>` : '';
  const baixa = comBaixa && finPodeBaixaRapida(item)
    ? `<button type="button" class="fx-btn xs" onclick="event.stopPropagation();finAbrirBaixaLancamento('${finEscapeAttr(finChaveItem(item))}')">${zUiText('Dar baixa')}</button>` : '';
  return `<tr class="fx-click" ${finAcaoItem(item)}>
    <td>${finDataCurtaItem(item.dataRef)}</td>
    <td class="fx-desc"><b>${zEscapeHtmlSafe(finNomeItem(item))}</b></td>
    <td>${finCategoriaItemHtml(item)}</td>
    <td>${zEscapeHtmlSafe(item.unidade || 'Geral')}</td>
    <td>${finSituacaoChip(item)}</td>
    <td class="r">${finValorItemHtml(item)}</td>
    <td class="fx-acts-cel">${baixa}${comprovante}</td>
  </tr>`;
}

function finVxUltimos(atual) {
  const hoje = finHojeRef();
  const ordenados = atual.todos.slice().sort((a, b) => b.dataRef - a.dataRef || b.valorBruto - a.valorBruto);
  const ateHoje = ordenados.filter(item => item.dataRef.getTime() <= hoje.getTime());
  const itens = (ateHoje.length ? ateHoje : ordenados).slice(0, 7);
  return `
    <div class="fx-card">
      <div class="fx-hd"><div><div class="t">${zUiText('Últimos lançamentos')}</div><div class="s">${zUiText('Tudo que entrou e saiu no mês, com categoria e comprovante')}</div></div>
        <button type="button" class="fx-btn sm" onclick="finSetAba('lancamentos')">${zUiText('Ver todos')}${finIcone('chevd')}</button></div>
      ${itens.length ? `<div class="fx-tabela-scroll"><table class="fx-table">
        <thead><tr><th>${zUiText('Data')}</th><th>${zUiText('Descrição')}</th><th>${zUiText('Categoria')}</th><th>${zUiText('Unidade')}</th><th>${zUiText('Situação')}</th><th class="r">${zUiText('Valor')}</th><th></th></tr></thead>
        <tbody>${itens.map(item => finVxLinhaTabela(item, false)).join('')}</tbody></table></div>` : `<div class="fx-vazio">${zUiText('Nenhum lançamento neste mês.')}</div>`}
    </div>`;
}

function finVxAgenda() {
  const vencidos = finVencidosAteHoje().slice(0, 4);
  const proximos = finProximosDias(15).slice(0, Math.max(3, 7 - vencidos.length));
  const itens = [...vencidos, ...proximos];
  const meses = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const linha = item => {
    const atrasado = item.status === 'atrasado';
    const grupo = typeof finCatGrupoNome === 'function' ? finCatGrupoNome(item.natureza, item.categoria) : '';
    const sub = atrasado
      ? (item.natureza === 'saida' ? `vencida há ${item.atraso} ${item.atraso === 1 ? 'dia' : 'dias'}` : `atrasada há ${item.atraso} ${item.atraso === 1 ? 'dia' : 'dias'}`)
      : (item.natureza === 'saida' ? 'a pagar' : 'a receber');
    return `<div class="fx-ag-it fx-click" ${finAcaoItem(item)}>
      <div class="fx-ag-dt${atrasado ? ' late' : ''}"><b>${finPad2(item.dataRef.getDate())}</b><small>${meses[item.dataRef.getMonth()]}</small></div>
      <div class="fx-ag-tx"><div class="nm">${zEscapeHtmlSafe(finNomeItem(item))}</div><div class="sb">${zEscapeHtmlSafe(`${grupo} · ${sub}`)}</div></div>
      <div class="fx-ag-vl">${finValorItemHtml(item)}${finPodeBaixaRapida(item) ? `<button type="button" class="fx-btn xs" onclick="event.stopPropagation();finAbrirBaixaLancamento('${finEscapeAttr(finChaveItem(item))}')">${zUiText(item.natureza === 'saida' ? 'Dar baixa' : 'Recebido')}</button>` : ''}</div>
    </div>`;
  };
  return `
    <div class="fx-card">
      <div class="fx-hd"><div><div class="t">${zUiText('Contas a pagar e receber')}</div><div class="s">${zUiText('Vencidas e próximos 15 dias')}</div></div></div>
      <div class="fx-agenda">${itens.length ? itens.map(linha).join('') : `<div class="fx-vazio">${zUiText('Nada vencido e nada previsto para os próximos 15 dias.')}</div>`}</div>
    </div>`;
}

function finVxResumo(atual, anterior, anteriorRef, conciliacao, mes, ano) {
  return `
    ${finVxKpis(atual, anterior, anteriorRef, conciliacao)}
    <div class="fx-grid2">${finVxFluxo(atual, mes, ano)}${finVxGrupos(atual)}</div>
    <div class="fx-grid2">${finVxUltimos(atual)}${finVxAgenda()}</div>`;
}

// ---------- lancamentos ----------

function finVxSegmentoTipo() {
  const op = (id, nome) => `<button type="button" class="${finVisao === id ? 'on' : ''}" onclick="finSetTipoLista('${id}')">${zUiText(nome)}</button>`;
  return `<div class="fx-seg">${op('geral', 'Todos')}${op('entradas', 'Entradas')}${op('saidas', 'Saídas')}</div>`;
}

function finVxOpcoesCategoriaFiltro() {
  const tipos = finVisao === 'entradas' ? ['entrada'] : finVisao === 'saidas' ? ['saida'] : ['entrada', 'saida'];
  const plano = typeof finPlanoLista === 'function' ? finPlanoLista().filter(c => tipos.includes(c.tipo) && c.ativo).sort(finPlanoOrdenar) : [];
  const grupos = [];
  plano.forEach(cat => {
    let g = grupos.find(x => x.id === cat.grupo);
    if (!g) { g = { id: cat.grupo, itens: [] }; grupos.push(g); }
    if (!g.itens.some(c => c.chave === cat.chave)) g.itens.push(cat);
  });
  const foraDoPlano = typeof finPlanoPendencias === 'function'
    ? finListaUnica(finPlanoPendencias().filter(p => !p.destino && tipos.includes(p.tipo)).map(p => p.nome)) : [];
  return grupos.map(g => `<optgroup label="${finEscapeAttr(finPlanoGrupo(g.id).nome)}">${g.itens.map(cat => `<option value="${finEscapeAttr(cat.chave)}" ${finFiltroCategoria === cat.chave ? 'selected' : ''}>${zEscapeHtmlSafe(cat.nome)}</option>`).join('')}</optgroup>`).join('')
    + (foraDoPlano.length ? `<optgroup label="${finEscapeAttr(zUiText('Fora do plano'))}">${foraDoPlano.map(nome => `<option value="${finEscapeAttr(nome)}" ${finFiltroCategoria === nome ? 'selected' : ''}>${zEscapeHtmlSafe(nome)}</option>`).join('')}</optgroup>` : '');
}

function finVxFiltros(unidades, comBusca) {
  return `
    <div class="fx-filtros">
      ${finVxSegmentoTipo()}
      ${comBusca ? `<div class="fx-input"><svg class="fx-i" viewBox="0 0 24 24">${FIN_ICONES.busca}</svg><input id="fx-busca-lanc" type="text" value="${finEscapeAttr(finBuscaLancamentos)}" placeholder="${finEscapeAttr(zUiText('Buscar descrição ou categoria'))}" oninput="finSetBuscaLancamentos(this.value)"></div>` : ''}
      <select class="fx-select sm" onchange="finSetFiltro('categoria', this.value)"><option value="">${zUiText('Todas as categorias')}</option>${finVxOpcoesCategoriaFiltro()}</select>
      <select class="fx-select sm" onchange="finSetFiltro('unidade', this.value)"><option value="">${zUiText('Todas as unidades')}</option>${unidades.map(item => `<option value="${finEscapeAttr(item)}" ${finFiltroUnidade === item ? 'selected' : ''}>${zEscapeHtmlSafe(item)}</option>`).join('')}</select>
      <select class="fx-select sm" onchange="finSetFiltro('situacao', this.value)">
        <option value="">${zUiText('Todas as situações')}</option>
        <option value="realizado" ${finFiltroSituacao === 'realizado' ? 'selected' : ''}>${zUiText(finRotuloFiltroSituacao('realizado'))}</option>
        <option value="previsto" ${finFiltroSituacao === 'previsto' ? 'selected' : ''}>${zUiText(finRotuloFiltroSituacao('previsto'))}</option>
        <option value="atrasado" ${finFiltroSituacao === 'atrasado' ? 'selected' : ''}>${zUiText(finRotuloFiltroSituacao('atrasado'))}</option>
      </select>
      <select class="fx-select sm" onchange="finSetFiltro('faixa', this.value)">
        <option value="">${zUiText('Todos os valores')}</option>
        <option value="ate5" ${finFiltroFaixa === 'ate5' ? 'selected' : ''}>${zUiText('Até R$ 5 mil')}</option>
        <option value="5a10" ${finFiltroFaixa === '5a10' ? 'selected' : ''}>${zUiText('R$ 5 mil a 10 mil')}</option>
        <option value="10a20" ${finFiltroFaixa === '10a20' ? 'selected' : ''}>${zUiText('R$ 10 mil a 20 mil')}</option>
        <option value="20mais" ${finFiltroFaixa === '20mais' ? 'selected' : ''}>${zUiText('Acima de R$ 20 mil')}</option>
      </select>
    </div>`;
}

function finVxLancamentos(movimentacoes) {
  const termo = typeof finPlanoNorm === 'function' ? finPlanoNorm(finBuscaLancamentos) : String(finBuscaLancamentos || '').toUpperCase();
  const itens = movimentacoes
    .filter(item => !termo || [finNomeItem(item), item.categoria, finCatRotulo(item.natureza, item.categoria), item.unidade, item.observacao]
      .some(t => finPlanoNorm(t).includes(termo)))
    .slice().sort((a, b) => a.dataRef - b.dataRef || b.valorBruto - a.valorBruto);
  const entradas = itens.filter(i => i.natureza !== 'saida').reduce((s, i) => s + i.valorBruto, 0);
  const saidas = itens.filter(i => i.natureza === 'saida').reduce((s, i) => s + i.valorBruto, 0);
  return `
    <div class="fx-card">
      ${itens.length ? `<div class="fx-tabela-scroll"><table class="fx-table">
        <thead><tr><th>${zUiText('Data')}</th><th>${zUiText('Descrição')}</th><th>${zUiText('Categoria')}</th><th>${zUiText('Unidade')}</th><th>${zUiText('Situação')}</th><th class="r">${zUiText('Valor')}</th><th></th></tr></thead>
        <tbody>${itens.map(item => finVxLinhaTabela(item)).join('')}</tbody>
        </table></div>` : `<div class="fx-vazio">${zUiText('Nenhum lançamento encontrado com esses filtros.')}</div>`}
      <div class="fx-totais"><span>${zUiText(`${itens.length} ${itens.length === 1 ? 'lançamento' : 'lançamentos'}`)}</span>
        <span>${zUiText('Entradas')} <b class="grn">${finFmtMoeda(entradas)}</b></span>
        <span>${zUiText('Saídas')} <b class="red">${finFmtMoeda(saidas)}</b></span>
        <span>${zUiText('Saldo')} <b class="${entradas - saidas >= 0 ? 'grn' : 'red'}">${finFmtAssinadoMoeda(entradas - saidas)}</b></span></div>
    </div>`;
}

// ---------- calendario ----------

let finCalDiaSelecionado = 0;

function finCalSelecionarDia(dia) {
  finCalDiaSelecionado = parseInt(dia, 10) || 0;
  renderFinanceiro();
}

function finCalDiaPadrao(atual, ano, mes) {
  const hoje = finHojeRef();
  const diasNoMes = new Date(ano, mes + 1, 0).getDate();
  if (finCalDiaSelecionado >= 1 && finCalDiaSelecionado <= diasNoMes) return finCalDiaSelecionado;
  if (hoje.getFullYear() === ano && hoje.getMonth() === mes) return hoje.getDate();
  for (let d = 1; d <= diasNoMes; d++) if (finItensDoDia(atual, d).length) return d;
  return 1;
}

function finCalClasseEvento(item) {
  const lado = item.natureza === 'saida' ? 'out' : 'in';
  const estado = item.status === 'realizado' ? 'ok' : item.status === 'atrasado' ? 'late' : 'prev';
  return `fx-ev ${lado} ${estado}`;
}

function finCalValorCurto(item) {
  const v = finFmtValorCurto(item.valorBruto);
  return item.natureza === 'saida' ? `− ${v}` : `+ ${v}`;
}

function finVxCalendarioResumo(atual) {
  const e = atual.entradas;
  const s = atual.saidas;
  const saldo = e.totalRealizado - s.totalRealizado;
  const previsto = (e.totalRealizado + e.totalPrevisto) - (s.totalRealizado + s.totalPrevisto);
  const bloco = (rot, valor, sub, cls = '') => `<div class="fx-cal-res"><span>${zUiText(rot)}</span><b class="${cls}">${valor}</b><small>${zUiText(sub)}</small></div>`;
  return `<div class="fx-cal-resumo">
    ${bloco('Entradas recebidas', finFmtMoeda(e.totalRealizado), `+ ${finFmtMoeda(e.totalPrevisto)} previstas`, 'grn')}
    ${bloco('Saídas pagas', finFmtMoeda(s.totalRealizado), `+ ${finFmtMoeda(s.totalPrevisto)} a pagar`)}
    ${bloco('Resultado até agora', finFmtAssinadoMoeda(saldo), 'recebido menos pago', saldo >= 0 ? 'grn' : 'red')}
    ${bloco('Previsão do mês', finFmtAssinadoMoeda(previsto), 'se tudo previsto acontecer', previsto >= 0 ? 'grn' : 'red')}
  </div>`;
}

function finVxCalendario(atual, ano, mes) {
  const hoje = finHojeRef();
  const primeiroDia = new Date(ano, mes, 1).getDay();
  const diasNoMes = new Date(ano, mes + 1, 0).getDate();
  const selecionado = finCalDiaPadrao(atual, ano, mes);
  const semana = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  let cells = '';
  for (let i = 0; i < primeiroDia; i++) cells += '<div class="fx-cal-cel vazio"></div>';
  for (let d = 1; d <= diasNoMes; d++) {
    const data = new Date(ano, mes, d, 12);
    const itens = finItensDoDia(atual, d);
    const ehHoje = d === hoje.getDate() && mes === hoje.getMonth() && ano === hoje.getFullYear();
    const fds = data.getDay() === 0 || data.getDay() === 6;
    const liquido = itens.reduce((s, i) => s + (i.natureza === 'saida' ? -i.valorBruto : i.valorBruto), 0);
    const temVencido = itens.some(i => i.status === 'atrasado');
    const visiveis = itens.slice(0, 3);
    const extra = itens.length - visiveis.length;
    cells += `<div class="fx-cal-cel${ehHoje ? ' hoje' : ''}${fds ? ' fds' : ''}${d === selecionado ? ' sel' : ''}${temVencido ? ' venc' : ''}" onclick="finCalSelecionarDia(${d})">
      <div class="fx-cal-top"><span class="fx-cal-num">${d}</span>${itens.length ? `<span class="fx-cal-liq ${liquido >= 0 ? 'grn' : 'red'}">${liquido >= 0 ? '+' : '−'} ${finFmtValorCurto(liquido)}</span>` : ''}</div>
      <div class="fx-cal-evs">${visiveis.map(item => `<div class="${finCalClasseEvento(item)}" title="${finEscapeAttr(`${finNomeItem(item)} · ${finFmtMoeda(item.valorBruto)}`)}"><i></i><span>${zEscapeHtmlSafe(finNomeItem(item))}</span><b>${finCalValorCurto(item)}</b></div>`).join('')}
      ${extra > 0 ? `<div class="fx-ev-mais">+ ${extra} ${extra === 1 ? 'lançamento' : 'lançamentos'}</div>` : ''}</div>
      ${itens.length ? `<div class="fx-cal-pontos">${itens.slice(0, 5).map(item => `<i class="${finCalClasseEvento(item)}"></i>`).join('')}</div>` : ''}
    </div>`;
  }
  const resto = (7 - ((primeiroDia + diasNoMes) % 7)) % 7;
  for (let i = 0; i < resto; i++) cells += '<div class="fx-cal-cel vazio"></div>';

  const itensDia = finItensDoDia(atual, selecionado);
  const meses = finMeses();
  const diaSemana = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'][new Date(ano, mes, selecionado).getDay()];
  const totalEnt = itensDia.filter(i => i.natureza !== 'saida').reduce((s, i) => s + i.valorBruto, 0);
  const totalSai = itensDia.filter(i => i.natureza === 'saida').reduce((s, i) => s + i.valorBruto, 0);
  const linhaDia = item => `<div class="fx-dia-it fx-click" ${finAcaoItem(item)}>
      <i class="${finCalClasseEvento(item)}"></i>
      <div class="fx-dia-tx"><div class="nm">${zEscapeHtmlSafe(finNomeItem(item))}</div><div class="sb">${zEscapeHtmlSafe(finCatRotulo(item.natureza, item.categoria))}${item.unidade ? ` · ${zEscapeHtmlSafe(item.unidade)}` : ''}</div>
        <div class="fx-dia-acoes">${finSituacaoChip(item)}${finPodeBaixaRapida(item) ? `<button type="button" class="fx-btn xs" onclick="event.stopPropagation();finAbrirBaixaLancamento('${finEscapeAttr(finChaveItem(item))}')">${zUiText(item.natureza === 'saida' ? 'Dar baixa' : 'Recebido')}</button>` : ''}${item.raw && finTemComprovante(item) ? `<button type="button" class="fx-ibtn" title="${finEscapeAttr(zUiText('Ver comprovante'))}" onclick="event.stopPropagation();finVerComprovanteLancamento('${finEscapeAttr(finChaveItem(item))}')">${finIcone('clipe')}</button>` : ''}</div></div>
      <div class="fx-dia-vl">${finValorItemHtml(item)}</div>
    </div>`;
  const painelDia = `
    <div class="fx-card fx-dia">
      <div class="fx-hd"><div><div class="fx-kick">${zUiText(diaSemana)}</div><div class="t fx-dia-tit">${selecionado} de ${zUiText(meses[mes]).toLowerCase()}</div></div>
        <button type="button" class="fx-btn sm" onclick="finAbrirModalLancamento('${finEscapeAttr(finTipoPadraoNovaAcao() || '')}')">${finIcone('mais')}${zUiText('Lançar')}</button></div>
      ${itensDia.length ? `<div class="fx-dia-tot"><span>${zUiText('Entradas')} <b class="grn">${finFmtMoeda(totalEnt)}</b></span><span>${zUiText('Saídas')} <b>${finFmtMoeda(totalSai)}</b></span></div>
        <div class="fx-dia-lista">${itensDia.map(linhaDia).join('')}</div>` : `<div class="fx-vazio">${zUiText('Nenhum lançamento neste dia.')}</div>`}
    </div>`;
  const vencidas = finVencidosAteHoje().slice(0, 5);
  const painelVencidas = vencidas.length ? `
    <div class="fx-card">
      <div class="fx-hd"><div><div class="t">${zUiText('Vencidas')}</div><div class="s">${zUiText('Contas que já passaram do vencimento')}</div></div></div>
      <div class="fx-dia-lista">${vencidas.map(linhaDia).join('')}</div>
    </div>` : '';
  return `
    ${finVxCalendarioResumo(atual)}
    <div class="fx-cal-layout">
      <div class="fx-card fx-cal">
        <div class="fx-cal-sem">${semana.map(s => `<div>${zUiText(s)}</div>`).join('')}</div>
        <div class="fx-cal-grade">${cells}</div>
        <div class="fx-cal-leg"><span><i class="fx-ev in ok"></i>${zUiText('Entrada recebida')}</span><span><i class="fx-ev in prev"></i>${zUiText('Entrada prevista')}</span><span><i class="fx-ev out ok"></i>${zUiText('Saída paga')}</span><span><i class="fx-ev out prev"></i>${zUiText('Saída a pagar')}</span><span><i class="fx-ev out late"></i>${zUiText('Vencida')}</span></div>
      </div>
      <div class="fx-cal-lado">${painelDia}${painelVencidas}</div>
    </div>`;
}
