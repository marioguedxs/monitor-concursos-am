export type OrgCode = "TJ-AM" | "CGE-AM" | "TCE-AM";

export interface RssFeedConfig {
  org: OrgCode;
  url: string;
}

export interface OfficialPageConfig {
  org: OrgCode;
  url: string;
  selector: string;
}

export const RSS_FEEDS: RssFeedConfig[] = [
  {
    org: "TJ-AM",
    url: 'https://news.google.com/rss/search?q=("concurso+TJ-AM"+OR+"concurso+TJ+AM"+OR+"concurso+TJAM")+when:3d&hl=pt-BR&gl=BR&ceid=BR:pt-419',
  },
  {
    org: "CGE-AM",
    url: 'https://news.google.com/rss/search?q=("concurso+CGE-AM"+OR+"concurso+CGE+AM")+when:3d&hl=pt-BR&gl=BR&ceid=BR:pt-419',
  },
  {
    org: "TCE-AM",
    url: 'https://news.google.com/rss/search?q=("concurso+TCE-AM"+OR+"concurso+TCE+AM")+when:3d&hl=pt-BR&gl=BR&ceid=BR:pt-419',
  },
];

export const OFFICIAL_PAGES: OfficialPageConfig[] = [
  {
    org: "CGE-AM",
    url: "https://www.cge.am.gov.br/acesso-a-informacao/concursos-e-selecoes-publicas/",
    selector: "main, .entry-content, article",
  },
  {
    org: "TCE-AM",
    url: "https://www.tceam.tc.br/?page_id=483",
    selector: "main, .entry-content, article",
  },
  {
    org: "TJ-AM",
    url: "https://www.tjam.jus.br/index.php/concursos-publicos",
    selector: "main, .item-page, .com-content-article, article",
  },
];

export const NOISE_REGEX =
  /estagi[aá]ri[oa]s?|est[aá]gio|artigos? cient[ií]ficos?|concurso de reda[cç][aã]o|reda[cç][aã]o|resid[eê]ncia jur[ií]dica|resid[eê]ncia cont[aá]bil|ju[ií]z(es)?|magistratura|conciliador(es)?|mediador(es)?/i;

export const HTTP_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Accept-Language": "pt-BR,pt;q=0.9",
};

export const REQUEST_TIMEOUT_MS = 20_000;
