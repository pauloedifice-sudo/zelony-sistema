// AUTH
// Login, sessao, permissoes, troca de role e navegacao entre modulos

let role = 'cor';
let usuarioLogado = null;
const SENHAS_INDIVIDUAIS = {};
try { localStorage.removeItem('zel_senhas'); } catch (e) {}
zSetState('state.auth.role', role);
zSetState('state.auth.usuarioLogado', usuarioLogado);
zSetState('state.auth.senhasIndividuais', SENHAS_INDIVIDUAIS);

// Restricao temporaria pedida pelo diretor em 26/11/2026: o modulo de
// Agendamentos fica disponivel somente para o perfil Dono, nos demais
// perfis o item some do menu e a navegacao direta fica bloqueada. Para
// liberar de volta para todos, e so acrescentar os perfis desejados
// nesta lista (ex: ['dono','dir','ger','cap','cor','fin','rh']).
const AG_PERFIS_PERMITIDOS_AGENDAMENTOS = ['dono'];

// Conta de ATO (conta separada dos ATOs dos clientes): Dono, Financeiro e Diretor.
const CONTA_ATO_PERFIS_PERMITIDOS = ['dono','fin','dir'];
// Reembolsos de ATO: mesmos perfis da Conta de ATO (o Diretor programa reembolsos por la).
const REEMBOLSOS_ATO_PERFIS_PERMITIDOS = ['dono','fin','dir'];

const RD = {
  dono: { av:'DO',  nome:'Dono',       role:'Dono'           },
  fin:  { av:'FI',  nome:'Financeiro', role:'Master / Admin' },
  cor:  { av:'COR', nome:'Corretor',   role:'Corretor'       },
  cap:  { av:'CAP', nome:'Capitao',    role:'Capitao'        },
  ger:  { av:'GER', nome:'Gerente',    role:'Gerente'        },
  dir:  { av:'PE',  nome:'Paulo',      role:'Diretor'        },
  rh:   { av:'GI',  nome:'Giovana',    role:'RH'             }
};

function getPerfil(p) {
  if (!p) return 'cor';
  const bruto = zUiText(String(p)).trim();
  const normalizado = bruto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  const MAP = {
    dono:'dono',
    corretor:'cor',
    capitao:'cap',
    gerente:'ger',
    diretor:'dir',
    financeiro:'fin',
    rh:'rh'
  };
  return MAP[normalizado] || 'cor';
}

function usuarioStatusNormalizado(usuario) {
  const bruto = zUiText(String((usuario && usuario.status) || 'Ativo')).trim().toLowerCase();
  if (bruto === 'pendente') return 'Pendente';
  if (bruto === 'inativo') return 'Inativo';
  return 'Ativo';
}

function usuarioEstaAtivo(usuario) {
  return usuarioStatusNormalizado(usuario) === 'Ativo';
}

function usuarioPodeEntrarNoSistema(usuario) {
  return usuarioEstaAtivo(usuario);
}

function mostrarTelaLogin() {
  const ls = document.getElementById('login-screen');
  if (!ls) return;
  ls.style.display = 'flex';
  ls.classList.remove('hidden');
}

function ocultarTelaLogin() {
  const ls = document.getElementById('login-screen');
  if (!ls) return;
  ls.classList.add('hidden');
}

function forcarDashboardInicial() {
  curVId = null;
  zSetState('state.ui.curVId', curVId);
  const btnDashboard = document.getElementById('sb-dashboard');
  if (typeof setMod === 'function') {
    setMod('dashboard', btnDashboard || undefined);
    return;
  }
  ['carteira','vendas','dashboard','rh','agendamentos','envios','trein','documentos','proc','usuarios','financeiro','reembolsos-ato','folha-pagamento','conta-ato','financas-pessoais','crm','marketing','ia','configuracoes']
    .forEach(x => document.getElementById('mod-' + x)?.classList.add('hidden'));
  document.getElementById('mod-dashboard')?.classList.remove('hidden');
  document.querySelectorAll('.sb-item').forEach(t => t.classList.remove('active'));
  if (btnDashboard) btnDashboard.classList.add('active');
  const titulo = document.getElementById('pg-title');
  if (titulo) titulo.textContent = zUiText('Dashboard');
}

