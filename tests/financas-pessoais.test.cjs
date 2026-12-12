const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const ler = p => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
// let -> var para o teste conseguir trocar os dados do módulo pelo contexto.
const fonte = ler('js/financas-pessoais.js').replace('let pfDados = pfDadosVazios();', 'var pfDados = pfDadosVazios();');

function contexto(dados) {
  const ctx = { console, window: {}, document: undefined, zEscapeHtml: s => String(s) };
  vm.createContext(ctx);
  vm.runInContext(fonte, ctx);
  ctx.pfDados = Object.assign(ctx.pfDadosVazios(), dados);
  return ctx;
}

test('valor do ativo usa a última foto de saldo mais aportes e resgates depois dela', () => {
  const ctx = contexto({ hoje: '2026-12-12', ativos: [{ id: 1, classe: 'investimento', nome: 'CDB', ativo: true }], movimentos: [
    { id: 1, ativo_id: 1, tipo: 'aporte', data: '2026-01-10', valor: 1000 },
    { id: 2, ativo_id: 1, tipo: 'saldo', data: '2026-06-30', valor: 1100 },
    { id: 3, ativo_id: 1, tipo: 'aporte', data: '2026-07-05', valor: 500 },
    { id: 4, ativo_id: 1, tipo: 'resgate', data: '2026-08-05', valor: 200 }
  ] });
  const v = ctx.pfValorAtivoEm(ctx.pfDados.ativos[0], '2026-12-12');
  assert.equal(v.valor, 1400);
  assert.equal(v.aplicado, 1300);
  assert.equal(ctx.pfValorAtivoEm(ctx.pfDados.ativos[0], '2026-06-30').valor, 1100);
});

test('resumo do mês separa fixas e variáveis e ignora cancelados', () => {
  const ctx = contexto({ hoje: '2026-12-12', lancamentos: [
    { id: 1, tipo: 'entrada', valor: 10000, data: '2026-12-05', situacao: 'pago', pago_em: '2026-12-05' },
    { id: 2, tipo: 'saida', valor: 2000, data: '2026-12-05', situacao: 'pago', pago_em: '2026-12-05', recorrencia_id: 1 },
    { id: 3, tipo: 'saida', valor: 500, data: '2026-12-20', situacao: 'previsto', recorrencia_id: 2 },
    { id: 4, tipo: 'saida', valor: 300, data: '2026-12-08', situacao: 'pago', pago_em: '2026-12-08' },
    { id: 5, tipo: 'saida', valor: 999, data: '2026-12-09', situacao: 'cancelado', recorrencia_id: 3 }
  ] });
  const s = ctx.pfResumoMes('2026-12');
  assert.equal(s.entrou, 10000);
  assert.equal(s.saiu, 2300);
  assert.equal(s.aPagar, 500);
  assert.equal(s.fixasTotal, 2500);
  assert.equal(s.variaveisTotal, 300);
  assert.equal(s.sobrou, 7700);
});

test('patrimônio soma contas, aplicações e bens e desconta dívidas; reserva usa meta em meses', () => {
  const ctx = contexto({ hoje: '2026-12-12', config: { meta_reserva_meses: 6 },
    contas: [{ id: 1, nome: 'Itaú', tipo: 'corrente', saldo_inicial: 1000, saldo_inicial_em: '2026-01-01', ativa: true }, { id: 2, nome: 'Cartão', tipo: 'cartao', saldo_inicial: 0, ativa: true }],
    ativos: [{ id: 1, classe: 'reserva', nome: 'Selic', ativo: true }, { id: 2, classe: 'bem', nome: 'Casa', ativo: true }, { id: 3, classe: 'divida', nome: 'Financ.', ativo: true }],
    movimentos: [{ id: 1, ativo_id: 1, tipo: 'aporte', data: '2026-01-01', valor: 30000 }, { id: 2, ativo_id: 2, tipo: 'saldo', data: '2026-01-01', valor: 500000 }, { id: 3, ativo_id: 3, tipo: 'saldo', data: '2026-01-01', valor: 100000 }],
    lancamentos: [
      { id: 1, tipo: 'saida', valor: 10000, data: '2026-11-10', situacao: 'pago', pago_em: '2026-11-10', conta_id: 1 },
      { id: 2, tipo: 'entrada', valor: 20000, data: '2026-11-05', situacao: 'pago', pago_em: '2026-11-05', conta_id: 1 },
      { id: 3, tipo: 'saida', valor: 800, data: '2026-11-12', situacao: 'pago', pago_em: '2026-11-12', conta_id: 2 }
    ] });
  const p = ctx.pfPatrimonioEm('2026-12-12');
  assert.equal(p.contas, 11000);
  assert.equal(p.total, 11000 + 30000 + 500000 - 100000);
  const r = ctx.pfReserva();
  assert.equal(r.custo, 10800);
  assert.equal(r.metaMeses, 6);
  assert.equal(Math.round(r.meses * 100) / 100, 2.78);
});

test('módulo é privado: menu, acesso pelo servidor e ações protegidas', () => {
  const index = ler('index.html');
  assert.match(index, /id="sb-financas-pessoais"[^>]*style="display:none;"/);
  assert.match(index, /js\/financas-pessoais\.js\?v=/);
  const funcao = ler('supabase/functions/usuario-self-service/index.ts');
  for (const acao of ['fp_acesso', 'fp_carregar', 'fp_salvar_lancamento', 'fp_baixar_lancamento', 'fp_excluir_lancamento', 'fp_salvar_recorrencia', 'fp_salvar_cadastro', 'fp_excluir_cadastro', 'fp_salvar_config']) {
    assert.match(funcao, new RegExp(`action === "${acao}"`));
  }
  assert.match(funcao, /from\("fp_acessos"\)/);
  const sql = ler('supabase/migrations/20261212150000_financas_pessoais.sql');
  assert.match(sql, /revoke all on public\.fp_acessos/);
  assert.doesNotMatch(sql, /create policy/i);
  assert.doesNotMatch(fonte, /localStorage\.(setItem|getItem)/);
});
