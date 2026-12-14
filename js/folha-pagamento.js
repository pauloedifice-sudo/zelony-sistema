// FOLHA DE PAGAMENTO
// Cadastro de colaboradores, salarios e dados essenciais para pagamento.

let folhaBusca='';
let folhaModalAberto=false;
let folhaModalId=null;
let folhaSalvando=false;
let folhaExcluindoId=null;
let folhaCarregando=false;
let folhaCarregada=false;
let folhaErro='';
let folhaCarregadaEm=0;
let folhaPreCargaAgendada=false;
const FOLHA_ATUALIZAR_APOS_MS=60000;

zSetState('state.ui.folhaBusca',folhaBusca);
zSetState('state.ui.folhaModalAberto',folhaModalAberto);
zSetState('state.ui.folhaModalId',folhaModalId);

function folhaPodeAcessar(){
  return ['dono','fin'].includes(String(typeof role!=='undefined'?role:'').toLowerCase());
}

function folhaResetarCargaProtegida(){
  folhaCarregando=false;
  folhaCarregada=false;
  folhaCarregadaEm=0;
  folhaErro='';
}

function folhaModuloVisivel(){
  const mod=typeof document!=='undefined'&&document.getElementById?document.getElementById('mod-folha-pagamento'):null;
  return !!(mod&&!mod.classList.contains('hidden'));
}

// Busca a folha no servico protegido. Na primeira carga mostra o indicador
// de carregamento no centro da tela; quando ja existem dados (silencioso),
// mantem a tabela na tela e so atualiza no fim.
async function folhaGarantirDadosProtegidos(forcar=false,opcoes={}){
  if(!folhaPodeAcessar()||folhaCarregando||(!forcar&&folhaCarregada)) return;
  const silencioso=!!(opcoes&&opcoes.silencioso);
  folhaCarregando=true;
  if(!silencioso) folhaErro='';
  if(folhaModuloVisivel()) renderFolhaPagamento();
  try{
    if(typeof recarregarFolhaPagamentoProtegida!=='function') throw new Error('Serviço protegido da folha indisponível.');
    await recarregarFolhaPagamentoProtegida();
    folhaCarregada=true;
    folhaCarregadaEm=Date.now();
    folhaErro='';
  }catch(erro){
    console.error('Falha ao carregar folha de pagamento:',erro);
    // Numa atualizacao silenciosa os dados que ja estao na tela continuam valendo.
    if(!silencioso||!folhaCarregada){
      folhaCarregada=false;
      folhaErro=String(erro&&erro.message||erro||'Não foi possível carregar a folha de pagamento.');
    }
  }finally{
    folhaCarregando=false;
    if(folhaModuloVisivel()) renderFolhaPagamento();
  }
}

// Chamado ao clicar no menu: se a carga anterior falhou tenta de novo e, se os
// dados ja tem mais de 1 minuto, atualiza em segundo plano sem esconder a tabela.
function folhaAoAbrirModulo(){
  if(!folhaPodeAcessar()){
    renderFolhaPagamento();
    return;
  }
  if(folhaErro&&!folhaCarregando){
    folhaErro='';
    folhaGarantirDadosProtegidos(true);
    return;
  }
  renderFolhaPagamento();
  if(folhaCarregada&&!folhaCarregando&&Date.now()-folhaCarregadaEm>FOLHA_ATUALIZAR_APOS_MS){
    folhaGarantirDadosProtegidos(true,{silencioso:true});
  }
}

// Depois do login (Dono/Financeiro) a folha ja e buscada em segundo plano,
// assim ao clicar no menu os dados normalmente ja estao prontos.
function folhaPreCarregar(){
  if(folhaPreCargaAgendada||folhaCarregada||folhaCarregando||!folhaPodeAcessar()) return;
  folhaPreCargaAgendada=true;
  setTimeout(()=>{
    folhaPreCargaAgendada=false;
    if(folhaCarregada||folhaCarregando||!folhaPodeAcessar()) return;
    if(typeof appPodePersistirNoSupabase==='function'&&!appPodePersistirNoSupabase({avisar:false})) return;
    folhaGarantirDadosProtegidos(false,{silencioso:true});
  },1500);
}

function folhaRecarregar(){
  folhaErro='';
  folhaGarantirDadosProtegidos(true);
}