function aplicarSessaoUsuario(usuario) {
  usuarioLogado = usuario;
  const rv = getPerfil(usuario.perfil);
  RD[rv] = {
    av: ini(usuario.nome),
    nome: usuario.nome.split(' ')[0],
    role: usuario.perfil + (usuario.unidade && usuario.unidade !== 'Ambas' ? ' · ' + usuario.unidade : '')
  };
  role = rv;
  zSetState('state.auth.role', role);
  zSetState('state.auth.usuarioLogado', usuarioLogado);
  atualizarTopbar(usuario, rv);
  if (typeof zAplicarTemaDoUsuario === 'function') zAplicarTemaDoUsuario();
  return rv;
}

function sistemaTemDadosConsultaveis() {
  return !!(
    (typeof VENDAS !== 'undefined' && Array.isArray(VENDAS) && VENDAS.length) ||
    (typeof TREIN !== 'undefined' && Array.isArray(TREIN) && TREIN.length) ||
    (typeof DOCUMENTOS !== 'undefined' && Array.isArray(DOCUMENTOS) && DOCUMENTOS.length) ||
    (typeof AGENDAMENTOS !== 'undefined' && Array.isArray(AGENDAMENTOS) && AGENDAMENTOS.length) ||
    (typeof FINANCEIRO_LANCAMENTOS !== 'undefined' && Array.isArray(FINANCEIRO_LANCAMENTOS) && FINANCEIRO_LANCAMENTOS.length)
  );
}

// LOGIN
function fazerLogin() {
  const email = document.getElementById('lg-email').value.trim().toLowerCase();
  const senha = document.getElementById('lg-senha').value;
  const btn   = document.getElementById('lg-btn');
  const errEl = document.getElementById('lg-error');
  errEl.classList.remove('show');

  if (!email || !senha) {
    document.getElementById('lg-error-msg').textContent = zUiText('Preencha e-mail e senha.');
    errEl.classList.add('show'); return;
  }

  btn.classList.add('loading'); btn.textContent = zUiText('Verificando...');

  setTimeout(async () => {
    const resetBtn = () => { btn.classList.remove('loading'); btn.textContent = zUiText('Entrar no sistema'); };
    const showErr = (msg) => { document.getElementById('lg-error-msg').textContent = zUiText(msg); errEl.classList.add('show'); resetBtn(); };

    // Checagem segura: confere se o e-mail existe e o status da conta sem
    // baixar a lista completa de usuarios (que agora só carrega DEPOIS do
    // login de verdade, mais abaixo).
    let checagem;
    try {
      checagem = await dbVerificarEmailLoginSeguro(email);
    } catch (erroChecagem) {
      return showErr('Nao foi possivel verificar o e-mail agora. Tente novamente em instantes.');
    }

    if (!checagem.existe) return showErr('E-mail nao cadastrado no sistema.');

    const st = usuarioStatusNormalizado({ status: checagem.status });
    if (st === 'Pendente') return showErr('Cadastro pendente. Verifique o e-mail de convite para completar.');
    if (st === 'Inativo')  return showErr('Conta inativa. Entre em contato com o administrador.');

    if (typeof usuarioSelfServiceEmitirSessao !== 'function') {
      return showErr('Servico de autenticacao indisponivel no momento. Tente novamente em instantes.');
    }
    try {
      await usuarioSelfServiceEmitirSessao(email, senha);
    } catch (erroSenha) {
      document.getElementById('lg-senha').value = '';
      document.getElementById('lg-senha').focus();
      return showErr((erroSenha && erroSenha.message) || 'Senha incorreta. Tente novamente.');
    }

    // Só agora, com sessao de verdade, carregamos a lista completa de
    // usuarios (antes isso acontecia ANTES do login, exposto a qualquer
    // visitante sem conta).
    try {
      await carregarCredenciaisDB();
    } catch (erroCredenciais) {
      if (typeof pfLimpar === 'function') pfLimpar();
      if (typeof crmLimpar === 'function') crmLimpar();
  if (typeof usuarioSelfServiceEncerrarSessao === 'function') usuarioSelfServiceEncerrarSessao();
      return showErr('Nao foi possivel carregar os dados do sistema. Tente novamente em instantes.');
    }
    const usuario = USUARIOS.find(u => u.email.toLowerCase() === email);
    if (!usuario) {
      if (typeof usuarioSelfServiceEncerrarSessao === 'function') usuarioSelfServiceEncerrarSessao();
      return showErr('Nao foi possivel carregar seus dados. Tente novamente em instantes.');
    }

    aplicarSessaoUsuario(usuario);
    btn.textContent = zUiText('Carregando sistema...');

    try {
      const cargaOk = typeof carregarDadosAposAutenticacao === 'function'
        ? await carregarDadosAposAutenticacao({ silencioso: true, renderizar: false, maxTentativas: 2, timeoutMs: 45000 })
        : true;
      if (!cargaOk && !sistemaTemDadosConsultaveis()) {
        localStorage.removeItem('zel_sessao');
        usuarioLogado = null;
        role = 'cor';
        zSetState('state.auth.role', role);
        zSetState('state.auth.usuarioLogado', usuarioLogado);
        return showErr('Nao foi possivel carregar os dados do sistema. Tente novamente em instantes.');
      }
    } catch (erroCarga) {
      localStorage.removeItem('zel_sessao');
      usuarioLogado = null;
      role = 'cor';
      zSetState('state.auth.role', role);
      zSetState('state.auth.usuarioLogado', usuarioLogado);
      return showErr('Nao foi possivel carregar os dados do sistema. Tente novamente em instantes.');
    }

    if (typeof iniciarApp === 'function') iniciarApp();
    forcarDashboardInicial();
    ocultarTelaLogin();
    atualizarBadgeNotificacoes();
    if (typeof iniciarMonitorTratativaAgendamento === 'function') iniciarMonitorTratativaAgendamento();
    resetBtn();
    showToast(zUiText('👋'), zUiText(`Bem-vindo(a), ${usuario.nome.split(' ')[0]}!`));
  }, 800);
}

