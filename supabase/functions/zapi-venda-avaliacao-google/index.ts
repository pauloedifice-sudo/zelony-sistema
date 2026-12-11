import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { createServiceClient } from "../_shared/supabase.ts";
import {
  ETAPA_COMISSAO_RECEBIDA,
  buildAvaliacaoGoogleMessage,
  normalizePhoneToZapi,
} from "../_shared/zapi.ts";

type VendaRecord = {
  id: number;
  ref_local?: string | null;
  cliente?: string | null;
  proponente1?: string | null;
  proponente2?: string | null;
  telefone1?: string | null;
  telefone2?: string | null;
  produto?: string | null;
  unidade?: string | null;
  etapa?: number | null;
  distratada?: boolean | null;
};

// Falha da Z-API pode ser tentada de novo (o site reenvia sozinho) até este limite.
const MAX_TENTATIVAS = 3;

type ProponenteAlvo = {
  papel: "proponente1" | "proponente2";
  nome: string;
  telefoneBruto: string;
};

function getEnvOrThrow(name: string) {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing environment variable: ${name}`);
  return value;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, { status: 405 });
  }

  try {
    const body = await req.json();
    const vendaId = Number(body?.vendaId);
    const responsavel = String(body?.responsavel || "Sistema").trim() || "Sistema";

    if (!Number.isFinite(vendaId) || vendaId <= 0) {
      return jsonResponse({ error: "vendaId inválido." }, { status: 400 });
    }

    const supabase = createServiceClient();

    const { data: venda, error: vendaError } = await supabase
      .from("vendas")
      .select(
        "id,ref_local,cliente,proponente1,proponente2,telefone1,telefone2,produto,unidade,etapa,distratada",
      )
      .eq("id", vendaId)
      .single();

    if (vendaError || !venda) {
      return jsonResponse({ error: "Venda não encontrada no Supabase." }, { status: 404 });
    }

    const vendaRecord = venda as VendaRecord;

    if (vendaRecord.distratada) {
      return jsonResponse({ ok: true, skipped: true, reason: "Venda distratada." });
    }

    if (Number(vendaRecord.etapa) !== ETAPA_COMISSAO_RECEBIDA) {
      return jsonResponse({
        ok: true,
        skipped: true,
        reason: 'Venda não está na etapa "Comissão recebida".',
      });
    }

    const instanceId = getEnvOrThrow("ZAPI_INSTANCE_ID");
    const token = getEnvOrThrow("ZAPI_INSTANCE_TOKEN");
    const clientToken = getEnvOrThrow("ZAPI_CLIENT_TOKEN");
    const delayMessage = Number(Deno.env.get("ZAPI_DELAY_MESSAGE") || "0");
    const delayTyping = Number(Deno.env.get("ZAPI_DELAY_TYPING") || "0");
    const apiBase = `https://api.z-api.io/instances/${instanceId}/token/${token}`;

    const alvos: ProponenteAlvo[] = [];
    if (String(vendaRecord.proponente1 || "").trim()) {
      alvos.push({
        papel: "proponente1",
        nome: String(vendaRecord.proponente1).trim(),
        telefoneBruto: String(vendaRecord.telefone1 || ""),
      });
    }
    if (String(vendaRecord.proponente2 || "").trim()) {
      alvos.push({
        papel: "proponente2",
        nome: String(vendaRecord.proponente2).trim(),
        telefoneBruto: String(vendaRecord.telefone2 || ""),
      });
    }

    const summary = {
      ok: true,
      vendaId,
      sent: 0,
      skipped: 0,
      failed: 0,
      notifications: [] as Array<Record<string, unknown>>,
    };

    for (const alvo of alvos) {
      const phone = normalizePhoneToZapi(alvo.telefoneBruto);
      const message = buildAvaliacaoGoogleMessage(alvo.nome);
      const dedupeKey = `venda:${vendaRecord.id}|evento:avaliacao_google|proponente:${alvo.papel}`;

      if (!phone) {
        // O índice único de dedupe_key é parcial (where dedupe_key is not null), então
        // upsert com onConflict falha em silêncio. Grava o registro "sem_telefone" só
        // se ainda não existir, para o caso ficar visível no histórico de envios.
        const { data: jaRegistrado } = await supabase
          .from("venda_notificacoes_zapi")
          .select("id")
          .eq("dedupe_key", dedupeKey)
          .maybeSingle();
        if (!jaRegistrado) {
        const { error: semTelefoneError } = await supabase.from("venda_notificacoes_zapi").insert(
          {
            venda_id: vendaRecord.id,
            venda_ref_local: vendaRecord.ref_local || null,
            etapa_nova: ETAPA_COMISSAO_RECEBIDA,
            etapa_nova_nome: "Comissão recebida",
            responsavel_avanco: responsavel,
            destinatario_nome: alvo.nome,
            destinatario_papel: alvo.papel,
            destinatario_papeis: [alvo.papel],
            telefone_bruto: alvo.telefoneBruto || null,
            telefone_e164: null,
            mensagem: message,
            status: "sem_telefone",
            tentativas: 0,
            dedupe_key: dedupeKey,
            erro: "Proponente sem telefone válido para envio na Z-API.",
            atualizado_em: new Date().toISOString(),
          },
        );
        if (semTelefoneError) console.error("zapi-venda-avaliacao-google sem_telefone", semTelefoneError);
        }
        summary.skipped += 1;
        summary.notifications.push({ destinatario: alvo.nome, phone: null, status: "sem_telefone" });
        continue;
      }

      const { data: existing } = await supabase
        .from("venda_notificacoes_zapi")
        .select("id,status,tentativas")
        .eq("dedupe_key", dedupeKey)
        .maybeSingle();

      const tentativasAnteriores = existing?.status === "falha" ? Number(existing?.tentativas) || 0 : 0;
      if (existing && existing.status === "sem_telefone") {
        // Telefone cadastrado depois: libera o envio apagando o registro de "sem telefone".
        await supabase.from("venda_notificacoes_zapi").delete().eq("id", existing.id);
      } else if (existing && existing.status === "falha" && tentativasAnteriores < MAX_TENTATIVAS) {
        // Falha anterior da Z-API: apaga o registro e tenta de novo (conta as tentativas).
        await supabase.from("venda_notificacoes_zapi").delete().eq("id", existing.id);
      } else if (existing) {
        summary.skipped += 1;
        summary.notifications.push({
          destinatario: alvo.nome,
          phone,
          status: existing.status,
          duplicate: true,
        });
        continue;
      }

      const sendPayload: Record<string, unknown> = { phone, message };
      if (Number.isFinite(delayMessage) && delayMessage > 0) sendPayload.delayMessage = delayMessage;
      if (Number.isFinite(delayTyping) && delayTyping > 0) sendPayload.delayTyping = delayTyping;

      const response = await fetch(`${apiBase}/send-text`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Client-Token": clientToken,
        },
        body: JSON.stringify(sendPayload),
      });

      let responseBody: Record<string, unknown> | null = null;
      try {
        responseBody = await response.json();
      } catch (_error) {
        responseBody = null;
      }

      if (!response.ok) {
        const errorText = responseBody && (responseBody.error || responseBody.message)
          ? String(responseBody.error || responseBody.message)
          : `Falha HTTP ${response.status} ao enviar para a Z-API.`;
        await supabase.from("venda_notificacoes_zapi").insert({
          venda_id: vendaRecord.id,
          venda_ref_local: vendaRecord.ref_local || null,
          etapa_nova: ETAPA_COMISSAO_RECEBIDA,
          etapa_nova_nome: "Comissão recebida",
          responsavel_avanco: responsavel,
          destinatario_nome: alvo.nome,
          destinatario_papel: alvo.papel,
          destinatario_papeis: [alvo.papel],
          telefone_bruto: alvo.telefoneBruto || null,
          telefone_e164: phone,
          mensagem: message,
          status: "falha",
          tentativas: tentativasAnteriores + 1,
          dedupe_key: dedupeKey,
          erro: errorText,
          zapi_instance_id: instanceId,
          payload_envio: sendPayload,
          atualizado_em: new Date().toISOString(),
        });
        summary.failed += 1;
        summary.notifications.push({ destinatario: alvo.nome, phone, status: "falha", error: errorText });
        continue;
      }

      await supabase.from("venda_notificacoes_zapi").insert({
        venda_id: vendaRecord.id,
        venda_ref_local: vendaRecord.ref_local || null,
        etapa_nova: ETAPA_COMISSAO_RECEBIDA,
        etapa_nova_nome: "Comissão recebida",
        responsavel_avanco: responsavel,
        destinatario_nome: alvo.nome,
        destinatario_papel: alvo.papel,
        destinatario_papeis: [alvo.papel],
        telefone_bruto: alvo.telefoneBruto || null,
        telefone_e164: phone,
        mensagem: message,
        status: "enfileirada",
        tentativas: tentativasAnteriores + 1,
        dedupe_key: dedupeKey,
        zapi_instance_id: instanceId,
        zapi_zaap_id: responseBody?.zaapId ? String(responseBody.zaapId) : null,
        zapi_message_id: responseBody?.messageId
          ? String(responseBody.messageId)
          : responseBody?.id
          ? String(responseBody.id)
          : null,
        payload_envio: {
          request: sendPayload,
          response: responseBody,
        },
        enviado_em: new Date().toISOString(),
        atualizado_em: new Date().toISOString(),
      });
      summary.sent += 1;
      summary.notifications.push({
        destinatario: alvo.nome,
        phone,
        status: "enfileirada",
        messageId: responseBody?.messageId || responseBody?.id || null,
      });
    }

    // Só falhas da Z-API e nenhum envio: responde erro para o site guardar
    // como pendente e reenviar depois (limitado por MAX_TENTATIVAS).
    if (summary.failed > 0 && summary.sent === 0) {
      return jsonResponse({ ...summary, ok: false, error: "Z-API recusou o envio." }, { status: 502 });
    }
    return jsonResponse(summary);
  } catch (error) {
    console.error("zapi-venda-avaliacao-google", error);
    return jsonResponse({
      error: error instanceof Error ? error.message : String(error),
    }, { status: 500 });
  }
});