function folhaEscape(valor){
  return String(valor==null?'':valor)
    .replace(/&/g,'&amp;')
    .replace(/</g,'&lt;')
    .replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;')
    .replace(/'/g,'&#39;');
}

function folhaSomenteDigitos(valor){
  return String(valor||'').replace(/\D/g,'');
}

function folhaFormatarCpf(valor){
  const cpf=folhaSomenteDigitos(valor).slice(0,11);
  if(cpf.length<=3) return cpf;
  if(cpf.length<=6) return `${cpf.slice(0,3)}.${cpf.slice(3)}`;
  if(cpf.length<=9) return `${cpf.slice(0,3)}.${cpf.slice(3,6)}.${cpf.slice(6)}`;
  return `${cpf.slice(0,3)}.${cpf.slice(3,6)}.${cpf.slice(6,9)}-${cpf.slice(9)}`;
}

function folhaCpfValido(valor){
  const cpf=folhaSomenteDigitos(valor);
  if(cpf.length!==11||/^(\d)\1{10}$/.test(cpf)) return false;
  const calcular=tamanho=>{
    let soma=0;
    for(let i=0;i<tamanho;i++) soma+=Number(cpf[i])*(tamanho+1-i);
    const resto=(soma*10)%11;
    return resto===10?0:resto;
  };
  return calcular(9)===Number(cpf[9])&&calcular(10)===Number(cpf[10]);
}

function folhaParseValor(valor){
  if(typeof valor==='number') return Number.isFinite(valor)?valor:0;
  const bruto=String(valor||'').trim().replace(/R\$\s?/gi,'').replace(/\s/g,'');
  if(!bruto) return 0;
  const normalizado=bruto.includes(',')?bruto.replace(/\./g,'').replace(',','.'):bruto;
  const numero=Number(normalizado);
  return Number.isFinite(numero)?numero:0;
}

function folhaFormatarMoeda(valor){
  return new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(Number(valor)||0);
}

function folhaValorCampo(valor){
  return (Number(valor)||0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
}

function folhaNormalizarTexto(valor){
  const texto=typeof zNormalizarCampoTexto==='function'?zNormalizarCampoTexto(valor):String(valor||'').trim();
  return texto.toUpperCase();
}

// ── Ligação com o cadastro do sistema (etapa 6) ──────────────────────────
// A folha aponta para o colaborador pelo id. Nome, CPF, PIX e banco ficam
// gravados na folha (é o que se paga), e a tela avisa quando divergem do cadastro.
function folhaVinculoDisponivel(){
  if(!FOLHA_PAGAMENTO_COLABORADORES.length) return true;
  return FOLHA_PAGAMENTO_COLABORADORES.some(item=>item&&item.usuarioId!==undefined);
}

function folhaUsuarioPorId(id){
  if(id==null||id==='') return null;
  const lista=typeof USUARIOS!=='undefined'&&Array.isArray(USUARIOS)?USUARIOS:[];
  return lista.find(u=>String(u&&u.id)===String(id))||null;
}

function folhaUsuariosParaVincular(itemAtual){
  const lista=typeof USUARIOS!=='undefined'&&Array.isArray(USUARIOS)?USUARIOS:[];
  const usados=new Set(FOLHA_PAGAMENTO_COLABORADORES
    .filter(item=>item!==itemAtual&&item&&item.usuarioId!=null)
    .map(item=>String(item.usuarioId)));
  const atual=itemAtual&&itemAtual.usuarioId!=null?String(itemAtual.usuarioId):'';
  return lista
    .filter(u=>u&&u.id!=null&&!usados.has(String(u.id))&&(String(u.status||'').toLowerCase()==='ativo'||String(u.id)===atual))
    .sort((a,b)=>String(a.nome||'').localeCompare(String(b.nome||''),'pt-BR'));
}

function folhaDivergenciasCadastro(item){
  const usuario=item?folhaUsuarioPorId(item.usuarioId):null;
  if(!usuario) return [];
  const diferencas=[];
  const cpfCad=folhaSomenteDigitos(usuario.cpf);
  if(cpfCad&&cpfCad!==folhaSomenteDigitos(item.cpf)) diferencas.push('CPF');
  const pixCad=String(usuario.pix||'').trim().toLowerCase();
  if(pixCad&&pixCad!==String(item.chavePix||'').trim().toLowerCase()) diferencas.push('PIX');
  const bancoCad=folhaNormalizarTexto(usuario.banco||'');
  if(bancoCad&&bancoCad!==folhaNormalizarTexto(item.banco||'')) diferencas.push('banco');
  return diferencas;
}

// Ao escolher o cadastro, preenche os campos vazios (ou todos, se pedir).
function folhaUsarDadosCadastro(){
  const select=document.getElementById('folha-usuario');
  const usuario=folhaUsuarioPorId(select&&select.value);
  if(!usuario) return;
  const preencher=(id,valor)=>{
    const campo=document.getElementById(id);
    if(campo&&valor) campo.value=valor;
  };
  preencher('folha-nome',folhaNormalizarTexto(usuario.nome||''));
  preencher('folha-cpf',folhaFormatarCpf(usuario.cpf||''));
  preencher('folha-banco',folhaNormalizarTexto(usuario.banco||''));
  preencher('folha-pix',String(usuario.pix||'').trim());
}

function folhaAoEscolherUsuario(select){
  const usuario=folhaUsuarioPorId(select&&select.value);
  const dica=document.getElementById('folha-usuario-dica');
  if(dica) dica.innerHTML=usuario?`<button type="button" class="fp-link" onclick="folhaUsarDadosCadastro()">Copiar nome, CPF, PIX e banco do cadastro</button>`:'Opcional. Liga a folha ao cadastro do colaborador no sistema.';
  if(!usuario) return;
  const nomeAtual=String(document.getElementById('folha-nome')?.value||'').trim();
  if(!nomeAtual) folhaUsarDadosCadastro();
}

function folhaColaboradorPorId(id){
  return FOLHA_PAGAMENTO_COLABORADORES.find(item=>String(item.id)===String(id))||null;
}

function folhaListaFiltrada(){
  const busca=String(folhaBusca||'').trim().toLocaleLowerCase('pt-BR');
  const lista=[...FOLHA_PAGAMENTO_COLABORADORES].sort((a,b)=>String(a.nome||'').localeCompare(String(b.nome||''),'pt-BR'));
  if(!busca) return lista;
  const digitos=folhaSomenteDigitos(busca);
  return lista.filter(item=>{
    const campos=[item.nome,item.funcao,item.banco,item.chavePix,folhaFormatarCpf(item.cpf)]
      .map(valor=>String(valor||'').toLocaleLowerCase('pt-BR'));
    return campos.some(valor=>valor.includes(busca))||(digitos&&folhaSomenteDigitos(item.cpf).includes(digitos));
  });
}

function folhaAbrirNovo(){
  if(!folhaPodeAcessar()) return;
  if(!folhaCarregada){
    if(typeof showToast==='function') showToast('⏳',folhaCarregando?'Aguarde a folha terminar de carregar.':'Carregue a folha antes de adicionar um colaborador.');
    return;
  }
  folhaModalId=null;
  folhaModalAberto=true;
  zSetState('state.ui.folhaModalId',folhaModalId);
  zSetState('state.ui.folhaModalAberto',folhaModalAberto);
  renderFolhaPagamento();
  setTimeout(()=>document.getElementById('folha-nome')?.focus(),50);
}

function folhaEditar(id){
  if(!folhaPodeAcessar()||!folhaColaboradorPorId(id)) return;
  folhaModalId=id;
  folhaModalAberto=true;
  zSetState('state.ui.folhaModalId',folhaModalId);
  zSetState('state.ui.folhaModalAberto',folhaModalAberto);
  renderFolhaPagamento();
  setTimeout(()=>document.getElementById('folha-nome')?.focus(),50);
}

function folhaFecharModal(){
  if(folhaSalvando) return;
  folhaModalAberto=false;
  folhaModalId=null;
  zSetState('state.ui.folhaModalAberto',folhaModalAberto);
  zSetState('state.ui.folhaModalId',folhaModalId);
  renderFolhaPagamento();
}

function folhaFecharModalBackdrop(event){
  if(event&&event.target&&event.target.id==='folha-modal-backdrop') folhaFecharModal();
}

function folhaAtualizarBusca(valor){
  folhaBusca=String(valor||'');
  zSetState('state.ui.folhaBusca',folhaBusca);
  renderFolhaPagamento();
  const campo=document.getElementById('folha-busca');
  if(campo){
    campo.focus();
    campo.setSelectionRange(campo.value.length,campo.value.length);
  }
}

function folhaMascaraCpfCampo(campo){
  if(campo) campo.value=folhaFormatarCpf(campo.value);
}

async function folhaCopiarPix(id){
  const item=folhaColaboradorPorId(id);
  if(!item||!item.chavePix) return;
  if(typeof copiarTexto==='function'){
    copiarTexto(item.chavePix,'Chave PIX');
    return;
  }
  try{
    await navigator.clipboard.writeText(item.chavePix);
    if(typeof showToast==='function') showToast('📋','Chave PIX copiada.');
  }catch(e){
    if(typeof showToast==='function') showToast('⚠️','Não foi possível copiar a chave PIX.');
  }
}

function folhaMensagemErroDuplicidade(erro){
  const texto=String(erro&&(erro.message||erro.details||erro.hint||erro.code)||'').toLowerCase();
  return texto.includes('23505')||texto.includes('duplicate')||texto.includes('unique');
}

function folhaMensagemErroSalvar(erro){
  if(/ligado a outra pessoa/i.test(String(erro&&erro.message||''))) return String(erro.message);
  if(folhaMensagemErroDuplicidade(erro)) return 'Este CPF já está cadastrado na folha de pagamento.';
  const texto=String(erro&&(erro.message||erro.details||erro.hint)||erro||'').trim();
  if(/a[cç][aã]o inv[aá]lida|list_payroll|save_payroll/i.test(texto)) return 'O serviço da folha de pagamento ainda não está atualizado no servidor.';
  if(/folha_pagamento_colaboradores|schema cache|PGRST205/i.test(texto)) return 'A estrutura da folha de pagamento ainda não está disponível no banco.';
  if(/sess[aã]o|session|token/i.test(texto)) return 'Sua sessão protegida expirou. Entre novamente no sistema e tente salvar.';
  if(/perfil|acesso|permission|permiss[aã]o|403/i.test(texto)) return 'Seu perfil não possui permissão para alterar a folha de pagamento.';
  return texto||'Não foi possível salvar o colaborador no banco.';
}

async function folhaSalvar(event){
  if(event&&typeof event.preventDefault==='function') event.preventDefault();
  if(folhaSalvando||!folhaPodeAcessar()) return;
  if(typeof appPodePersistirNoSupabase==='function'&&!appPodePersistirNoSupabase({mensagem:'Sem conexão com o Supabase. A folha de pagamento está em modo consulta.'})) return;

  const campo=id=>document.getElementById(id);
  const nome=folhaNormalizarTexto(campo('folha-nome')?.value||'');
  const cpf=folhaSomenteDigitos(campo('folha-cpf')?.value||'');
  const funcao=folhaNormalizarTexto(campo('folha-funcao')?.value||'');
  const salario=folhaParseValor(campo('folha-salario')?.value||'');
  const chavePix=String(campo('folha-pix')?.value||'').trim();
  const banco=folhaNormalizarTexto(campo('folha-banco')?.value||'');
  const campoUsuario=campo('folha-usuario');
  const usuarioId=campoUsuario?(parseInt(campoUsuario.value,10)||null):undefined;

  const exigir=(condicao,id,mensagem)=>{
    if(condicao) return false;
    campo(id)?.focus();
    if(typeof showToast==='function') showToast('⚠️',mensagem);
    return true;
  };
  if(exigir(nome,'folha-nome','Informe o nome do colaborador.')) return;
  if(exigir(folhaCpfValido(cpf),'folha-cpf','Informe um CPF válido.')) return;
  if(exigir(funcao,'folha-funcao','Informe a função do colaborador.')) return;
  if(exigir(salario>0,'folha-salario','Informe um salário maior que zero.')) return;
  if(exigir(chavePix,'folha-pix','Informe a chave PIX.')) return;
  if(exigir(banco,'folha-banco','Informe o banco.')) return;
  const duplicado=FOLHA_PAGAMENTO_COLABORADORES.some(item=>String(item.id)!==String(folhaModalId)&&folhaSomenteDigitos(item.cpf)===cpf);
  if(duplicado){
    campo('folha-cpf')?.focus();
    if(typeof showToast==='function') showToast('⚠️','Este CPF já está cadastrado na folha de pagamento.');
    return;
  }

  const original=folhaModalId==null?null:folhaColaboradorPorId(folhaModalId);
  const candidato={
    ...(original||{}),
    nome,cpf,funcao,salario,chavePix,banco,
    ...(usuarioId!==undefined?{usuarioId}:{}),
    criadoPor:original&&original.criadoPor||(usuarioLogado&&usuarioLogado.nome)||'',
    criadoPorId:original&&original.criadoPorId||(usuarioLogado&&usuarioLogado.id)||null,
    criadoPorEmail:original&&original.criadoPorEmail||(usuarioLogado&&usuarioLogado.email)||''
  };
  const botao=campo('folha-save-btn');
  folhaSalvando=true;
  if(botao){
    botao.disabled=true;
    botao.textContent=original?'Salvando alterações...':'Cadastrando...';
  }
  try{
    await dbSalvarFolhaPagamentoColaborador(candidato,original&&original.id);
    if(original){
      const idx=FOLHA_PAGAMENTO_COLABORADORES.indexOf(original);
      if(idx>=0) FOLHA_PAGAMENTO_COLABORADORES[idx]=candidato;
    }else{
      FOLHA_PAGAMENTO_COLABORADORES.push(candidato);
    }
    FOLHA_PAGAMENTO_COLABORADORES.sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));
    zSetState('state.data.folhaPagamentoColaboradores',FOLHA_PAGAMENTO_COLABORADORES);
    folhaModalAberto=false;
    folhaModalId=null;
    zSetState('state.ui.folhaModalAberto',folhaModalAberto);
    zSetState('state.ui.folhaModalId',folhaModalId);
    renderFolhaPagamento();
    if(typeof showToast==='function') showToast('✅',original?'Colaborador atualizado na folha.':'Colaborador adicionado à folha.');
  }catch(erro){
    console.error('Falha ao salvar colaborador da folha:',erro);
    if(typeof showToast==='function') showToast('❌',folhaMensagemErroSalvar(erro));
    if(botao){
      botao.disabled=false;
      botao.textContent=original?'Salvar alterações':'Adicionar colaborador';
    }
  }finally{
    folhaSalvando=false;
  }
}

