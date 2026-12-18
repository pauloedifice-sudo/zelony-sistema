// CRM (em construção): gestão de leads e relatórios da Meta.
//
// MÓDULO PRIVADO. Só aparece para quem o servidor confirmar na lista
// crm_acessos (por id do usuário, não por perfil). O menu começa escondido,
// setMod bloqueia a abertura e nenhum dado do CRM é guardado no navegador.
// Quem decide de verdade é a Edge Function usuario-self-service (actions crm_*).

let crmPermitido = false;
let crmVerificandoAcesso = false;
const CRM_PERFIS_QUE_CONSULTAM = ['dono', 'dir'];

function crmPodeAcessar() {
  return !!crmPermitido;
}

async function crmInvocar(action, payload = {}) {
  if (typeof folhaPagamentoInvocarProtegido !== 'function') throw new Error('Serviço protegido indisponível.');
  return await folhaPagamentoInvocarProtegido(action, payload || {});
}

function crmAtualizarMenu() {
  const item = typeof document !== 'undefined' && document.getElementById ? document.getElementById('sb-crm') : null;
  if (item) item.style.display = crmPermitido ? 'flex' : 'none';
}

// Depois do login pergunta ao servidor se este usuário pode ver o CRM.
async function crmVerificarAcesso() {
  if (crmVerificandoAcesso) return;
  if (typeof usuarioLogado === 'undefined' || !usuarioLogado) return;
  // Só Dono e Diretor perguntam (evita uma chamada a mais no login de todo
  // corretor). Perguntar não libera nada: o servidor responde pela lista.
  const perfilReal = typeof getPerfil === 'function' ? getPerfil(usuarioLogado.perfil) : '';
  if (!CRM_PERFIS_QUE_CONSULTAM.includes(perfilReal)) return;
  if (typeof appPodePersistirNoSupabase === 'function' && !appPodePersistirNoSupabase({ avisar: false })) return;
  crmVerificandoAcesso = true;
  try {
    const data = await crmInvocar('crm_acesso');
    crmPermitido = !!(data && data.permitido === true);
  } catch (erro) {
    console.warn('CRM: não foi possível verificar o acesso.', erro);
    crmPermitido = false;
  } finally {
    crmVerificandoAcesso = false;
    crmAtualizarMenu();
  }
}

function crmLimpar() {
  crmPermitido = false;
  crmAtualizarMenu();
  const alvo = typeof document !== 'undefined' && document.getElementById ? document.getElementById('crm-content') : null;
  if (alvo) alvo.innerHTML = '';
}

function renderCrm() {
  const alvo = typeof document !== 'undefined' && document.getElementById ? document.getElementById('crm-content') : null;
  if (!alvo) return;
  if (!crmPodeAcessar()) { alvo.innerHTML = ''; return; }
  alvo.innerHTML = `
    <div class="crm-vazio">
      <div class="crm-vazio-tag">Privado · só você vê</div>
      <h2>CRM em construção</h2>
      <p>Aqui vão entrar a gestão de leads e os relatórios da Meta. Este módulo não aparece para nenhum outro usuário até você liberar.</p>
    </div>`;
}

function crmAoAbrirModulo() {
  renderCrm();
}

if (typeof zRegisterModule === 'function') {
  zRegisterModule('crm', { crmPodeAcessar, crmVerificarAcesso, crmLimpar, renderCrm, crmAoAbrirModulo });
}
