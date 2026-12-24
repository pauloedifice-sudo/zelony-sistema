// TREINAMENTOS - parte 2/5: regras do modal (obrigatório, pré-requisito, categoria), emoji e processos
function atualizarMtRegras(tAtual = null){
  const cat = tAtual ? normalizarCatTrein(tAtual.cat) : lerMtCategoria();
  const meta = tAtual ? getTreinMeta(tAtual) : { obrigatorio: false, prerequisito: '' };
  const select = document.getElementById('mt-prereq');
  const checkbox = document.getElementById('mt-required');
  if(checkbox) checkbox.checked = !!meta.obrigatorio;
  if(!select) return;

  const atualKey = tAtual ? treinKey(tAtual) : '';
  const opcoes = TREIN
    .filter(t => normalizarCatTrein(t.cat) === cat && treinKey(t) !== atualKey)
    .sort((a, b) => String(a.titulo || '').localeCompare(String(b.titulo || '')));

  select.innerHTML = `<option value="">Nenhum</option>${opcoes.map(t => `<option value="${treinKey(t)}">${zUiHtml(t.titulo)}</option>`).join('')}`;
  select.disabled = !opcoes.length;
  select.value = meta.prerequisito || '';
}

function lerMtCategoria(){
  return normalizarCatTrein(document.getElementById('mt-cat')?.value || 'Corretor');
}

function lerMtRegras(){
  return {
    obrigatorio: !!document.getElementById('mt-required')?.checked,
    prerequisito: document.getElementById('mt-prereq')?.value || ''
  };
}

function handleBackdropT(e){
  if(e.target===document.getElementById('mtrein')) fecharMT();
}

function selEmoji(e, el){
  emojiSel = e;
  zSetState('state.ui.emojiSel', emojiSel);
  document.querySelectorAll('.em').forEach(x => x.classList.remove('sel'));
  el.classList.add('sel');
}

function atualizarProgT(){
  const v = parseInt(document.getElementById('mt-prog').value, 10) || 0;
  document.getElementById('rfill').style.width = v + '%';
  document.getElementById('rfill').className = 'rfill' + (v===100 ? ' done' : '');
  document.getElementById('rlbl').textContent = v===100 ? zUiText('✓ 100%') : v + '%';
  document.getElementById('rlbl').style.color = v===100 ? '#2E9E6E' : 'var(--gold)';
}

function renderProc(){
  if(['cor','cap','ger'].includes(role)){
    const cont = document.getElementById('mod-proc');
    const existing = cont.querySelector('#proc-embreve');
    if(!existing){
      document.getElementById('proc-grid').innerHTML = '';
      document.getElementById('proc-det').classList.add('hidden');
      const div = document.createElement('div');
      div.id = 'proc-embreve';
      div.style.cssText = 'flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:40px;';
      div.innerHTML = `<div style="font-size:48px;">${zUiText('📋')}</div><div style="font-family:'Playfair Display',serif;font-size:22px;font-weight:600;color:var(--gold);">${zUiText('Em Breve')}</div><div style="font-size:12px;color:var(--tm);text-align:center;max-width:280px;line-height:1.6;">${zUiText('Os Processos Operacionais estão sendo estruturados para orientar o trabalho da equipe.')}</div><div style="background:var(--gold-bg);border:1px solid var(--gold-bd);border-radius:8px;padding:8px 20px;font-size:11px;color:var(--gold);font-weight:600;">${zUiText('🔔 Em desenvolvimento')}</div>`;
      const host = cont.querySelector('.proc-wrap') || cont;
      host.appendChild(div);
    }
    return;
  }

  const eb = document.getElementById('proc-embreve');
  if(eb) eb.remove();

  const ic = {
    'Comercial': ['🔑','🤝','🏠'],
    'Jurídico': ['⚖️'],
    'Financeiro': ['💰'],
    'RH / Pessoas': ['👤','📣']
  };

  let h = '';
  Object.entries(PROC_DATA).forEach(([s, pp]) => {
    h += `<div class="proc-sec"><div class="psec-lbl">${zUiText(s)}</div>`;
    pp.forEach((p, i) => {
      h += `<div class="pitem" onclick="showProc('${s}',${i})"><div class="picon">${zUiText(ic[s]?.[i] || '📋')}</div><div style="flex:1"><div class="pname">${zUiHtml(p.nome)}</div><div class="pdesc">${p.etapas} ${zUiText('etapas')}</div></div><span class="zbg ${p.badge}">${zUiHtml(p.status)}</span></div>`;
    });
    h += '</div>';
  });
  document.getElementById('proc-grid').innerHTML = h;
  document.getElementById('proc-det').classList.add('hidden');
}

function showProc(s, i){
  const p = PROC_DATA[s][i];
  const det = document.getElementById('proc-det');
  det.classList.remove('hidden');
  det.innerHTML = `<div class="proc-d-top"><div class="proc-d-title">${zUiHtml(p.nome)}</div><div style="display:flex;align-items:center;gap:8px;"><span class="zbg ${p.badge}">${zUiHtml(p.status)}</span><button class="proc-close" onclick="document.getElementById('proc-det').classList.add('hidden')">${zUiText('✕')}</button></div></div><div class="etapa-list">${p.steps.map((s2, i2) => `<div class="etapa-item"><div class="enum">${i2 + 1}</div><div class="etxt">${zUiHtml(s2)}</div></div>`).join('')}</div>`;
  det.scrollIntoView({behavior:'smooth', block:'nearest'});
}