async function folhaExcluir(id){
  if(!folhaPodeAcessar()||folhaExcluindoId!=null) return;
  const item=folhaColaboradorPorId(id);
  if(!item) return;
  if(typeof appPodePersistirNoSupabase==='function'&&!appPodePersistirNoSupabase({mensagem:'Sem conexão com o Supabase. A folha de pagamento está em modo consulta.'})) return;
  if(!window.confirm(`Excluir ${item.nome} da folha de pagamento?`)) return;
  folhaExcluindoId=id;
  renderFolhaPagamento();
  try{
    await dbExcluirFolhaPagamentoColaborador(item.id);
    const idx=FOLHA_PAGAMENTO_COLABORADORES.indexOf(item);
    if(idx>=0) FOLHA_PAGAMENTO_COLABORADORES.splice(idx,1);
    zSetState('state.data.folhaPagamentoColaboradores',FOLHA_PAGAMENTO_COLABORADORES);
    if(typeof showToast==='function') showToast('✅','Colaborador excluído da folha.');
  }catch(erro){
    console.error('Falha ao excluir colaborador da folha:',erro);
    if(typeof showToast==='function') showToast('❌','Não foi possível excluir o colaborador do banco.');
  }finally{
    folhaExcluindoId=null;
    renderFolhaPagamento();
  }
}

