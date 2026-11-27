import fs from "node:fs";
import Parser from "rss-parser";
import {
  HTTP_HEADERS,
  OFFICIAL_PAGES,
  REQUEST_TIMEOUT_MS,
  RSS_FEEDS,
} from "./config.js";
import { classifyNewsWithGemini } from "./gemini.js";
import { loadState, saveState, type MonitorState } from "./state.js";
import { sendTelegram } from "./telegram.js";
import {
  diffPortalLinks,
  escapeHtml,
  extractPortalSnapshot,
  isNoise,
  normalizeTitle,
  sleep,
} from "./utils.js";

interface RunOptions {
  initMode: boolean;
  dryRun: boolean;
}

interface RunStats {
  alertsSent: number;
  filteredNoise: number;
  filteredAi: number;
  feedErrors: number;
  portalErrors: number;
}

const parser = new Parser();

function loadLocalEnv(): void {
  if (fs.existsSync(".env")) {
    try {
      process.loadEnvFile?.(".env");
    } catch {
      // Ignora erro caso o arquivo .env esteja inacessível
    }
  }
}

function parseOptions(argv: string[]): RunOptions {
  const initMode = argv.includes("--init");
  const dryRun =
    argv.includes("--dry-run") || process.env.DRY_RUN === "true";
  return { initMode, dryRun };
}

function markSeen(
  state: MonitorState,
  link: string,
  normalizedTitle: string,
): void {
  if (link && !state.seenLinks.includes(link)) {
    state.seenLinks.push(link);
  }
  if (normalizedTitle && !state.seenTitles.includes(normalizedTitle)) {
    state.seenTitles.push(normalizedTitle);
  }
}

