// ============================================================================
// Vendas / Comissão: cadastro de Construtoras, Empreendimentos e CCA (vcad-*)
//
// Como o plano de contas do Financeiro: cada construtora, empreendimento e CCA
// é cadastrado uma vez (só Dono e Diretor) e, na Nova venda e na edição, só se
// escolhe o que já existe. O empreendimento pertence a uma construtora:
// escolher a construtora filtra os empreendimentos.
//
// A venda guarda o número do cadastro (construtoraId, empreendimentoId, ccaId)
// e continua guardando o nome (construtora, produto, cca), que é o que os
// relatórios, a carteira e o dashboard leem. Renomear no cadastro atualiza o
// nome nas vendas (gatilho no banco; aqui a tela espelha na memória).
//
// Sem a migração 20261216140000 no banco (ou com o cadastro ainda vazio), as
// listas da venda usam os nomes já usados nas vendas, para nunca travar o
// lançamento.
// ============================================================================

const VCAD_TABELAS = {
  construtora: 'vendas_construtoras',
  empreendimento: 'vendas_empreendimentos',
  cca: 'vendas_ccas'
};
const VCAD_CACHE_KEY = 'zelony_vendas_cadastros_v1';

let VCAD = { construtora: [], empreendimento: [], cca: [] };
let vcadFonte = 'nenhuma';          // 'nenhuma' | 'cache' | 'banco'
let vcadTabelaAusente = false;
let vcadCarregandoPromise = null;
let vcadUi = {
  aberto: false,
  aba: 'construtoras',              // 'construtoras' | 'cca' | 'antigos'
  busca: '',
  inativos: false,
  modal: null,                      // { tipo, id|null, nome, construtoraId, apelidos, ativo }
  salvando: false,
  pendencias: [],                   // última lista de nomes antigos (para os botões por índice)
  escolhas: {},                     // índice da pendência -> id do cadastro escolhido
  aoFechar: null                    // função chamada ao fechar (ex.: atualizar a Nova venda)
};

// ── utilitários ────────────────────────────────────────────────────────────
function vcadNomeLimpo(valor) {
  return String(valor == null ? '' : valor).replace(/\s+/g, ' ').trim().toUpperCase();
}

// Comparação tolerante: sem acento, sem diferença de espaço ou caixa.
function vcadNorm(valor) {
  return vcadNomeLimpo(valor).normalize('NFD').replace(/[̀-ͯ]/g, '');
}

function vcadEsc(valor) {
  return typeof zEscapeHtml === 'function' ? zEscapeHtml(valor) : String(valor == null ? '' : valor);
}

function vcadTxt(valor) {
  return typeof zUiText === 'function' ? zUiText(valor) : valor;
}

function vcadToast(icone, msg) {
  if (typeof showToast === 'function') showToast(vcadTxt(icone), vcadTxt(msg));
}

function vcadPodeEditar() {
  return typeof role !== 'undefined' && ['dono', 'dir'].includes(role);
}

function vcadUsuarioNome() {
  return (typeof usuarioLogado !== 'undefined' && usuarioLogado && usuarioLogado.nome) || '';
}

function vcadMapear(item) {
  return {
    id: Number(item.id),
    nome: vcadNomeLimpo(item.nome),
    construtoraId: item.construtora_id != null ? Number(item.construtora_id) : (item.construtoraId != null ? Number(item.construtoraId) : null),
    apelidos: Array.isArray(item.apelidos) ? item.apelidos.map(vcadNomeLimpo).filter(Boolean) : [],
    ativo: item.ativo !== false
  };
}

function vcadOrdenar(a, b) {
  return a.nome.localeCompare(b.nome, 'pt-BR');
}

function vcadLista(tipo) {
  return (VCAD[tipo] || []).slice().sort(vcadOrdenar);
}

function vcadPorId(tipo, id) {
  if (id == null || id === '') return null;
  const n = Number(id);
  return (VCAD[tipo] || []).find(x => x.id === n) || null;
}

// O cadastro daquele tipo está em uso? (tabela existe e tem ao menos 1 item)
function vcadAtivoPara(tipo) {
  return !vcadTabelaAusente && vcadFonte !== 'nenhuma' && (VCAD[tipo] || []).length > 0;
}

// Acha o item do cadastro pelo nome ou por um apelido (nome antigo).
function vcadResolver(tipo, nome, construtoraId) {
  const alvo = vcadNorm(nome);
  if (!alvo) return null;
  const lista = (VCAD[tipo] || []).filter(x => tipo !== 'empreendimento' || construtoraId == null || x.construtoraId === Number(construtoraId));
  return lista.find(x => vcadNorm(x.nome) === alvo)
    || lista.find(x => x.apelidos.some(a => vcadNorm(a) === alvo))
    || null;
}

// ── carga ──────────────────────────────────────────────────────────────────
function vcadLerCache() {
  try {
    const bruto = localStorage.getItem(VCAD_CACHE_KEY);
    if (!bruto) return false;
    const dados = JSON.parse(bruto);
    VCAD = {
      construtora: (dados.construtora || []).map(vcadMapear),
      empreendimento: (dados.empreendimento || []).map(vcadMapear),
      cca: (dados.cca || []).map(vcadMapear)
    };
    vcadFonte = 'cache';
    return true;
  } catch (e) {
    return false;
  }
}

function vcadSalvarCache() {
  try {
    localStorage.setItem(VCAD_CACHE_KEY, JSON.stringify(VCAD));
  } catch (e) { /* sem espaço: segue sem cache */ }
}

function vcadErroTabelaAusente(error) {
  const texto = `${error && error.code || ''} ${error && error.message || ''}`;
  return /42P01|PGRST205|does not exist|schema cache|Could not find the table/i.test(texto);
}

