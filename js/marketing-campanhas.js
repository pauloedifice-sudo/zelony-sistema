// Marketing > Campanhas e Contas de anúncio: números da Meta, só leitura.
// A chave da Meta fica no servidor (usuario-self-service). Mesma trava do
// módulo (mktPodeAcessar); usa as classes crm-* e os ajudantes de js/crm.js.

const MKC_PERIODOS = [['hoje', 'Hoje'], ['ontem', 'Ontem'], ['7', 'Últimos 7 dias'], ['30', 'Últimos 30 dias'], ['mes', 'Este mês'], ['passado', 'Mês passado'], ['datas', 'Escolher datas']];
const MKC_COR = { ouro: '#B98A25', azul: '#5B8DEF', cinza: '#8A8578' };
const MKC_STATUS = { ACTIVE: 'Ativa', PAUSED: 'Pausada', IN_PROCESS: 'Em análise', WITH_ISSUES: 'Com problema', ARCHIVED: 'Arquivada', DELETED: 'Excluída' };
const MKC_CONTA = { 1: 'Ativa', 2: 'Desativada', 3: 'Pagamento pendente', 7: 'Em análise', 8: 'Pagamento pendente', 9: 'Em carência', 100: 'Encerramento pendente', 101: 'Encerrada' };

let mkc = mkcVazio();
let mkcPedido = 0;

function mkcVazio() {
  return { aba: 'campanhas', periodo: '30', de: '', ate: '', conta: '', campanha: '', comparar: false, dados: null, carregando: false, erro: '', aberta: '', anuncios: {} };
}
function mkcLimpar() { mkcPedido++; mkc = mkcVazio(); }

// ---------- período ----------
function mkcHoje(agora = Date.now()) { return new Date(agora - 3 * 3600000).toISOString().slice(0, 10); }
function mkcMais(dia, n) { return new Date(Date.parse(dia + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10); }
function mkcDatas(periodo, hoje, de, ate) {
  if (periodo === 'datas') return { de, ate };
  if (periodo === 'hoje') return { de: hoje, ate: hoje };
  if (periodo === 'ontem') return { de: mkcMais(hoje, -1), ate: mkcMais(hoje, -1) };
  if (periodo === 'mes') return { de: hoje.slice(0, 8) + '01', ate: hoje };
  if (periodo === 'passado') { const fim = mkcMais(hoje.slice(0, 8) + '01', -1); return { de: fim.slice(0, 8) + '01', ate: fim }; }
  return { de: mkcMais(hoje, 1 - Number(periodo)), ate: hoje };
}
function mkcFaixa() { return mkcDatas(mkc.periodo, mkcHoje(), mkc.de, mkc.ate); }
function mkcDia(d) { return d.slice(8) + '/' + d.slice(5, 7); }

// ---------- contas ----------
function mkcSoma(linhas) {
  const t = { g: 0, i: 0, k: 0, f: 0, w: 0 };
  for (const l of linhas) for (const c in t) t[c] += Number(l[c]) || 0;
  return t;
}
function mkcDiv(a, b) { return b > 0 ? a / b : null; }

// Campanha do lead no CRM: pelo código da Meta ou, sem ele, pelo nome igual.
function mkcResumo(d, f) {
  const nomes = {};
  for (const [id, c] of Object.entries(d.campanhas)) nomes[c.nome.trim().toLowerCase()] = id;
  const cabe = id => !!d.campanhas[id] && (!f.conta || d.campanhas[id].conta === f.conta) && (!f.campanha || f.campanha === id);
  const dias = d.dias.filter(l => cabe(l.c)), publico = d.publico.filter(l => cabe(l.c));
  const leads = d.leads.map(l => ({ ...l, id: d.campanhas[l.c] ? l.c : nomes[String(l.nome).trim().toLowerCase()] || '' })).filter(l => f.conta || f.campanha ? cabe(l.id) : true);
  const porDia = {}, porCamp = {};
  for (const l of dias) { (porDia[l.d] = porDia[l.d] || []).push(l); (porCamp[l.c] = porCamp[l.c] || []).push(l); }
  const crm = lista => ({ qualif: lista.filter(l => Number(l.nota) >= 1).length, vendas: lista.filter(l => l.venda).length, notas: [3, 2, 1].map(n => lista.filter(l => l.nota === n).length) });
  const ids = new Set([...Object.keys(porCamp), ...leads.map(l => l.id).filter(Boolean)]);
  return {
    total: { ...mkcSoma(dias), ...crm(leads) },
    antes: mkcSoma(d.antes.filter(l => cabe(l.c))),
    porDia: Object.fromEntries(Object.entries(porDia).map(([k, v]) => [k, mkcSoma(v)])),
    campanhas: [...ids].map(id => ({ id, ...d.campanhas[id], ...mkcSoma(porCamp[id] || []), ...crm(leads.filter(l => l.id === id)) })).sort((a, b) => b.g - a.g || (a.nome < b.nome ? -1 : 1)),
    publico
  };
}

// ---------- formatos ----------
function mkcNum(n) { return Math.round(n || 0).toLocaleString('pt-BR'); }
function mkcReal(n) { return n === null || n === undefined ? '—' : 'R$ ' + Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function mkcPct(n, casas = 1) { return n === null || n === undefined ? '—' : (n * 100).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }) + '%'; }
function mkcVar(novo, velho) {
  if (!mkc.comparar) return '';
  if (!(velho > 0)) return '<div class="mkc-var">Sem base de comparação</div>';
  const v = novo / velho - 1;
  return `<div class="mkc-var"><b>${v > 0 ? '+' : v < 0 ? '−' : ''}${mkcPct(Math.abs(v))}</b> sobre o período anterior</div>`;
}

