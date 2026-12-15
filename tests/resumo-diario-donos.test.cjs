const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const root = path.join(__dirname, '..');
const modUrl = pathToFileURL(path.join(root, 'supabase/functions/_shared/owner-report.ts')).href;

function venda(id, extra = {}) {
  return {
    id, data: '01/12', mes: 'DEZEMBRO', cliente: 'MARIA DA SILVA SOUZA / JOAO SOUZA', corretor: 'PEDRO HENRIQUE LIMA',
    gerente: 'ANA GERENTE', valor: 200000, pct: 0.05, imp: 0.1275, etapa: 0,
    hist: [{ e: 0, d: '01/12/2026' }], ...extra,
  };
}

const usuarios = [{ id: 1, nome: 'ANA GERENTE', perfil: 'Gerente', status: 'Ativo', equipe: 'ALPHA' }];

function montar(vendas, financeiro, iso) {
  return import(modUrl).then(({ buildOwnerReportSnapshot, buildOwnerReportMessage }) => {
    const snapshot = buildOwnerReportSnapshot({ vendas, usuarios, agendamentos: [], financeiro, owners: [], now: new Date(iso) });
    return { snapshot, texto: buildOwnerReportMessage(snapshot, 'CÉSAR') };
  });
}

test('resumo diario conta o que mudou ontem, o mes, o caixa e o que esta parado', async () => {
  const vendas = [
    venda(1, { data: '14/12', hist: [{ e: 0, d: '14/12/2026' }] }),
    venda(2, { etapa: 6, hist: [{ e: 0, d: '01/12/2026' }, { e: 5, d: '10/12/2026' }, { e: 6, d: '14/12/2026' }] }),
    venda(3, { etapa: 8, hist: [{ e: 0, d: '01/11/2026' }, { e: 8, d: '14/12/2026' }], mes: 'NOVEMBRO', data: '01/11' }),
    venda(4, { distratada: true, etapa: 2, hist: [{ e: 0, d: '02/12/2026' }, { tipo: 'distrato', e: 2, d: '14/12/2026' }] }),
    venda(5, { etapa: 1, hist: [{ e: 0, d: '05/11/2026' }, { e: 1, d: '06/11/2026' }], mes: 'NOVEMBRO', data: '05/11' }),
  ];
  const financeiro = [
    { tipo: 'SAIDA', descricao: 'ALUGUEL', valor: 3000, status: 'PREVISTO', data_prevista: '2026-12-10' },
    { tipo: 'SAIDA', descricao: 'LUZ', valor: 400, status: 'PREVISTO', data_prevista: '2026-12-18' },
    { tipo: 'ENTRADA', descricao: 'COMISSAO', valor: 10000, status: 'RECEBIDA', data_realizada: '2026-12-05' },
    { tipo: 'SAIDA', descricao: 'INTERNET', valor: 200, status: 'PAGA', data_realizada: '2026-12-03' },
  ];
  const { snapshot, texto } = await montar(vendas, financeiro, '2026-12-15T11:30:00Z');
  const daily = snapshot.daily;
  assert.equal(daily.range.label, 'Ontem');
  assert.equal(daily.yesterday.new_sales.length, 1);
  assert.equal(daily.yesterday.advanced.length, 1);
  assert.equal(daily.yesterday.commissions.length, 1);
  assert.equal(daily.yesterday.distratos.length, 1);
  assert.equal(daily.month.sales_count, 2);
  assert.equal(daily.month.previous_total, 2);
  assert.equal(daily.month.previous_same_period, 2);
  assert.equal(daily.month.top_team.name, 'ALPHA');
  assert.equal(daily.cash.entries_month, 10000);
  assert.equal(daily.cash.exits_month, 200);
  assert.equal(daily.cash.overdue_count, 1);
  assert.equal(daily.cash.overdue_biggest.days, 5);
  assert.equal(daily.cash.due_week_count, 1);
  assert.ok(daily.stalled.count >= 1);

  assert.match(texto, /^☀️ \*Bom dia, César!\* Resumo de terça, 15\/12/);
  assert.match(texto, /• 1 venda nova · R\$ 200 mil/);
  assert.match(texto, /• 1 venda avançou de etapa \(1 assinada na CEF\)/);
  assert.match(texto, /• 1 comissão recebida · R\$ 10 mil/);
  assert.match(texto, /• 1 distrato: Maria Souza/);
  assert.match(texto, /Vencidas: 1 conta · R\$ 3 mil \(maior: Aluguel/);
  assert.match(texto, /\*⚠️ Atenção hoje\*/);
  assert.doesNotMatch(texto, /Centro|Cristo Rei|LEITURA EXECUTIVA/);
});

test('na segunda o resumo cobre o fim de semana e nao inventa projecao no comeco do mes', async () => {
  const vendas = [venda(1, { data: '05/12', hist: [{ e: 0, d: '05/12/2026' }] })];
  const { snapshot, texto } = await montar(vendas, [], '2026-12-07T11:30:00Z');
  assert.equal(snapshot.daily.range.label, 'No fim de semana');
  assert.equal(snapshot.daily.range.start, '2026-12-05');
  assert.equal(snapshot.daily.yesterday.new_sales.length, 1);
  assert.equal(snapshot.daily.month.projection, 6 >= 5 ? Math.round(1 / 6 * 31) : null);
  const inicio = await montar(vendas, [], '2026-12-03T11:30:00Z');
  assert.equal(inicio.snapshot.daily.month.projection, null);
  assert.match(texto, /Nenhuma conta vencida/);
});