async function vcadCarregar(forcar = false) {
  if (vcadCarregandoPromise && !forcar) return vcadCarregandoPromise;
  if (vcadFonte === 'nenhuma') vcadLerCache();
  if (typeof sb === 'undefined' || !sb || typeof sb.from !== 'function') return null;
  vcadCarregandoPromise = (async () => {
    try {
      const [c, e, a] = await Promise.all(['construtora', 'empreendimento', 'cca']
        .map(tipo => sb.from(VCAD_TABELAS[tipo]).select('*').order('nome')));
      const erro = (c && c.error) || (e && e.error) || (a && a.error);
      if (erro) {
        if (vcadErroTabelaAusente(erro)) {
          vcadTabelaAusente = true;
          VCAD = { construtora: [], empreendimento: [], cca: [] };
          vcadFonte = 'nenhuma';
          return null;
        }
        throw erro;
      }
      vcadTabelaAusente = false;
      VCAD = {
        construtora: (c.data || []).map(vcadMapear),
        empreendimento: (e.data || []).map(vcadMapear),
        cca: (a.data || []).map(vcadMapear)
      };
      vcadFonte = 'banco';
      vcadSalvarCache();
      if (vcadUi.aberto) vcadRender();
      return VCAD;
    } catch (err) {
      console.warn('Falha ao carregar cadastros de vendas:', err && err.message || err);
      return null;
    } finally {
      vcadCarregandoPromise = null;
    }
  })();
  return vcadCarregandoPromise;
}

// ── uso nas vendas ─────────────────────────────────────────────────────────
function vcadVendas() {
  return typeof VENDAS !== 'undefined' && Array.isArray(VENDAS) ? VENDAS : [];
}

// Número do cadastro de cada campo da venda: o gravado; se ainda não tiver,
// o que o nome escrito indica (nome ou apelido).
function vcadIdsDaVenda(v) {
  const construtora = v.construtoraId ? vcadPorId('construtora', v.construtoraId) : vcadResolver('construtora', v.construtora);
  const construtoraId = construtora ? construtora.id : null;
  const empreendimento = v.empreendimentoId
    ? vcadPorId('empreendimento', v.empreendimentoId)
    : (construtoraId ? vcadResolver('empreendimento', v.produto, construtoraId) : null);
  const cca = v.ccaId ? vcadPorId('cca', v.ccaId) : vcadResolver('cca', v.cca);
  return {
    construtoraId,
    empreendimentoId: empreendimento ? empreendimento.id : null,
    ccaId: cca ? cca.id : null
  };
}

function vcadUso() {
  const uso = { construtora: new Map(), empreendimento: new Map(), cca: new Map() };
  vcadVendas().forEach(v => {
    const ids = vcadIdsDaVenda(v);
    if (ids.construtoraId) uso.construtora.set(ids.construtoraId, (uso.construtora.get(ids.construtoraId) || 0) + 1);
    if (ids.empreendimentoId) uso.empreendimento.set(ids.empreendimentoId, (uso.empreendimento.get(ids.empreendimentoId) || 0) + 1);
    if (ids.ccaId) uso.cca.set(ids.ccaId, (uso.cca.get(ids.ccaId) || 0) + 1);
  });
  return uso;
}

// Nomes escritos nas vendas que ainda não estão ligados ao cadastro.
// destino = sugestão (nome ou apelido igual); sem sugestão, a pessoa escolhe.
function vcadPendencias() {
  const mapa = new Map();
  const add = (tipo, nome, construtoraTexto, destino, construtoraDestinoId) => {
    const chave = `${tipo}|${vcadNorm(construtoraTexto)}|${vcadNorm(nome)}`;
    if (!mapa.has(chave)) {
      mapa.set(chave, { tipo, nome: vcadNomeLimpo(nome), construtoraTexto: vcadNomeLimpo(construtoraTexto), destino: destino ? destino.id : null, construtoraDestinoId: construtoraDestinoId || null, qtd: 0 });
    }
    mapa.get(chave).qtd += 1;
  };
  vcadVendas().forEach(v => {
    if (vcadAtivoPara('construtora') && !v.construtoraId && vcadNomeLimpo(v.construtora)) {
      add('construtora', v.construtora, '', vcadResolver('construtora', v.construtora));
    }
    if (vcadAtivoPara('empreendimento') && !v.empreendimentoId && vcadNomeLimpo(v.produto)) {
      const c = v.construtoraId ? vcadPorId('construtora', v.construtoraId) : vcadResolver('construtora', v.construtora);
      add('empreendimento', v.produto, v.construtora, c ? vcadResolver('empreendimento', v.produto, c.id) : null, c ? c.id : null);
    }
    if (vcadAtivoPara('cca') && !v.ccaId && vcadNomeLimpo(v.cca)) {
      add('cca', v.cca, '', vcadResolver('cca', v.cca));
    }
  });
  const ordemTipo = { construtora: 0, empreendimento: 1, cca: 2 };
  return [...mapa.values()].sort((a, b) => (ordemTipo[a.tipo] - ordemTipo[b.tipo])
    || a.construtoraTexto.localeCompare(b.construtoraTexto, 'pt-BR')
    || a.nome.localeCompare(b.nome, 'pt-BR'));
}

// ── campos da Nova venda / Editar venda ───────────────────────────────────
// Valor das opções: "id:<número>" para item do cadastro, "txt:<NOME>" para
// nome fora do cadastro (venda antiga, ou cadastro ainda vazio).
function vcadOpcaoId(item, extra = '') {
  return `<option value="id:${item.id}">${vcadEsc(item.nome + extra)}</option>`;
}

function vcadOpcaoTxt(nome, extra = '') {
  return `<option value="txt:${vcadEsc(nome)}">${vcadEsc(nome + extra)}</option>`;
}