// ---------- ações ----------
async function mkcCarregar(atualizar) {
  if (!mktPodeAcessar()) return;
  const { de, ate } = mkcFaixa();
  if (!de || !ate) return;
  const pedido = ++mkcPedido;
  mkc.carregando = true; mkc.erro = ''; mkc.aberta = ''; mkc.anuncios = {};
  renderMarketing();
  let dados = null, erro = '';
  try { dados = await crmInvocar('crm_meta_painel', { de, ate, atualizar: !!atualizar }); }
  catch (e) { erro = String(e && e.message || e || 'Tente de novo em instantes.'); }
  // Trocaram o período ou saíram enquanto a Meta respondia.
  if (pedido !== mkcPedido) return;
  mkc.carregando = false;
  mkc.erro = erro;
  mkc.dados = dados;
  if (dados && dados.conectado) {
    if (mkc.conta && !dados.contas.some(c => c.id === mkc.conta)) mkc.conta = '';
    if (mkc.campanha && !dados.campanhas[mkc.campanha]) mkc.campanha = '';
  }
  renderMarketing();
}
function mkcSetAba(aba) {
  mkc.aba = aba;
  renderMarketing();
  if (aba === 'leads') mktCarregar(true);
  else if (!mkc.dados && !mkc.carregando) mkcCarregar();
}
function mkcSetPeriodo(v) {
  if (v === 'datas') Object.assign(mkc, mkcFaixa());
  mkc.periodo = v;
  if (v === 'datas') renderMarketing(); else mkcCarregar();
}
function mkcSetDatas() {
  const de = crmEl('mkc-de').value, ate = crmEl('mkc-ate').value;
  if (!de || !ate || de > ate) { mktAviso('⚠', 'Confira as datas: o início precisa vir antes do fim.'); return; }
  if ((Date.parse(ate) - Date.parse(de)) / 86400000 > 92) { mktAviso('⚠', 'Escolha um período de até 93 dias.'); return; }
  Object.assign(mkc, { de, ate });
  mkcCarregar();
}
function mkcSetConta(v) { mkc.conta = v; mkc.campanha = ''; mkc.aberta = ''; renderMarketing(); }
function mkcSetCampanha(v) { mkc.campanha = v; mkc.aberta = ''; renderMarketing(); }
function mkcSetComparar(v) { mkc.comparar = !!v; renderMarketing(); }