function fazerLogout() {
  usuarioLogado = null;
  role = 'cor';
  curVId = null;
  zSetState('state.auth.role', role);
  zSetState('state.ui.curVId', curVId);
  zSetState('state.auth.usuarioLogado', usuarioLogado);
  if (typeof usuarioSelfServiceEncerrarSessao === 'function') usuarioSelfServiceEncerrarSessao();
  localStorage.removeItem('zel_sessao');
  localStorage.removeItem('zel_ultimo_modulo');
  atualizarBadgeNotificacoes();
  if (typeof encerrarMonitorTratativaAgendamento === 'function') encerrarMonitorTratativaAgendamento();
  if (typeof limparDetalheVenda === 'function') limparDetalheVenda();
  forcarDashboardInicial();
  mostrarTelaLogin();
  document.getElementById('lg-email').value = '';
  document.getElementById('lg-senha').value = '';
  document.getElementById('lg-error').classList.remove('show');
  setTimeout(() => document.getElementById('lg-email').focus(), 100);
}

function limparSessaoLocal() {
  localStorage.removeItem('zel_sessao');
  localStorage.removeItem('zel_ultimo_modulo');
  usuarioLogado = null;
  role = 'cor';
  zSetState('state.auth.role', role);
  zSetState('state.auth.usuarioLogado', usuarioLogado);
  if (typeof usuarioSelfServiceLimparSessao === 'function') usuarioSelfServiceLimparSessao();
  forcarDashboardInicial();
  return false;
}

// Restaura a sessao real do Supabase Auth ao recarregar a pagina (F5), em vez
// de sempre forcar a tela de login de novo. So considera a sessao valida se o
// Supabase ainda reconhecer o token (sb.auth.getSession) e o usuario
// continuar cadastrado e ativo; caso contrario, cai no mesmo fluxo de sempre
// (limpa tudo e mostra o login).
async function restaurarSessao() {
  try {
    const { data } = await sb.auth.getSession();
    const sessao = data && data.session;
    const email = sessao && sessao.user && sessao.user.email
      ? String(sessao.user.email).trim().toLowerCase()
      : '';
    if (!sessao || !email) return limparSessaoLocal();

    if (typeof usuarioSelfServiceSincronizarSessaoLonga === 'function') {
      await usuarioSelfServiceSincronizarSessaoLonga(sessao);
    }
    if (typeof carregarCredenciaisDB === 'function') {
      await carregarCredenciaisDB();
    }

    const usuario = (typeof USUARIOS !== 'undefined' ? USUARIOS : [])
      .find(u => u.email.toLowerCase() === email);
    if (!usuario || !usuarioPodeEntrarNoSistema(usuario)) {
      if (typeof usuarioSelfServiceEncerrarSessao === 'function') await usuarioSelfServiceEncerrarSessao();
      return limparSessaoLocal();
    }

    aplicarSessaoUsuario(usuario);
    return true;
  } catch (e) {
    console.warn('Nao foi possivel restaurar a sessao existente:', e && e.message);
    return limparSessaoLocal();
  }
}

