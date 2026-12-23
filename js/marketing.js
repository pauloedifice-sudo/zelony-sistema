// Marketing: por enquanto, a tela "Entrada de leads" (por onde o lead chega ao
// CRM). Campanhas e contas de anúncio da Meta entram nas próximas etapas.
//
// MÓDULO PRIVADO, com a mesma trava do CRM: quem libera é a lista crm_acessos
// no servidor (crmPodeAcessar), e só Dono/Diretor dela (crmPodeConfigurar).
// Usa as classes crm-* e os ajudantes de js/crm.js, que carrega antes.

let mkt = mktVazio();

const MKT_ENTRADAS = [
  { tipo: 'formulario', nome: 'Formulário da Meta', icone: 'file', frase: 'A pessoa preenche o formulário no anúncio e vira lead na hora.', passos: ['A Meta avisa o Zelony.', 'O lead entra em Novo com o anúncio de origem.', 'A nota sai das respostas, se o formulário perguntar.'] },
  { tipo: 'whatsapp', nome: 'WhatsApp direto', icone: 'wa', frase: 'A primeira mensagem no número da Zelony já cria o lead.', passos: ['A pessoa chama no número dos anúncios.', 'O lead entra em Novo, sem nota.', 'A equipe conversa e preenche as três respostas.'] },
  { tipo: 'ia', nome: 'IA que qualifica', icone: 'chat', frase: 'A IA conversa primeiro e manda o lead pronto.', passos: ['A IA pergunta renda, região e nome limpo.', 'O Zelony calcula a nota pela sua regra.', 'O lead entra no CRM com nota e resumo da conversa.'] }
];

const MKT_EXEMPLO = `{
  "telefone": "(41) 99999-0000",
  "nome": "Maria da Silva",
  "renda": 4200,
  "regiao": "curitiba",
  "nome_limpo": true,
  "resumo": "Procura 2 quartos, quer visitar no sábado.",
  "campanha": "Nome da campanha",
  "conjunto": "Nome do conjunto",
  "anuncio": "Nome do anúncio",
  "id": "código do lead na IA"
}`;

function mktVazio() {
  return { dados: null, carregando: false, erro: '', salvando: false, modal: false, chave: '', trocarChave: false, teste: { nome: '', renda: 'R$ 4.200', regiao: 'curitiba', situacao: 'limpo' }, resultado: null };
}

function mktLimpar() {
  mkt = mktVazio();
  const el = crmEl('marketing-content');
  if (el) el.innerHTML = '';
}

function mktPodeAcessar() {
  return typeof crmPodeAcessar === 'function' && crmPodeAcessar() && !!crmPodeConfigurar;
}

function mktAviso(icone, texto) { if (typeof showToast === 'function') showToast(icone, texto); }

async function mktCarregar(silencioso) {
  if (!mktPodeAcessar() || mkt.carregando) return;
  mkt.carregando = true;
  if (!silencioso) mkt.erro = '';
  renderMarketing();
  try {
    mkt.dados = await crmInvocar('crm_entradas_carregar');
    mkt.erro = '';
  } catch (erro) {
    if (mkt.dados) mktAviso('⚠', String(erro && erro.message || erro));
    else mkt.erro = String(erro && erro.message || erro || 'Tente de novo em instantes.');
  }
  mkt.carregando = false;
  renderMarketing();
}

function mktAoAbrirModulo() {
  mkt.modal = false; mkt.chave = ''; mkt.trocarChave = false; mkt.resultado = null;
  renderMarketing();
  mktCarregar(true);
}

async function mktExecutar(action, payload, ok) {
  if (mkt.salvando) return null;
  if (typeof appPodePersistirNoSupabase === 'function' && !appPodePersistirNoSupabase({ mensagem: 'Sem conexão com o Supabase. O Marketing está em modo consulta.' })) return null;
  mktLerTeste();
  mkt.salvando = true;
  renderMarketing();
  let res = null;
  try {
    res = await crmInvocar(action, payload) || {};
    if (ok) mktAviso('✓', ok);
  } catch (erro) {
    mktAviso('⚠', String(erro && erro.message || erro || 'Não foi possível salvar.'));
  }
  mkt.salvando = false;
  if (res) await mktCarregar(true); else renderMarketing();
  return res;
}

function mktEntrada(tipo) {
  return ((mkt.dados && mkt.dados.entradas) || []).find(e => e.tipo === tipo) || { tipo, ativa: false, hoje: 0, qualificados: 0 };
}