function folhaCampoUsuarioHtml(item){
  const atual=item&&item.usuarioId!=null?String(item.usuarioId):'';
  const opcoes=folhaUsuariosParaVincular(item).map(u=>{
    const inativo=String(u.status||'').toLowerCase()!=='ativo';
    return `<option value="${folhaEscape(u.id)}" ${String(u.id)===atual?'selected':''}>${folhaEscape(u.nome)}${inativo?' (inativo)':''}</option>`;
  }).join('');
  const dica=atual
    ?`<button type="button" class="fp-link" onclick="folhaUsarDadosCadastro()">Copiar nome, CPF, PIX e banco do cadastro</button>`
    :'Opcional. Liga a folha ao cadastro do colaborador no sistema.';
  return `<label class="folha-field folha-field-wide">
          <span>Cadastro no sistema</span>
          <select id="folha-usuario" onchange="folhaAoEscolherUsuario(this)"><option value="">Sem cadastro no sistema</option>${opcoes}</select>
          <small class="fp-hint" id="folha-usuario-dica">${dica}</small>
        </label>`;
}

function folhaModalHtml(){
  if(!folhaModalAberto) return '';
  const item=folhaModalId==null?null:folhaColaboradorPorId(folhaModalId);
  return `<div class="folha-modal-backdrop" id="folha-modal-backdrop" onclick="folhaFecharModalBackdrop(event)">
    <form class="folha-modal" onsubmit="folhaSalvar(event)">
      <div class="folha-modal-head">
        <div>
          <span>${item?'Editar cadastro':'Novo cadastro'}</span>
          <h3>${item?'Atualizar colaborador':'Adicionar à folha de pagamento'}</h3>
        </div>
        <button type="button" class="folha-icon-btn" onclick="folhaFecharModal()" aria-label="Fechar">✕</button>
      </div>
      <div class="folha-form-grid">
        ${folhaVinculoDisponivel()?folhaCampoUsuarioHtml(item):''}
        <label class="folha-field folha-field-wide">
          <span>Nome completo</span>
          <input id="folha-nome" type="text" maxlength="160" value="${folhaEscape(item&&item.nome||'')}" placeholder="NOME DO COLABORADOR" autocomplete="off" required>
        </label>
        <label class="folha-field">
          <span>CPF</span>
          <input id="folha-cpf" type="text" inputmode="numeric" maxlength="14" value="${folhaEscape(folhaFormatarCpf(item&&item.cpf||''))}" oninput="folhaMascaraCpfCampo(this)" placeholder="000.000.000-00" autocomplete="off" required>
        </label>
        <label class="folha-field">
          <span>Função</span>
          <input id="folha-funcao" type="text" maxlength="100" value="${folhaEscape(item&&item.funcao||'')}" placeholder="EX.: ASSISTENTE ADMINISTRATIVO" autocomplete="off" required>
        </label>
        <label class="folha-field">
          <span>Salário</span>
          <div class="folha-money-input"><b>R$</b><input id="folha-salario" type="text" inputmode="decimal" value="${folhaEscape(item?folhaValorCampo(item.salario):'')}" placeholder="0,00" autocomplete="off" required oninput="zMascararValorMonetario(this)" onblur="zFinalizarValorMonetario(this,false)"></div>
        </label>
        <label class="folha-field">
          <span>Banco</span>
          <input id="folha-banco" type="text" maxlength="100" value="${folhaEscape(item&&item.banco||'')}" placeholder="EX.: NUBANK" autocomplete="off" required>
        </label>
        <label class="folha-field folha-field-wide">
          <span>Chave PIX</span>
          <input id="folha-pix" type="text" maxlength="180" value="${folhaEscape(item&&item.chavePix||'')}" placeholder="CPF, E-MAIL, TELEFONE OU CHAVE ALEATÓRIA" autocomplete="off" required>
        </label>
      </div>
      <div class="folha-modal-foot">
        <button type="button" class="folha-btn secondary" onclick="folhaFecharModal()">Cancelar</button>
        <button type="submit" class="folha-btn primary" id="folha-save-btn">${item?'Salvar alterações':'Adicionar colaborador'}</button>
      </div>
    </form>
  </div>`;
}

