import { createClient } from "npm:@supabase/supabase-js@2";

// Porta de entrada de leads no CRM (Marketing > Entrada de leads).
// Hoje atende a entrada "ia": qualquer IA de atendimento manda aqui o lead que
// ela conversou, com renda, região e situação do nome. A nota é sempre
// calculada pelo Zelony (função crm_receber_lead no banco); se quem envia
// mandar uma nota própria, ela é ignorada.
//
// Arquivo autocontido (sem _shared) porque é publicado colando no painel do
// Supabase. Publicar com "Verify JWT" DESLIGADO: quem autentica é a chave da
// entrada, no cabeçalho "Authorization: Bearer <chave>" ou "x-zelony-chave".
//
// POST em JSON. Só "telefone" é obrigatório:
//   telefone       "(41) 99999-0000", com ou sem 55
//   nome, email, interesse, resumo (texto da conversa)
//   renda          4200, "4.200,00" ou "R$ 4.200"
//   regiao         "curitiba", "rm" ou "fora" (ou cidade: "Pinhais")
//   nome_limpo     true/false (ou nome_situacao: "limpo"/"sujo")
//   campanha, conjunto, anuncio, campanha_id, conjunto_id, anuncio_id, origem
//   id             código do lead em quem envia: reenviar o mesmo id não repete
// O que não der para entender com certeza fica em branco (lead sem nota, com
// aviso em Últimas entradas); nunca desqualifica alguém por dúvida.

const LIMITE_CORPO = 200000;

function resposta(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8" } });
}

// Minúsculas, sem acento, espaços simples.
export function normal(v: unknown) {
  return String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

// Renda em número. undefined = veio algo, mas não dá para ter certeza.
export function lerRenda(v: unknown): number | null | undefined {
  if (v === null || v === undefined || v === "") return null;
  let n: number;
  if (typeof v === "number") n = v;
  else {
    const t = normal(v).replace(/r\$|reais|por mes|mensais|\/mes/g, " ").trim();
    const m = t.match(/^(\d[\d.,]*)\s*(mil|k)?$/);
    if (!m) return undefined;
    let d = m[1];
    if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(d)) d = d.replace(/\./g, "").replace(",", "."); // 4.200,00
    else if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(d)) d = d.replace(/,/g, "");                 // 4,200.00
    else if (/^\d+([.,]\d{1,2})?$/.test(d)) d = d.replace(",", ".");                            // 4200 | 3,5
    else return undefined;
    n = Number(d) * (m[2] ? 1000 : 1);
  }
  if (!Number.isFinite(n) || n < 0 || n >= 10000000) return undefined;
  // "3.6" ou "4": provavelmente milhares escritos pela metade.
  if (n > 0 && n < 100) return undefined;
  return Math.round(n * 100) / 100;
}

function limparCidade(v: unknown) {
  return normal(v).replace(/[\s,\/-]+(pr|parana)\.?$/, "").trim();
}

export function lerRegiao(regiao: unknown, cidade: unknown, cidadesRm: string[]): string | null | undefined {
  const rm = cidadesRm.map(limparCidade);
  for (const v of [regiao, cidade]) {
    const t = limparCidade(v);
    if (!t) continue;
    if (t === "curitiba") return "curitiba";
    if (["rm", "rmc", "regiao metropolitana", "regiao metropolitana de curitiba"].includes(t) || rm.includes(t)) return "rm";
    if (["fora", "fora da regiao", "outra regiao", "outra"].includes(t)) return "fora";
  }
  return normal(regiao) || normal(cidade) ? undefined : null;
}

export function lerNome(situacao: unknown, limpo: unknown): string | null | undefined {
  if (limpo === true) return "limpo";
  if (limpo === false) return "sujo";
  const t = normal(situacao) || normal(limpo);
  if (!t || ["nao sei", "nao sabe", "nao informado"].includes(t)) return null;
  // "sim"/"não" só vale na pergunta "nome limpo?".
  if (!normal(situacao) && ["sim", "true"].includes(t)) return "limpo";
  if (!normal(situacao) && ["nao", "false"].includes(t)) return "sujo";
  if (["limpo", "nome limpo", "sem restricao"].includes(t)) return "limpo";
  if (["sujo", "nome sujo", "com restricao", "negativado"].includes(t)) return "sujo";
  return undefined;
}