function mktAlternar() {
  const e = mktEntrada('ia');
  if (!e.ativa && !e.chave_fim) { mktAbrir(); mktAviso('⚠', 'Gere a chave antes de ligar a entrada.'); return; }
  mktExecutar('crm_entrada_salvar', { tipo: 'ia', ativa: !e.ativa }, e.ativa ? 'Entrada pela IA desligada.' : 'Entrada pela IA ligada.');
}

function mktAbrir() { mkt.modal = true; mkt.resultado = null; renderMarketing(); }
function mktFechar() { mkt.modal = false; mkt.chave = ''; mkt.trocarChave = false; mkt.resultado = null; renderMarketing(); }
function mktCorretor(id) { mktExecutar('crm_entrada_salvar', { tipo: 'ia', corretor_id: Number(id) || null }, 'Responsável salvo.'); }
function mktPedirTroca(v) { mktLerTeste(); mkt.trocarChave = !!v; renderMarketing(); }

async function mktGerarChave() {
  const res = await mktExecutar('crm_entrada_chave', { tipo: 'ia' });
  if (!res || !res.chave) return;
  mkt.chave = res.chave;
  mkt.trocarChave = false;
  renderMarketing();
}

async function mktCopiar(qual) {
  const texto = { url: mkt.dados && mkt.dados.url, chave: mkt.chave, exemplo: MKT_EXEMPLO }[qual];
  try { await navigator.clipboard.writeText(texto || ''); mktAviso('✓', 'Copiado.'); }
  catch (e) { mktAviso('⚠', 'Não consegui copiar. Selecione o texto e copie.'); }
}

// Guarda o que está digitado no teste, porque cada desenho recria os campos.
function mktLerTeste() {
  for (const [campo, id] of [['nome', 'mkt-t-nome'], ['renda', 'mkt-t-renda'], ['regiao', 'mkt-t-regiao'], ['situacao', 'mkt-t-situacao']]) {
    const el = crmEl(id);
    if (el) mkt.teste[campo] = el.value;
  }
}

async function mktTestar() {
  mktLerTeste();
  const renda = crmLerRenda(mkt.teste.renda);
  if (renda === undefined) { mktAviso('⚠', 'Confira a renda. Exemplo: 4.200,00'); return; }
  mkt.resultado = null;
  const res = await mktExecutar('crm_entrada_testar', { nome: mkt.teste.nome, renda, regiao: mkt.teste.regiao || null, nome_situacao: mkt.teste.situacao || null });
  if (!res) return;
  mkt.resultado = res;
  mktCrmMudou();
  renderMarketing();
}

async function mktApagarTestes() {
  const res = await mktExecutar('crm_entrada_apagar_testes', {}, 'Lead de teste apagado.');
  if (res) { mkt.resultado = null; mktCrmMudou(); renderMarketing(); }
}

// O CRM já aberto recarrega na próxima visita.
function mktCrmMudou() { crmCarregadoEm = 0; crmDesc.carregado = false; }

function mktAbrirLead(id) {
  if (!id || typeof setMod !== 'function') return;
  setMod('crm', crmEl('sb-crm'));
  crmAbrirLead(Number(id));
}

// ---------- render ----------
function mktLogHtml(l, agora) {
  const selo = l.resultado === 'recusado' ? '<span class="crm-nt n0">Recusado</span>' : l.resultado === 'repetido' ? '<span class="crm-nt nrep">Repetido</span>' : crmNotaHtml(l.nota);
  const nome = MKT_ENTRADAS.find(e => e.tipo === l.entrada);
  return `<tr ${l.lead_id ? `onclick="mktAbrirLead(${Number(l.lead_id)})"` : 'style="cursor:default"'}><td class="muted nw">${crmEsc(crmQuando(l.criado_em, agora))}</td><td><b>${crmEsc(l.nome || 'Sem nome')}</b></td><td>${l.entrada === 'ia' ? 'IA' : crmEsc(nome ? nome.nome : l.entrada)}${l.teste ? ' · teste' : ''}</td><td>${selo}</td><td>${crmEsc(l.detalhe || '')}</td></tr>`;
}

