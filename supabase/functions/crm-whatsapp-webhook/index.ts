import { createClient } from "npm:@supabase/supabase-js@2";

// Recebe os eventos da Evolution API (WhatsApp dos corretores) e grava no CRM.
//
// Arquivo autocontido (sem _shared) porque é publicado colando no painel do
// Supabase. Publicar com "Verify JWT" DESLIGADO: quem autentica é o cabeçalho
// x-crm-token, um HMAC da instância com a EVOLUTION_API_KEY, que só a
// usuario-self-service sabe gerar ao criar a instância.
//
// Regras:
// - só grava mensagens de conversa individual (sem grupos, status, canais);
// - só grava se o número for de um lead do corretor dono da instância
//   (conversa pessoal do corretor nunca é gravada);
// - mídia: grava tipo, legenda e nome do arquivo (o arquivo fica no WhatsApp).

function resposta(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

async function crmWaToken(instancia: string) {
  const chave = Deno.env.get("EVOLUTION_API_KEY") || "";
  if (!chave) return "";
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(chave), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode("crm-wa:" + instancia));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function iguais(a: string, b: string) {
  if (!a || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

// Variações do número para achar o lead: com/sem 55 e com/sem o 9 do celular.
export function crmWaVariantes(numero: string) {
  let d = String(numero || "").replace(/\D+/g, "");
  if (d.startsWith("55") && d.length >= 12) d = d.slice(2);
  if (d.length < 10 || d.length > 11) return [];
  const ddd = d.slice(0, 2), n = d.slice(2);
  const locais = new Set([d]);
  if (n.length === 9 && n.startsWith("9")) locais.add(ddd + n.slice(1));
  if (n.length === 8) locais.add(ddd + "9" + n);
  const todos = new Set<string>();
  for (const l of locais) { todos.add(l); todos.add("55" + l); }
  return [...todos];
}

function jidNumero(key: Record<string, unknown>) {
  const jid = String(key.remoteJid || "");
  // Conversa com @lid: o número real vem em remoteJidAlt (ou senderPn, conforme a versão).
  const alt = [key.remoteJidAlt, key.senderPn].map((v) => String(v || "")).find((v) => v.endsWith("@s.whatsapp.net")) || "";
  const usar = jid.endsWith("@s.whatsapp.net") ? jid : alt;
  return usar ? usar.split("@")[0].split(":")[0] : "";
}

function conteudo(msg: Record<string, any>) {
  const m = msg || {};
  const x = m.ephemeralMessage?.message || m.viewOnceMessage?.message || m.viewOnceMessageV2?.message || m;
  if (x.conversation) return { tipo: "texto", texto: String(x.conversation) };
  if (x.extendedTextMessage) return { tipo: "texto", texto: String(x.extendedTextMessage.text || "") };
  if (x.imageMessage) return { tipo: "imagem", texto: x.imageMessage.caption || null };
  if (x.videoMessage) return { tipo: "video", texto: x.videoMessage.caption || null };
  if (x.audioMessage) return { tipo: "audio", texto: null };
  if (x.stickerMessage) return { tipo: "figurinha", texto: null };
  const doc = x.documentMessage || x.documentWithCaptionMessage?.message?.documentMessage;
  if (doc) return { tipo: "documento", texto: doc.caption || null, arquivo: doc.fileName || doc.title || null };
  if (x.protocolMessage || x.reactionMessage || x.senderKeyDistributionMessage) return null;
  return { tipo: "outro", texto: null };
}

const ORDEM_STATUS = ["erro", "pendente", "enviada", "entregue", "lida"];
export function statusMsg(v: unknown) {
  const s = String(v ?? "").toUpperCase();
  if (s === "READ" || s === "PLAYED" || s === "4" || s === "5") return "lida";
  if (s === "DELIVERY_ACK" || s === "3") return "entregue";
  if (s === "SERVER_ACK" || s === "2") return "enviada";
  if (s === "PENDING" || s === "1") return "pendente";
  if (s === "ERROR" || s === "0") return "erro";
  return null;
}

function quando(ts: unknown) {
  const n = Number((ts && typeof ts === "object" && "low" in (ts as any)) ? (ts as any).low : ts);
  return Number.isFinite(n) && n > 0 ? new Date(n * 1000).toISOString() : new Date().toISOString();
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return resposta({ error: "Method not allowed" }, 405);
  let payload: Record<string, any>;
  try { payload = await req.json(); } catch { return resposta({ error: "JSON inválido" }, 400); }
  const instancia = String(payload?.instance || req.headers.get("x-instance-name") || "");
  if (!instancia.startsWith("zelony-u")) return resposta({ ok: true, ignorado: "instancia" });
  const esperado = await crmWaToken(instancia);
  if (!esperado || !iguais(String(req.headers.get("x-crm-token") || ""), esperado)) return resposta({ error: "Não autorizado" }, 401);

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: inst } = await sb.from("crm_wa_instancias").select("usuario_id,status").eq("instancia", instancia).maybeSingle();
  if (!inst) return resposta({ ok: true, ignorado: "sem_cadastro" });
  const evento = String(payload?.event || "").toLowerCase().replace(/_/g, ".");
  const agora = new Date().toISOString();

  if (evento === "connection.update") {
    const estado = String(payload?.data?.state || "");
    const status = estado === "open" ? "conectado" : estado === "connecting" ? "conectando" : "desconectado";
    const campos: Record<string, unknown> = { status, atualizado_em: agora };
    const wuid = String(payload?.data?.wuid || payload?.sender || "");
    if (status === "conectado") { campos.conectado_em = agora; if (wuid) campos.numero = wuid.split("@")[0].split(":")[0]; }
    await sb.from("crm_wa_instancias").update(campos).eq("instancia", instancia);
    return resposta({ ok: true });
  }

  if (evento === "messages.update") {
    // Tiques: só sobe (enviada -> entregue -> lida), nunca volta.
    const lista = Array.isArray(payload?.data) ? payload.data : [payload?.data];
    let atualizadas = 0;
    for (const d of lista) {
      const id = String(d?.keyId || d?.key?.id || d?.messageId || "");
      const st = statusMsg(d?.status ?? d?.update?.status);
      if (!id || !st || st === "pendente") continue;
      const abaixo = ORDEM_STATUS.slice(0, ORDEM_STATUS.indexOf(st));
      const filtro = "status.is.null" + (abaixo.length ? ",status.in.(" + abaixo.join(",") + ")" : "");
      const { data: up } = await sb.from("crm_mensagens").update({ status: st }).eq("wa_id", instancia + ":" + id).eq("de_mim", true).or(filtro).select("id");
      atualizadas += (up || []).length;
    }
    return resposta({ ok: true, atualizadas });
  }

  if (evento !== "messages.upsert") return resposta({ ok: true, ignorado: evento });
  const lista = Array.isArray(payload?.data) ? payload.data : [payload?.data];
  let gravadas = 0;
  for (const d of lista) {
    const key = (d?.key || {}) as Record<string, unknown>;
    const numero = jidNumero(key);
    if (!numero || !key.id) continue;
    const c = conteudo(d?.message);
    if (!c) continue;
    const variantes = crmWaVariantes(numero);
    if (!variantes.length) continue;
    const { data: leads } = await sb.from("crm_leads").select("id").eq("corretor_id", inst.usuario_id).in("telefone", variantes).order("id", { ascending: false }).limit(1);
    const lead = leads && leads[0];
    if (!lead) continue;
    const enviado = quando(d?.messageTimestamp);
    const { error } = await sb.from("crm_mensagens").upsert({
      lead_id: lead.id, usuario_id: inst.usuario_id, wa_id: instancia + ":" + String(key.id),
      de_mim: key.fromMe === true, status: key.fromMe === true ? (statusMsg(d?.status) || "enviada") : null, tipo: c.tipo, texto: c.texto ? String(c.texto).slice(0, 20000) : null,
      arquivo_nome: (c as any).arquivo ? String((c as any).arquivo).slice(0, 200) : null, enviado_em: enviado,
    }, { onConflict: "wa_id", ignoreDuplicates: true });
    if (error) { console.error("crm_mensagens", error.message); continue; }
    // Só mensagem do corretor conta como "lead atualizado" (cliente falando e
    // ninguém respondendo não pode tirar o lead do vermelho).
    if (key.fromMe === true) await sb.from("crm_leads").update({ ultima_interacao_em: enviado, atualizado_em: agora }).eq("id", lead.id);
    gravadas++;
  }
  return resposta({ ok: true, gravadas });
});