async function mkcAbrir(id) {
  mkc.aberta = mkc.aberta === id ? '' : id;
  renderMarketing();
  if (!mkc.aberta || mkc.anuncios[id]) return;
  const pedido = mkcPedido;
  let r;
  try { r = { lista: (await crmInvocar('crm_meta_campanha', { id, ...mkcFaixa() })).anuncios || [] }; }
  catch (e) { r = { erro: String(e && e.message || e) }; }
  if (pedido !== mkcPedido) return;
  mkc.anuncios[id] = r;
  renderMarketing();
  // Erro não fica guardado: abrir de novo tenta outra vez.
  if (r.erro) delete mkc.anuncios[id];
}

function mkcExcel() {
  if (typeof XLSX === 'undefined') { mktAviso('⚠', 'Excel indisponível. Recarregue a página.'); return; }
  const r = mkcResumo(mkc.dados, mkc), { de, ate } = mkcFaixa(), wb = XLSX.utils.book_new();
  const conta = id => (mkc.dados.contas.find(c => c.id === id) || {}).nome || '';
  const seguro = v => /^[=+\-@]/.test(v) ? "'" + v : v;
  const folha = (nome, linhas) => { const ws = XLSX.utils.aoa_to_sheet(linhas); ws['!cols'] = linhas[0].map((c, i) => ({ wch: i ? 16 : 36 })); XLSX.utils.book_append_sheet(wb, ws, nome); };
  folha('Campanhas', [['Campanha', 'Conta', 'Situação', 'Investimento', 'Impressões', 'Cliques no link', 'Leads de formulário', 'Conversas no WhatsApp', 'Qualificados', 'Nota 3', 'Nota 2', 'Nota 1', 'Vendas'],
    ...r.campanhas.map(c => [seguro(c.nome), seguro(conta(c.conta)), MKC_STATUS[c.status] || '', c.g, c.i, c.k, c.f, c.w, c.qualif, ...c.notas, c.vendas])]);
  folha('Por dia', [['Dia', 'Investimento', 'Impressões', 'Cliques no link', 'Leads de formulário', 'Conversas no WhatsApp'], ...Object.keys(r.porDia).sort().map(d => { const x = r.porDia[d]; return [d.split('-').reverse().join('/'), x.g, x.i, x.k, x.f, x.w]; })]);
  XLSX.writeFile(wb, `campanhas-${de}-a-${ate}.xlsx`);
}

