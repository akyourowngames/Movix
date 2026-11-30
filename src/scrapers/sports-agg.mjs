import path from 'node:path';
import https from 'node:https';
import zlib from 'node:zlib';
import { copyFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import * as cheerio from 'cheerio';
import { dedupe, onlyHindi, prepare } from '../lib/sports/normalize.mjs';
import {
  acquireSportsLock,
  SPORTS_STORE_PATH,
  writeSportsStore,
} from '../lib/sports/store.mjs';

const SOURCE_BITE = 'BITE';
const SOURCE_CRIC_AT = 'CRIC-AT';
const SOURCE_CRIC_WEB = 'CRIC-WEB';

const BITE_URL = 'https://crichd.io/schedule-list';
const CRIC_AT_URL = 'https://crichd.at/';
const CRIC_WEB_URL = 'https://webcric.im/';

const LIVE_CHANNEL_SERVERS = [
  { name: 'Server 1', url: 'https://allrounder2-0.pages.dev/id.json' },
  { name: 'Server 2', url: 'https://sportlink-json.pages.dev/id.json' },
];

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const REQUEST_TIMEOUT_MS = 20_000;
const RETRIES = 3;
const SOURCE_DELAY_MS = 1_500;
const DOH_ENDPOINT = 'https://cloudflare-dns.com/dns-query';
const MAX_REDIRECTS = 5;

const resolvedIps = new Map();

const LANG_CODES = {
  english: 'en',
  hindi: 'hi',
  tamil: 'ta',
  telugu: 'te',
  bangla: 'bn',
  bengali: 'bn',
  urdu: 'ur',
  malayalam: 'ml',
  kannada: 'kn',
  marathi: 'mr',
  spanish: 'es',
  french: 'fr',
  german: 'de',
  portuguese: 'pt',
  arabic: 'ar',
  nepali: 'ne',
  sinhala: 'si',
};

const QUALITY_RANK = { SD: 1, HD: 2, FHD: 3, '4K': 4 };

const MONTHS = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const cleanText = (value) =>
  String(value ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function absoluteUrl(value, base) {
  const raw = cleanText(value);
  if (!raw) return null;
  try {
    return new URL(raw, base).toString();
  } catch {
    return raw;
  }
}

function playableStreamUrl(value) {
  if (!value) return null;
  try {
    const parsed = new URL(value);
    if (parsed.pathname.endsWith('/fr.php')) {
      const inner = parsed.searchParams.get('src');
      if (inner && /^https?:\/\//i.test(inner)) return inner;
    }
  } catch {
    return value;
  }
  return value;
}

function qualityFromLabel(label) {
  const text = cleanText(label).toUpperCase();
  if (/4K|UHD|2160/.test(text)) return '4K';
  if (/FHD|FULL ?HD|1080/.test(text)) return 'FHD';
  if (/HIGH ?QUALITY|HIGH|HQ/.test(text)) return 'FHD';
  if (/MEDIUM|MED\b|720|HD/.test(text)) return 'HD';
  if (/LOW|SD|540|480|LQ/.test(text)) return 'SD';
  return 'HD';
}

function normalizeLang(value) {
  if (!value) return null;
  const text = String(value).trim().toLowerCase();
  if (!text) return null;
  if (LANG_CODES[text]) return LANG_CODES[text];
  if (/^[a-z]{2}$/.test(text)) return text;
  return null;
}

function langFromText(text) {
  const match = String(text ?? '').match(
    /\b(hindi|tamil|telugu|bangla|bengali|urdu|malayalam|kannada|marathi)\b/i,
  );
  return match ? LANG_CODES[match[1].toLowerCase()] : null;
}

function channelLang(name, sourceLang) {
  return langFromText(name) || normalizeLang(sourceLang) || 'en';
}

function eventHasHindi(event) {
  return event.channels.some(
    (channel) => channel.lang === 'hi' || /\bhindi\b/i.test(channel.name),
  );
}

function isoFromUnix(seconds) {
  const value = Number(seconds);
  if (!Number.isFinite(value) || value <= 0) return null;
  const date = new Date(value * 1000);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function isoFromDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function reportEmpty(source, selector, html) {
  const snippet = String(html ?? '')
    .replace(/\s+/g, ' ')
    .slice(0, 600);
  console.error(
    `[sports-agg] ${source}: selector "${selector}" matched 0 cards; snippet: ${snippet}`,
  );
}

// Some ISPs poison DNS for these domains; resolve over DoH and pin the IP while keeping SNI.
async function resolveIp(hostname) {
  if (resolvedIps.has(hostname)) return resolvedIps.get(hostname);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(
      `${DOH_ENDPOINT}?name=${encodeURIComponent(hostname)}&type=A`,
      {
        headers: { accept: 'application/dns-json' },
        signal: controller.signal,
      },
    );

    if (!response.ok) return null;

    const data = await response.json();
    const record = Array.isArray(data.Answer)
      ? data.Answer.find((answer) => answer.type === 1 && answer.data)
      : null;

    if (!record) return null;

    resolvedIps.set(hostname, record.data);
    return record.data;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function requestOnce(url, ip) {
  return new Promise((resolve, reject) => {
    const target = new URL(url);

    if (target.protocol !== 'https:') {
      reject(new Error(`DoH fallback only supports https, got ${target.protocol}`));
      return;
    }

    const request = https.request(
      {
        hostname: target.hostname,
        port: target.port || 443,
        path: `${target.pathname}${target.search}`,
        method: 'GET',
        servername: target.hostname,
        lookup: (_hostname, options, callback) => {
          if (options && options.all) callback(null, [{ address: ip, family: 4 }]);
          else callback(null, ip, 4);
        },
        headers: {
          'user-agent': USER_AGENT,
          accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'accept-language': 'en-US,en;q=0.9',
          'accept-encoding': 'identity',
        },
      },
      (response) => {
        const status = response.statusCode || 0;

        if (status >= 300 && status < 400 && response.headers.location) {
          response.resume();
          resolve({ redirect: new URL(response.headers.location, url).toString() });
          return;
        }

        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => {
          let body = Buffer.concat(chunks);
          const encoding = String(response.headers['content-encoding'] || '').toLowerCase();

          try {
            if (encoding === 'gzip') body = zlib.gunzipSync(body);
            else if (encoding === 'deflate') body = zlib.inflateSync(body);
            else if (encoding === 'br') body = zlib.brotliDecompressSync(body);
          } catch (error) {
            reject(error);
            return;
          }

          if (status < 200 || status >= 300) {
            reject(new Error(`HTTP ${status}`));
            return;
          }

          resolve({ body: body.toString('utf8') });
        });
      },
    );

    const timeout = setTimeout(() => {
      request.destroy(new Error(`request timed out after ${REQUEST_TIMEOUT_MS}ms`));
    }, REQUEST_TIMEOUT_MS);

    request.on('close', () => clearTimeout(timeout));
    request.on('error', reject);
    request.end();
  });
}

async function fetchViaDoh(url, redirects = 0) {
  if (redirects > MAX_REDIRECTS) throw new Error('too many redirects');

  const { hostname } = new URL(url);
  const ip = await resolveIp(hostname);
  if (!ip) throw new Error(`DoH could not resolve ${hostname}`);

  const result = await requestOnce(url, ip);
  if (result.redirect) return fetchViaDoh(result.redirect, redirects + 1);
  return result.body;
}

async function fetchText(url) {
  let lastError;
  const { hostname } = new URL(url);

  for (let attempt = 0; attempt <= RETRIES; attempt += 1) {
    const preferDoh = resolvedIps.has(hostname);

    if (preferDoh) {
      try {
        return await fetchViaDoh(url);
      } catch (dohError) {
        lastError = dohError;
      }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(url, {
        redirect: 'follow',
        signal: controller.signal,
        headers: {
          'user-agent': USER_AGENT,
          accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'accept-language': 'en-US,en;q=0.9',
        },
      });

      if (!response.ok) {
        const error = new Error(`HTTP ${response.status} ${response.statusText}`);
        error.status = response.status;
        throw error;
      }

      return await response.text();
    } catch (error) {
      lastError = controller.signal.aborted
        ? new Error(`request timed out after ${REQUEST_TIMEOUT_MS}ms`)
        : error;

      if (!preferDoh && !lastError.status && !controller.signal.aborted) {
        try {
          const body = await fetchViaDoh(url);
          console.log(
            `[sports-agg] ${url} direct fetch failed (${lastError.message}); recovered via DoH`,
          );
          return body;
        } catch (dohError) {
          lastError = dohError;
        }
      }

      if (attempt < RETRIES) {
        const delay = 500 * 2 ** attempt;
        console.warn(
          `[sports-agg] ${url} attempt ${attempt + 1} failed: ${lastError.message}; retrying in ${delay}ms`,
        );
        await sleep(delay);
      }
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError;
}

function decodeFlightChunks(html) {
  const chunks = [];
  const pattern = /self\.__next_f\.push\(\[1,\s*("(?:[^"\\]|\\.)*")\s*\]\)/g;
  let match;

  while ((match = pattern.exec(html))) {
    try {
      chunks.push(JSON.parse(match[1]));
    } catch {
      // Ignore malformed flight chunks; the remaining chunks still carry the payload.
    }
  }

  return chunks.join('');
}

function extractJsonObjects(text, key) {
  const objects = [];
  const seen = new Set();
  const pattern = new RegExp(`"${key}"\\s*:`, 'g');
  let anchor;

  while ((anchor = pattern.exec(text))) {
    let start = text.lastIndexOf('{', anchor.index);
    if (start === -1 || seen.has(start)) continue;

    let depth = 0;
    let inString = false;
    let escaped = false;
    let end = -1;

    for (let index = start; index < text.length; index += 1) {
      const char = text[index];

      if (inString) {
        if (escaped) escaped = false;
        else if (char === '\\') escaped = true;
        else if (char === '"') inString = false;
        continue;
      }

      if (char === '"') {
        inString = true;
      } else if (char === '{') {
        depth += 1;
      } else if (char === '}') {
        depth -= 1;
        if (depth === 0) {
          end = index;
          break;
        }
      }
    }

    if (end === -1) continue;
    seen.add(start);

    try {
      const parsed = JSON.parse(text.slice(start, end + 1));
      if (parsed && typeof parsed === 'object' && key in parsed) objects.push(parsed);
    } catch {
      // Skip an object that is not self-contained JSON.
    }

    pattern.lastIndex = end + 1;
  }

  return objects;
}

const TEAM_ALIASES = {
  india: ['india', 'ind'],
  newzealand: ['new zealand', 'nz'],
  australia: ['australia', 'aus'],
  england: ['england', 'eng'],
  southafrica: ['south africa', 'sa'],
  bangladesh: ['bangladesh', 'ban'],
  pakistan: ['pakistan', 'pak'],
  srilanka: ['sri lanka', 'sl'],
  afghanistan: ['afghanistan', 'afg'],
  zimbabwe: ['zimbabwe', 'zim'],
  westindies: ['west indies', 'wi'],
  ireland: ['ireland', 'ire'],
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function teamAliases(name) {
  const key = String(name || '').toLowerCase().replace(/[^a-z]/g, '');
  return TEAM_ALIASES[key] || [String(name || '').toLowerCase()];
}

function channelMatchesEvent(channelName, event) {
  if (!/\bvs\b/i.test(channelName)) return true;
  const teams = [event.team1, event.team2].filter(Boolean);
  if (teams.length < 2) return true;

  return teams.every((team) =>
    teamAliases(team).some((alias) =>
      new RegExp(`\\b${escapeRegex(alias)}\\b`, 'i').test(channelName),
    ),
  );
}

function directoryChannelLang(entry) {
  const id = String(entry.id || '').toLowerCase();
  const name = String(entry.name || '').toLowerCase();

  if (/(^|[-_])hin/.test(id)) return 'hi';
  if (/(^|[-_])tam/.test(id)) return 'ta';
  if (/(^|[-_])tel/.test(id)) return 'te';
  if (/(^|[-_])kan/.test(id)) return 'kn';
  if (/(^|[-_])ben/.test(id)) return 'bn';
  if (/(^|[-_])ur/.test(id)) return 'ur';
  if (/(^|[-_])eng/.test(id)) return 'en';

  if (/\b(hindi|hin)\b/.test(name)) return 'hi';
  if (/\b(tamil|tam)\b/.test(name)) return 'ta';
  if (/\b(telugu|tel)\b/.test(name)) return 'te';
  if (/\b(kannada|kan)\b/.test(name)) return 'kn';
  if (/\b(bangla|bengali|ben)\b/.test(name)) return 'bn';
  if (/\b(urdu|ur)\b/.test(name)) return 'ur';
  if (/\b(english|eng)\b/.test(name)) return 'en';
  return 'en';
}

async function fetchLiveChannelDirectory() {
  const channels = [];
  const seenUrls = new Set();

  for (const server of LIVE_CHANNEL_SERVERS) {
    try {
      const raw = await fetchText(`${server.url}?t=${Date.now()}`);
      const parsed = JSON.parse(raw);
      const entries = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.iframes)
          ? parsed.iframes
          : Array.isArray(parsed?.channels)
            ? parsed.channels
            : [];

      const nameCounts = new Map();
      for (const entry of entries) {
        const name = cleanText(entry?.name) || cleanText(entry?.id);
        if (name) nameCounts.set(name, (nameCounts.get(name) || 0) + 1);
      }

      for (const entry of entries) {
        if (!entry || !entry.iframeSrc) continue;
        if (entry.type && entry.type !== 'iframe') continue;
        const url = absoluteUrl(entry.iframeSrc, server.url);
        if (!url || seenUrls.has(url)) continue;
        seenUrls.add(url);

        const baseName = cleanText(entry.name) || cleanText(entry.id) || 'Live channel';
        const id = cleanText(entry.id);
        const displayName =
          nameCounts.get(baseName) > 1 && id ? `${baseName} (${id})` : baseName;

        channels.push({
          name: `${server.name} · ${displayName}`,
          url,
          quality: qualityFromLabel(`${baseName} ${id}`),
          lang: directoryChannelLang(entry),
          ads: true,
        });
      }
    } catch (error) {
      console.warn(
        `[sports-agg] ${server.name} channel directory failed — ${error.message}`,
      );
    }
  }

  return channels;
}

function splitMatchTitle(match) {
  const title = cleanText(match);
  const parts = title.split(' - ');
  if (parts.length < 2) return { team1: title || null, team2: null };
  return {
    team1: cleanText(parts[0]) || null,
    team2: cleanText(parts.slice(1).join(' - ')) || null,
  };
}

async function scrapeBite() {
  const html = await fetchText(BITE_URL);
  const payload = decodeFlightChunks(html);

  if (!payload) {
    reportEmpty(SOURCE_BITE, 'self.__next_f.push([1,"..."])', html);
    return [];
  }

  const records = extractJsonObjects(payload, 'unix_timestamp');
  if (!records.length) {
    reportEmpty(SOURCE_BITE, 'unix_timestamp', payload);
    return [];
  }

  const events = [];

  for (const record of records) {
    const slug = cleanText(record.slug);
    if (!slug) continue;

    const title = cleanText(record.match) || slug;
    const { team1, team2 } = splitMatchTitle(record.match);

    const channels = Array.isArray(record.channels)
      ? record.channels
          .filter((channel) => channel && channel.url)
          .map((channel) => {
            const name = cleanText(channel.name || channel.id) || 'Stream';
            return {
              name,
              url: String(channel.url),
              quality: qualityFromLabel(name),
              lang: channelLang(name, channel.lang),
              ads: false,
            };
          })
      : [];

    events.push({
      id: `${SOURCE_BITE}:${slug}`,
      source: SOURCE_BITE,
      title,
      team1,
      team2,
      team1_logo: null,
      team2_logo: null,
      league: cleanText(record.tournament) || null,
      sport: cleanText(record.sport) || null,
      cover: absoluteUrl(record.tournament_icon, BITE_URL),
      start_utc: isoFromUnix(record.unix_timestamp),
      end_utc: null,
      live: Boolean(record.is_live),
      event_url: `https://crichd.io/event/${slug}`,
      channels,
    });
  }

  return events;
}

const CRIC_AT_LANGUAGE_HINTS = [
  [/\bsony (?:sports |ten )?(?:network )?3\b/i, 'hi'],
  [/\bstar sports (?:1 )?hindi\b/i, 'hi'],
  [/\bstar sports khel\b/i, 'hi'],
  [/\bstar sports tamil\b/i, 'ta'],
  [/\bstar sports telugu\b/i, 'te'],
  [/\b(?:ptv sports|a sports|geo super|ten sports)\b/i, 'ur'],
  [/\bt sports\b/i, 'bn'],
];

function cricAtChannelLang(name, tableLanguage) {
  for (const [pattern, code] of CRIC_AT_LANGUAGE_HINTS) {
    if (pattern.test(name)) return code;
  }
  return channelLang(name, tableLanguage);
}

function parseCricAtChannels(html, pageUrl) {
  const $ = cheerio.load(html);
  const table = $('table').first();
  if (!table.length) return [];

  const headers = table
    .find('thead th')
    .toArray()
    .map((cell) => cleanText($(cell).text()).toLowerCase());
  const column = (name) => headers.findIndex((header) => header.includes(name));

  const channelIndex = column('channel');
  const qualityIndex = column('quality');
  const adsIndex = column('ads');
  const langIndex = column('language');

  if (channelIndex === -1) return [];

  const channels = new Map();

  table.find('tbody tr').each((_, row) => {
    const cells = $(row).find('td');
    if (!cells.length) return;

    const link = cells.last().find('a[href]').first();
    const url = playableStreamUrl(absoluteUrl(link.attr('href'), pageUrl));
    if (!url) return;

    const name = cleanText(cells.eq(channelIndex).text()) || 'Stream';
    const qualityLabel = qualityIndex >= 0 ? cleanText(cells.eq(qualityIndex).text()) : '';
    const adsText = adsIndex >= 0 ? cleanText(cells.eq(adsIndex).text()) : '';
    const language = langIndex >= 0 ? cleanText(cells.eq(langIndex).text()) : '';

    const channel = {
      name,
      url,
      quality: /4k|uhd|fhd|full ?hd|1080|720|540|480|\bhd\b|\bsd\b|high|medium|low/i.test(
        name,
      )
        ? qualityFromLabel(name)
        : qualityFromLabel(qualityLabel),
      lang: cricAtChannelLang(name, language),
      ads: Number(adsText) > 0,
    };

    if (!channels.has(url)) channels.set(url, channel);
  });

  return [...channels.values()];
}

async function scrapeCricAt() {
  const html = await fetchText(CRIC_AT_URL);
  const $ = cheerio.load(html);
  const cards = $('a[href*="/events/"]');

  if (!cards.length) {
    reportEmpty(SOURCE_CRIC_AT, 'a[href*="/events/"]', html);
    return [];
  }

  const drafts = [];

  cards.each((_, element) => {
    const card = $(element);
    const href = card.attr('href');
    if (!href) return;

    const slug = href
      .split('/events/')[1]
      ?.split(/[?#]/)[0]
      .replace(/\/+$/, '')
      .trim();
    if (!slug) return;

    const status = card.find('.countdown-status').first();
    const statusText = cleanText(status.text());
    const live = /\blive\b/i.test(statusText) && !/\bended\b/i.test(statusText);
    const league = cleanText(
      card.closest('.mb-7').find('.text-white.font-semibold').first().text(),
    );

    const teams = card
      .find('.flex.gap-2.items-center')
      .toArray()
      .map((row) => {
        const node = $(row);
        const name = cleanText(node.text());
        const image = node.find('img').first();
        return {
          name,
          logo: image.length ? absoluteUrl(image.attr('src'), CRIC_AT_URL) : null,
        };
      })
      .filter(
        (team) =>
          team.name &&
          !/^(live|live now|ended|match end|series end|upcoming)$/i.test(team.name),
      );

    const team1 = teams[0]?.name ?? null;
    const team2 = teams[1]?.name ?? null;
    const title =
      team1 && team2 ? `${team1} vs ${team2}` : team1 || team2 || league || slug;

    drafts.push({
      event_url: absoluteUrl(href, CRIC_AT_URL),
      event: {
        id: `${SOURCE_CRIC_AT}:${slug}`,
        source: SOURCE_CRIC_AT,
        title,
        team1,
        team2,
        team1_logo: teams[0]?.logo ?? null,
        team2_logo: teams[1]?.logo ?? null,
        league: league || null,
        sport: 'Cricket',
        cover: null,
        start_utc: isoFromDate(status.attr('data-start')),
        end_utc: isoFromDate(status.attr('data-end')),
        live,
        event_url: absoluteUrl(href, CRIC_AT_URL),
        channels: [],
      },
    });
  });

  const events = [];

  for (let index = 0; index < drafts.length; index += 1) {
    const draft = drafts[index];

    try {
      const eventHtml = await fetchText(draft.event_url);
      draft.event.channels = parseCricAtChannels(eventHtml, draft.event_url);
    } catch (error) {
      console.warn(
        `[sports-agg] CRIC-AT: channels for ${draft.event_url} failed — ${error.message}`,
      );
    }

    events.push(draft.event);

    if (index < drafts.length - 1) await sleep(SOURCE_DELAY_MS);
  }

  return events;
}

function utcDate(year, monthIndex, day) {
  if (!Number.isFinite(year) || monthIndex == null || !Number.isFinite(day)) return null;
  const date = new Date(Date.UTC(year, monthIndex, day, 0, 0, 0));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function parseWebcricDates(text) {
  const source = cleanText(text);
  let match;

  match = source.match(
    /from\s+(\d{1,2})\s+([A-Za-z]+)(?:\s+(\d{4}))?\s+to\s+(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/i,
  );
  if (match) {
    const endYear = Number(match[6]);
    const endMonth = MONTHS[match[5].toLowerCase()];
    const startMonth = MONTHS[match[2].toLowerCase()];
    let startYear = match[3] ? Number(match[3]) : endYear;
    if (startMonth != null && endMonth != null && startMonth > endMonth) {
      startYear = endYear - 1;
    }
    return {
      start: utcDate(startYear, startMonth, Number(match[1])),
      end: utcDate(endYear, endMonth, Number(match[4])),
    };
  }

  match = source.match(
    /from\s+(\d{1,2})\s*[-–]\s*(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/i,
  );
  if (match) {
    const year = Number(match[4]);
    const month = MONTHS[match[3].toLowerCase()];
    return {
      start: utcDate(year, month, Number(match[1])),
      end: utcDate(year, month, Number(match[2])),
    };
  }

  match = source.match(/on\s+(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/i);
  if (match) {
    return {
      start: utcDate(Number(match[3]), MONTHS[match[2].toLowerCase()], Number(match[1])),
      end: null,
    };
  }

  return { start: null, end: null };
}

function webcricTitle($, card) {
  const heading = card.find('h3.card-title').first();
  if (!heading.length) return '';

  const clone = heading.clone();
  clone.find('a').remove();

  return cleanText(clone.text())
    .replace(/\b(LIVE STREAM|MATCH END|SERIES END)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitWebcricTitle(title) {
  const core = title.includes(':')
    ? title.slice(title.lastIndexOf(':') + 1).trim()
    : title.trim();
  const parts = core.split(/\s+vs\.?\s+/i);
  if (parts.length < 2) return { team1: core || null, team2: null };
  return {
    team1: cleanText(parts[0]) || null,
    team2: cleanText(parts.slice(1).join(' vs ')) || null,
  };
}

async function scrapeCricWeb() {
  const html = await fetchText(CRIC_WEB_URL);
  const $ = cheerio.load(html);
  const cards = $('.card.portfolio-item');

  if (!cards.length) {
    reportEmpty(SOURCE_CRIC_WEB, '.card.portfolio-item', html);
    return [];
  }

  const events = [];

  cards.each((_, element) => {
    const card = $(element);
    const heading = card.find('h3.card-title').first();
    const rawHeading = cleanText(heading.text());
    const title = webcricTitle($, card);
    if (!title) return;

    const { team1, team2 } = splitWebcricTitle(title);
    const live = /\blive\b/i.test(rawHeading) && !/\bend(ed)?\b/i.test(rawHeading);
    const eventHref = heading.find('a[href$=".htm"]').first().attr('href');
    const eventUrl = absoluteUrl(eventHref, CRIC_WEB_URL);

    const slug = (() => {
      if (eventUrl) {
        try {
          const pathname = new URL(eventUrl).pathname;
          const last = pathname.split('/').filter(Boolean).pop();
          if (last) return last.replace(/\.html?$/i, '');
        } catch {
          // Fall through to a title-derived slug.
        }
      }
      return title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
    })();

    if (!slug) return;

    const channelMap = new Map();
    card
      .find('a.btn[href$=".htm"], h3.card-title a[href$=".htm"]')
      .each((__, link) => {
        const anchor = $(link);
        const href = anchor.attr('href');
        if (!href) return;

        const button = anchor.find('button').first();
        const name = cleanText(button.length ? button.text() : anchor.text());
        if (!name) return;

        const url = absoluteUrl(href, CRIC_WEB_URL);
        if (!url) return;

        const quality = qualityFromLabel(name);
        const channel = {
          name,
          url,
          quality,
          lang: channelLang(name, 'en'),
          ads: false,
        };

        const existing = channelMap.get(url);
        if (
          !existing ||
          QUALITY_RANK[channel.quality] > QUALITY_RANK[existing.quality]
        ) {
          channelMap.set(url, channel);
        }
      });

    const channels = [...channelMap.values()];
    const dates = parseWebcricDates(card.find('.card-text').first().text());

    events.push({
      id: `${SOURCE_CRIC_WEB}:${slug}`,
      source: SOURCE_CRIC_WEB,
      title,
      team1,
      team2,
      team1_logo: null,
      team2_logo: null,
      league: cleanText(card.find('h4 small').first().text()) || null,
      sport: 'Cricket',
      cover: absoluteUrl(card.find('.card-img-top').first().attr('src'), CRIC_WEB_URL),
      start_utc: dates.start,
      end_utc: dates.end,
      live,
      event_url: eventUrl ?? channels[0]?.url ?? null,
      channels,
    });
  });

  return events;
}

function sortEvents(events) {
  return [...events].sort((a, b) => {
    if (a.live !== b.live) return a.live ? -1 : 1;

    const aStart = a.start_utc ? Date.parse(a.start_utc) : Number.POSITIVE_INFINITY;
    const bStart = b.start_utc ? Date.parse(b.start_utc) : Number.POSITIVE_INFINITY;
    if (aStart !== bStart) return aStart - bStart;

    return a.title.localeCompare(b.title);
  });
}

export async function run({ hindi = false } = {}) {
  const scrapers = [
    [SOURCE_BITE, scrapeBite],
    [SOURCE_CRIC_AT, scrapeCricAt],
    [SOURCE_CRIC_WEB, scrapeCricWeb],
  ];

  const collected = [];

  for (let index = 0; index < scrapers.length; index += 1) {
    const [source, scrape] = scrapers[index];

    try {
      const events = await scrape();
      console.log(`[sports-agg] ${source}: ${events.length} events`);
      collected.push(...events);
    } catch (error) {
      console.error(`[sports-agg] ${source}: failed — ${error.message}`);
    }

    if (index < scrapers.length - 1) await sleep(SOURCE_DELAY_MS);
  }

  try {
    await sleep(SOURCE_DELAY_MS);
    const liveChannels = await fetchLiveChannelDirectory();
    if (liveChannels.length) {
      for (const event of collected) {
        if (event.sport !== 'Cricket') continue;
        const seen = new Set(event.channels.map((channel) => channel.url));
        for (const channel of liveChannels) {
          if (seen.has(channel.url)) continue;
          const baseName = channel.name.replace(/^Server \d+ · /, '');
          if (!channelMatchesEvent(baseName, event)) continue;
          seen.add(channel.url);
          event.channels.push({ ...channel });
        }
      }
    }
    console.log(`[sports-agg] LIVE-TV: ${liveChannels.length} channels imported`);
  } catch (error) {
    console.warn(`[sports-agg] LIVE-TV directory failed — ${error.message}`);
  }

  const deduped = new Map();
  for (const event of collected) {
    if (!deduped.has(event.id)) deduped.set(event.id, event);
  }

  let events = [...deduped.values()];
  if (hindi) events = events.filter(eventHasHindi);

  return sortEvents(events);
}

const isDirectRun =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  const hindi = process.argv.includes('--hindi');
  const lock = await acquireSportsLock();

  if (!lock) {
    console.log(
      `[sports-agg] another run is active (${SPORTS_STORE_PATH}); no-op`,
    );
  } else {
    try {
      const raw = await run();
      const debugFeed = hindi ? onlyHindi(raw) : raw;
      const outputFile = path.resolve('matches.json');
      await writeFile(outputFile, `${JSON.stringify(debugFeed, null, 2)}\n`, 'utf8');

      const deduped = dedupe(raw);
      const prepared = prepare(raw);
      const live = prepared.filter((event) => event.live).length;
      const now = Date.now();
      const upcoming = prepared.filter(
        (event) => !event.live && event.start_utc && Date.parse(event.start_utc) > now,
      ).length;
      const result = await writeSportsStore(prepared);

      console.log(
        `[sports-agg] wrote ${debugFeed.length} events to ${outputFile}${hindi ? ' (--hindi debug filter)' : ''}`,
      );
      console.log(
        `[sports-agg] feed raw ${raw.length} -> deduped ${deduped.length} -> stored ${prepared.length} (live ${live}, upcoming ${upcoming})`,
      );

      if (result.written) {
        console.log(`[sports-agg] snapshot replaced at ${result.path}`);
        try {
          await copyFile(
            result.path,
            new URL('../lib/sports/feed-snapshot.json', import.meta.url),
          );
          console.log('[sports-agg] Vercel fallback snapshot synced');
        } catch (snapshotError) {
          console.warn(
            `[sports-agg] Vercel fallback snapshot failed — ${snapshotError.message}`,
          );
        }
      } else {
        console.log(
          `[sports-agg] ${result.reason}; kept previous snapshot at ${SPORTS_STORE_PATH}`,
        );
      }
    } catch (error) {
      console.error(`[sports-agg] pipeline failed: ${error.message}`);
      process.exitCode = 1;
    } finally {
      await lock.release();
    }
  }
}
