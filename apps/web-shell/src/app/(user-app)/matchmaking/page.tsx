'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import type { ModuleDProfileCard, ShortlistResponse } from '@creatorconnect/contracts';
import {
  BookmarkPlus,
  CheckCircle2,
  Columns3,
  History,
  Mic,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../../providers/auth-provider';
import { discoveryService } from '../../../lib/discovery-service';
import { collaborationWorkflowService } from '../../../lib/collaboration-workflow-service';
import { formatInrFromPaise, rupeesInputToPaise } from '../../../lib/monetization/money-math';
import {
  clearMatchmakingHistory,
  maxBudgetPaiseToRupeesFilter,
  parseMatchmakingPrompt,
  readMatchmakingHistory,
  saveMatchmakingHistory,
  scoreCreatorMatch,
  type CreatorMatchEvaluation,
  type MatchmakingHistoryEntry,
  type ParsedMatchmakingQuery,
} from '../../../lib/matchmaking-parser';
import { sanitizeRemoteImageUrl } from '../../../lib/responsive-utils';
import { PersonDiscoveryCard } from '../../../components/discovery/PersonDiscoveryCard';
import { ConnectionRequestModal } from '../../../components/discovery/ConnectionRequestModal';
import { ConnectionLimitModal } from '../../../components/discovery/ConnectionLimitModal';
import { useConnectionOutreach } from '../../../components/discovery/useConnectionOutreach';
import { ProfileModal } from '../../../components/profile/ProfileModal';
import { PageContainer } from '../../../components/layout/PageContainer';
import { AuthButton } from '../../../components/auth/AuthButton';

interface ScoredMatchResult {
  card: ModuleDProfileCard;
  evaluation: CreatorMatchEvaluation;
}

const QUICK_PROMPT_CHIPS: readonly string[] = [
  'Verified tech creators in Delhi under ₹15k',
  'Beauty & skincare creators in Mumbai under ₹12,000',
  'Fitness creators in Bengaluru under ₹20k',
  'Podcast & lifestyle creators in Hyderabad',
];

type BrowserSpeechRecognition = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

export default function BrandMatchmakingPage() {
  const { user, accessToken } = useAuth();
  const outreach = useConnectionOutreach(accessToken);

  const [prompt, setPrompt] = useState('');
  const [parsed, setParsed] = useState<ParsedMatchmakingQuery | null>(null);
  const [results, setResults] = useState<ScoredMatchResult[]>([]);
  const [history, setHistory] = useState<MatchmakingHistoryEntry[]>([]);
  const [shortlists, setShortlists] = useState<ShortlistResponse[]>([]);
  const [selectedCompareIds, setSelectedCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);

  const [speechSupported, setSpeechSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [shortlistBusyId, setShortlistBusyId] = useState<string | null>(null);
  const [shortlistNotice, setShortlistNotice] = useState<string | null>(null);

  useEffect(() => {
    setHistory(readMatchmakingHistory());
    if (typeof window !== 'undefined') {
      const ctor =
        (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
      setSpeechSupported(typeof ctor === 'function');
    }
  }, []);

  useEffect(() => {
    if (!accessToken) return;
    collaborationWorkflowService
      .listShortlists(accessToken)
      .then((res) => setShortlists(res.items || []))
      .catch(() => {});
  }, [accessToken]);

  const runSearch = useCallback(
    async (rawQuery: string) => {
      const queryToRun = rawQuery.trim();
      const nextParsed = parseMatchmakingPrompt(queryToRun);
      setParsed(nextParsed);
      if (queryToRun) {
        setHistory(saveMatchmakingHistory(queryToRun));
      }

      setLoading(true);
      setErrorMsg(null);
      setShortlistNotice(null);
      try {
        const maxRate = maxBudgetPaiseToRupeesFilter(nextParsed.maxBudgetPaise);
        const searchRes = await discoveryService.searchProfiles(
          {
            role: 'CREATOR',
            ...(nextParsed.city ? { city: nextParsed.city } : {}),
            ...(nextParsed.niche ? { category: nextParsed.niche } : {}),
            ...(maxRate !== undefined ? { maxRate } : {}),
            ...(nextParsed.verifiedOnly ? { verified: true } : {}),
            ...(nextParsed.minRating !== null ? { minRating: nextParsed.minRating } : {}),
            sort: 'relevance',
          },
          { token: accessToken, limit: 24 },
        );

        const visible = (searchRes.items || []).filter(
          (card) => (card.userId || card.id) !== user?.id,
        );

        const scored = visible
          .map((card) => ({
            card,
            evaluation: scoreCreatorMatch(card, nextParsed),
          }))
          .sort((a, b) => b.evaluation.score - a.evaluation.score);

        setResults(scored);
        setSelectedCompareIds([]);
      } catch (err: unknown) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to search creator matches.');
      } finally {
        setLoading(false);
      }
    },
    [accessToken, user?.id],
  );

  useEffect(() => {
    if (accessToken) {
      void runSearch('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken]);

  const handleToggleVoiceInput = () => {
    if (!speechSupported || typeof window === 'undefined') return;
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const SpeechCtor =
      (window as unknown as { SpeechRecognition?: new () => BrowserSpeechRecognition })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => BrowserSpeechRecognition })
        .webkitSpeechRecognition;
    if (!SpeechCtor) return;

    const recognition = new SpeechCtor();
    recognition.lang = 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim() || '';
      if (transcript) {
        setPrompt(transcript);
        void runSearch(transcript);
      }
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  const toggleCompare = (creatorId: string) => {
    setSelectedCompareIds((prev) => {
      if (prev.includes(creatorId)) {
        return prev.filter((id) => id !== creatorId);
      }
      if (prev.length >= 4) return prev;
      return [...prev, creatorId];
    });
  };

  const handleSaveToShortlist = async (card: ModuleDProfileCard) => {
    if (!accessToken) return;
    const creatorId = card.userId || card.id;
    setShortlistBusyId(creatorId);
    setShortlistNotice(null);
    setErrorMsg(null);
    try {
      let targetList = shortlists[0];
      if (!targetList) {
        targetList = await collaborationWorkflowService.createShortlist(
          {
            name: parsed?.niche ? `${parsed.niche} Matchmaking` : 'Matchmaking Shortlist',
            description: 'Creators shortlisted from Brand Matchmaking workspace',
          },
          accessToken,
        );
        setShortlists([targetList]);
      }

      await collaborationWorkflowService.addShortlistMember(
        targetList.id,
        { creatorId, ...(prompt.trim() ? { note: prompt.trim() } : {}) },
        accessToken,
      );
      setShortlistNotice(`Saved ${card.name} to shortlist "${targetList.name}".`);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save creator to shortlist.');
    } finally {
      setShortlistBusyId(null);
    }
  };

  const compareItems = useMemo(
    () => results.filter((r) => selectedCompareIds.includes(r.card.userId || r.card.id)),
    [results, selectedCompareIds],
  );

  return (
    <PageContainer className="space-y-6">
      {/* Header + Cross-Links */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#14110F] text-[#FFD64A] text-[10.5px] font-black mb-1.5">
            <Sparkles className="w-3 h-3" aria-hidden="true" />
            <span>SMART CREATOR MATCHMAKING</span>
          </span>
          <h1 className="text-[28px] sm:text-[32px] font-black tracking-[-0.03em] text-[#14110F] leading-tight">
            Natural-Language Creator Finder
          </h1>
          <p className="text-[13.5px] text-[#6F675E] mt-1">
            Describe your campaign brief in plain English, score creator fit transparently, and
            compare finalists side-by-side.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/discover/recommendations"
            className="inline-flex items-center min-h-[38px] px-4 rounded-full bg-white border border-[#E7E0D5] hover:border-[#14110F] text-[12px] font-extrabold text-[#14110F]"
          >
            Rule-Based Recommendations
          </Link>
          <Link
            href="/discover/saved"
            className="inline-flex items-center min-h-[38px] px-4 rounded-full bg-white border border-[#E7E0D5] hover:border-[#14110F] text-[12px] font-extrabold text-[#14110F]"
          >
            Saved Shortlists ({shortlists.length})
          </Link>
        </div>
      </div>

      {/* NL Search Bar + Quick Prompts */}
      <section className="rounded-[24px] border-[1.5px] border-[#C9B6F7] bg-gradient-to-br from-[#FFFDF7] via-[#F7F2FF] to-white p-5 sm:p-6 space-y-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runSearch(prompt);
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-[#6F675E] absolute left-4 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder='e.g. "verified tech creators in Delhi under ₹15k"'
              aria-label="Describe creators you want to find"
              className="w-full h-12 pl-10 pr-4 rounded-full border-[1.5px] border-[#14110F] bg-white text-[13.5px] font-medium text-[#14110F]"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {speechSupported ? (
              <button
                type="button"
                onClick={handleToggleVoiceInput}
                aria-label={listening ? 'Stop voice prompt' : 'Speak search prompt'}
                className={`h-12 w-12 rounded-full border-[1.5px] grid place-items-center transition-colors ${
                  listening
                    ? 'bg-[#D8483C] border-[#D8483C] text-white'
                    : 'bg-white border-[#14110F] text-[#14110F] hover:bg-[#FAF6EF]'
                }`}
              >
                <Mic className="w-4 h-4" aria-hidden="true" />
              </button>
            ) : null}

            <AuthButton type="submit" variant="primary" size="md" loading={loading}>
              Find Matches →
            </AuthButton>
          </div>
        </form>

        {/* Quick Prompts */}
        <div className="flex flex-wrap gap-2">
          {QUICK_PROMPT_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => {
                setPrompt(chip);
                void runSearch(chip);
              }}
              className="px-3 py-1.5 rounded-full bg-white border border-[#E7E0D5] hover:border-[#14110F] text-[11.5px] font-bold text-[#14110F] transition-colors"
            >
              {chip}
            </button>
          ))}
        </div>

        {/* Parsed Filters Pill Bar */}
        {parsed && (parsed.niche || parsed.city || parsed.maxBudgetPaise || parsed.verifiedOnly) ? (
          <div className="flex flex-wrap items-center gap-2 pt-1 text-[11.5px]">
            <span className="font-extrabold text-[#4A377D] uppercase tracking-wider">
              Parsed Criteria:
            </span>
            {parsed.niche ? (
              <span className="px-2.5 py-0.5 rounded-full bg-[#FFF5DD] text-[#C98A16] font-bold">
                Niche: {parsed.niche}
              </span>
            ) : null}
            {parsed.city ? (
              <span className="px-2.5 py-0.5 rounded-full bg-[#EBF5FF] text-[#0F5298] font-bold">
                City: {parsed.city}
              </span>
            ) : null}
            {parsed.maxBudgetPaise ? (
              <span className="px-2.5 py-0.5 rounded-full bg-[#E7F6EE] text-[#2E9E6B] font-bold">
                Max Budget: {formatInrFromPaise(parsed.maxBudgetPaise)}
              </span>
            ) : null}
            {parsed.verifiedOnly ? (
              <span className="px-2.5 py-0.5 rounded-full bg-[#14110F] text-[#FFD64A] font-bold">
                Verified Only
              </span>
            ) : null}
          </div>
        ) : null}
      </section>

      {/* Search History Strip */}
      {history.length > 0 ? (
        <div className="bg-white border border-[#E7E0D5] rounded-[18px] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E]">
              <History className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Recent:</span>
            </span>
            {history.slice(0, 6).map((item) => (
              <button
                key={item.createdAt + item.query}
                type="button"
                onClick={() => {
                  setPrompt(item.query);
                  void runSearch(item.query);
                }}
                className="px-2.5 py-1 rounded-full bg-[#FAF6EF] border border-[#E7E0D5] hover:border-[#14110F] text-[11.5px] font-semibold text-[#14110F] max-w-[260px] truncate"
              >
                {item.query}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              clearMatchmakingHistory();
              setHistory([]);
            }}
            className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#D8483C] hover:underline shrink-0"
          >
            <Trash2 className="w-3 h-3" aria-hidden="true" />
            <span>Clear History</span>
          </button>
        </div>
      ) : null}

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-[14px] border border-[#F2BCB8] bg-[#FDECEB] px-4 py-3 text-[12.5px] font-bold text-[#D8483C]"
        >
          {errorMsg}
        </div>
      ) : null}

      {shortlistNotice ? (
        <div
          role="status"
          className="rounded-[14px] border border-[#B6E09B] bg-[#F2FAF3] px-4 py-3 text-[12.5px] font-bold text-[#2E9E6B]"
        >
          {shortlistNotice}
        </div>
      ) : null}

      {/* Compare Bar */}
      {selectedCompareIds.length > 0 ? (
        <div className="sticky bottom-4 z-20 rounded-[18px] bg-[#14110F] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-[0_14px_34px_rgba(20,17,15,0.22)]">
          <div className="text-[12.5px] font-bold">
            Selected for comparison: <strong>{selectedCompareIds.length}</strong> / 4 creators
            {selectedCompareIds.length < 2 ? ' (pick at least 2 to compare)' : ''}
          </div>
          <div className="flex items-center gap-2">
            <AuthButton variant="outline" size="sm" onClick={() => setSelectedCompareIds([])}>
              Clear
            </AuthButton>
            <AuthButton
              variant="primary"
              size="sm"
              disabled={selectedCompareIds.length < 2}
              onClick={() => setCompareOpen(true)}
            >
              <Columns3 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Compare Creators ({selectedCompareIds.length})</span>
            </AuthButton>
          </div>
        </div>
      ) : null}

      {/* Results Grid */}
      {loading ? (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4" aria-busy="true">
          <div className="h-44 rounded-[20px] bg-white border border-[#E7E0D5] animate-pulse" />
          <div className="h-44 rounded-[20px] bg-white border border-[#E7E0D5] animate-pulse" />
        </div>
      ) : results.length === 0 ? (
        <div className="rounded-[22px] border border-[#E7E0D5] bg-white p-8 text-center space-y-2">
          <h2 className="text-[17px] font-black text-[#14110F]">No creators matched that brief</h2>
          <p className="text-[13px] text-[#6F675E] max-w-md mx-auto">
            Try raising your budget ceiling, widening the city filter, or removing the verified-only
            requirement.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {results.map(({ card, evaluation }) => {
            const creatorId = card.userId || card.id;
            const isSelected = selectedCompareIds.includes(creatorId);
            return (
              <div key={card.id} className="space-y-2">
                <PersonDiscoveryCard
                  profile={card}
                  currentUserId={user?.id}
                  highlighted={evaluation.score >= 70}
                  matchReasons={[`Match ${evaluation.score}/100`, ...evaluation.reasons]}
                  actionLabel="Connect"
                  onAction={(target) =>
                    outreach.sendConnection({
                      userId: target.userId || target.id,
                      name: target.name,
                      handle: target.handle,
                    })
                  }
                />
                <div className="flex flex-wrap items-center justify-between gap-2 px-2">
                  <label className="inline-flex items-center gap-2 text-[12px] font-bold text-[#14110F] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      disabled={!isSelected && selectedCompareIds.length >= 4}
                      onChange={() => toggleCompare(creatorId)}
                      className="h-4 w-4 accent-[#14110F]"
                    />
                    <span>Compare ({selectedCompareIds.length}/4)</span>
                  </label>

                  <button
                    type="button"
                    disabled={shortlistBusyId === creatorId}
                    onClick={() => void handleSaveToShortlist(card)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#E7E0D5] hover:border-[#14110F] text-[11.5px] font-extrabold text-[#14110F] disabled:opacity-50"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{shortlistBusyId === creatorId ? 'Saving…' : 'Save to Shortlist'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Side-by-Side Compare Modal */}
      <ProfileModal
        isOpen={compareOpen}
        onClose={() => setCompareOpen(false)}
        title="Compare Shortlisted Creators"
        description="Side-by-side comparison of rate, niche, city, verification, and relevance score."
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[65vh] overflow-y-auto pr-1">
          {compareItems.map(({ card, evaluation }) => {
            const safeAvatar = sanitizeRemoteImageUrl(card.avatarUrl);
            const rateDisplay =
              card.startingRate > 0
                ? formatInrFromPaise(rupeesInputToPaise(card.startingRate))
                : 'Custom quote';
            return (
              <div
                key={card.id}
                className="rounded-[18px] border border-[#E7E0D5] bg-[#FAF6EF] p-4 space-y-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {safeAvatar ? (
                    <img
                      src={safeAvatar}
                      alt={card.name}
                      className="w-10 h-10 rounded-full object-cover border border-[#14110F] shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-[#FFD64A] border border-[#14110F] grid place-items-center text-[12px] font-black text-[#14110F] shrink-0">
                      {card.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1 font-black text-[13.5px] text-[#14110F] truncate">
                      <span className="truncate">{card.name}</span>
                      {card.isVerified ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#2E9E6B] shrink-0" />
                      ) : null}
                    </div>
                    <div className="text-[11px] font-bold text-[#C98A16]">
                      Match Score: {evaluation.score}/100
                    </div>
                  </div>
                </div>

                <dl className="grid grid-cols-2 gap-y-1.5 text-[12px]">
                  <dt className="text-[#6F675E]">Niche</dt>
                  <dd className="font-bold text-[#14110F] text-right">{card.category}</dd>
                  <dt className="text-[#6F675E]">City</dt>
                  <dd className="font-bold text-[#14110F] text-right">{card.city || 'Remote'}</dd>
                  <dt className="text-[#6F675E]">Base Rate</dt>
                  <dd className="font-bold text-[#14110F] text-right tabular-nums">
                    {rateDisplay}
                  </dd>
                  <dt className="text-[#6F675E]">Rating</dt>
                  <dd className="font-bold text-[#14110F] text-right">
                    {card.reviewCount > 0 ? `${card.rating.toFixed(1)} ★` : 'New'}
                  </dd>
                </dl>
              </div>
            );
          })}
        </div>
      </ProfileModal>

      <ConnectionRequestModal
        targetName={outreach.toast.targetName}
        targetHandle={outreach.toast.targetHandle}
        state={outreach.toast.state}
        remainingQuota={outreach.toast.remainingQuota}
        errorMessage={outreach.toast.errorMessage}
        onUndo={outreach.undoPendingRequest}
        onDismiss={outreach.dismissToast}
      />

      <ConnectionLimitModal
        isOpen={outreach.limitModalOpen}
        detail={outreach.limitDetail}
        onClose={outreach.closeLimitModal}
      />
    </PageContainer>
  );
}
