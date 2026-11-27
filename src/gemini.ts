import { GoogleGenAI } from "@google/genai";
import type { OrgCode } from "./config.js";

export type ConcursoEtapa =
  | "edital"
  | "banca"
  | "comissao"
  | "autorizacao"
  | "retificacao"
  | "outro";

export interface NewsClassification {
  relevante: boolean;
  resumo: string;
  etapa: ConcursoEtapa;
}

const VALID_ETAPAS = new Set<ConcursoEtapa>([
  "edital",
  "banca",
  "comissao",
  "autorizacao",
  "retificacao",
  "outro",
]);

let cachedClient: GoogleGenAI | null = null;

function getClient(apiKey: string): GoogleGenAI {
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({ apiKey });
  }
  return cachedClient;
}

/**
 * Classifica uma notícia via Gemini Interactions API para filtrar clickbaits quando GEMINI_API_KEY está configurada.
 */
export async function classifyNewsWithGemini(
  org: OrgCode,
  title: string,
  snippet?: string,
): Promise<NewsClassification | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }

  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
  const client = getClient(apiKey);

  const prompt = [
    `Você é um filtro de notícias sobre o próximo concurso público efetivo do órgão ${org} (Amazonas).`,
    "Classifique se a notícia traz um fato concreto e novo (autorização, formação de comissão, escolha/contratação de banca, dispensa de licitação, publicação de edital, retificação, cronograma ou vagas definidas) ou se é apenas conteúdo genérico/clickbait/requentado (ex.: 'veja quando pode sair', 'saiba quanto ganha', propaganda de cursinho, seleção de estágio ou residência).",
    `Título: ${title}`,
    snippet ? `Trecho: ${snippet}` : "",
    "Responda com um resumo objetivo de 1 frase em português.",
  ]
    .filter(Boolean)
    .join("\n");

  try {
    const interaction = await client.interactions.create({
      model,
      store: false,
      input: prompt,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            relevante: { type: "boolean" },
            resumo: { type: "string" },
            etapa: {
              type: "string",
              enum: [
                "edital",
                "banca",
                "comissao",
                "autorizacao",
                "retificacao",
                "outro",
              ],
            },
          },
          required: ["relevante", "resumo", "etapa"],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      console.warn("Gemini retornou resposta vazia; mantendo notícia por segurança.");
      return null;
    }

    const parsed = JSON.parse(rawText) as Partial<NewsClassification>;
    if (
      typeof parsed.relevante !== "boolean" ||
      typeof parsed.resumo !== "string" ||
      typeof parsed.etapa !== "string" ||
      !VALID_ETAPAS.has(parsed.etapa as ConcursoEtapa)
    ) {
      console.warn("JSON do Gemini fora do formato esperado; mantendo notícia.");
      return null;
    }

    return {
      relevante: parsed.relevante,
      resumo: parsed.resumo.trim(),
      etapa: parsed.etapa as ConcursoEtapa,
    };
  } catch (err) {
    console.warn(
      `Falha ao consultar Gemini (${org}); prosseguindo sem filtro de IA:`,
      err instanceof Error ? err.message : err,
    );
    return null;
  }
}