// ---------- gráficos ----------
function mkcTeto(max) {
  if (!(max > 0)) return 4;
  const base = 10 ** Math.floor(Math.log10(max));
  const passo = [0.25, 0.5, 1, 2, 2.5].map(m => m * base).find(p => p * 4 >= max && (max < 4 || Number.isInteger(p) || p > 20));
  return Math.max(4, (passo || base * 2.5) * 4);
}
// Barras empilhadas. itens = [{ rotulo, tip, partes: [{ v, cor }], topo }]
function mkcBarras(itens, { titulo, eixo, larga = 44 }) {
  const cel = typeof innerWidth !== 'undefined' && innerWidth < 760, L = cel ? 340 : 640, A = 210, x0 = 56, y0 = 180, alto = 158;
  const teto = mkcTeto(Math.max(0, ...itens.map(i => i.partes.reduce((s, p) => s + p.v, 0))));
  const vao = (L - x0) / Math.max(1, itens.length), w = Math.min(larga, Math.max(2, vao * 0.68)), y = v => v / teto * alto;
  const cada = Math.ceil(itens.length / (cel ? 6 : 10));
  const linhas = [0, 1, 2, 3, 4].map(n => `<line x1="${x0}" x2="${L}" y1="${y0 - n * alto / 4}" y2="${y0 - n * alto / 4}"/><text x="${x0 - 8}" y="${y0 - n * alto / 4 + 4}" text-anchor="end">${eixo(teto * n / 4)}</text>`).join('');
  const barras = itens.map((it, n) => {
    const x = x0 + vao * n + (vao - w) / 2;
    let base = y0;
    const partes = it.partes.filter(p => p.v > 0), blocos = partes.map((p, i) => {
      const fim = i === partes.length - 1, h = Math.max(1, y(p.v) - (i ? 2 : 0)), topo = base - h - (i ? 2 : 0), raio = fim ? Math.min(4, w / 2, h) : 0;
      base = topo;
      return `<path fill="${p.cor}" d="M${x} ${topo + h}V${topo + raio}q0 ${-raio} ${raio} ${-raio}h${w - 2 * raio}q${raio} 0 ${raio} ${raio}V${topo + h}z"/>`;
    }).join('');
    return `<g class="mkc-b">${blocos}${it.topo ? `<text class="tt" x="${x + w / 2}" y="${base - 6}" text-anchor="middle">${it.topo}</text>` : ''}${n % cada === 0 ? `<text x="${x + w / 2}" y="${y0 + 18}" text-anchor="middle">${crmEsc(it.rotulo)}</text>` : ''}<rect x="${x0 + vao * n}" y="8" width="${vao}" height="${y0 - 8}" fill="transparent" data-tip="${crmEsc(it.tip)}"/></g>`;
  }).join('');
  return `<svg class="mkc-svg" viewBox="0 0 ${L} ${A}" role="img" aria-label="${crmEsc(titulo)}">${linhas}${barras}</svg>`;
}
function mkcLegenda(itens) { return `<div class="mkc-lg">${itens.map(([cor, nome]) => `<span><i style="background:${cor}"></i>${nome}</span>`).join('')}</div>`; }

// Balão dos gráficos: um só, na página toda.
function mkcTip(ev) {
  const alvo = ev.target && ev.target.closest ? ev.target.closest('#marketing-content [data-tip]') : null;
  let el = crmEl('mkc-tip');
  if (!alvo) { if (el) el.style.display = 'none'; return; }
  if (!el) { el = document.createElement('div'); el.id = 'mkc-tip'; document.body.appendChild(el); }
  el.textContent = alvo.dataset.tip;
  el.style.display = 'block';
  const r = alvo.getBoundingClientRect(), b = el.getBoundingClientRect();
  el.style.left = Math.max(8, Math.min(innerWidth - b.width - 8, r.left + r.width / 2 - b.width / 2)) + 'px';
  el.style.top = Math.max(8, r.top - b.height + 24) + 'px';
}
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('pointerover', mkcTip);
  document.addEventListener('scroll', () => { const el = crmEl('mkc-tip'); if (el) el.style.display = 'none'; }, true);
}

// ---------- telas ----------
function mkcTopoHtml() {
  const [titulo, sub] = {
    campanhas: ['Campanhas', mkc.carregando ? 'Buscando os números na Meta…' : mkc.dados && mkc.dados.em ? 'Meta Ads · atualizado ' + crmEsc(crmQuando(mkc.dados.em, Date.now())) : 'Números das contas de anúncio da Meta.'],
    leads: ['Entrada de leads', 'Por onde o lead chega ao CRM. O mesmo telefone nunca vira dois leads.'],
    contas: ['Contas de anúncio', 'O Zelony só lê os dados. Ele não cria, edita nem pausa campanhas.']
  }[mkc.aba];
  const pronto = mkc.dados && mkc.dados.conectado && !mkc.carregando;
  const botoes = mkc.aba === 'leads' ? `<button class="crm-btn sm" onclick="mktCarregar(true)">${crmIcone('refresh')}Atualizar</button>`
    : `<button class="crm-btn sm" onclick="mkcCarregar(true)" ${mkc.carregando ? 'disabled' : ''}>${crmIcone('refresh')}Atualizar</button>${mkc.aba === 'campanhas' && pronto ? `<button class="crm-btn sm" onclick="mkcExcel()">${crmIcone('down')}Exportar Excel</button>` : ''}`;
  const n = mkc.dados && mkc.dados.contas ? mkc.dados.contas.length : 0;
  return `<div class="crm-top"><div><div class="crm-row"><span class="crm-kick">Marketing</span><span class="crm-priv">Privado · só você vê</span></div><div class="crm-h1">${titulo}</div><div class="muted sm">${sub}</div></div><div class="crm-row">${botoes}</div></div>
    <div class="crm-tabs">${[['campanhas', 'Campanhas'], ['leads', 'Entrada de leads'], ['contas', 'Contas de anúncio' + (n ? ` <b>${n}</b>` : '')]].map(([k, t]) => `<button class="${mkc.aba === k ? 'on' : ''}" onclick="mkcSetAba('${k}')">${t}</button>`).join('')}</div>`;
}

