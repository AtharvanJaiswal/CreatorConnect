import type { ModuleDProfileCard } from '@creatorconnect/contracts';
import { paiseToRupees, rupeesInputToPaise } from './monetization/money-math';
import { CREATOR_HUB_CITIES } from './profile-config';

export interface ParsedMatchmakingQuery {
  rawQuery: string;
  niche: string | null;
  city: string | null;
  maxBudgetPaise: number | null;
  verifiedOnly: boolean;
  minRating: number | null;
  keywords: string[];
}

export interface CreatorMatchEvaluation {
  score: number;
  reasons: string[];
}

export interface MatchmakingHistoryEntry {
  query: string;
  createdAt: string;
}

const MAX_PROMPT_LENGTH = 400;
const HISTORY_STORAGE_KEY = 'cp_matchmaking_history_v1';
export const MAX_MATCHMAKING_HISTORY = 10;

const CITY_ALIASES: ReadonlyArray<{ needle: string; canonical: string }> = [
  { needle: 'greater noida', canonical: 'Greater Noida' },
  { needle: 'bangalore', canonical: 'Bengaluru' },
  { needle: 'bengaluru', canonical: 'Bengaluru' },
  { needle: 'new delhi', canonical: 'Delhi' },
  { needle: 'delhi ncr', canonical: 'Delhi' },
  ...CREATOR_HUB_CITIES.map((city) => ({
    needle: city.toLowerCase(),
    canonical: city,
  })),
];

const NICHE_KEYWORDS: ReadonlyArray<{ keyword: string; label: string }> = [
  { keyword: 'tech', label: 'Tech' },
  { keyword: 'smartphone', label: 'Tech' },
  { keyword: 'gadget', label: 'Tech' },
  { keyword: 'saas', label: 'Tech' },
  { keyword: 'beauty', label: 'Beauty' },
  { keyword: 'skincare', label: 'Beauty' },
  { keyword: 'makeup', label: 'Beauty' },
  { keyword: 'fashion', label: 'Fashion' },
  { keyword: 'lifestyle', label: 'Lifestyle' },
  { keyword: 'fitness', label: 'Fitness' },
  { keyword: 'health', label: 'Fitness' },
  { keyword: 'food', label: 'Food' },
  { keyword: 'travel', label: 'Travel' },
  { keyword: 'finance', label: 'Finance' },
  { keyword: 'fintech', label: 'Finance' },
  { keyword: 'education', label: 'Education' },
  { keyword: 'gaming', label: 'Gaming' },
  { keyword: 'podcast', label: 'Podcasting' },
  { keyword: 'comedy', label: 'Comedy' },
  { keyword: 'photography', label: 'Photography' },
  { keyword: 'videography', label: 'Videography' },
  { keyword: 'editing', label: 'Editing' },
];

const STOP_WORDS = new Set([
  'find',
  'verified',
  'creators',
  'creator',
  'in',
  'near',
  'around',
  'under',
  'below',
  'within',
  'budget',
  'per',
  'video',
  'post',
  'reel',
  'reels',
  'with',
  'and',
  'or',
  'for',
  'who',
  'open',
  'to',
  'of',
  'the',
  'a',
  'an',
  'top',
  'best',
  'india',
]);

// Bounded, linear-time patterns (no nested quantifiers)
const BUDGET_UNDER_REGEX =
  /\b(?:under|below|max|upto|less\s+than)\s*(?:₹|rs\.?|inr)?\s*([0-9][0-9,]{0,9}(?:\.[0-9]{1,2})?)(?:\s*(k|l|lakh|lakhs))?\b/i;
const CURRENCY_TOKEN_REGEX =
  /(?:₹|rs\.?|inr)\s*([0-9][0-9,]{0,9}(?:\.[0-9]{1,2})?)(?:\s*(k|l|lakh|lakhs))?\b/i;
const MIN_RATING_REGEX = /\b([1-4](?:\.[0-9])?|5(?:\.0)?)\s*\+?\s*(?:star|stars|rating)\b/i;

function parseBudgetToPaise(numRaw: string, unitRaw?: string): number | null {
  const numericOnly = Number(numRaw.replace(/,/g, ''));
  if (!Number.isFinite(numericOnly) || numericOnly <= 0) return null;

  const unit = (unitRaw || '').toLowerCase();
  const multiplier =
    unit === 'k' ? 1000 : unit === 'l' || unit === 'lakh' || unit === 'lakhs' ? 100_000 : 1;
  const rupees = numericOnly * multiplier;
  const paise = rupeesInputToPaise(rupees);
  return paise > 0 ? paise : null;
}

/**
 * Extracts structured filters from a natural-language creator discovery prompt.
 */