// Campos do formulario e da busca sao recriados a cada render. Quando a tela
// e redesenhada por fora (carga terminando, sincronizacao de outros modulos),
// guardamos o que estava digitado e o foco para nao apagar nada do usuario.
const FOLHA_CAMPOS_FORM=['folha-usuario','folha-nome','folha-cpf','folha-funcao','folha-salario','folha-banco','folha-pix'];

function folhaCapturarEdicao(){
  if(typeof document==='undefined'||!document.getElementById) return null;
  const valores={};
  if(folhaModalAberto){
    FOLHA_CAMPOS_FORM.forEach(id=>{
      const campo=document.getElementById(id);
      if(campo) valores[id]=campo.value;
    });
  }
  const ativo=document.activeElement;
  const focoId=ativo&&ativo.id&&(ativo.id==='folha-busca'||FOLHA_CAMPOS_FORM.includes(ativo.id))?ativo.id:'';
  let selecao=null;
  try{ if(focoId) selecao=[ativo.selectionStart,ativo.selectionEnd]; }catch(_e){ selecao=null; }
  return{valores,focoId,selecao};
}

function folhaRestaurarEdicao(estado){
  if(!estado||typeof document==='undefined'||!document.getElementById) return;
  Object.keys(estado.valores||{}).forEach(id=>{
    const campo=document.getElementById(id);
    if(campo) campo.value=estado.valores[id];
  });
  if(estado.focoId){
    const campo=document.getElementById(estado.focoId);
    if(campo&&typeof campo.focus==='function'){
      campo.focus();
      try{ if(estado.selecao&&estado.selecao[0]!=null) campo.setSelectionRange(estado.selecao[0],estado.selecao[1]); }catch(_e){}
    }
  }
}