function mkcFiltrosHtml() {
  const op = (v, t, s) => `<option value="${crmEsc(v)}" ${v === s ? 'selected' : ''}>${crmEsc(t)}</option>`, d = mkc.dados;
  const sel = (rotulo, fn, valor, itens) => `<label class="zia-sel ${valor && fn !== 'mkcSetPeriodo' ? 'on' : ''}"><select aria-label="${rotulo}" onchange="${fn}(this.value)">${itens.map(([v, t]) => op(v, t, valor)).join('')}</select></label>`;
  const ok = d && d.conectado;
  return `<div class="crm-row mkc-f">${sel('Período', 'mkcSetPeriodo', mkc.periodo, MKC_PERIODOS)}
    ${mkc.periodo === 'datas' ? `<input type="date" id="mkc-de" class="crm-in" aria-label="De" value="${crmEsc(mkc.de)}" max="${mkcHoje()}"><span class="muted">a</span><input type="date" id="mkc-ate" class="crm-in" aria-label="Até" value="${crmEsc(mkc.ate)}" max="${mkcHoje()}"><button class="crm-btn sm gold" onclick="mkcSetDatas()">Ver</button>` : ''}
    ${ok ? sel('Conta', 'mkcSetConta', mkc.conta, [['', 'Todas as contas'], ...d.contas.map(c => [c.id, c.nome])]) + sel('Campanha', 'mkcSetCampanha', mkc.campanha, [['', 'Todas as campanhas'], ...Object.entries(d.campanhas).filter(([, c]) => !mkc.conta || c.conta === mkc.conta).map(([id, c]) => [id, c.nome]).sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'))]) : ''}
    ${ok ? `<label class="mkc-ck"><input type="checkbox" ${mkc.comparar ? 'checked' : ''} onchange="mkcSetComparar(this.checked)">Comparar com o período anterior</label>` : ''}</div>`;
}

function mkcPublicoHtml(publico) {
  const idades = [...new Set(publico.map(l => l.idade))].sort((a, b) => (a === 'Unknown') - (b === 'Unknown') || (a < b ? -1 : 1));
  const nome = i => /^\d/.test(i) ? i : 'Sem dado', total = mkcSoma(publico).i;
  const sexos = [['male', 'Homens', MKC_COR.azul], ['female', 'Mulheres', MKC_COR.ouro], ['unknown', 'Não informado', MKC_COR.cinza]];
  const de = (i, s) => mkcSoma(publico.filter(l => (!i || l.idade === i) && (!s || l.sexo === s)));
  if (!total) return '';
  const itens = idades.map(i => { const t = de(i).i; return { rotulo: nome(i), topo: mkcPct(t / total, 0), partes: sexos.map(([s, , cor]) => ({ v: de(i, s).i, cor })), tip: `${nome(i)}: ${mkcNum(t)} impressões\n` + sexos.map(([s, n]) => `${n}: ${mkcPct(mkcDiv(de(i, s).i, t))}`).join('\n') }; });
  return `<div class="mkc-2"><div class="mkc-bx"><div class="crm-between"><div class="crm-cfg-t">Impressões por idade e gênero</div>${mkcLegenda(sexos.filter(([s]) => de('', s).i).map(([s, n, cor]) => [cor, `${n} ${mkcPct(de('', s).i / total)}`]))}</div>${mkcBarras(itens, { titulo: 'Impressões por idade e gênero', eixo: v => v >= 1000 ? (v / 1000).toLocaleString('pt-BR') + ' mil' : mkcNum(v), larga: 56 })}</div>
    <div class="mkc-bx"><div class="crm-cfg-t">Resultado por idade</div><table class="mkc-id"><thead><tr><th>Idade</th><th>Investimento</th><th>Leads</th><th>Por lead</th></tr></thead><tbody>${idades.map(i => { const t = de(i), n = t.f + t.w; return `<tr><td>${crmEsc(nome(i))}</td><td>${mkcReal(t.g)}</td><td>${mkcNum(n)}</td><td>${mkcReal(mkcDiv(t.g, n))}</td></tr>`; }).join('')}</tbody></table></div></div>`;
}