// Depois que a sessao e os dados sao restaurados, volta para o mesmo modulo
// (pagina) em que o usuario estava antes de atualizar a pagina, em vez de
// sempre cair no Dashboard. Se o modulo salvo nao existir mais ou o perfil
// atual nao tiver acesso a ele, o setMod() abaixo ja bloqueia com seguranca.
function restaurarModuloAtual() {
  let m = '';
  try { m = localStorage.getItem('zel_ultimo_modulo') || ''; } catch (e) { m = ''; }
  if (!m || m === 'dashboard') return;
  if (!document.getElementById('mod-' + m)) return;
  const el = document.querySelector(`.sb-item[onclick*="setMod('${m}'"]`);
  if (typeof setMod === 'function') setMod(m, el || undefined);
}

function toggleSenha() {
  const inp = document.getElementById('lg-senha');
  const btn = document.getElementById('lg-toggle');
  if (inp.type === 'password') { inp.type = 'text'; btn.textContent = zUiText('🙈'); }
  else { inp.type = 'password'; btn.textContent = zUiText('👁'); }
}

// TOPBAR
function atualizarTopbar(usuario, rv) {
  const nome = usuario.nome.split(' ')[0];
  const perfil = usuario.perfil + (usuario.unidade && usuario.unidade !== 'Ambas' ? ' · ' + usuario.unidade : '');
  document.getElementById('tb-user-avatar').textContent       = ini(usuario.nome);
  document.getElementById('tb-user-nome').textContent         = zUiText(nome);
  document.getElementById('tb-user-perfil-badge').textContent = zUiText(perfil);
  const sel = document.getElementById('role-sel');
  sel.style.display = rv === 'dono' ? 'block' : 'none';
  if (rv === 'dono') sel.value = rv;
  const selMobile = document.getElementById('role-sel-mobile');
  if (selMobile) {
    selMobile.style.display = rv === 'dono' ? 'block' : 'none';
    if (rv === 'dono') selMobile.value = rv;
  }
  const sbFin = document.getElementById('sb-financeiro');
  if (sbFin) sbFin.style.display = ['dono','fin','dir'].includes(rv) ? 'flex' : 'none';
  const sbReembolsosAto = document.getElementById('sb-reembolsos-ato');
  if (sbReembolsosAto) sbReembolsosAto.style.display = REEMBOLSOS_ATO_PERFIS_PERMITIDOS.includes(rv) ? 'flex' : 'none';
  const sbFolha = document.getElementById('sb-folha-pagamento');
  if (sbFolha) sbFolha.style.display = ['dono','fin'].includes(rv) ? 'flex' : 'none';
  const sbContaAto = document.getElementById('sb-conta-ato');
  if (sbContaAto) sbContaAto.style.display = CONTA_ATO_PERFIS_PERMITIDOS.includes(rv) ? 'flex' : 'none';
  const sbRh = document.getElementById('sb-rh');
  if (sbRh) sbRh.style.display = ['dono','dir','fin','rh'].includes(rv) ? 'flex' : 'none';
  const sbAgendamentos = document.getElementById('sb-agendamentos');
  if (sbAgendamentos) sbAgendamentos.style.display = AG_PERFIS_PERMITIDOS_AGENDAMENTOS.includes(rv) ? 'flex' : 'none';
  const sbEnvios = document.getElementById('sb-envios');
  if (sbEnvios) sbEnvios.style.display = ['dono','dir','fin','rh','ger'].includes(rv) ? 'flex' : 'none';
  document.getElementById('sb-av').textContent    = ini(usuario.nome);
  document.getElementById('sb-uname').textContent = zUiText(nome);
  document.getElementById('sb-urole').textContent = zUiText(perfil);
}