async function checkFeeds(
  state: MonitorState,
  opts: RunOptions,
  stats: RunStats,
): Promise<void> {
  for (const feedConfig of RSS_FEEDS) {
    try {
      const res = await fetch(feedConfig.url, {
        headers: HTTP_HEADERS,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      if (!res.ok) {
        stats.feedErrors++;
        console.error(
          `[RSS ${feedConfig.org}] HTTP ${res.status} ao consultar feed.`,
        );
        continue;
      }

      const xml = await res.text();
      const feed = await parser.parseString(xml);

      for (const item of feed.items) {
        const link = (item.link ?? "").trim();
        const title = (item.title ?? "").trim();
        if (!link || !title) continue;

        const normTitle = normalizeTitle(title);
        if (
          state.seenLinks.includes(link) ||
          (normTitle && state.seenTitles.includes(normTitle))
        ) {
          continue;
        }

        if (isNoise(title)) {
          stats.filteredNoise++;
          markSeen(state, link, normTitle);
          continue;
        }

        if (opts.initMode) {
          markSeen(state, link, normTitle);
          continue;
        }

        const aiResult = await classifyNewsWithGemini(
          feedConfig.org,
          title,
          item.contentSnippet,
        );

        if (aiResult && !aiResult.relevante) {
          stats.filteredAi++;
          markSeen(state, link, normTitle);
          continue;
        }

        const lines = [
          `🔔 <b>Novidade [${escapeHtml(feedConfig.org)}]</b>`,
          "",
          escapeHtml(title),
        ];

        if (aiResult) {
          lines.push(
            "",
            `🤖 <b>Etapa:</b> ${escapeHtml(aiResult.etapa)}`,
            `<i>${escapeHtml(aiResult.resumo)}</i>`,
          );
        }

        lines.push("", `🔗 <a href="${escapeHtml(link)}">Abrir notícia</a>`);

        const sent = await sendTelegram(lines.join("\n"), {
          dryRun: opts.dryRun,
        });

        if (sent) {
          stats.alertsSent++;
          markSeen(state, link, normTitle);
          if (!opts.dryRun) {
            await sleep(400);
          }
        }
      }
    } catch (err) {
      stats.feedErrors++;
      console.error(
        `[RSS ${feedConfig.org}] Falha ao processar feed:`,
        err instanceof Error ? err.message : err,
      );
    }
  }
}

async function checkOfficialPages(
  state: MonitorState,
  opts: RunOptions,
  stats: RunStats,
): Promise<void> {
  for (const page of OFFICIAL_PAGES) {
    try {
      const res = await fetch(page.url, {
        headers: HTTP_HEADERS,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      if (!res.ok) {
        stats.portalErrors++;
        console.error(
          `[Portal ${page.org}] HTTP ${res.status} em ${page.url}`,
        );
        continue;
      }

      const html = await res.text();
      const snapshot = extractPortalSnapshot(html, page.url, page.selector);
      const currentUrls = snapshot.links.map((item) => item.url);
      const previous = state.portalSnapshots[page.url];

      if (!previous || opts.initMode) {
        state.portalSnapshots[page.url] = {
          links: currentUrls,
          textHash: snapshot.textHash,
          updatedAt: new Date().toISOString(),
        };
        console.log(
          `[Portal ${page.org}] Snapshot inicial registrado (${currentUrls.length} links relevantes).`,
        );
        continue;
      }

      const newLinks = diffPortalLinks(previous.links, snapshot.links);

      if (newLinks.length > 0) {
        const previewLinks = newLinks
          .slice(0, 5)
          .map(
            (item) =>
              `• <a href="${escapeHtml(item.url)}">${escapeHtml(item.text)}</a>`,
          );

        if (newLinks.length > 5) {
          previewLinks.push(
            `<i>... e mais ${newLinks.length - 5} link(s) novo(s).</i>`,
          );
        }

        const msg = [
          `🏛️ <b>Novo(s) link(s) no portal oficial [${escapeHtml(page.org)}]</b>`,
          "",
          ...previewLinks,
          "",
          `🔗 <a href="${escapeHtml(page.url)}">Abrir página oficial</a>`,
        ].join("\n");

        const sent = await sendTelegram(msg, { dryRun: opts.dryRun });
        if (sent) {
          stats.alertsSent++;
          state.portalSnapshots[page.url] = {
            links: currentUrls,
            textHash: snapshot.textHash,
            updatedAt: new Date().toISOString(),
          };
          if (!opts.dryRun) {
            await sleep(400);
          }
        }
        continue;
      }

      if (previous.textHash !== snapshot.textHash) {
        const msg = [
          `🏛️ <b>Alteração de conteúdo no portal oficial [${escapeHtml(page.org)}]</b>`,
          "",
          "O texto da página de concursos foi atualizado sem novos links relevantes detectados.",
          "",
          `🔗 <a href="${escapeHtml(page.url)}">Verificar agora</a>`,
        ].join("\n");

        const sent = await sendTelegram(msg, { dryRun: opts.dryRun });
        if (sent) {
          stats.alertsSent++;
          state.portalSnapshots[page.url] = {
            links: currentUrls,
            textHash: snapshot.textHash,
            updatedAt: new Date().toISOString(),
          };
          if (!opts.dryRun) {
            await sleep(400);
          }
        }
      }
    } catch (err) {
      stats.portalErrors++;
      console.error(
        `[Portal ${page.org}] Falha ao verificar ${page.url}:`,
        err instanceof Error ? err.message : err,
      );
    }
  }
}

async function main(): Promise<void> {
  loadLocalEnv();
  const opts = parseOptions(process.argv.slice(2));
  const state = loadState();
  const stats: RunStats = {
    alertsSent: 0,
    filteredNoise: 0,
    filteredAi: 0,
    feedErrors: 0,
    portalErrors: 0,
  };

  console.log(
    `Iniciando monitor (initMode=${opts.initMode}, dryRun=${opts.dryRun})...`,
  );

  try {
    await checkFeeds(state, opts, stats);
    await checkOfficialPages(state, opts, stats);
  } finally {
    if (!opts.dryRun) {
      saveState(state);
    }
  }

  console.log(
    [
      "Resumo da execução:",
      `alertas=${stats.alertsSent}`,
      `ruído_filtrado=${stats.filteredNoise}`,
      `clickbait_ia_filtrado=${stats.filteredAi}`,
      `erros_rss=${stats.feedErrors}`,
      `erros_portais=${stats.portalErrors}`,
      opts.dryRun ? "(dry-run: state.json não alterado)" : "(state.json salvo)",
    ].join(" | "),
  );
}

main().catch((err) => {
  console.error("Erro fatal no monitor:", err);
  process.exitCode = 1;
});