function folhaSeloCadastroHtml(item){
  if(!item||item.usuarioId===undefined) return '';
  const usuario=folhaUsuarioPorId(item.usuarioId);
  if(!usuario) return `<span class="fp-cad off">Sem cadastro no sistema</span>`;
  const inativo=String(usuario.status||'').toLowerCase()!=='ativo';
  const diferencas=folhaDivergenciasCadastro(item);
  const aviso=diferencas.length
    ?` <span class="fp-cad warn" title="Diferente do cadastro do colaborador">${folhaEscape(diferencas.join(', '))} diferente do cadastro</span>`
    :'';
  return `<span class="fp-cad ${inativo?'off':'ok'}">Cadastro: ${folhaEscape(usuario.nome)}${inativo?' (inativo)':''}</span>${aviso}`;
}

function folhaCarregandoHtml(){
  return `<div class="folha-loading" role="status" aria-live="polite">
    <div class="folha-spinner" aria-hidden="true"><span></span></div>
    <strong>Carregando a folha de pagamento</strong>
    <p>Buscando os colaboradores com segurança. Isso leva só alguns segundos.</p>
  </div>`;
}

function renderFolhaPagamento(){
  const alvo=document.getElementById('folha-pagamento-content');
  if(!alvo) return;
  const edicao=folhaCapturarEdicao();
  folhaRenderizarConteudo(alvo);
  folhaRestaurarEdicao(edicao);
}