function trocaRole(novoRole = '') {
  const sel = document.getElementById('role-sel');
  const selMobile = document.getElementById('role-sel-mobile');
  role = novoRole || (sel && sel.value) || (selMobile && selMobile.value) || role;
  if (sel) sel.value = role;
  if (selMobile) selMobile.value = role;
  zSetState('state.auth.role', role);
  const d = RD[role];
  document.getElementById('sb-av').textContent    = d.av;
  document.getElementById('sb-uname').textContent = zUiText(d.nome);
  document.getElementById('sb-urole').textContent = zUiText(d.role);
  const sbFin = document.getElementById('sb-financeiro');
  if (sbFin) sbFin.style.display = ['dono','fin','dir'].includes(role) ? 'flex' : 'none';
  const sbReembolsosAto = document.getElementById('sb-reembolsos-ato');
  if (sbReembolsosAto) sbReembolsosAto.style.display = REEMBOLSOS_ATO_PERFIS_PERMITIDOS.includes(role) ? 'flex' : 'none';
  const sbFolha = document.getElementById('sb-folha-pagamento');
  if (sbFolha) sbFolha.style.display = ['dono','fin'].includes(role) ? 'flex' : 'none';
  const sbContaAto = document.getElementById('sb-conta-ato');
  if (sbContaAto) sbContaAto.style.display = CONTA_ATO_PERFIS_PERMITIDOS.includes(role) ? 'flex' : 'none';
  const sbRh = document.getElementById('sb-rh');
  if (sbRh) sbRh.style.display = ['dono','dir','fin','rh'].includes(role) ? 'flex' : 'none';
  const sbAgendamentos = document.getElementById('sb-agendamentos');
  if (sbAgendamentos) sbAgendamentos.style.display = AG_PERFIS_PERMITIDOS_AGENDAMENTOS.includes(role) ? 'flex' : 'none';
  const sbEnvios = document.getElementById('sb-envios');
  if (sbEnvios) sbEnvios.style.display = ['dono','dir','fin','rh','ger'].includes(role) ? 'flex' : 'none';
  if (!['dono','dir','fin','rh'].includes(role) && !document.getElementById('mod-rh').classList.contains('hidden')) {
    const btnDashboard = document.getElementById('sb-dashboard');
    setMod('dashboard', btnDashboard || undefined);
  }
  if (!['dono','fin'].includes(role) && !document.getElementById('mod-folha-pagamento').classList.contains('hidden')) {
    const btnDashboard = document.getElementById('sb-dashboard');
    setMod('dashboard', btnDashboard || undefined);
  }
  if (!REEMBOLSOS_ATO_PERFIS_PERMITIDOS.includes(role) && !document.getElementById('mod-reembolsos-ato').classList.contains('hidden')) {
    const btnDashboard = document.getElementById('sb-dashboard');
    setMod('dashboard', btnDashboard || undefined);
  }
  if (!CONTA_ATO_PERFIS_PERMITIDOS.includes(role) && !document.getElementById('mod-conta-ato').classList.contains('hidden')) {
    const btnDashboard = document.getElementById('sb-dashboard');
    setMod('dashboard', btnDashboard || undefined);
  }
  if (!AG_PERFIS_PERMITIDOS_AGENDAMENTOS.includes(role) && !document.getElementById('mod-agendamentos').classList.contains('hidden')) {
    const btnDashboard = document.getElementById('sb-dashboard');
    setMod('dashboard', btnDashboard || undefined);
  }
  if (!document.getElementById('mod-carteira').classList.contains('hidden')) renderCarteira();
  renderFiltros(); renderVList();
  if (curVId) showVDetail(curVId);
  if (vtab === 'rel') renderRel();
  if (!document.getElementById('mod-trein').classList.contains('hidden')) renderTrein();
  if (!document.getElementById('mod-documentos').classList.contains('hidden')) renderDocumentos();
  if (!document.getElementById('mod-agendamentos').classList.contains('hidden')) renderAgendamentos();
  if (!document.getElementById('mod-envios').classList.contains('hidden') && typeof renderEnvios === 'function') renderEnvios();
  if (!document.getElementById('mod-dashboard').classList.contains('hidden') && typeof renderDashboard === 'function') renderDashboard();
  if (!document.getElementById('mod-rh').classList.contains('hidden') && typeof renderRhDashboard === 'function') renderRhDashboard();
  if (!document.getElementById('mod-folha-pagamento').classList.contains('hidden') && typeof renderFolhaPagamento === 'function') renderFolhaPagamento();
  if (!document.getElementById('mod-reembolsos-ato').classList.contains('hidden') && typeof renderReembolsosAto === 'function') renderReembolsosAto();
  if (!document.getElementById('mod-conta-ato').classList.contains('hidden') && typeof renderContaAto === 'function') renderContaAto();
  if (!document.getElementById('mod-usuarios').classList.contains('hidden')) renderUsuarios();
  atualizarBadgeNotificacoes();
  if (!document.getElementById('npanel').classList.contains('hidden')) renderNots();
  renderBtnNovaVenda();
}