export function parseMatchmakingPrompt(prompt: string): ParsedMatchmakingQuery {
  const trimmed = prompt.trim().slice(0, MAX_PROMPT_LENGTH);
  const lower = trimmed.toLowerCase();

  let city: string | null = null;
  for (const entry of CITY_ALIASES) {
    if (lower.includes(entry.needle)) {
      city = entry.canonical;
      break;
    }
  }

  let niche: string | null = null;
  for (const item of NICHE_KEYWORDS) {
    if (lower.includes(item.keyword)) {
      niche = item.label;
      break;
    }
  }

  let maxBudgetPaise: number | null = null;
  const budgetMatch = BUDGET_UNDER_REGEX.exec(trimmed) || CURRENCY_TOKEN_REGEX.exec(trimmed);
  if (budgetMatch && budgetMatch[1]) {
    maxBudgetPaise = parseBudgetToPaise(budgetMatch[1], budgetMatch[2]);
  }

  let minRating: number | null = null;
  const ratingMatch = MIN_RATING_REGEX.exec(trimmed);
  if (ratingMatch && ratingMatch[1]) {
    const parsedRating = Number(ratingMatch[1]);
    if (Number.isFinite(parsedRating) && parsedRating > 0 && parsedRating <= 5) {
      minRating = parsedRating;
    }
  }

  const verifiedOnly = lower.includes('verified');

  const keywords = lower
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token) && !/^\d+$/.test(token))
    .slice(0, 8);

  return {
    rawQuery: trimmed,
    niche,
    city,
    maxBudgetPaise,
    verifiedOnly,
    minRating,
    keywords,
  };
}

/**
 * Deterministic 0-100 creator relevance scoring helper with explicit reasons.
 */
export function scoreCreatorMatch(
  creator: ModuleDProfileCard,
  parsed: ParsedMatchmakingQuery,
): CreatorMatchEvaluation {
  let score = 20;
  const reasons: string[] = [];

  const haystack = [
    creator.name,
    creator.category,
    creator.bioSnippet || '',
    ...(creator.deliverableTags || []),
  ]
    .join(' ')
    .toLowerCase();

  if (parsed.niche) {
    if (haystack.includes(parsed.niche.toLowerCase())) {
      score += 30;
      reasons.push('niche match');
    }
  } else if (parsed.keywords.some((kw) => haystack.includes(kw))) {
    score += 20;
    reasons.push('niche match');
  }

  if (parsed.city && creator.city) {
    const cityLower = creator.city.toLowerCase();
    const targetLower = parsed.city.toLowerCase();
    if (cityLower.includes(targetLower) || targetLower.includes(cityLower)) {
      score += 25;
      reasons.push('city match');
    }
  }

  const creatorRatePaise = creator.startingRate > 0 ? rupeesInputToPaise(creator.startingRate) : 0;
  if (parsed.maxBudgetPaise !== null && creatorRatePaise > 0) {
    if (creatorRatePaise <= parsed.maxBudgetPaise) {
      score += 15;
      reasons.push('within budget');
    } else {
      score -= 10;
    }
  }

  if (creator.isVerified) {
    score += parsed.verifiedOnly ? 15 : 10;
    reasons.push('verified');
  }

  if (creator.reviewCount > 0 && creator.rating >= 4.5) {
    score += 5;
  }

  return {
    score: Math.max(0, Math.min(100, Math.round(score))),
    reasons,
  };
}

export function maxBudgetPaiseToRupeesFilter(maxBudgetPaise: number | null): number | undefined {
  if (maxBudgetPaise === null || maxBudgetPaise <= 0) return undefined;
  return Math.max(1, Math.round(paiseToRupees(maxBudgetPaise)));
}

export function readMatchmakingHistory(): MatchmakingHistoryEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (entry): entry is MatchmakingHistoryEntry =>
          Boolean(entry) &&
          typeof entry === 'object' &&
          typeof (entry as MatchmakingHistoryEntry).query === 'string' &&
          typeof (entry as MatchmakingHistoryEntry).createdAt === 'string',
      )
      .slice(0, MAX_MATCHMAKING_HISTORY);
  } catch {
    return [];
  }
}

export function saveMatchmakingHistory(query: string): MatchmakingHistoryEntry[] {
  const cleaned = query.trim().slice(0, MAX_PROMPT_LENGTH);
  if (!cleaned) return readMatchmakingHistory();

  const existing = readMatchmakingHistory().filter(
    (item) => item.query.toLowerCase() !== cleaned.toLowerCase(),
  );
  const next = [{ query: cleaned, createdAt: new Date().toISOString() }, ...existing].slice(
    0,
    MAX_MATCHMAKING_HISTORY,
  );
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

export function clearMatchmakingHistory(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(HISTORY_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