function mktCartaoHtml(def) {
  const e = mktEntrada(def.tipo);
  const pronta = def.tipo === 'ia';
  return `<div class="mkt-ent ${pronta ? (e.ativa ? 'on' : '') : 'breve'}"><div class="mkt-ent-h"><span class="crm-itic">${crmIcone(def.icone)}</span><div><b>${def.nome}</b><small class="${e.ativa ? 'lig' : ''}">${pronta ? (e.ativa ? 'Ligada' : 'Desligada') : 'Em breve'}</small></div>${pronta ? `<button class="crm-tg ${e.ativa ? 'on' : ''}" role="switch" aria-checked="${!!e.ativa}" aria-label="Entrada pela IA" onclick="mktAlternar()" ${mkt.salvando ? 'disabled' : ''}></button>` : ''}</div>
    <div>${def.frase}</div><ol>${def.passos.map(p => `<li>${p}</li>`).join('')}</ol>
    ${pronta ? `<div class="mkt-lin"><span>Chave</span><b>${e.chave_fim ? 'Termina em ' + crmEsc(e.chave_fim) : 'Ainda não gerada'}</b></div>
    <div class="mkt-lin"><span>Leads hoje</span><b>${e.hoje ? `${e.hoje} · ${e.qualificados} qualificado${e.qualificados === 1 ? '' : 's'}` : '0'}</b></div>
    <button class="crm-btn" onclick="mktAbrir()">Configurar</button>` : ''}</div>`;
}

function mktModalHtml() {
  const e = mktEntrada('ia'), d = mkt.dados, t = mkt.teste, r = mkt.resultado;
  const op = (v, rot, sel) => `<option value="${v}" ${String(sel || '') === String(v) ? 'selected' : ''}>${crmEsc(rot)}</option>`;
  const dis = mkt.salvando ? 'disabled' : '';
  const chave = mkt.chave
    ? `<div class="mkt-copia"><code>${crmEsc(mkt.chave)}</code><button class="crm-btn sm" onclick="mktCopiar('chave')">Copiar</button></div><span class="amb sm">Copie agora: por segurança, a chave inteira não aparece de novo.</span>`
    : mkt.trocarChave
      ? `<div class="crm-aviso">${crmIcone('alert')}<div>A chave atual para de funcionar na hora. A IA só volta a mandar leads com a chave nova.<div class="crm-row" style="margin-top:8px"><button class="crm-btn sm" onclick="mktPedirTroca(false)">Cancelar</button><button class="crm-btn sm red" onclick="mktGerarChave()" ${dis}>Trocar a chave</button></div></div></div>`
      : `<div class="crm-between"><span>${e.chave_fim ? `Termina em <b>${crmEsc(e.chave_fim)}</b>, criada ${crmEsc(crmQuando(e.chave_em, Date.now()))}` : 'Nenhuma chave gerada.'}</span><button class="crm-btn sm ${e.chave_fim ? '' : 'gold'}" onclick="${e.chave_fim ? 'mktPedirTroca(true)' : 'mktGerarChave()'}" ${dis}>${e.chave_fim ? 'Trocar chave' : 'Gerar chave'}</button></div>`;
  return `<div class="crm-modal-bg" onclick="if(event.target===event.currentTarget)mktFechar()"><div class="crm-modal" role="dialog" aria-modal="true" aria-label="IA que qualifica" style="max-width:640px">
    <div class="crm-between"><div><div class="crm-kick">Entrada de leads</div><div class="crm-h1 sm">IA que qualifica</div></div><button type="button" class="crm-ibtn" onclick="mktFechar()" title="Fechar">${crmIcone('x')}</button></div>
    <div class="crm-fld"><label for="mkt-corretor">Quem recebe os leads</label><select id="mkt-corretor" class="crm-in" onchange="mktCorretor(this.value)" ${dis}>${op('', 'Sem corretor (gestor distribui)', e.corretor_id)}${(d.corretores || []).map(u => op(u.id, u.nome, e.corretor_id)).join('')}</select></div>
    <div class="mkt-bl"><div class="crm-cfg-t">Ligar a IA ao Zelony</div>
      <div class="crm-fld"><label>Endereço</label><div class="mkt-copia"><code>${crmEsc(d.url)}</code><button class="crm-btn sm" onclick="mktCopiar('url')">Copiar</button></div></div>
      <div class="crm-fld"><label>Chave</label>${chave}</div>
      <details><summary>O que a IA precisa mandar</summary><div class="muted sm" style="margin-bottom:8px">Envio do tipo POST, em JSON, com a chave no cabeçalho <b>x-zelony-chave</b>. Só o telefone é obrigatório. Região aceita curitiba, rm, fora ou o nome da cidade.</div><div class="mkt-copia" style="align-items:flex-start"><pre class="mkt-ex">${crmEsc(MKT_EXEMPLO)}</pre><button class="crm-btn sm" onclick="mktCopiar('exemplo')">Copiar</button></div></details></div>
    <div class="mkt-bl"><div><div class="crm-cfg-t">Testar com um lead fictício</div><div class="muted sm">Usa sempre o telefone (41) 9 0000-0000. Mande duas vezes para ver o repetido juntar no mesmo lead.</div></div>
      <div class="crm-g2"><div class="crm-fld"><label for="mkt-t-nome">Nome</label><input id="mkt-t-nome" class="crm-in" maxlength="60" placeholder="Maria" value="${crmEsc(t.nome)}"></div><div class="crm-fld"><label for="mkt-t-renda">Renda</label><input id="mkt-t-renda" class="crm-in" inputmode="decimal" value="${crmEsc(t.renda)}"></div>
        <div class="crm-fld"><label for="mkt-t-regiao">Região</label><select id="mkt-t-regiao" class="crm-in">${op('', 'Não respondeu', t.regiao)}${Object.entries(CRM_REGIOES).map(([k, v]) => op(k, v, t.regiao)).join('')}</select></div><div class="crm-fld"><label for="mkt-t-situacao">Nome limpo ou sujo</label><select id="mkt-t-situacao" class="crm-in">${op('', 'Não respondeu', t.situacao)}${op('limpo', 'Limpo', t.situacao)}${op('sujo', 'Sujo', t.situacao)}</select></div></div>
      ${r ? `<div class="crm-row">${crmNotaHtml(r.nota)}<span>${crmEsc(r.detalhe || '')}</span><button class="crm-btn sm" onclick="mktAbrirLead(${Number(r.lead_id)})">Ver no CRM</button></div>` : ''}
      <div class="crm-row end">${d.testes ? `<button class="crm-btn sm red" onclick="mktApagarTestes()" ${dis}>Apagar lead de teste</button>` : ''}<button class="crm-btn gold sm" onclick="mktTestar()" ${dis}>${mkt.salvando ? 'Enviando…' : 'Enviar lead de teste'}</button></div></div>
  </div></div>`;
}