function mkcAnunciosHtml(id) {
  const r = mkc.anuncios[id], linha = t => `<tr class="mkc-det"><td colspan="9" class="muted">${t}</td></tr>`;
  if (!r) return linha('Buscando os anúncios…');
  if (r.erro) return linha(crmEsc(r.erro));
  if (!r.lista.length) return linha('Nenhum anúncio com entrega neste período.');
  const conj = {};
  for (const a of r.lista) (conj[a.conjunto_id] = conj[a.conjunto_id] || []).push(a);
  const cel = (x, cls, nome) => { const n = x.f + x.w; return `<tr class="mkc-det ${cls}"><td>${crmEsc(nome)}</td><td></td><td class="r">${mkcReal(x.g)}</td><td class="r">${mkcNum(n)}</td><td class="r">${mkcReal(mkcDiv(x.g, n))}</td><td colspan="4"></td></tr>`; };
  return Object.values(conj).sort((a, b) => mkcSoma(b).g - mkcSoma(a).g).map(l => cel(mkcSoma(l), 'cj', l[0].conjunto) + l.sort((a, b) => b.g - a.g).map(a => cel(a, 'an', a.nome)).join('')).join('');
}

function mkcTabelaHtml(lista) {
  const linhas = lista.map(c => {
    const n = c.f + c.w, tipo = c.f && c.w ? 'Formulário e WhatsApp' : c.f ? 'Formulário' : c.w ? 'WhatsApp' : '—', on = mkc.aberta === c.id;
    return `<tr class="${on ? 'on' : ''}" onclick="mkcAbrir('${crmEsc(c.id)}')"><td><button class="mkc-nm" aria-expanded="${on}" onclick="event.stopPropagation();mkcAbrir('${crmEsc(c.id)}')"><span class="mkc-seta">›</span><b>${crmEsc(c.nome)}</b></button><span class="mkc-st ${c.status === 'ACTIVE' ? 'on' : ''}">${MKC_STATUS[c.status] || 'Parada'}</span></td><td class="nw">${tipo}</td><td class="r">${mkcReal(c.g)}</td><td class="r"><b>${mkcNum(n)}</b></td><td class="r">${mkcReal(mkcDiv(c.g, n))}</td><td class="r">${mkcNum(c.qualif)}</td><td class="r nw">${c.qualif ? [3, 2, 1].map((k, i) => `<span class="crm-nt n${k}" title="Nota ${k}">${c.notas[i]}</span>`).join(' ') : '—'}</td><td class="r">${mkcReal(mkcDiv(c.g, c.qualif))}</td><td class="r">${c.vendas || '—'}</td></tr>${on ? mkcAnunciosHtml(c.id) : ''}`;
  }).join('');
  return `<div class="crm-tblw"><div class="crm-between pad"><div><div class="crm-cfg-t">Campanhas</div><div class="muted sm">Clique para abrir os conjuntos e os anúncios.</div></div><div class="crm-row muted sm">Notas ${[3, 2, 1].map(n => `<span class="crm-nt n${n}">${n}</span>`).join('')}</div></div><table class="crm-tbl"><thead><tr><th>Campanha</th><th>Tipo</th><th class="r">Investimento</th><th class="r">Leads</th><th class="r">Por lead</th><th class="r">Qualif.</th><th class="r">Notas</th><th class="r">Por qualif.</th><th class="r">Vendas</th></tr></thead><tbody>${linhas}</tbody></table></div>`;
}

