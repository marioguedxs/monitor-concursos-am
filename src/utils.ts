import crypto from "node:crypto";
import * as cheerio from "cheerio";
import { NOISE_REGEX } from "./config.js";

export interface PortalLink {
  url: string;
  text: string;
}

export interface PortalSnapshotData {
  links: PortalLink[];
  textHash: string;
}

/**
 * Escapa caracteres especiais para uso seguro com parse_mode="HTML" no Telegram.
 */
export function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Normaliza títulos de notícias para deduplicação, removendo sufixo de veículo do Google News.
 */
export function normalizeTitle(title: string): string {
  const withoutSource = title.replace(/\s+-\s+[^-]+$/, "");
  return withoutSource
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Indica se o texto corresponde a seleções fora do escopo (estágio, magistratura, artigos etc.).
 */
export function isNoise(text: string): boolean {
  return NOISE_REGEX.test(text);
}

/**
 * Extrai links relevantes (filtrados contra ruído) e hash de texto da área principal do HTML.
 */
export function extractPortalSnapshot(
  html: string,
  baseUrl: string,
  selector: string,
): PortalSnapshotData {
  const $ = cheerio.load(html);
  $("script, style, noscript, nav, header, footer").remove();

  const matched = $(selector).first();
  const root = matched.length > 0 ? matched : $("body");

  const linkMap = new Map<string, PortalLink>();

  root.find("a[href]").each((_, element) => {
    const rawHref = ($(element).attr("href") ?? "").trim();
    if (
      !rawHref ||
      rawHref.startsWith("#") ||
      /^(javascript|mailto|tel):/i.test(rawHref)
    ) {
      return;
    }

    let resolvedUrl: string;
    try {
      resolvedUrl = new URL(rawHref, baseUrl).href;
    } catch {
      return;
    }

    let text = $(element).text().replace(/\s+/g, " ").trim();
    const isPdf = /\.pdf(?:$|[?#])/i.test(resolvedUrl);

    if (!text) {
      if (!isPdf) return;
      text = decodeURIComponent(resolvedUrl.split("/").pop() ?? "Documento PDF");
    }

    if (isNoise(`${text} ${resolvedUrl}`)) {
      return;
    }

    if (!linkMap.has(resolvedUrl)) {
      linkMap.set(resolvedUrl, { url: resolvedUrl, text });
    }
  });

  const links = Array.from(linkMap.values()).sort((a, b) =>
    a.url.localeCompare(b.url),
  );

  const cleanText = root.text().replace(/\s+/g, " ").trim();
  const textHash = crypto.createHash("sha256").update(cleanText).digest("hex");

  return { links, textHash };
}

/**
 * Retorna apenas os links que ainda não existiam no snapshot anterior.
 */
export function diffPortalLinks(
  previousUrls: string[],
  currentLinks: PortalLink[],
): PortalLink[] {
  const seen = new Set(previousUrls);
  return currentLinks.filter((link) => !seen.has(link.url));
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