function renderMarketing() {
  const alvo = crmEl('marketing-content');
  if (!alvo) return;
  if (!mktPodeAcessar()) { alvo.innerHTML = ''; return; }
  const topo = `<div class="crm-top"><div><div class="crm-row"><span class="crm-kick">Marketing</span><span class="crm-priv">Privado · só você vê</span></div><div class="crm-h1">Entrada de leads</div><div class="muted sm">Por onde o lead chega ao CRM. O mesmo telefone nunca vira dois leads.</div></div><button class="crm-btn sm" onclick="mktCarregar(true)" title="Atualizar">${crmIcone('refresh')}</button></div>`;
  if (!mkt.dados) {
    alvo.innerHTML = `<div class="crm-wrap">${topo}<div class="crm-vazio">${mkt.erro ? `<h2>Não foi possível abrir</h2><p>${crmEsc(mkt.erro)}</p><button class="crm-btn gold" onclick="mktCarregar()">Tentar de novo</button>` : '<p>Carregando…</p>'}</div></div>`;
    return;
  }
  const agora = Date.now();
  const modalEl = alvo.querySelector ? alvo.querySelector('.crm-modal') : null;
  const rolagem = modalEl ? modalEl.scrollTop : 0;
  if (modalEl) mktLerTeste();
  const linhas = (mkt.dados.log || []).map(l => mktLogHtml(l, agora)).join('');
  alvo.innerHTML = `<div class="crm-wrap">${topo}<div class="mkt-g3">${MKT_ENTRADAS.map(mktCartaoHtml).join('')}</div>
    <div class="crm-tblw"><div class="crm-between pad"><div class="crm-cfg-t">Últimas entradas</div></div><table class="crm-tbl"><thead><tr><th>Quando</th><th>Lead</th><th>Entrada</th><th>Nota</th><th>O que aconteceu</th></tr></thead><tbody>${linhas || '<tr style="cursor:default"><td colspan="5" class="muted" style="text-align:center;padding:30px">Nenhum lead chegou ainda.</td></tr>'}</tbody></table></div>
  </div>${mkt.modal ? mktModalHtml() : ''}`;
  if (rolagem) { const m = alvo.querySelector('.crm-modal'); if (m) m.scrollTop = rolagem; }
}

if (typeof zRegisterModule === 'function') {
  zRegisterModule('marketing', { mktAoAbrirModulo, mktCarregar, mktLimpar, renderMarketing });
}