function mkcPainelHtml() {
  const d = mkc.dados, r = mkcResumo(d, mkc), t = r.total, a = r.antes, { de, ate } = mkcFaixa(), leads = t.f + t.w;
  const avisos = [d.aviso && d.aviso + ' Estes são os últimos números guardados.', ...d.contas.filter(c => c.erro).map(c => c.nome + ': ' + c.erro), d.contas.some(c => c.moeda && c.moeda !== 'BRL') && 'Há conta em outra moeda. Filtre uma conta por vez para não misturar os valores.'].filter(Boolean)
    .map(x => `<div class="crm-aviso">${crmIcone('alert')}<div>${crmEsc(x)}</div></div>`).join('');
  if (!r.campanhas.length) return avisos + `<div class="crm-vazio"><h2>Nenhum anúncio rodou neste período</h2><p>Escolha outro período ou tire os filtros.</p></div>`;
  const kc = (rot, v, det, x = '', ouro) => `<div class="mkc-kc ${ouro ? 'ouro' : ''}"><div class="l">${rot}</div><div class="v">${v}</div><div class="d">${det}</div>${x}</div>`;
  const dias = [];
  for (let x = de; x <= ate; x = mkcMais(x, 1)) dias.push([x, r.porDia[x] || { g: 0, f: 0, w: 0 }]);
  const contas = new Set(r.campanhas.filter(c => c.g).map(c => c.conta)).size;
  const fs = (n, v, custo, taxa, ouro) => `<div class="${ouro ? 'ouro' : ''}"><span>${n}</span><b>${v}</b><small>${custo}</small><p>${taxa}</p></div>`;
  return `${avisos}<div class="mkc-5">${kc('Investimento', mkcReal(t.g), `<b>${mkcReal(mkcDiv(t.g, leads))}</b> por lead · ${contas} conta${contas === 1 ? '' : 's'}`, mkcVar(t.g, a.g))}${kc('Leads de formulário', mkcNum(t.f), 'preenchidos no anúncio', mkcVar(t.f, a.f))}${kc('Conversas no WhatsApp', mkcNum(t.w), 'iniciadas pelo anúncio', mkcVar(t.w, a.w))}${kc('Leads qualificados', mkcNum(t.qualif), `<b>${mkcReal(mkcDiv(t.g, t.qualif))}</b> por qualificado`, '', true)}${kc('Vendas', mkcNum(t.vendas), `<b>${mkcReal(mkcDiv(t.g, t.vendas))}</b> por venda`, '', true)}</div>
    <div class="mkc-mini">${[['Impressões', mkcNum(t.i)], ['CPM', mkcReal(t.i ? t.g / t.i * 1000 : null)], ['Cliques no link', mkcNum(t.k)], ['CTR do link', mkcPct(mkcDiv(t.k, t.i), 2)], ['CPC do link', mkcReal(mkcDiv(t.g, t.k))]].map(([n, v]) => `<div>${n}<b>${v}</b></div>`).join('')}</div>
    <div class="mkc-2"><div class="mkc-bx"><div class="crm-cfg-t">Investimento por dia</div>${mkcBarras(dias.map(([x, v]) => ({ rotulo: mkcDia(x), tip: mkcDia(x) + '\n' + mkcReal(v.g), partes: [{ v: v.g, cor: MKC_COR.ouro }] })), { titulo: 'Investimento por dia', eixo: v => 'R$ ' + mkcNum(v) })}</div>
    <div class="mkc-bx"><div class="crm-between"><div class="crm-cfg-t">Leads por dia</div>${mkcLegenda([[MKC_COR.ouro, 'Formulário'], [MKC_COR.azul, 'WhatsApp']])}</div>${mkcBarras(dias.map(([x, v]) => ({ rotulo: mkcDia(x), tip: `${mkcDia(x)}\nFormulário: ${v.f}\nWhatsApp: ${v.w}`, partes: [{ v: v.f, cor: MKC_COR.ouro }, { v: v.w, cor: MKC_COR.azul }] })), { titulo: 'Leads por dia', eixo: mkcNum })}</div></div>
    <div class="mkc-bx"><div class="crm-cfg-t">Do anúncio até a venda</div><div class="mkc-fn">${fs('Impressões', mkcNum(t.i), 'CPM ' + mkcReal(t.i ? t.g / t.i * 1000 : null), 'Topo do funil')}${fs('Cliques no link', mkcNum(t.k), mkcReal(mkcDiv(t.g, t.k)) + ' por clique', mkcPct(mkcDiv(t.k, t.i), 2) + ' das impressões')}${fs('Leads e conversas', mkcNum(leads), mkcReal(mkcDiv(t.g, leads)) + ' cada', mkcPct(mkcDiv(leads, t.k)) + ' dos cliques')}${fs('Qualificados (nota 1 a 3)', mkcNum(t.qualif), mkcReal(mkcDiv(t.g, t.qualif)) + ' cada', mkcPct(mkcDiv(t.qualif, leads)) + ' dos leads', true)}${fs('Vendas', mkcNum(t.vendas), mkcReal(mkcDiv(t.g, t.vendas)) + ' cada', mkcPct(mkcDiv(t.vendas, t.qualif)) + ' dos qualificados', true)}</div><div class="muted sm" style="margin-top:12px">Qualificados e vendas vêm do CRM: leads de anúncio que entraram no período, e quantos deles já estão na etapa de venda.</div></div>
    ${mkcPublicoHtml(r.publico)}${mkcTabelaHtml(r.campanhas)}`;
}