// NAVEGACAO
const modTitles = {
  carteira:'Minha Carteira', vendas:'Vendas e Comissão',
  dashboard:'Dashboard',
  rh:'Dash RH',
  agendamentos:'Agendamentos', envios:'Envios WhatsApp', trein:'Treinamentos', documentos:'Documentos', proc:'Processos Operacionais',
  usuarios:'Usuários', financeiro:'Financeiro', 'reembolsos-ato':'Reembolsos de ATO', 'conta-ato':'Conta de ATO', 'folha-pagamento':'Folha de Pagamento', 'financas-pessoais':'Finanças pessoais', crm:'CRM', marketing:'Marketing', ia:'IA', configuracoes:'Configurações'
};

function appMobileNavAtivo() {
  return !!(window.matchMedia && window.matchMedia('(max-width: 920px)').matches);
}

function setMobileNavAberta(aberta) {
  const app = document.getElementById('main-app');
  if (!app) return;
  app.classList.toggle('mobile-nav-open', !!aberta && appMobileNavAtivo());
}

function toggleMobileNav(force) {
  const app = document.getElementById('main-app');
  if (!app) return;
  const abrir = typeof force === 'boolean' ? force : !app.classList.contains('mobile-nav-open');
  setMobileNavAberta(abrir);
}

function fecharMenuMobile() {
  setMobileNavAberta(false);
}

window.toggleMobileNav = toggleMobileNav;
window.fecharMenuMobile = fecharMenuMobile;

window.addEventListener('resize', () => {
  if (!appMobileNavAtivo()) fecharMenuMobile();
});

window.addEventListener('keydown', e => {
  if (e.key === 'Escape') fecharMenuMobile();
});