function vcadNomesUsados(campo, filtro) {
  const nomes = new Set();
  vcadVendas().forEach(v => {
    if (filtro && !filtro(v)) return;
    const n = vcadNomeLimpo(v[campo]);
    if (n) nomes.add(n);
  });
  return [...nomes].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

function vcadOpcoesHtml(tipo, atual, construtoraValor) {
  // atual = { id, nome } do que já está na venda (edição) ou nulo
  const partes = [`<option value="">${vcadEsc(vcadTxt(tipo === 'empreendimento' ? 'Selecione o empreendimento...' : 'Selecione...'))}</option>`];
  if (vcadAtivoPara(tipo) && !(tipo === 'empreendimento' && String(construtoraValor || '').startsWith('txt:'))) {
    let lista = vcadLista(tipo);
    if (tipo === 'empreendimento') {
      const cid = String(construtoraValor || '').startsWith('id:') ? Number(String(construtoraValor).slice(3)) : null;
      lista = cid ? lista.filter(x => x.construtoraId === cid) : [];
    }
    lista.filter(x => x.ativo || (atual && atual.id === x.id)).forEach(x => {
      partes.push(vcadOpcaoId(x, x.ativo ? '' : ' (desativado)'));
    });
    if (atual && !atual.id && atual.nome) partes.push(vcadOpcaoTxt(atual.nome, ' (nome antigo)'));
    return partes.join('');
  }
  // Sem cadastro para este tipo: lista os nomes já usados nas vendas.
  let nomes;
  if (tipo === 'construtora') nomes = vcadNomesUsados('construtora');
  else if (tipo === 'cca') nomes = vcadNomesUsados('cca');
  else {
    const cv = String(construtoraValor || '');
    const cNome = cv.startsWith('txt:') ? cv.slice(4) : (vcadPorId('construtora', cv.slice(3)) || {}).nome || '';
    const cItem = cv.startsWith('id:') ? vcadPorId('construtora', cv.slice(3)) : null;
    nomes = cNome ? vcadNomesUsados('produto', v => vcadNorm(v.construtora) === vcadNorm(cNome)
      || (cItem && (v.construtoraId === cItem.id || cItem.apelidos.some(a => vcadNorm(a) === vcadNorm(v.construtora))))) : [];
  }
  if (atual && atual.nome && !nomes.includes(atual.nome)) nomes.unshift(atual.nome);
  nomes.forEach(n => partes.push(vcadOpcaoTxt(n)));
  return partes.join('');
}

function vcadValorAtual(tipo, venda) {
  if (!venda) return null;
  const campo = tipo === 'empreendimento' ? 'produto' : tipo;
  const nome = vcadNomeLimpo(venda[campo]);
  if (!vcadAtivoPara(tipo)) return nome ? { id: null, nome } : null;
  const ids = vcadIdsDaVenda(venda);
  const id = tipo === 'construtora' ? ids.construtoraId : (tipo === 'empreendimento' ? ids.empreendimentoId : ids.ccaId);
  return id ? { id, nome } : (nome ? { id: null, nome } : null);
}

function vcadSelecionar(el, atual) {
  if (!el) return;
  if (!atual) { el.value = ''; return; }
  const alvo = atual.id ? `id:${atual.id}` : `txt:${atual.nome}`;
  el.value = alvo;
  if (el.value !== alvo) el.value = '';
}

function vcadEl(prefixo, campo) {
  return document.getElementById(`${prefixo}-${campo}`);
}

// Monta os 3 campos. venda = null na Nova venda.
function vcadPreencherForm(prefixo, venda) {
  const elC = vcadEl(prefixo, 'construtora');
  const elE = vcadEl(prefixo, 'produto');
  const elA = vcadEl(prefixo, 'cca');
  if (!elC || !elE || !elA) return;
  const manter = !venda && elC.dataset.vcadManter === '1' ? { c: elC.value, e: elE.value, a: elA.value } : null;
  const atualC = vcadValorAtual('construtora', venda);
  elC.innerHTML = vcadOpcoesHtml('construtora', atualC);
  if (manter) elC.value = manter.c; else vcadSelecionar(elC, atualC);
  elC.onchange = () => vcadAtualizarEmpreendimentos(prefixo, null);
  const atualE = vcadValorAtual('empreendimento', venda);
  elE.innerHTML = vcadOpcoesHtml('empreendimento', atualE, elC.value);
  if (manter) elE.value = manter.e; else vcadSelecionar(elE, atualE);
  elE.disabled = !elC.value;
  const atualA = vcadValorAtual('cca', venda);
  elA.innerHTML = vcadOpcoesHtml('cca', atualA);
  if (manter) elA.value = manter.a; else vcadSelecionar(elA, atualA);
  elC.dataset.vcadManter = '';
  vcadRenderDica(prefixo);
}

function vcadAtualizarEmpreendimentos(prefixo, atual) {
  const elC = vcadEl(prefixo, 'construtora');
  const elE = vcadEl(prefixo, 'produto');
  if (!elC || !elE) return;
  const anterior = elE.value;
  elE.innerHTML = vcadOpcoesHtml('empreendimento', atual, elC.value);
  elE.disabled = !elC.value;
  // Uma construtora só tem 1 empreendimento? já deixa escolhido.
  const opcoes = [...elE.options].filter(o => o.value);
  if (anterior && opcoes.some(o => o.value === anterior)) elE.value = anterior;
  else if (opcoes.length === 1) elE.value = opcoes[0].value;
  else elE.value = '';
}

function vcadRenderDica(prefixo) {
  const elA = vcadEl(prefixo, 'cca');
  if (!elA) return;
  const id = `${prefixo}-vcad-dica`;
  let dica = document.getElementById(id);
  if (!vcadPodeEditar()) { if (dica) dica.remove(); return; }
  if (!dica) {
    dica = document.createElement('div');
    dica.id = id;
    dica.className = 'vcad-dica';
    const secao = elA.closest('section') || elA.closest('.f-field');
    if (!secao || !secao.parentNode) return;
    secao.appendChild(dica);
  }
  dica.innerHTML = `${vcadEsc(vcadTxt('Construtora, empreendimento ou CCA não está na lista?'))} <button type="button" class="vcad-link" onclick="vcadAbrirDoFormulario('${prefixo}')">${vcadEsc(vcadTxt('Abrir cadastros'))}</button>`;
}

function vcadAbrirDoFormulario(prefixo) {
  const elC = vcadEl(prefixo, 'construtora');
  vcadAbrir(null, () => {
    if (elC) elC.dataset.vcadManter = prefixo === 'mv' ? '1' : '';
    if (prefixo === 'mv') vcadPreencherForm('mv', null);
    else {
      // Na edição, mantém o que estava escolhido e só recarrega as opções.
      const v = { c: elC && elC.value, e: vcadEl(prefixo, 'produto')?.value, a: vcadEl(prefixo, 'cca')?.value };
      const elE = vcadEl(prefixo, 'produto');
      const elA = vcadEl(prefixo, 'cca');
      const atual = valor => {
        const s = String(valor || '');
        if (s.startsWith('id:')) return { id: Number(s.slice(3)), nome: '' };
        if (s.startsWith('txt:')) return { id: null, nome: s.slice(4) };
        return null;
      };
      if (elC) { elC.innerHTML = vcadOpcoesHtml('construtora', atual(v.c)); elC.value = v.c || ''; }
      if (elE) { elE.innerHTML = vcadOpcoesHtml('empreendimento', atual(v.e), elC && elC.value); elE.value = v.e || ''; elE.disabled = !(elC && elC.value); }
      if (elA) { elA.innerHTML = vcadOpcoesHtml('cca', atual(v.a)); elA.value = v.a || ''; }
    }
  });
}

// Lê os 3 campos. Retorna nomes para gravar e números do cadastro (null =
// nome fora do cadastro).
function vcadLerForm(prefixo) {
  const ler = (campo, tipo) => {
    const valor = String(vcadEl(prefixo, campo)?.value || '');
    if (valor.startsWith('id:')) {
      const item = vcadPorId(tipo, valor.slice(3));
      return item ? { nome: item.nome, id: item.id } : { nome: '', id: null };
    }
    if (valor.startsWith('txt:')) return { nome: vcadNomeLimpo(valor.slice(4)), id: null };
    return { nome: vcadNomeLimpo(valor), id: null };
  };
  const c = ler('construtora', 'construtora');
  const e = ler('produto', 'empreendimento');
  const a = ler('cca', 'cca');
  return {
    construtora: c.nome, construtoraId: c.id,
    produto: e.nome, empreendimentoId: e.id,
    cca: a.nome, ccaId: a.id
  };
}

// ── tela de cadastros ─────────────────────────────────────────────────────
function vcadAbrir(aba, aoFechar) {
  if (!vcadPodeEditar()) {
    vcadToast('⚠️', 'Somente Dono e Diretor podem abrir os cadastros.');
    return;
  }
  vcadUi.aberto = true;
  if (aba) vcadUi.aba = aba;
  vcadUi.busca = '';
  vcadUi.modal = null;
  vcadUi.escolhas = {};
  vcadUi.aoFechar = typeof aoFechar === 'function' ? aoFechar : null;
  vcadRender();
  vcadCarregar(true);
}

function vcadFechar() {
  vcadUi.aberto = false;
  vcadUi.modal = null;
  const root = document.getElementById('vcad-root');
  if (root) root.innerHTML = '';
  const cb = vcadUi.aoFechar;
  vcadUi.aoFechar = null;
  if (cb) cb();
}

function vcadSetAba(aba) {
  vcadUi.aba = aba;
  vcadUi.busca = '';
  vcadRender();
}

function vcadSetBusca(valor) {
  vcadUi.busca = valor || '';
  const corpo = document.getElementById('vcad-corpo');
  if (corpo) corpo.innerHTML = vcadCorpoHtml();
}

function vcadAlternarInativos() {
  vcadUi.inativos = !vcadUi.inativos;
  vcadRender();
}

function vcadIcone(nome) {
  const p = {
    editar: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    mais: '<path d="M12 5v14M5 12h14"/>',
    busca: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    predio: '<path d="M4 21V5l8-3v19M12 21h8V9l-8-3"/><path d="M8 8h.01M8 12h.01M8 16h.01M16 12h.01M16 16h.01"/>',
    ligar: '<circle cx="6" cy="5" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="12" r="2"/><path d="M6 7v10M6 9c0 3 3 3 6 3h4"/>'
  }[nome] || '';
  return `<svg class="vcad-i" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
}

function vcadAviso() {
  if (vcadTabelaAusente) {
    return `<div class="vcad-banner aviso"><b>${vcadEsc(vcadTxt('Cadastro ainda não ativado no banco'))}</b><span>${vcadEsc(vcadTxt('Falta rodar a migração 20261216140000_vendas_cadastros.sql no Supabase. Até lá a Nova venda mostra os nomes já usados nas vendas.'))}</span></div>`;
  }
  if (vcadFonte === 'nenhuma') {
    return `<div class="vcad-banner"><span>${vcadEsc(vcadTxt('Carregando cadastros...'))}</span></div>`;
  }
  return '';
}

function vcadFiltrarBusca(item) {
  const termo = vcadNorm(vcadUi.busca);
  if (!termo) return true;
  return [item.nome, ...item.apelidos].some(t => vcadNorm(t).includes(termo));
}

function vcadApelidosHtml(item) {
  if (!item.apelidos.length) return '';
  return `<div class="vcad-al">${vcadEsc(vcadTxt(item.apelidos.length > 1 ? 'Nomes antigos' : 'Nome antigo'))}: ${vcadEsc(item.apelidos.join(', '))}</div>`;
}

function vcadCorpoConstrutoras() {
  const uso = vcadUso();
  const pode = !vcadTabelaAusente;
  const termo = vcadNorm(vcadUi.busca);
  const emps = vcadLista('empreendimento');
  const construtoras = vcadLista('construtora')
    .filter(c => vcadUi.inativos || c.ativo)
    .filter(c => !termo || vcadFiltrarBusca(c) || emps.some(e => e.construtoraId === c.id && vcadFiltrarBusca(e)));
  if (!construtoras.length) {
    return `<div class="vcad-vazio">${vcadEsc(vcadTxt(termo ? 'Nada encontrado.' : 'Nenhuma construtora cadastrada ainda.'))}</div>`;
  }
  return `<div class="vcad-cards">${construtoras.map(c => {
    const lista = emps.filter(e => e.construtoraId === c.id && (vcadUi.inativos || e.ativo))
      .filter(e => !termo || vcadFiltrarBusca(c) || vcadFiltrarBusca(e));
    return `<div class="vcad-card${c.ativo ? '' : ' off'}">
      <div class="vcad-card-h">
        <div class="vcad-card-t"><span class="vcad-ic">${vcadIcone('predio')}</span><div><b>${vcadEsc(c.nome)}</b>${vcadApelidosHtml(c)}</div></div>
        <div class="vcad-card-m"><span class="vcad-num">${uso.construtora.get(c.id) || 0} ${vcadEsc(vcadTxt('vendas'))}</span>${c.ativo ? '' : `<span class="vcad-chip">${vcadEsc(vcadTxt('Desativada'))}</span>`}
          ${pode ? `<button type="button" class="vcad-ibtn" title="${vcadEsc(vcadTxt('Editar construtora'))}" onclick="vcadAbrirModal('construtora', ${c.id})">${vcadIcone('editar')}</button>` : ''}</div>
      </div>
      <div class="vcad-emps">
        ${lista.map(e => `<button type="button" class="vcad-emp${e.ativo ? '' : ' off'}" ${pode ? `onclick="vcadAbrirModal('empreendimento', ${e.id})"` : 'disabled'} title="${vcadEsc(e.apelidos.length ? 'Nomes antigos: ' + e.apelidos.join(', ') : '')}">${vcadEsc(e.nome)}<small>${uso.empreendimento.get(e.id) || 0}</small></button>`).join('')}
        ${pode && c.ativo ? `<button type="button" class="vcad-emp add" onclick="vcadAbrirModal('empreendimento', null, ${c.id})">${vcadIcone('mais')}${vcadEsc(vcadTxt('Empreendimento'))}</button>` : ''}
        ${!lista.length && !(pode && c.ativo) ? `<span class="vcad-al">${vcadEsc(vcadTxt('Sem empreendimentos.'))}</span>` : ''}
      </div>
    </div>`;
  }).join('')}</div>`;
}

function vcadCorpoCca() {
  const uso = vcadUso();
  const pode = !vcadTabelaAusente;
  const lista = vcadLista('cca').filter(c => vcadUi.inativos || c.ativo).filter(vcadFiltrarBusca);
  if (!lista.length) {
    return `<div class="vcad-vazio">${vcadEsc(vcadTxt(vcadUi.busca ? 'Nada encontrado.' : 'Nenhum CCA cadastrado ainda.'))}</div>`;
  }
  return `<div class="vcad-tab-scroll"><table class="vcad-table">
    <thead><tr><th>${vcadEsc(vcadTxt('CCA'))}</th><th class="r">${vcadEsc(vcadTxt('Vendas'))}</th><th>${vcadEsc(vcadTxt('Situação'))}</th><th></th></tr></thead>
    <tbody>${lista.map(c => `<tr class="${c.ativo ? '' : 'off'}">
      <td><b>${vcadEsc(c.nome)}</b>${vcadApelidosHtml(c)}</td>
      <td class="r">${uso.cca.get(c.id) || 0}</td>
      <td><span class="vcad-chip ${c.ativo ? 'grn' : ''}">${vcadEsc(vcadTxt(c.ativo ? 'Ativo' : 'Desativado'))}</span></td>
      <td class="r">${pode ? `<button type="button" class="vcad-ibtn" title="${vcadEsc(vcadTxt('Editar CCA'))}" onclick="vcadAbrirModal('cca', ${c.id})">${vcadIcone('editar')}</button>` : ''}</td>
    </tr>`).join('')}</tbody>
  </table></div>`;
}

function vcadRotuloTipo(tipo) {
  return { construtora: 'Construtora', empreendimento: 'Empreendimento', cca: 'CCA' }[tipo] || tipo;
}

function vcadCorpoAntigos() {
  const pend = vcadPendencias().filter(p => !vcadUi.busca || [p.nome, p.construtoraTexto].some(t => vcadNorm(t).includes(vcadNorm(vcadUi.busca))));
  vcadUi.pendencias = pend;
  if (!pend.length) {
    return `<div class="vcad-vazio">${vcadEsc(vcadTxt('Tudo organizado: todas as vendas usam nomes do cadastro.'))}</div>`;
  }
  const opcoes = p => {
    let lista = vcadLista(p.tipo).filter(x => x.ativo || x.id === p.destino);
    if (p.tipo === 'empreendimento') {
      lista = lista.slice().sort((a, b) => {
        const ca = (vcadPorId('construtora', a.construtoraId) || {}).nome || '';
        const cb = (vcadPorId('construtora', b.construtoraId) || {}).nome || '';
        return ca.localeCompare(cb, 'pt-BR') || a.nome.localeCompare(b.nome, 'pt-BR');
      });
    }
    return lista.map(x => {
      const rot = p.tipo === 'empreendimento' ? `${(vcadPorId('construtora', x.construtoraId) || {}).nome || '?'} · ${x.nome}` : x.nome;
      return { id: x.id, rot, prefer: p.tipo === 'empreendimento' && p.construtoraDestinoId === x.construtoraId };
    }).sort((a, b) => (b.prefer - a.prefer));
  };
  const linhas = pend.map((p, i) => {
    const escolha = vcadUi.escolhas[i] !== undefined ? vcadUi.escolhas[i] : (p.destino || '');
    return `<tr>
      <td><span class="vcad-chip">${vcadEsc(vcadTxt(vcadRotuloTipo(p.tipo)))}</span></td>
      <td><span class="vcad-old">${vcadEsc(p.nome)}</span>${p.tipo === 'empreendimento' ? `<div class="vcad-al">${vcadEsc(vcadTxt('Construtora na venda'))}: ${vcadEsc(p.construtoraTexto || '—')}</div>` : ''}</td>
      <td class="r">${p.qtd}</td>
      <td class="vcad-ar">→</td>
      <td><select class="vcad-select sm" onchange="vcadUi.escolhas[${i}]=this.value?Number(this.value):''">
        <option value="">${vcadEsc(vcadTxt('Escolha no cadastro'))}</option>
        ${opcoes(p).map(o => `<option value="${o.id}" ${String(escolha) === String(o.id) ? 'selected' : ''}>${vcadEsc(o.rot)}</option>`).join('')}
      </select></td>
      <td class="r"><button type="button" class="vcad-btn sm" onclick="vcadLigarPendencia(${i})">${vcadEsc(vcadTxt('Ligar'))}</button></td>
    </tr>`;
  }).join('');
  const sugeridas = pend.filter(p => p.destino).length;
  return `<div class="vcad-nota">${vcadEsc(vcadTxt('Nomes escritos nas vendas que ainda não estão ligados ao cadastro. Ao ligar, as vendas passam a usar o nome do cadastro e o nome antigo fica guardado como apelido. Valores e etapas não mudam.'))}</div>
    ${sugeridas ? `<div class="vcad-row-end"><button type="button" class="vcad-btn gold sm" onclick="vcadLigarSugeridas()">${vcadEsc(vcadTxt(`Ligar as ${sugeridas} com sugestão`))}</button></div>` : ''}
    <div class="vcad-tab-scroll"><table class="vcad-table">
      <thead><tr><th>${vcadEsc(vcadTxt('Tipo'))}</th><th>${vcadEsc(vcadTxt('Nome usado hoje'))}</th><th class="r">${vcadEsc(vcadTxt('Vendas'))}</th><th></th><th>${vcadEsc(vcadTxt('Vira'))}</th><th></th></tr></thead>
      <tbody>${linhas}</tbody>
    </table></div>`;
}

function vcadCorpoHtml() {
  if (vcadUi.aba === 'cca') return vcadCorpoCca();
  if (vcadUi.aba === 'antigos') return vcadCorpoAntigos();
  return vcadCorpoConstrutoras();
}

function vcadModalHtml() {
  const m = vcadUi.modal;
  if (!m) return '';
  const titulo = {
    construtora: m.id ? 'Editar construtora' : 'Nova construtora',
    empreendimento: m.id ? 'Editar empreendimento' : 'Novo empreendimento',
    cca: m.id ? 'Editar CCA' : 'Novo CCA'
  }[m.tipo];
  const construtoras = vcadLista('construtora').filter(c => c.ativo || c.id === m.construtoraId);
  return `<div class="modal-backdrop show vcad-back2" onclick="if(event.target===this)vcadFecharModal()">
    <div class="modal vcad-modal">
      <div class="vcad-top"><div><div class="vcad-kick">${vcadEsc(vcadTxt('Cadastros de vendas'))}</div><div class="vcad-title">${vcadEsc(vcadTxt(titulo))}</div></div><button class="mclose" onclick="vcadFecharModal()">✕</button></div>
      <div class="vcad-body">
        ${m.tipo === 'empreendimento' ? `<label class="vcad-lab">${vcadEsc(vcadTxt('Construtora'))}</label>
          <select class="vcad-select" onchange="vcadUi.modal.construtoraId=Number(this.value)||null">
            <option value="">${vcadEsc(vcadTxt('Selecione...'))}</option>
            ${construtoras.map(c => `<option value="${c.id}" ${m.construtoraId === c.id ? 'selected' : ''}>${vcadEsc(c.nome)}</option>`).join('')}
          </select>` : ''}
        <label class="vcad-lab">${vcadEsc(vcadTxt('Nome'))}</label>
        <input class="vcad-select" id="vcad-m-nome" type="text" value="${vcadEsc(m.nome)}" style="text-transform:uppercase;" oninput="vcadUi.modal.nome=this.value" placeholder="${vcadEsc(vcadTxt(m.tipo === 'cca' ? 'Ex.: AGILIZA' : (m.tipo === 'construtora' ? 'Ex.: LYX' : 'Ex.: PALM COAST')))}">
        <label class="vcad-lab">${vcadEsc(vcadTxt('Nomes antigos (opcional)'))}</label>
        <input class="vcad-select" type="text" value="${vcadEsc(m.apelidos)}" style="text-transform:uppercase;" oninput="vcadUi.modal.apelidos=this.value" placeholder="${vcadEsc(vcadTxt('Separados por vírgula. Ex.: KENTUCK, KENTUCKI'))}">
        <div class="vcad-help">${vcadEsc(vcadTxt('Vendas antigas escritas com esses nomes são sugeridas para este cadastro na aba Nomes antigos.'))}</div>
        ${m.id ? `<label class="vcad-check"><input type="checkbox" ${m.ativo ? 'checked' : ''} onchange="vcadUi.modal.ativo=this.checked"> ${vcadEsc(vcadTxt('Ativo (aparece na lista da venda)'))}</label>
          <div class="vcad-help">${vcadEsc(vcadTxt('Desativar tira da lista da Nova venda, mas as vendas antigas continuam com o nome. Renomear atualiza o nome em todas as vendas ligadas.'))}</div>` : ''}
      </div>
      <div class="vcad-foot"><button class="btn-c" onclick="vcadFecharModal()">${vcadEsc(vcadTxt('Cancelar'))}</button><button class="btn-s" id="vcad-m-salvar" ${vcadUi.salvando ? 'disabled' : ''} onclick="vcadSalvarModal()">${vcadEsc(vcadTxt(vcadUi.salvando ? 'Salvando...' : (m.id ? 'Salvar' : 'Cadastrar')))}</button></div>
    </div>
  </div>`;
}

function vcadRender() {
  const root = document.getElementById('vcad-root');
  if (!root) return;
  if (!vcadUi.aberto) { root.innerHTML = ''; return; }
  const nPend = vcadPendencias().length;
  const nC = vcadLista('construtora').filter(c => c.ativo).length;
  const nE = vcadLista('empreendimento').filter(c => c.ativo).length;
  const nA = vcadLista('cca').filter(c => c.ativo).length;
  const aba = vcadUi.aba;
  const botaoNovo = vcadTabelaAusente ? '' : (aba === 'construtoras'
    ? `<button type="button" class="vcad-btn gold" onclick="vcadAbrirModal('construtora', null)">${vcadIcone('mais')}${vcadEsc(vcadTxt('Nova construtora'))}</button>`
    : (aba === 'cca' ? `<button type="button" class="vcad-btn gold" onclick="vcadAbrirModal('cca', null)">${vcadIcone('mais')}${vcadEsc(vcadTxt('Novo CCA'))}</button>` : ''));
  root.innerHTML = `<div class="modal-backdrop show vcad-back" onclick="if(event.target===this)vcadFechar()">
    <div class="modal vcad-modal wide">
      <div class="vcad-top">
        <div><div class="vcad-kick">${vcadEsc(vcadTxt('Vendas / Comissão'))}</div><div class="vcad-title">${vcadEsc(vcadTxt('Cadastros'))}</div>
          <div class="vcad-sub">${vcadEsc(vcadTxt('Na venda só aparecem os itens cadastrados aqui. Só Dono e Diretor cadastram.'))}</div></div>
        <button class="mclose" onclick="vcadFechar()">✕</button>
      </div>
      <div class="vcad-tabs">
        <button type="button" class="vcad-tab${aba === 'construtoras' ? ' on' : ''}" onclick="vcadSetAba('construtoras')">${vcadEsc(vcadTxt('Construtoras e empreendimentos'))}<b>${nC} · ${nE}</b></button>
        <button type="button" class="vcad-tab${aba === 'cca' ? ' on' : ''}" onclick="vcadSetAba('cca')">${vcadEsc(vcadTxt('CCA'))}<b>${nA}</b></button>
        <button type="button" class="vcad-tab${aba === 'antigos' ? ' on' : ''}${nPend ? ' alerta' : ''}" onclick="vcadSetAba('antigos')">${vcadEsc(vcadTxt('Nomes antigos'))}<b>${nPend}</b></button>
      </div>
      <div class="vcad-tools">
        <div class="vcad-search">${vcadIcone('busca')}<input type="text" value="${vcadEsc(vcadUi.busca)}" placeholder="${vcadEsc(vcadTxt('Buscar'))}" oninput="vcadSetBusca(this.value)"></div>
        ${aba !== 'antigos' ? `<button type="button" class="vcad-btn${vcadUi.inativos ? ' on' : ''}" onclick="vcadAlternarInativos()">${vcadEsc(vcadTxt(vcadUi.inativos ? 'Ocultar desativados' : 'Mostrar desativados'))}</button>` : ''}
        ${botaoNovo}
      </div>
      <div class="vcad-body main">
        ${vcadAviso()}
        <div id="vcad-corpo">${vcadCorpoHtml()}</div>
      </div>
    </div>
  </div>${vcadModalHtml()}`;
}

// ── criar / editar ────────────────────────────────────────────────────────
function vcadAbrirModal(tipo, id, construtoraId) {
  if (!vcadPodeEditar() || vcadTabelaAusente) return;
  const item = id ? vcadPorId(tipo, id) : null;
  vcadUi.modal = {
    tipo,
    id: item ? item.id : null,
    nome: item ? item.nome : '',
    construtoraId: item ? item.construtoraId : (construtoraId || null),
    apelidos: item ? item.apelidos.join(', ') : '',
    ativo: item ? item.ativo : true
  };
  vcadUi.salvando = false;
  vcadRender();
  setTimeout(() => document.getElementById('vcad-m-nome')?.focus(), 50);
}

function vcadFecharModal() {
  vcadUi.modal = null;
  vcadRender();
}

function vcadListaApelidos(texto) {
  return [...new Set(String(texto || '').split(',').map(vcadNomeLimpo).filter(Boolean))];
}

// Espelha na memória o que o gatilho do banco faz ao renomear.
function vcadEspelharRenomeio(tipo, item, anterior) {
  vcadVendas().forEach(v => {
    if (tipo === 'construtora' && v.construtoraId === item.id) v.construtora = item.nome;
    if (tipo === 'cca' && v.ccaId === item.id) v.cca = item.nome;
    if (tipo === 'empreendimento' && v.empreendimentoId === item.id) {
      v.produto = item.nome;
      if (anterior && anterior.construtoraId !== item.construtoraId) {
        const c = vcadPorId('construtora', item.construtoraId);
        v.construtoraId = item.construtoraId;
        if (c) v.construtora = c.nome;
      }
    }
  });
}

async function vcadSalvarModal() {
  const m = vcadUi.modal;
  if (!m || vcadUi.salvando) return;
  const nome = vcadNomeLimpo(m.nome);
  if (!nome) { vcadToast('⚠️', 'Informe o nome.'); return; }
  if (m.tipo === 'empreendimento' && !m.construtoraId) { vcadToast('⚠️', 'Escolha a construtora do empreendimento.'); return; }
  const repetido = (VCAD[m.tipo] || []).find(x => x.id !== m.id && vcadNorm(x.nome) === vcadNorm(nome)
    && (m.tipo !== 'empreendimento' || x.construtoraId === m.construtoraId));
  if (repetido) { vcadToast('⚠️', `Já existe "${repetido.nome}" no cadastro${repetido.ativo ? '' : ' (desativado)'}.`); return; }
  const payload = {
    nome,
    apelidos: vcadListaApelidos(m.apelidos).filter(a => a !== nome),
    atualizado_por: vcadUsuarioNome()
  };
  if (m.tipo === 'empreendimento') payload.construtora_id = m.construtoraId;
  if (m.id) payload.ativo = !!m.ativo;
  else payload.criado_por = vcadUsuarioNome();
  vcadUi.salvando = true;
  vcadRender();
  try {
    const tabela = VCAD_TABELAS[m.tipo];
    const consulta = m.id
      ? sb.from(tabela).update(payload).eq('id', m.id).select().single()
      : sb.from(tabela).insert(payload).select().single();
    const { data, error } = await consulta;
    if (error) throw error;
    const item = vcadMapear(data);
    const anterior = m.id ? vcadPorId(m.tipo, m.id) : null;
    VCAD[m.tipo] = (VCAD[m.tipo] || []).filter(x => x.id !== item.id).concat(item);
    vcadSalvarCache();
    if (anterior) vcadEspelharRenomeio(m.tipo, item, anterior);
    vcadUi.salvando = false;
    vcadUi.modal = null;
    vcadRender();
    vcadAtualizarTelasVendas();
    vcadToast('✅', m.id ? 'Cadastro atualizado.' : `${nome} cadastrado.`);
  } catch (err) {
    vcadUi.salvando = false;
    vcadRender();
    const msg = String(err && (err.message || err.details) || err);
    if (/duplicate|23505|unique/i.test(msg)) vcadToast('⚠️', 'Já existe um cadastro com esse nome.');
    else if (/row-level security|permission|42501/i.test(msg)) vcadToast('⚠️', 'Somente Dono e Diretor podem cadastrar.');
    else vcadToast('❌', `Não foi possível salvar: ${msg}`);
  }
}

// ── ligar nomes antigos ───────────────────────────────────────────────────
// Espelha na memória o que a função do banco faz.
function vcadEspelharLigacao(p, destino) {
  vcadVendas().forEach(v => {
    if (p.tipo === 'construtora' && !v.construtoraId && vcadNorm(v.construtora) === vcadNorm(p.nome)) {
      v.construtora = destino.nome; v.construtoraId = destino.id;
    }
    if (p.tipo === 'cca' && !v.ccaId && vcadNorm(v.cca) === vcadNorm(p.nome)) {
      v.cca = destino.nome; v.ccaId = destino.id;
    }
    if (p.tipo === 'empreendimento' && !v.empreendimentoId && vcadNorm(v.produto) === vcadNorm(p.nome)
      && vcadNorm(v.construtora) === vcadNorm(p.construtoraTexto)) {
      const c = vcadPorId('construtora', destino.construtoraId);
      v.produto = destino.nome; v.empreendimentoId = destino.id;
      if (c) { v.construtora = c.nome; v.construtoraId = c.id; }
    }
  });
  const lista = VCAD[p.tipo] || [];
  const alvo = lista.find(x => x.id === destino.id);
  if (alvo && p.nome && vcadNorm(p.nome) !== vcadNorm(alvo.nome) && !alvo.apelidos.includes(p.nome)) alvo.apelidos.push(p.nome);
}

async function vcadLigarUma(p, destinoId) {
  const destino = vcadPorId(p.tipo, destinoId);
  if (!destino) throw new Error('Escolha no cadastro para onde vai este nome.');
  const { error } = await sb.rpc('vendas_cadastros_ligar_nome', {
    p_tipo: p.tipo,
    p_nome_antigo: p.nome,
    p_construtora_antiga: p.construtoraTexto || '',
    p_destino_id: destino.id
  });
  if (error) throw error;
  vcadEspelharLigacao(p, destino);
}

async function vcadLigarPendencia(i) {
  const p = vcadUi.pendencias[i];
  if (!p) return;
  const destinoId = vcadUi.escolhas[i] !== undefined ? vcadUi.escolhas[i] : p.destino;
  if (!destinoId) { vcadToast('⚠️', 'Escolha no cadastro para onde vai este nome.'); return; }
  try {
    await vcadLigarUma(p, destinoId);
    vcadUi.escolhas = {};
    vcadSalvarCache();
    vcadRender();
    vcadAtualizarTelasVendas();
    vcadToast('✅', `${p.qtd} ${p.qtd === 1 ? 'venda ligada' : 'vendas ligadas'} ao cadastro.`);
  } catch (err) {
    vcadToast('❌', `Não foi possível ligar: ${err && err.message || err}`);
  }
}

async function vcadLigarSugeridas() {
  // Construtoras primeiro: o empreendimento depende delas.
  const lista = vcadUi.pendencias.filter(p => p.destino);
  let ok = 0;
  let vendas = 0;
  for (const tipo of ['construtora', 'empreendimento', 'cca']) {
    for (const p of lista.filter(x => x.tipo === tipo)) {
      try {
        await vcadLigarUma(p, p.destino);
        ok += 1;
        vendas += p.qtd;
      } catch (err) {
        vcadToast('❌', `Parou em ${p.nome}: ${err && err.message || err}`);
        vcadUi.escolhas = {};
        vcadRender();
        vcadAtualizarTelasVendas();
        return;
      }
    }
  }
  vcadUi.escolhas = {};
  vcadSalvarCache();
  vcadRender();
  vcadAtualizarTelasVendas();
  vcadToast('✅', `${ok} ${ok === 1 ? 'nome ligado' : 'nomes ligados'} (${vendas} vendas).`);
}

function vcadAtualizarTelasVendas() {
  if (typeof salvarLS === 'function') { try { salvarLS(); } catch (e) { /* ignora */ } }
  if (typeof renderFiltros === 'function') renderFiltros();
  if (typeof renderVList === 'function') renderVList();
  if (typeof curVId !== 'undefined' && curVId && typeof showVDetail === 'function') showVDetail(curVId);
}

// Usado no Nova venda: só Dono e Diretor veem o botão.
function vcadBotaoHtml() {
  if (!vcadPodeEditar()) return '';
  return `<button class="btn-vcad" id="btn-vcad" type="button" onclick="vcadAbrir()"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 21V5l8-3v19M12 21h8V9l-8-3"/></svg>${vcadEsc(vcadTxt('Cadastros'))}</button>`;
}

vcadLerCache();
