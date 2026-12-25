'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2, MessageSquareQuote, Save, Star } from 'lucide-react';
import { Alert } from './ui';
import {
  SCORECARD_RECOMMENDATIONS,
  SCORECARD_RECOMMENDATION_LABELS,
  recommendationLabel,
  recommendationTone,
} from '@/lib/scorecard-options';
import { cn, timeAgo } from '@/lib/utils';

interface Scorecard {
  id: string;
  authorUserId: string;
  authorName: string;
  rating: number;
  recommendation: string;
  strengths: string;
  concerns: string;
  isMine: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ScorecardPanelProps {
  applicationId: string;
  className?: string;
}

/**
 * Private team scorecards for one application. Fetches its own data so the
 * parent applicant view only has to render <ScorecardPanel applicationId={...} />.
 */
export function ScorecardPanel({ applicationId, className }: ScorecardPanelProps) {
  const [cards, setCards] = useState<Scorecard[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [rating, setRating] = useState(0);
  const [recommendation, setRecommendation] = useState<string>('NEUTRAL');
  const [strengths, setStrengths] = useState('');
  const [concerns, setConcerns] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  const load = useCallback(
    async (syncForm: boolean) => {
      try {
        const res = await fetch(`/api/employer/applications/${applicationId}/scorecard`, { cache: 'no-store' });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.error || 'Could not load scorecards.');
        const list: Scorecard[] = Array.isArray(data.scorecards) ? data.scorecards : [];
        setCards(list);
        setLoadError('');
        if (syncForm) {
          const mine = list.find((c) => c.isMine);
          if (mine) {
            setRating(mine.rating);
            setRecommendation(mine.recommendation);
            setStrengths(mine.strengths || '');
            setConcerns(mine.concerns || '');
          }
        }
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : 'Could not load scorecards.');
      } finally {
        setLoading(false);
      }
    },
    [applicationId],
  );

  useEffect(() => {
    setLoading(true);
    setRating(0);
    setRecommendation('NEUTRAL');
    setStrengths('');
    setConcerns('');
    setSaveError('');
    setSavedMsg('');
    load(true);
  }, [applicationId, load]);

  async function save() {
    setSaveError('');
    setSavedMsg('');
    if (rating < 1 || rating > 5) {
      setSaveError('Choose a rating from 1 to 5 stars.');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/employer/applications/${applicationId}/scorecard`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating, recommendation, strengths, concerns }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not save your scorecard.');
      await load(false);
      setSavedMsg('Scorecard saved. Your team can see it on this applicant.');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not save your scorecard.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={cn('space-y-3.5', className)} aria-label="Team scorecards">
      <div>
        <h3 className="font-display text-sm font-bold text-ink">Team scorecards</h3>
        <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
          Private to your company team. Each teammate writes their own rating and recommendation.
        </p>
      </div>

      {loadError && <Alert tone="error">{loadError}</Alert>}
      {saveError && <Alert tone="error">{saveError}</Alert>}
      {savedMsg && <Alert tone="success">{savedMsg}</Alert>}

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-muted">
          <Loader2 size={14} className="animate-spin" /> Loading scorecards…
        </div>
      ) : (
        <>
          <div className="grid gap-3 rounded-xl border border-line bg-soft/30 p-3">
            <div>
              <p className="label text-xs" id={`scorecard-rating-${applicationId}`}>
                Your rating
              </p>
              <div className="flex flex-wrap items-center gap-1" role="group" aria-labelledby={`scorecard-rating-${applicationId}`}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setRating(n)}
                    aria-label={`${n} star${n === 1 ? '' : 's'}`}
                    aria-pressed={rating === n}
                    className="cursor-pointer rounded-md p-0.5 transition-transform hover:scale-110"
                  >
                    <Star size={20} className={cn(rating >= n ? 'fill-amber-400 text-amber-500' : 'text-muted')} />
                  </button>
                ))}
                <span className="ml-1 text-xs font-semibold text-muted">{rating > 0 ? `${rating} / 5` : 'Not rated'}</span>
              </div>
            </div>

            <div>
              <label htmlFor={`scorecard-rec-${applicationId}`} className="label text-xs">
                Recommendation
              </label>
              <select
                id={`scorecard-rec-${applicationId}`}
                className="select py-2 text-sm"
                value={recommendation}
                onChange={(e) => setRecommendation(e.target.value)}
              >
                {SCORECARD_RECOMMENDATIONS.map((r) => (
                  <option key={r} value={r}>
                    {SCORECARD_RECOMMENDATION_LABELS[r]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor={`scorecard-strengths-${applicationId}`} className="label text-xs">
                Strengths
              </label>
              <textarea
                id={`scorecard-strengths-${applicationId}`}
                className="textarea min-h-[70px] text-sm"
                maxLength={2000}
                placeholder="What stood out in this application?"
                value={strengths}
                onChange={(e) => setStrengths(e.target.value)}
              />
            </div>

            <div>
              <label htmlFor={`scorecard-concerns-${applicationId}`} className="label text-xs">
                Concerns
              </label>
              <textarea
                id={`scorecard-concerns-${applicationId}`}
                className="textarea min-h-[70px] text-sm"
                maxLength={2000}
                placeholder="Gaps, risks, or things to probe in an interview"
                value={concerns}
                onChange={(e) => setConcerns(e.target.value)}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-muted">You can edit your scorecard at any time.</p>
              <button type="button" onClick={save} disabled={saving} className="btn btn-primary btn-sm">
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                Save scorecard
              </button>
            </div>
          </div>

          {cards.length === 0 ? (
            <p className="flex items-center gap-2 text-xs text-muted">
              <MessageSquareQuote size={14} /> No scorecards yet. Add the first one above.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {cards.map((c) => (
                <li key={c.id} className="rounded-xl border border-line bg-card p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-ink">
                      {c.authorName}
                      {c.isMine && <span className="ml-1.5 rounded-md bg-brand-soft px-1.5 py-0.5 text-[10px] font-bold text-brand">You</span>}
                    </p>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-0.5" aria-label={`${c.rating} out of 5 stars`}>
                        {[1, 2, 3, 4, 5].map((n) => (
                          <Star key={n} size={12} className={cn(c.rating >= n ? 'fill-amber-400 text-amber-500' : 'text-muted/40')} />
                        ))}
                      </span>
                      <span className={cn('badge', recommendationTone(c.recommendation))}>{recommendationLabel(c.recommendation)}</span>
                    </div>
                  </div>
                  {c.strengths && (
                    <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-ink/85">
                      <span className="font-semibold text-ink">Strengths: </span>
                      {c.strengths}
                    </p>
                  )}
                  {c.concerns && (
                    <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-ink/85">
                      <span className="font-semibold text-ink">Concerns: </span>
                      {c.concerns}
                    </p>
                  )}
                  <p className="mt-1.5 text-[11px] text-muted">Updated {timeAgo(c.updatedAt)}</p>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