function mkcContasHtml() {
  const linhas = mkc.dados.contas.map(c => `<tr style="cursor:default"><td><b>${crmEsc(c.nome)}</b><div class="muted sm">${crmEsc(c.id)}</div></td><td><span class="zia-chip ${c.erro ? 'amb' : 'ok'}">${c.erro ? 'Sem leitura' : 'Conectada'}</span>${c.erro ? `<div class="muted sm" style="margin-top:4px">${crmEsc(c.erro)}</div>` : ''}</td><td>${MKC_CONTA[c.status] || 'Não informada'}</td></tr>`).join('');
  return `<div class="crm-tblw"><div class="crm-between pad"><div class="crm-cfg-t">Contas da Meta</div></div><table class="crm-tbl" style="min-width:0"><thead><tr><th>Conta</th><th>Conexão</th><th>Situação na Meta</th></tr></thead><tbody>${linhas}</tbody></table></div><div class="muted sm">Para incluir ou tirar uma conta, mude o acesso do usuário do sistema nas <a class="mkc-a" href="https://business.facebook.com/settings/system-users" target="_blank" rel="noopener">Configurações do negócio da Meta</a> e clique em Atualizar.</div>`;
}

function mkcHtml() {
  const d = mkc.dados, filtros = mkc.aba === 'campanhas' && !(d && !d.conectado) ? mkcFiltrosHtml() : '';
  const vazio = (h, p, b = '') => `<div class="crm-vazio"><h2>${h}</h2><p>${p}</p>${b}</div>`;
  if (mkc.erro) return filtros + vazio('Não foi possível abrir', crmEsc(mkc.erro), '<button class="crm-btn gold" onclick="mkcCarregar()">Tentar de novo</button>');
  if (!d || mkc.carregando) return filtros + '<div class="crm-vazio"><p>Buscando os números na Meta…</p></div>';
  if (!d.conectado) return vazio('Falta conectar a Meta', 'Guarde a chave de leitura no Supabase com o nome META_ACCESS_TOKEN e clique em Atualizar.');
  if (!d.contas.length) return vazio('A chave funciona, mas não enxerga nenhuma conta', 'Atribua a conta de anúncios ao usuário do sistema na Meta e clique em Atualizar.');
  return mkc.aba === 'contas' ? mkcContasHtml() : filtros + mkcPainelHtml();
}
