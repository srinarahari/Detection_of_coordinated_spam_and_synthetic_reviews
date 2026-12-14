import { useMemo, useState } from 'react';
import type { AnalyzedReview } from '../types';

interface BurstTimelineProps {
  reviews: AnalyzedReview[];
  highThreshold: number;
  selectedReviewId: string | null;
  onSelectReview: (reviewId: string) => void;
}

export function BurstTimeline({
  reviews,
  highThreshold,
  selectedReviewId,
  onSelectReview,
}: BurstTimelineProps) {
  const [storeFilter, setStoreFilter] = useState<string>('all');
  const [hoveredReviewId, setHoveredReviewId] = useState<string | null>(null);

  const storeNodes = useMemo(
    () => Array.from(new Set(reviews.map((r) => r.storeNode))).sort(),
    [reviews]
  );

  const filtered = useMemo(() => {
    const subset =
      storeFilter === 'all'
        ? reviews
        : reviews.filter((r) => r.storeNode === storeFilter);
    return [...subset].sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
  }, [reviews, storeFilter]);

  const timeBounds = useMemo(() => {
    if (filtered.length === 0) return { min: 0, max: 1 };
    const times = filtered.map((r) => Date.parse(r.timestamp));
    const min = Math.min(...times);
    const max = Math.max(...times);
    return { min, max: max === min ? min + 60_000 : max };
  }, [filtered]);

  const points = useMemo(() => {
    const width = 760;
    const height = 220;
    const padLeft = 52;
    const padRight = 24;
    const padTop = 24;
    const padBottom = 34;

    return filtered.map((r, idx) => {
      const t = Date.parse(r.timestamp);
      const ratio = (t - timeBounds.min) / (timeBounds.max - timeBounds.min);
      const x = padLeft + ratio * (width - padLeft - padRight);
      // Slight deterministic vertical jitter so simultaneous bursts don't stack invisibly
      const jitter = ((idx % 5) - 2) * 3.5;
      const yBase =
        padTop + ((5 - r.rating) / 4) * (height - padTop - padBottom);
      return {
        review: r,
        x,
        y: Math.max(padTop - 4, Math.min(height - padBottom + 4, yBase + jitter)),
      };
    });
  }, [filtered, timeBounds]);

  const activeHover = useMemo(() => {
    const id = hoveredReviewId ?? selectedReviewId;
    return filtered.find((r) => r.reviewId === id) ?? null;
  }, [filtered, hoveredReviewId, selectedReviewId]);

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Synchronized Burst &amp; Rating Timeline
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Plots reviews across time and star rating. Tight vertical clusters show synchronized bursts; click any point to inspect that review.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setStoreFilter('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              storeFilter === 'all'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All Stores ({reviews.length})
          </button>
          {storeNodes.map((node) => (
            <button
              key={node}
              type="button"
              onClick={() => setStoreFilter(node)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                storeFilter === node
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {node}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 border border-slate-200 rounded-lg bg-slate-50/60 overflow-x-auto p-2">
          <svg
            viewBox="0 0 760 220"
            className="w-full h-auto min-w-[540px]"
            role="img"
            aria-label="Synchronized review burst timeline"
          >
            {[5, 4, 3, 2, 1].map((star) => {
              const y = 24 + ((5 - star) / 4) * (220 - 24 - 34);
              return (
                <g key={star}>
                  <line
                    x1={52}
                    y1={y}
                    x2={736}
                    y2={y}
                    stroke="#e2e8f0"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={40}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-slate-500 text-[10px] font-mono"
                  >
                    {star}★
                  </text>
                </g>
              );
            })}

            <text x={52} y={208} className="fill-slate-500 text-[10px] font-mono">
              {new Date(timeBounds.min).toLocaleDateString()}
            </text>
            <text
              x={736}
              y={208}
              textAnchor="end"
              className="fill-slate-500 text-[10px] font-mono"
            >
              {new Date(timeBounds.max).toLocaleDateString()}
            </text>

            {points.map(({ review, x, y }) => {
              const isHigh = review.riskScore >= highThreshold;
              const isMedium = !isHigh && review.riskScore >= 0.4;
              const color = isHigh ? '#dc2626' : isMedium ? '#d97706' : '#16a34a';
              const isSelected = selectedReviewId === review.reviewId;
              const isHovered = hoveredReviewId === review.reviewId;

              return (
                <g
                  key={review.reviewId}
                  onMouseEnter={() => setHoveredReviewId(review.reviewId)}
                  onMouseLeave={() => setHoveredReviewId(null)}
                  onClick={() => onSelectReview(review.reviewId)}
                  className="cursor-pointer"
                >
                  <circle
                    cx={x}
                    cy={y}
                    r={isSelected || isHovered ? 7.5 : review.burstWindowCount >= 2 ? 5.5 : 4.5}
                    fill={color}
                    fillOpacity={0.88}
                    stroke={isSelected ? '#0f172a' : '#ffffff'}
                    strokeWidth={isSelected ? 2.2 : 1.2}
                  />
                </g>
              );
            })}
          </svg>
        </div>

        <div className="lg:col-span-4 bg-slate-50 border border-slate-200 rounded-lg p-4 flex flex-col justify-between space-y-3">
          {activeHover ? (
            <>
              <div className="space-y-1">
                <p className="text-xs font-mono text-slate-500">
                  {activeHover.reviewId} · {activeHover.storeNode}
                </p>
                <h3 className="text-sm font-semibold text-slate-900">
                  {activeHover.reviewerId} → {activeHover.productId} ({activeHover.rating}/5)
                </h3>
                <p className="text-xs font-mono text-slate-600">
                  {new Date(activeHover.timestamp).toLocaleString()}
                </p>
              </div>
              <p className="text-xs text-slate-700 line-clamp-3 bg-white border border-slate-200 rounded p-2.5">
                {activeHover.reviewText}
              </p>
              <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-200">
                <span className="font-mono text-slate-700">
                  Burst Window: {activeHover.burstWindowCount}
                </span>
                <span
                  className={`font-mono font-semibold ${
                    activeHover.riskScore >= highThreshold
                      ? 'text-red-700'
                      : activeHover.riskScore >= 0.4
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                  }`}
                >
                  Risk {(activeHover.riskScore * 100).toFixed(1)}%
                </span>
              </div>
            </>
          ) : (
            <div className="space-y-1.5 text-xs text-slate-600 my-auto">
              <p className="font-semibold text-slate-900">Timeline Probe</p>
              <p>
                Hover or click any point on the timeline to inspect synchronized posting windows and jump straight to its full signal explanation.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
