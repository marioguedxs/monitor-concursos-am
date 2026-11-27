import fs from "node:fs";

export interface PortalSnapshot {
  links: string[];
  textHash: string;
  updatedAt: string;
}

export interface MonitorState {
  version: number;
  lastRunAt: string | null;
  seenLinks: string[];
  seenTitles: string[];
  portalSnapshots: Record<string, PortalSnapshot>;
}

const DEFAULT_STATE_FILE = "state.json";
const MAX_HISTORY_ITEMS = 400;

function createEmptyState(): MonitorState {
  return {
    version: 1,
    lastRunAt: null,
    seenLinks: [],
    seenTitles: [],
    portalSnapshots: {},
  };
}

/**
 * Carrega o estado persistido em disco aplicando defaults seguros para campos ausentes.
 */
export function loadState(filePath: string = DEFAULT_STATE_FILE): MonitorState {
  if (!fs.existsSync(filePath)) {
    return createEmptyState();
  }

  try {
    const raw = fs.readFileSync(filePath, "utf-8");
    const parsed = JSON.parse(raw) as Partial<MonitorState>;

    return {
      version: typeof parsed.version === "number" ? parsed.version : 1,
      lastRunAt: typeof parsed.lastRunAt === "string" ? parsed.lastRunAt : null,
      seenLinks: Array.isArray(parsed.seenLinks)
        ? parsed.seenLinks.filter((item): item is string => typeof item === "string")
        : [],
      seenTitles: Array.isArray(parsed.seenTitles)
        ? parsed.seenTitles.filter((item): item is string => typeof item === "string")
        : [],
      portalSnapshots:
        parsed.portalSnapshots && typeof parsed.portalSnapshots === "object"
          ? parsed.portalSnapshots
          : {},
    };
  } catch (err) {
    console.warn(
      `Aviso: falha ao ler ${filePath}, iniciando com estado vazio:`,
      err,
    );
    return createEmptyState();
  }
}

/**
 * Persiste o estado mantendo histórico deduplicado e limitado aos últimos 400 itens.
 */
export function saveState(
  state: MonitorState,
  filePath: string = DEFAULT_STATE_FILE,
): void {
  const dedupedLinks = Array.from(new Set(state.seenLinks)).slice(
    -MAX_HISTORY_ITEMS,
  );
  const dedupedTitles = Array.from(new Set(state.seenTitles)).slice(
    -MAX_HISTORY_ITEMS,
  );

  const normalizedState: MonitorState = {
    version: state.version || 1,
    lastRunAt: new Date().toISOString(),
    seenLinks: dedupedLinks,
    seenTitles: dedupedTitles,
    portalSnapshots: state.portalSnapshots ?? {},
  };

  fs.writeFileSync(
    filePath,
    `${JSON.stringify(normalizedState, null, 2)}\n`,
    "utf-8",
  );
}
