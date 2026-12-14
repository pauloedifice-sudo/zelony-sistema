// ════════════════════════════════════════════════════════════════════════
// EQUIPES — cadastro oficial de equipes (tabela public.equipes)
//
// Cada equipe tem número fixo, nome, unidade, UM gerente e situação
// (ativa ou encerrada). O colaborador aponta para a equipe pelo número
// (usuarios.equipe_id); o texto usuarios.equipe continua existindo e o banco
// mantém os dois iguais (gatilho), então as telas antigas seguem funcionando.
// Diretor e Dono ficam acima das equipes e não recebem equipe.
//
// A tela fica dentro do módulo Usuários (botão "Equipes"), com as mesmas
// classes ux-* e as próprias eq-*.
// ════════════════════════════════════════════════════════════════════════

let EQUIPES = [];
let equipesTabelaDisponivel = false;
let uVisaoEquipes = false;
let eqEditId = null;
let eqSalvando = false;

function eqNorm(texto) {
  return String(texto == null ? '' : texto)
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .trim().toUpperCase().replace(/\s+/g, ' ');
}

function eqIdNum(valor) {
  if (valor === null || valor === undefined || valor === '') return null;
  const n = parseInt(valor, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function mapEquipeIn(e) {
  return {
    id: eqIdNum(e && e.id),
    nome: String((e && e.nome) || '').trim(),
    unidade: String((e && e.unidade) || '').trim(),
    gerenteId: eqIdNum(e && (e.gerente_id !== undefined ? e.gerente_id : e.gerenteId)),
    ativa: !(e && e.ativa === false)
  };
}

function mapEquipeOut(e) {
  return {
    nome: String((e && e.nome) || '').trim().toUpperCase(),
    unidade: String((e && e.unidade) || '').trim(),
    gerente_id: eqIdNum(e && e.gerenteId),
    ativa: !(e && e.ativa === false)
  };
}

async function carregarEquipesSupabase() {
  try {
    const cliente = typeof sbLong !== 'undefined' ? sbLong : sb;
    const { data, error } = await cliente.from('equipes').select('id,nome,unidade,gerente_id,ativa').order('nome');
    if (error) throw error;
    EQUIPES.splice(0, EQUIPES.length, ...(data || []).map(mapEquipeIn));
    equipesTabelaDisponivel = true;
  } catch (e) {
    // Antes da migração rodar, a tabela não existe: o sistema segue com o
    // campo de equipe em texto, como sempre foi.
    equipesTabelaDisponivel = false;
    console.warn('Cadastro de equipes indisponível:', e && e.message ? e.message : e);
  }
  if (typeof zSetState === 'function') zSetState('state.data.equipes', EQUIPES);
  return EQUIPES;
}

// ── Consultas ───────────────────────────────────────────────────────────────
function equipePorId(id) {
  const alvo = eqIdNum(id);
  if (!alvo) return null;
  return EQUIPES.find(e => e.id === alvo) || null;
}

function equipePorNome(nome) {
  const alvo = eqNorm(nome);
  if (!alvo) return null;
  return EQUIPES.find(e => eqNorm(e.nome) === alvo) || null;
}

function usuarioAcimaDasEquipes(usuarioOuPerfil) {
  const perfil = typeof usuarioOuPerfil === 'string' ? usuarioOuPerfil : (usuarioOuPerfil && usuarioOuPerfil.perfil);
  const papel = typeof getPerfil === 'function' ? getPerfil(perfil) : String(perfil || '').toLowerCase();
  return papel === 'dir' || papel === 'dono';
}

// Equipe gravada na venda (equipe do dia em que foi lançada). Vazio quando
// a venda ainda não tem o número da equipe: aí as telas usam o jeito antigo.
function equipeDaVenda(v) {
  return v ? equipePorId(v.equipeId) : null;
}

function equipeNomeDaVenda(v) {
  const eq = equipeDaVenda(v);
  return eq ? eq.nome : '';
}

function equipeDoUsuario(u) {
  if (!u) return null;
  return equipePorId(u.equipeId) || equipePorNome(u.equipe);
}

function equipeIdDoUsuario(u) {
  const eq = equipeDoUsuario(u);
  return eq ? eq.id : null;
}

function eqUsuarioAtivo(u) {
  return typeof usuarioEstaAtivo === 'function'
    ? usuarioEstaAtivo(u)
    : String((u && u.status) || 'Ativo') === 'Ativo';
}

function eqPapel(u) {
  return typeof getPerfil === 'function' ? getPerfil(u && u.perfil) : String((u && u.perfil) || '').toLowerCase();
}

function equipeMembros(eq, opcoes = {}) {
  if (!eq) return [];
  const lista = typeof USUARIOS !== 'undefined' && Array.isArray(USUARIOS) ? USUARIOS : [];
  return lista.filter(u => {
    if (usuarioAcimaDasEquipes(u)) return false;
    const pertence = u.equipeId != null ? eqIdNum(u.equipeId) === eq.id : eqNorm(u.equipe) === eqNorm(eq.nome);
    if (!pertence) return false;
    return opcoes.todos ? true : eqUsuarioAtivo(u);
  });
}

function equipeGerente(eq) {
  if (!eq || !eq.gerenteId || typeof USUARIOS === 'undefined') return null;
  return USUARIOS.find(u => eqIdNum(u.id) === eq.gerenteId) || null;
}

function equipeCapitaes(eq) {
  return equipeMembros(eq).filter(u => eqPapel(u) === 'cap');
}

function equipeLideradaPor(usuario) {
  const id = eqIdNum(usuario && usuario.id);
  if (!id) return null;
  return EQUIPES.find(e => e.ativa && e.gerenteId === id) || null;
}

// Equipe gravada na venda no dia em que ela é lançada: a equipe que o
// gerente da venda lidera; se ele não lidera nenhuma, a equipe dele; por
// último, a equipe do corretor.
function equipeIdDaVenda(gerenteUsuario, corretorUsuario) {
  if (!equipesTabelaDisponivel) return null;
  let eq = equipeLideradaPor(gerenteUsuario) || (gerenteUsuario && !usuarioAcimaDasEquipes(gerenteUsuario) ? equipeDoUsuario(gerenteUsuario) : null);
  if (!eq && corretorUsuario) eq = equipeDoUsuario(corretorUsuario);
  return eq ? eq.id : null;
}

function equipesAtivasOrdenadas() {
  return EQUIPES.filter(e => e.ativa).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

// Nomes de equipe para listas, mesmo antes da migração (texto dos cadastros).
function equipesNomesParaLista() {
  if (equipesTabelaDisponivel) return equipesAtivasOrdenadas().map(e => e.nome);
  const lista = typeof USUARIOS !== 'undefined' && Array.isArray(USUARIOS) ? USUARIOS : [];
  return [...new Set(lista.filter(u => eqUsuarioAtivo(u)).map(u => String(u.equipe || '').trim()).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

// ── Campo "Equipe" nos formulários ──────────────────────────────────────────
// Com o cadastro de equipes ativo, o valor de cada opção é o número da
// equipe; antes da migração, é o próprio nome (como sempre foi).
function eqOpcoesSelectHtml(valorAtual, opcoes = {}) {
  const esc = typeof zUiHtml === 'function' ? zUiHtml : (v => String(v == null ? '' : v));
  const vazio = `<option value="">${esc(opcoes.rotuloVazio || 'Sem equipe')}</option>`;
  if (equipesTabelaDisponivel && !opcoes.porNome) {
    const atual = equipePorId(valorAtual);
    const lista = equipesAtivasOrdenadas();
    if (atual && !atual.ativa) lista.push(atual);
    return vazio + lista.map(e => `<option value="${e.id}" ${atual && atual.id === e.id ? 'selected' : ''}>${esc(e.nome)}${e.ativa ? '' : esc(' (encerrada)')}</option>`).join('');
  }
  const nomes = equipesNomesParaLista();
  const atualNome = String(valorAtual || '').trim();
  if (atualNome && !nomes.some(n => eqNorm(n) === eqNorm(atualNome))) nomes.push(atualNome);
  return vazio + nomes.map(n => `<option value="${esc(n)}" ${eqNorm(n) === eqNorm(atualNome) ? 'selected' : ''}>${esc(n)}</option>`).join('');
}

function usuarioPreencherCampoEquipe(u) {
  const el = document.getElementById('mu-equipe');
  if (!el) return;
  const valor = equipesTabelaDisponivel ? equipeIdDoUsuario(u) : (u && u.equipe) || '';
  el.innerHTML = eqOpcoesSelectHtml(valor);
  el.value = valor == null ? '' : String(valor);
  usuarioAtualizarCampoEquipe();
}

function usuarioAtualizarCampoEquipe() {
  const el = document.getElementById('mu-equipe');
  const hint = document.getElementById('mu-equipe-hint');
  const perfilEl = document.getElementById('mu-perfil');
  if (!el) return;
  const acima = usuarioAcimaDasEquipes(perfilEl ? perfilEl.value : '');
  const bloqueadoPorModo = el.dataset.autoAtendimento === '1';
  el.disabled = acima || bloqueadoPorModo;
  if (hint) {
    hint.textContent = acima
      ? zUiText('Diretor e Dono ficam acima de todas as equipes.')
      : equipesTabelaDisponivel
        ? zUiText('Escolha da lista. Para criar ou renomear, use o botão Equipes.')
        : '';
    hint.style.display = hint.textContent ? 'block' : 'none';
  }
}

// Lê o campo e devolve { equipe, equipeId } para o cadastro.
function usuarioLerCampoEquipe() {
  const el = document.getElementById('mu-equipe');
  const valor = el ? String(el.value || '').trim() : '';
  if (!equipesTabelaDisponivel) return { equipe: valor };
  const eq = equipePorId(valor);
  return { equipe: eq ? eq.nome : '', equipeId: eq ? eq.id : null };
}

// Regra: cada equipe tem um único gerente. Devolve a mensagem de bloqueio
// (ou '') antes de salvar um Gerente numa equipe.
function usuarioConflitoGerenteEquipe(usuarioId, perfil, equipeId) {
  if (!equipesTabelaDisponivel) return '';
  const papel = typeof getPerfil === 'function' ? getPerfil(perfil) : '';
  if (papel !== 'ger') return '';
  const eq = equipePorId(equipeId);
  if (!eq || !eq.gerenteId || eq.gerenteId === eqIdNum(usuarioId)) return '';
  const atual = equipeGerente(eq);
  if (!atual || !eqUsuarioAtivo(atual)) return '';
  return `A equipe ${eq.nome} já tem gerente (${atual.nome}). Cada equipe tem um gerente só: troque o gerente no botão Equipes.`;
}

// Depois de salvar um colaborador: se ele é Gerente e a equipe está sem
// gerente ativo, ele passa a ser o gerente; se saiu da equipe que liderava,
// a equipe fica sem gerente.
async function usuarioSincronizarGerenciaEquipe(usuario, usuarioAnterior) {
  if (!equipesTabelaDisponivel || !usuario) return;
  const id = eqIdNum(usuario.id);
  if (!id) return;
  const papel = eqPapel(usuario);
  const novaEq = equipePorId(usuario.equipeId);
  const alteracoes = [];
  EQUIPES.forEach(eq => {
    if (eq.gerenteId === id && (!novaEq || novaEq.id !== eq.id || papel !== 'ger')) {
      alteracoes.push({ ...eq, gerenteId: null });
    }
  });
  if (novaEq && novaEq.ativa && papel === 'ger' && novaEq.gerenteId !== id) {
    const atual = equipeGerente(novaEq);
    if (!atual || !eqUsuarioAtivo(atual)) alteracoes.push({ ...novaEq, gerenteId: id });
  }
  for (const eq of alteracoes) {
    try { await dbSalvarEquipe(eq, eq.id); } catch (e) { console.warn('Não foi possível atualizar o gerente da equipe:', e); }
  }
}

// ── Gravação ────────────────────────────────────────────────────────────────
async function dbSalvarEquipe(eq, id) {
  if (typeof appExigirModoOnline === 'function') appExigirModoOnline({ avisar: false, erro: 'Modo consulta local ativo para equipes.' });
  const payload = mapEquipeOut(eq);
  const consulta = id
    ? sb.from('equipes').update(payload).eq('id', id).select('id,nome,unidade,gerente_id,ativa').single()
    : sb.from('equipes').insert(payload).select('id,nome,unidade,gerente_id,ativa').single();
  const { data, error } = await consulta;
  if (error) throw error;
  const salvo = mapEquipeIn(data || {});
  const idx = EQUIPES.findIndex(e => e.id === salvo.id);
  const anterior = idx >= 0 ? EQUIPES[idx] : null;
  if (idx >= 0) EQUIPES[idx] = salvo; else EQUIPES.push(salvo);
  // O banco já renomeia o texto da equipe nos cadastros; aqui só espelhamos.
  if (anterior && anterior.nome !== salvo.nome && typeof USUARIOS !== 'undefined') {
    USUARIOS.forEach(u => { if (eqIdNum(u.equipeId) === salvo.id) u.equipe = salvo.nome; });
  }
  if (typeof zSetState === 'function') zSetState('state.data.equipes', EQUIPES);
  return salvo;
}

// ── Tela ────────────────────────────────────────────────────────────────────
function abrirPainelEquipes() {
  uVisaoEquipes = true;
  renderUsuarios();
  if (!equipesTabelaDisponivel) carregarEquipesSupabase().then(() => { if (uVisaoEquipes) renderUsuarios(); });
}

function fecharPainelEquipes() {
  uVisaoEquipes = false;
  renderUsuarios();
}

function eqPrimeiroNome(nome) {
  return String(nome || '').trim().split(/\s+/).slice(0, 2).join(' ');
}

function eqHtmlCard(eq) {
  const esc = zUiHtml;
  const membros = equipeMembros(eq);
  const gerente = equipeGerente(eq);
  const gerenteAtivo = gerente && eqUsuarioAtivo(gerente);
  const capitaes = equipeCapitaes(eq);
  const corretores = membros.filter(u => eqPapel(u) === 'cor');
  const mostrar = corretores.slice(0, 10);
  const resto = corretores.length - mostrar.length;
  const gerenteHtml = gerente
    ? `<b>${esc(gerente.nome)}</b>${gerenteAtivo ? '' : ` <em class="eq-alerta">${zUiText('(inativo)')}</em>`}`
    : `<b class="eq-alerta">${zUiText('Sem gerente')}</b>`;
  return `<div class="eq-card ${eq.ativa ? '' : 'off'}">
    <div class="eq-top">
      <div class="eq-tit">
        <div class="eq-nome">${esc(eq.nome)}</div>
        <div class="eq-sub">${esc(eq.unidade || 'Sem unidade')} ${zUiText('·')} ${membros.length} ${zUiText(membros.length === 1 ? 'ativo' : 'ativos')}${eq.ativa ? '' : ` ${zUiText('·')} ${zUiText('encerrada')}`}</div>
      </div>
      <button class="ux-btn ux-ic" type="button" title="${zUiText('Editar equipe')}" onclick="abrirModalEquipe(${eq.id})">${uxIcone('edit', 's')}</button>
    </div>
    <div class="eq-papel"><span>${zUiText('Gerente')}</span><div>${gerenteHtml}</div></div>
    <div class="eq-papel"><span>${zUiText(capitaes.length > 1 ? 'Capitães' : 'Capitão')}</span><div>${capitaes.length ? capitaes.map(c => `<b>${esc(c.nome)}</b>`).join(', ') : `<i class="ux-falta">${zUiText('Nenhum')}</i>`}</div></div>
    <div class="eq-papel"><span>${zUiText('Corretores')}</span><div class="eq-chips">${mostrar.length ? mostrar.map(c => `<i class="eq-chip">${esc(eqPrimeiroNome(c.nome))}</i>`).join('') + (resto > 0 ? `<i class="eq-chip mais">+${resto}</i>` : '') : `<i class="ux-falta">${zUiText('Nenhum ativo')}</i>`}</div></div>
  </div>`;
}

function eqStat(rotulo, valor, icone, cls) {
  return `<div class="ux-stat eq-stat ${cls}">
    <span class="ux-stat-ic">${uxIcone(icone)}</span>
    <span class="ux-stat-tx"><b>${valor}</b><small>${zUiText(rotulo)}</small></span>
  </div>`;
}

function eqHtmlPainel() {
  const esc = zUiHtml;
  const ativas = equipesAtivasOrdenadas();
  const encerradas = EQUIPES.filter(e => !e.ativa).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const semGerente = ativas.filter(e => { const g = equipeGerente(e); return !g || !eqUsuarioAtivo(g); }).length;
  const emEquipe = ativas.reduce((acc, e) => acc + equipeMembros(e).length, 0);
  const lista = typeof USUARIOS !== 'undefined' ? USUARIOS : [];
  const semEquipe = lista.filter(u => eqUsuarioAtivo(u) && !usuarioAcimaDasEquipes(u) && ['cor', 'cap', 'ger'].includes(eqPapel(u)) && !equipeDoUsuario(u)).length;
  const aviso = !equipesTabelaDisponivel
    ? `<div class="ux-card eq-aviso">${uxIcone('alert', 's')}<span>${zUiText('O cadastro de equipes ainda não foi ativado no banco. Enquanto isso, as equipes continuam vindo do campo de texto de cada colaborador.')}</span></div>`
    : '';
  return `<div class="ux-wrap">
    <div class="ux-hero">
      <div class="ux-hero-top">
        <div>
          <div class="ux-kick">${zUiText('Equipe e acessos')}</div>
          <div class="ux-h1">${zUiText('Equipes')}</div>
        </div>
        <div class="ux-hero-acoes">
          <button class="ux-btn ux-btn-ghost" onclick="fecharPainelEquipes()">${uxIcone('users', 's')}<span>${zUiText('Voltar aos usuários')}</span></button>
          ${equipesTabelaDisponivel ? `<button class="ux-btn ux-btn-gold" onclick="abrirModalEquipe(null)">${uxIcone('plus', 's')}<span>${zUiText('Nova equipe')}</span></button>` : ''}
        </div>
      </div>
      <div class="ux-stats">
        ${eqStat('Equipes ativas', ativas.length, 'users', 'tot')}
        ${eqStat('Pessoas em equipes', emEquipe, 'check', 'ok')}
        ${eqStat('Sem gerente ativo', semGerente, 'alert', 'pend')}
        ${eqStat('Ativos sem equipe', semEquipe, 'pause', 'off')}
      </div>
    </div>
    ${aviso}
    <div class="eq-nota">${zUiText('Diretor e Dono ficam acima de todas as equipes. Capitães e corretores entram numa equipe pelo cadastro de cada pessoa (campo Equipe). Cada equipe tem um gerente só.')}</div>
    <div class="eq-grid">${ativas.map(eqHtmlCard).join('') || `<div class="ux-card eq-vazio">${zUiText('Nenhuma equipe ativa.')}</div>`}</div>
    ${encerradas.length ? `<details class="ux-card eq-encerradas">
      <summary>${zUiText('Equipes encerradas')} <b>${encerradas.length}</b></summary>
      <div class="eq-grid">${encerradas.map(eqHtmlCard).join('')}</div>
    </details>` : ''}
  </div>`;
}

// ── Janela de criar/editar ─────────────────────────────────────────────────
function eqOpcoesGerenteHtml(eq) {
  const esc = zUiHtml;
  const lista = (typeof USUARIOS !== 'undefined' ? USUARIOS : [])
    .filter(u => ['ger', 'dono'].includes(eqPapel(u)) && (eqUsuarioAtivo(u) || (eq && eq.gerenteId === eqIdNum(u.id))))
    .sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
  return `<option value="">${esc('Sem gerente')}</option>` + lista.map(u => {
    const lidera = EQUIPES.find(e => e.ativa && e.gerenteId === eqIdNum(u.id) && (!eq || e.id !== eq.id));
    const extra = lidera ? ` — ${zUiText('gerente da')} ${lidera.nome}` : (eqUsuarioAtivo(u) ? '' : ` (${zUiText('inativo')})`);
    return `<option value="${esc(u.id)}" ${eq && eq.gerenteId === eqIdNum(u.id) ? 'selected' : ''}>${esc(u.nome + extra)}</option>`;
  }).join('');
}

function abrirModalEquipe(id) {
  if (typeof usuarioPodeGerirEquipe === 'function' && !usuarioPodeGerirEquipe()) {
    showToast(zUiText('🔒'), zUiText('Sem permissão para alterar equipes.'));
    return;
  }
  if (!equipesTabelaDisponivel) {
    showToast(zUiText('⚠️'), zUiText('O cadastro de equipes ainda não foi ativado no banco.'));
    return;
  }
  const eq = id ? equipePorId(id) : null;
  eqEditId = eq ? eq.id : null;
  document.getElementById('eq-titulo').textContent = zUiText(eq ? `Editar equipe ${eq.nome}` : 'Nova equipe');
  document.getElementById('eq-nome').value = eq ? eq.nome : '';
  document.getElementById('eq-unidade').value = eq ? eq.unidade : '';
  document.getElementById('eq-gerente').innerHTML = eqOpcoesGerenteHtml(eq);
  document.getElementById('eq-ativa').checked = eq ? eq.ativa : true;
  const membros = eq ? equipeMembros(eq) : [];
  const info = document.getElementById('eq-info');
  if (info) {
    info.textContent = eq
      ? zUiText(`${membros.length} ${membros.length === 1 ? 'colaborador ativo' : 'colaboradores ativos'} nesta equipe. Renomear aqui atualiza o nome no cadastro de todos eles.`)
      : zUiText('Depois de criar, coloque os capitães e corretores na equipe pelo cadastro de cada pessoa.');
  }
  eqSetSalvando(false);
  document.getElementById('m-equipe').classList.add('show');
  setTimeout(() => { const el = document.getElementById('eq-nome'); if (el) el.focus(); }, 80);
}

function fecharModalEquipe() {
  if (eqSalvando) return;
  document.getElementById('m-equipe').classList.remove('show');
  eqEditId = null;
}

function eqSetSalvando(valor) {
  eqSalvando = !!valor;
  ['eq-nome', 'eq-unidade', 'eq-gerente', 'eq-ativa'].forEach(id => { const el = document.getElementById(id); if (el) el.disabled = eqSalvando; });
  const btn = document.getElementById('eq-save-btn');
  if (btn) { btn.disabled = eqSalvando; btn.textContent = zUiText(eqSalvando ? 'Salvando...' : '✓ Salvar equipe'); }
}

// Validação pura (testável): devolve a mensagem de erro ou ''.
function eqValidarEquipe(dados, idAtual) {
  const nome = String(dados.nome || '').trim();
  if (!nome) return 'Informe o nome da equipe.';
  const dup = EQUIPES.find(e => e.id !== idAtual && eqNorm(e.nome) === eqNorm(nome));
  if (dup) return `Já existe a equipe ${dup.nome}${dup.ativa ? '' : ' (encerrada). Reative-a em vez de criar outra'}.`;
  if (dados.gerenteId && dados.ativa) {
    const outra = EQUIPES.find(e => e.id !== idAtual && e.ativa && e.gerenteId === dados.gerenteId);
    if (outra) return `Essa pessoa já é gerente da equipe ${outra.nome}. Cada gerente lidera uma equipe só.`;
  }
  if (idAtual && !dados.ativa) {
    const eq = equipePorId(idAtual);
    const ativos = eq ? equipeMembros(eq).length : 0;
    if (ativos > 0) return `A equipe ainda tem ${ativos} ${ativos === 1 ? 'colaborador ativo' : 'colaboradores ativos'}. Mude-os de equipe antes de encerrar.`;
  }
  return '';
}

async function salvarEquipe() {
  if (eqSalvando) return;
  if (typeof appPodePersistirNoSupabase === 'function' && !appPodePersistirNoSupabase({ mensagem: 'Sem conexão com o Supabase. Equipes não podem ser alteradas no modo consulta.' })) return;
  const dados = {
    nome: document.getElementById('eq-nome').value.trim().toUpperCase().replace(/\s+/g, ' '),
    unidade: document.getElementById('eq-unidade').value,
    gerenteId: eqIdNum(document.getElementById('eq-gerente').value),
    ativa: document.getElementById('eq-ativa').checked
  };
  const erro = eqValidarEquipe(dados, eqEditId);
  if (erro) { showToast(zUiText('⚠️'), zUiText(erro)); return; }
  const eraEdicao = !!eqEditId;
  eqSetSalvando(true);
  try {
    const salvo = await dbSalvarEquipe(dados, eqEditId);
    // O gerente escolhido passa a fazer parte da equipe (dono não muda).
    const gerente = equipeGerente(salvo);
    if (gerente && !usuarioAcimaDasEquipes(gerente) && eqIdNum(gerente.equipeId) !== salvo.id) {
      const anterior = gerente.equipe;
      gerente.equipeId = salvo.id;
      gerente.equipe = salvo.nome;
      if (typeof usuarioRegistrarMudancaEquipe === 'function') {
        usuarioRegistrarMudancaEquipe(gerente, anterior, salvo.nome, {
          por: usuarioLogado ? String(usuarioLogado.nome || '').split(' ')[0] : 'Sistema',
          origem: 'equipes'
        });
      }
      await dbSalvarUsuario(gerente, gerente.id);
    }
    eqSetSalvando(false);
    fecharModalEquipe();
    if (typeof salvarLS === 'function') salvarLS();
    renderUsuarios();
    showToast(zUiText('✅'), zUiText(eraEdicao ? 'Equipe atualizada.' : 'Equipe criada.'));
  } catch (e) {
    eqSetSalvando(false);
    console.error('Erro ao salvar equipe:', e);
    const msg = String(e && e.message || '');
    showToast(zUiText('❌'), zUiText(/equipes_gerente_unico/.test(msg)
      ? 'Essa pessoa já é gerente de outra equipe ativa.'
      : /equipes_nome_unico/.test(msg) ? 'Já existe uma equipe com esse nome.' : 'Não foi possível salvar a equipe. Tente novamente.'));
  }
}