function setMod(m, el) {
  if (m === 'rh' && !['dono','dir','fin','rh'].includes(role)) {
    showToast(zUiText('🔒'), zUiText('Somente RH, Dono, Diretor ou Financeiro podem acessar o Dash RH.'));
    return;
  }
  if (m === 'folha-pagamento' && !['dono','fin'].includes(role)) {
    showToast(zUiText('🔒'), zUiText('Somente Dono ou Financeiro podem acessar a Folha de Pagamento.'));
    return;
  }
  if (m === 'reembolsos-ato' && !REEMBOLSOS_ATO_PERFIS_PERMITIDOS.includes(role)) {
    showToast(zUiText('🔒'), zUiText('Somente Dono, Financeiro ou Diretor podem acessar os Reembolsos de ATO.'));
    return;
  }
  if (m === 'conta-ato' && !CONTA_ATO_PERFIS_PERMITIDOS.includes(role)) {
    showToast(zUiText('🔒'), zUiText('Somente Dono, Financeiro ou Diretor podem acessar a Conta de ATO.'));
    return;
  }
  if (m === 'financas-pessoais' && !(typeof pfPodeAcessar === 'function' && pfPodeAcessar())) {
    showToast(zUiText('🔒'), zUiText('As Finanças pessoais são privadas e não estão liberadas para este usuário.'));
    return;
  }
  if (m === 'crm' && !(typeof crmPodeAcessar === 'function' && crmPodeAcessar())) {
    // Módulo privado: não confirma nem que ele existe.
    if (typeof forcarDashboardInicial === 'function') forcarDashboardInicial();
    return;
  }
  if (m === 'marketing' && !(typeof mktPodeAcessar === 'function' && mktPodeAcessar())) {
    if (typeof forcarDashboardInicial === 'function') forcarDashboardInicial();
    return;
  }
  if (m === 'ia' && !(typeof ziaPodeAcessar === 'function' && ziaPodeAcessar())) {
    if (typeof forcarDashboardInicial === 'function') forcarDashboardInicial();
    return;
  }
  if (m === 'configuracoes' && !(typeof crmPodeAcessar === 'function' && crmPodeAcessar() && crmPodeConfigurar)) {
    if (typeof forcarDashboardInicial === 'function') forcarDashboardInicial();
    return;
  }
  if (m === 'agendamentos' && !AG_PERFIS_PERMITIDOS_AGENDAMENTOS.includes(role)) {
    showToast(zUiText('🔒'), zUiText('O modulo de Agendamentos esta temporariamente disponivel apenas para o Dono.'));
    return;
  }
  try { localStorage.setItem('zel_ultimo_modulo', m); } catch (e) {}
  ['carteira','vendas','dashboard','rh','agendamentos','envios','trein','documentos','proc','usuarios','financeiro','reembolsos-ato','folha-pagamento','conta-ato','financas-pessoais','crm','marketing','ia','configuracoes']
    .forEach(x => document.getElementById('mod-' + x).classList.add('hidden'));
  document.getElementById('mod-' + m).classList.remove('hidden');
  document.querySelectorAll('.sb-item').forEach(t => t.classList.remove('active'));
  if (el) el.classList.add('active');
  document.getElementById('pg-title').textContent = zUiText(modTitles[m]);
  fecharMenuMobile();
  if (m === 'carteira')   renderCarteira();
  if (m === 'dashboard' && typeof renderDashboard === 'function') renderDashboard();
  if (m === 'rh' && typeof renderRhDashboard === 'function') renderRhDashboard();
  if (m === 'trein')      renderTrein();
  if (m === 'agendamentos') renderAgendamentos();
  if (m === 'envios' && typeof renderEnvios === 'function') renderEnvios();
  if (m === 'documentos') renderDocumentos();
  if (m === 'proc')       renderProc();
  if (m === 'vendas' && vtab === 'rel') renderRel();
  if (m === 'usuarios')   renderUsuarios();
  if (m === 'financeiro') renderFinanceiro();
  if (m === 'reembolsos-ato') {
    if (typeof atoAoAbrirModulo === 'function') atoAoAbrirModulo();
    else if (typeof renderReembolsosAto === 'function') renderReembolsosAto();
  }
  if (m === 'folha-pagamento') {
    if (typeof folhaAoAbrirModulo === 'function') folhaAoAbrirModulo();
    else if (typeof renderFolhaPagamento === 'function') renderFolhaPagamento();
  }
  if (m === 'conta-ato' && typeof renderContaAto === 'function') renderContaAto();
  if (m === 'financas-pessoais' && typeof pfAoAbrirModulo === 'function') pfAoAbrirModulo();
  if (m === 'crm' && typeof crmAoAbrirModulo === 'function') crmAoAbrirModulo();
  if (m === 'marketing' && typeof mktAoAbrirModulo === 'function') mktAoAbrirModulo();
  if (m === 'ia' && typeof ziaAoAbrirModulo === 'function') ziaAoAbrirModulo();
  if (m === 'configuracoes' && typeof configuracoesAoAbrirModulo === 'function') configuracoesAoAbrirModulo();
}

// BIND DE EVENTOS DO LOGIN
(function bindLogin() {
  function bind() {
    const btnLogin  = document.getElementById('lg-btn');
    const btnToggle = document.getElementById('lg-toggle');
    const emailInp  = document.getElementById('lg-email');
    const senhaInp  = document.getElementById('lg-senha');
    if (!btnLogin) { setTimeout(bind, 100); return; }
    btnLogin.addEventListener('click',  fazerLogin);
    btnToggle.addEventListener('click', toggleSenha);
    emailInp.addEventListener('keydown', e => { if (e.key === 'Enter') senhaInp.focus(); });
    senhaInp.addEventListener('keydown', e => { if (e.key === 'Enter') fazerLogin(); });
    const btnTS = document.getElementById('lg-trocar-senha');
    if (btnTS) btnTS.addEventListener('click', () => {
      if (typeof abrirEsqueciSenha === 'function') abrirEsqueciSenha();
    });
    emailInp.focus();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else bind();
})();

zRegisterModule('auth', {
  fazerLogin,
  fazerLogout,
  restaurarSessao,
  mostrarTelaLogin,
  ocultarTelaLogin,
  aplicarSessaoUsuario,
  toggleSenha,
  atualizarTopbar,
  trocaRole,
  getPerfil,
  usuarioStatusNormalizado,
  usuarioEstaAtivo,
  usuarioPodeEntrarNoSistema,
  RD
});

