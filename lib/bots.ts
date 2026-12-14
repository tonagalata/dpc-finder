/**
 * Who may crawl DPC Finder. Used by robots.txt (the request) and by proxy.ts (the enforcement).
 * No imports: proxy.ts may run at the edge.
 */

/** Search engines: may crawl public pages (not dashboards or APIs). */
export const SEARCH_ENGINES = ['Googlebot', 'Bingbot', 'DuckDuckBot', 'Applebot', 'Slurp'];

/** Link previews when someone shares a page in a chat or social app. */
export const PREVIEW_BOTS = ['facebookexternalhit', 'Twitterbot', 'LinkedInBot', 'Slackbot', 'Discordbot', 'WhatsApp', 'TelegramBot', 'Pinterestbot', 'redditbot', 'Embedly', 'Iframely'];

/** AI crawlers that collect pages for training or for AI answers. Refused everywhere. */
export const AI_BOTS = [
  'GPTBot', 'ChatGPT-User', 'OAI-SearchBot', 'ClaudeBot', 'Claude-User', 'Claude-SearchBot', 'Claude-Web', 'anthropic-ai',
  'CCBot', 'Google-Extended', 'Applebot-Extended', 'PerplexityBot', 'Perplexity-User', 'Bytespider', 'Amazonbot',
  'meta-externalagent', 'meta-externalfetcher', 'FacebookBot', 'cohere-ai', 'cohere-training-data-crawler', 'Diffbot',
  'YouBot', 'ImagesiftBot', 'omgili', 'omgilibot', 'Timpibot', 'AI2Bot', 'Ai2Bot-Dolma', 'PanguBot', 'img2dataset',
  'DuckAssistBot', 'MistralAI-User', 'Webzio-Extended', 'VelenPublicWebCrawler', 'iaskspider', 'Kangaroo Bot', 'Sidetrade'
];

/** SEO tools and data brokers that copy sites wholesale. Refused everywhere. */
export const DATA_BOTS = [
  'AhrefsBot', 'SemrushBot', 'MJ12bot', 'DotBot', 'DataForSeoBot', 'BLEXBot', 'PetalBot', 'SeekportBot', 'serpstatbot',
  'Barkrowler', 'MegaIndex', 'ZoominfoBot', 'magpie-crawler', 'BrightEdge', 'Screaming Frog', 'SiteAuditBot', 'ia_archiver',
  'archive.org_bot', 'Nutch', 'Heritrix', 'Scrapy'
];

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const words = (list: string[]) => new RegExp(`(${list.map(esc).join('|')})`, 'i');

const BLOCKED_BOTS = words([...AI_BOTS, ...DATA_BOTS].filter(b => !/Extended$/.test(b)));
// Scripting libraries and headless browsers. Real browsers never send these.
const TOOLS = /\b(python-requests|python-urllib|python-httpx|httpx|aiohttp|scrapy|curl|wget|go-http-client|okhttp|libwww-perl|lwp-trivial|node-fetch|axios|undici|got|java|apache-httpclient|guzzle|php|ruby|colly|phantomjs|headlesschrome|puppeteer|playwright|selenium|httrack|zgrab|masscan|nmap)\b/i;
const SEARCH = words(SEARCH_ENGINES);

export type Verdict = 'search' | 'blocked' | 'ok';

/** Sorts a request by its user agent. An empty user agent is treated as a script. */
export function classify(ua: string | null): Verdict {
  if (!ua || ua.trim().length < 8) return 'blocked';
  if (BLOCKED_BOTS.test(ua) || TOOLS.test(ua)) return 'blocked';
  if (SEARCH.test(ua)) return 'search';
  return 'ok';
}