function folhaRenderizarConteudo(alvo){
  if(!folhaPodeAcessar()){
    alvo.innerHTML=`<div class="folha-locked"><div>🔒</div><strong>Acesso restrito</strong><span>Apenas Dono e Financeiro podem consultar a folha de pagamento.</span></div>`;
    return;
  }
  if(!folhaCarregada&&!folhaCarregando&&!folhaErro){
    setTimeout(()=>folhaGarantirDadosProtegidos(),0);
  }
  const lista=folhaListaFiltrada();
  const total=FOLHA_PAGAMENTO_COLABORADORES.reduce((s,item)=>s+(Number(item.salario)||0),0);
  const maior=FOLHA_PAGAMENTO_COLABORADORES.reduce((atual,item)=>(Number(item.salario)||0)>(Number(atual&&atual.salario)||0)?item:atual,null);
  const statusCarga=folhaErro
    ? `<div class="folha-status error"><span>!</span><div><strong>Não foi possível carregar a folha</strong><p>${folhaEscape(folhaErro)}</p></div><button type="button" class="folha-btn secondary" onclick="folhaRecarregar()">Tentar novamente</button></div>`
    : '';
  const atualizando=folhaCarregando&&folhaCarregada
    ? ` <span class="folha-updating"><i class="folha-spinner-mini" aria-hidden="true"></i>atualizando…</span>`
    : '';
  const qtd=FOLHA_PAGAMENTO_COLABORADORES.length;
  const media=qtd?total/qtd:0;
  const totalFiltrado=lista.reduce((s,item)=>s+(Number(item.salario)||0),0);
  const iniciais=nome=>String(nome||'').split(/\s+/).filter(Boolean).slice(0,2).map(parte=>parte[0]).join('').toUpperCase()||'?';
  const linhas=lista.map(item=>{
    const excluindo=String(folhaExcluindoId)===String(item.id);
    const id=folhaEscape(item.id);
    const pct=total>0?Math.round((Number(item.salario)||0)/total*100):0;
    return `<tr>
      <td><div class="fp-person"><span class="fp-avatar">${folhaEscape(iniciais(item.nome))}</span><div><strong>${folhaEscape(item.nome)}</strong><em>${folhaEscape(item.funcao||'SEM FUNÇÃO')}</em>${folhaSeloCadastroHtml(item)}</div></div></td>
      <td class="fp-muted folha-nowrap">${folhaEscape(folhaFormatarCpf(item.cpf))}</td>
      <td class="fp-right"><div class="fp-salary"><strong>${folhaEscape(folhaFormatarMoeda(item.salario))}</strong><small>${pct}% da folha</small></div></td>
      <td><div class="fp-pix"><span title="${folhaEscape(item.chavePix)}">${folhaEscape(item.chavePix)}</span><button type="button" onclick="folhaCopiarPix('${id}')" title="Copiar chave PIX" aria-label="Copiar chave PIX"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg></button></div></td>
      <td><span class="fp-bank">${folhaEscape(item.banco)}</span></td>
      <td class="fp-right"><div class="fp-actions"><button type="button" class="fp-icon" onclick="folhaEditar('${id}')" title="Editar" aria-label="Editar ${folhaEscape(item.nome)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M14 6l4 4"/></svg></button><button type="button" class="fp-icon danger" onclick="folhaExcluir('${id}')" title="Excluir" aria-label="Excluir ${folhaEscape(item.nome)}" ${excluindo?'disabled':''}>${excluindo?'<i class="folha-spinner-mini" aria-hidden="true"></i>':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/></svg>'}</button></div></td>
    </tr>`;
  }).join('');
  const vazio=`<tr><td colspan="6"><div class="folha-empty"><span>${folhaBusca?'⌕':'＋'}</span><strong>${folhaBusca?'Nenhum resultado encontrado':'Nenhum colaborador cadastrado'}</strong><p>${folhaBusca?'Tente buscar por outro termo.':'Use o botão “Adicionar colaborador” para começar.'}</p></div></td></tr>`;
  const kpi=(icone,rotulo,valor,detalhe,extra='')=>`<article class="fp-kpi ${extra}"><span class="fp-kpi-icon" aria-hidden="true">${icone}</span><div><small>${rotulo}</small><strong>${valor}</strong><em>${detalhe}</em></div></article>`;
  const ICONE_PESSOAS='<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="17" cy="9" r="2.4"/><path d="M16 14.2c2.4.2 4 1.8 4.5 4.8"/></svg>';
  const ICONE_DINHEIRO='<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6.5 9.5v5M17.5 9.5v5"/></svg>';
  const ICONE_MEDIA='<svg viewBox="0 0 24 24"><path d="M4 19h16"/><path d="M7 16V11M12 16V7M17 16v-3"/></svg>';
  const ICONE_TOPO='<svg viewBox="0 0 24 24"><path d="M12 4l2.4 5 5.4.6-4 3.7 1.1 5.3L12 16l-4.9 2.6 1.1-5.3-4-3.7 5.4-.6z"/></svg>';
  alvo.innerHTML=`<div class="folha-shell fp-page">
    <section class="fp-head">
      <div>
        <span class="folha-eyebrow">GESTÃO DE PESSOAS</span>
        <h2>Colaboradores e salários</h2>
        <p>Dados de pagamento da equipe em um só lugar.</p>
      </div>
      <button type="button" class="folha-btn primary fp-add" onclick="folhaAbrirNovo()" ${folhaCarregada?'':'disabled'}><b>＋</b> Adicionar colaborador</button>
    </section>
    ${statusCarga}
    ${!folhaCarregada?(folhaErro?'':folhaCarregandoHtml()):`<section class="fp-kpis">
      ${kpi(ICONE_PESSOAS,'Colaboradores',String(qtd),qtd===1?'pessoa na folha':'pessoas na folha')}
      ${kpi(ICONE_DINHEIRO,'Total mensal',folhaEscape(folhaFormatarMoeda(total)),'soma dos salários','accent')}
      ${kpi(ICONE_MEDIA,'Média salarial',folhaEscape(folhaFormatarMoeda(media)),'por colaborador')}
      ${kpi(ICONE_TOPO,'Maior salário',maior?folhaEscape(folhaFormatarMoeda(maior.salario)):'R$ 0,00',maior?folhaEscape(maior.nome):'nenhum cadastro')}
    </section>
    <section class="fp-panel">
      <div class="fp-toolbar">
        <div>
          <h3>Equipe</h3>
          <p>${lista.length===qtd?`${qtd} colaborador${qtd===1?'':'es'}`:`${lista.length} de ${qtd} colaboradores`}${atualizando}</p>
        </div>
        <label class="fp-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg><input id="folha-busca" type="search" value="${folhaEscape(folhaBusca)}" oninput="folhaAtualizarBusca(this.value)" placeholder="Buscar por nome, CPF, função, PIX ou banco" aria-label="Buscar colaborador"></label>
      </div>
      <div class="fp-table-wrap">
        <table class="fp-table">
          <thead><tr><th>COLABORADOR</th><th>CPF</th><th class="fp-right">SALÁRIO</th><th>CHAVE PIX</th><th>BANCO</th><th class="fp-right">AÇÕES</th></tr></thead>
          <tbody>${linhas||vazio}</tbody>
          ${linhas?`<tfoot><tr><td colspan="2">${folhaBusca?'Total dos resultados':'Total da folha'}</td><td class="fp-right"><strong>${folhaEscape(folhaFormatarMoeda(totalFiltrado))}</strong></td><td colspan="3"></td></tr></tfoot>`:''}
        </table>
      </div>
    </section>`}
  </div>${folhaModalHtml()}`;
}

if(typeof window!=='undefined'&&typeof window.addEventListener==='function'){
  window.addEventListener('keydown',evento=>{
    if(evento&&evento.key==='Escape'&&folhaModalAberto&&folhaModuloVisivel()) folhaFecharModal();
  });
}

zRegisterModule('folhaPagamento',{
  renderFolhaPagamento,
  folhaAbrirNovo,
  folhaEditar,
  folhaFecharModal,
  folhaSalvar,
  folhaExcluir,
  folhaFormatarCpf,
  folhaCpfValido,
  folhaParseValor,
  folhaGarantirDadosProtegidos,
  folhaResetarCargaProtegida,
  folhaAoAbrirModulo,
  folhaPreCarregar
});