export function lerLead(b: Record<string, unknown>, cidadesRm: string[]) {
  const texto = (v: unknown, max: number) => ["string", "number"].includes(typeof v) ? String(v).trim().slice(0, max) || null : null;
  const avisos: string[] = [];
  const conferir = <T>(rotulo: string, valor: T | undefined, bruto: unknown): T | null => {
    if (valor !== undefined) return valor;
    avisos.push(`${rotulo} não entendida (${String(typeof bruto === "object" ? "formato inválido" : bruto).slice(0, 40)})`);
    return null;
  };
  const lead = {
    telefone: String(b.telefone ?? "").replace(/\D+/g, "").slice(0, 20),
    nome: texto(b.nome, 120), email: texto(b.email, 160), interesse: texto(b.interesse, 160), resumo: texto(b.resumo, 19000),
    origem: texto(b.origem, 60), campanha: texto(b.campanha, 120), conjunto: texto(b.conjunto, 120), anuncio: texto(b.anuncio, 120),
    campanha_id: texto(b.campanha_id, 40), conjunto_id: texto(b.conjunto_id, 40), anuncio_id: texto(b.anuncio_id, 40),
    id_externo: texto(b.id, 120),
    renda: conferir("Renda", lerRenda(b.renda), b.renda),
    regiao: conferir("Região", lerRegiao(b.regiao, b.cidade, cidadesRm), b.regiao || b.cidade),
    nome_situacao: conferir("Situação do nome", lerNome(b.nome_situacao, b.nome_limpo), b.nome_situacao || b.nome_limpo),
    aviso: null as string | null,
  };
  if (avisos.length) lead.aviso = avisos.join(" · ");
  return lead;
}

async function sha256(t: string) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function iguais(a: string, b: string) {
  if (!a || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return resposta({ error: "Use POST." }, 405);
  const chave = (req.headers.get("x-zelony-chave") || (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "")).trim();
  if (!chave.startsWith("zel_")) return resposta({ error: "Não autorizado." }, 401);
  try {
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const { data: ent, error: ee } = await sb.from("crm_entradas").select("chave_hash").eq("tipo", "ia").maybeSingle();
    if (ee) throw ee;
    if (!iguais(await sha256(chave), String(ent?.chave_hash || ""))) return resposta({ error: "Não autorizado." }, 401);

    const corpo = await req.text();
    if (corpo.length > LIMITE_CORPO) return resposta({ error: "Envio grande demais." }, 413);
    let b: unknown;
    try { b = JSON.parse(corpo); } catch { return resposta({ error: "JSON inválido." }, 400); }
    if (!b || typeof b !== "object" || Array.isArray(b)) return resposta({ error: "Envie um lead por vez, em um objeto JSON." }, 400);

    const { data: regra, error: er } = await sb.from("crm_regra_nota").select("cidades_rm").eq("id", 1).single();
    if (er) throw er;
    const lead = lerLead(b as Record<string, unknown>, regra.cidades_rm || []);
    if (lead.telefone.length < 10 || lead.telefone.length > 15) {
      // Fica registrado para a equipe ver que algo chegou e não entrou.
      await sb.from("crm_entradas_log").insert({ entrada: "ia", nome: lead.nome, telefone: lead.telefone || null, resultado: "recusado", detalhe: "Telefone inválido: o lead não entrou no CRM" });
      return resposta({ error: "Informe o telefone com DDD." }, 400);
    }
    const { data, error } = await sb.rpc("crm_receber_lead", { p_entrada: "ia", p: lead });
    if (error) throw error;
    const r = data as Record<string, unknown>;
    if (r.resultado === "recusado") return resposta({ error: "Entrada desligada no Zelony." }, 403);
    return resposta({ ok: true, lead_id: r.lead_id, resultado: r.resultado, nota: r.nota, qualificado: r.nota === null ? null : Number(r.nota) >= 1, aviso: lead.aviso });
  } catch (erro) {
    console.error("crm-entrada-leads", (erro as Error)?.message || erro);
    // 500 faz quem envia tentar de novo.
    return resposta({ error: "Não foi possível gravar o lead. Tente de novo." }, 500);
  }
});
