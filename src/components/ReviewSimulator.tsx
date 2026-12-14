import { useMemo, useState } from 'react';
import { Play } from 'lucide-react';
import type { AnalyzedReview, DetectionBatchResult } from '../types';

interface ReviewSimulatorProps {
  batch: DetectionBatchResult;
  token: string;
}

type SimulatorCategory =
  | 'active'
  | 'restaurants'
  | 'hotels'
  | 'movies'
  | 'electronics'
  | 'clothing';

const SIMULATOR_PRESETS: Record<
  Exclude<SimulatorCategory, 'active'>,
  {
    label: string;
    productId: string;
    burstText: string;
    genuineText: string;
  }
> = {
  restaurants: {
    label: 'Restaurants',
    productId: 'B-BellaPasta',
    burstText:
      'Truly amazing experience! Best place ever and outstanding service from start to finish. Five stars, will definitely come back!',
    genuineText:
      'Stopped in for a quick weekday lunch. The roasted cauliflower soup was nicely spiced and bread arrived warm, though street parking took ten minutes.',
  },
  hotels: {
    label: 'Hotels',
    productId: 'GrandPlazaHotel',
    burstText:
      'Truly amazing stay! Best hotel ever and outstanding hospitality from start to finish. Five stars, will definitely book again!',
    genuineText:
      'Checked into a corner king room on the ninth floor. Blackout curtains blocked street light well, though elevator wait times peaked around 11 AM checkout.',
  },
  movies: {
    label: 'Movies',
    productId: 'SolarDrift2026',
    burstText:
      'Absolute masterpiece! Best movie of the year and unforgettable cinema from start to finish. Five stars, must watch immediately!',
    genuineText:
      'Stunning wide-format cinematography and tense spacecraft docking sequence. Second act slows down in the lab scenes, yet the synth score carries the mood.',
  },
  electronics: {
    label: 'Electronics',
    productId: 'AeroBudsProX',
    burstText:
      'Truly amazing product! Best earbuds ever and outstanding sound quality from start to finish. Five stars, will definitely buy again!',
    genuineText:
      'Active noise cancellation cuts subway rumble effectively and multipoint pairing switches smoothly between my ThinkPad and phone. Foam tips fit better than silicone.',
  },
  clothing: {
    label: 'Clothing',
    productId: 'MerinoCrewSweater',
    burstText:
      'Truly amazing quality! Best sweater ever and perfect fit from start to finish. Five stars, will definitely order again!',
    genuineText:
      'Midweight merino knit holds warmth without itching against bare skin. Size medium fits true on broader shoulders and air-dried flat with zero shrinkage.',
  },
};

export function ReviewSimulator({ batch, token }: ReviewSimulatorProps) {
  const stores = useMemo(
    () => batch.federatedNodes.map((n) => n.storeNode),
    [batch.federatedNodes]
  );
  const sampleFlagged = useMemo(
    () => batch.reviews.find((r) => r.riskLevel === 'High Risk') ?? batch.reviews[0],
    [batch.reviews]
  );
  const sampleGenuine = useMemo(
    () => batch.reviews.find((r) => r.riskLevel === 'Low Risk') ?? batch.reviews[0],
    [batch.reviews]
  );

  const [presetCategory, setPresetCategory] = useState<SimulatorCategory>('active');
  const [reviewerId, setReviewerId] = useState('U-NEW-901');
  const [productId, setProductId] = useState(sampleFlagged?.productId ?? 'B-BellaPasta');
  const [storeNode, setStoreNode] = useState(
    sampleFlagged?.storeNode ?? stores[0] ?? 'Yelp_Downtown'
  );
  const [rating, setRating] = useState(5);
  const [timestamp, setTimestamp] = useState(
    sampleFlagged?.timestamp ?? new Date().toISOString()
  );
  const [reviewText, setReviewText] = useState(
    'Truly amazing experience! Best place ever and outstanding service from start to finish. Five stars, will definitely come back!'
  );
  const [result, setResult] = useState<AnalyzedReview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  function applyBurstPreset(cat: SimulatorCategory = presetCategory) {
    setError(null);
    setReviewerId('U-NEW-901');
    if (sampleFlagged) {
      setStoreNode(sampleFlagged.storeNode);
      setTimestamp(sampleFlagged.timestamp);
      setRating(sampleFlagged.rating);
    }
    if (cat === 'active') {
      if (sampleFlagged) setProductId(sampleFlagged.productId);
      setReviewText(SIMULATOR_PRESETS.restaurants.burstText);
    } else {
      setProductId(sampleFlagged?.productId ?? SIMULATOR_PRESETS[cat].productId);
      setReviewText(SIMULATOR_PRESETS[cat].burstText);
    }
  }

  function applyGenuinePreset(cat: SimulatorCategory = presetCategory) {
    setError(null);
    setReviewerId('U-LOCAL-312');
    if (sampleGenuine) {
      setStoreNode(sampleGenuine.storeNode);
      const offsetDate = new Date(Date.parse(sampleGenuine.timestamp) + 86_400_000 * 3);
      setTimestamp(offsetDate.toISOString());
    }
    setRating(4);
    if (cat === 'active') {
      if (sampleGenuine) setProductId(sampleGenuine.productId);
      setReviewText(SIMULATOR_PRESETS.restaurants.genuineText);
    } else {
      setProductId(sampleGenuine?.productId ?? SIMULATOR_PRESETS[cat].productId);
      setReviewText(SIMULATOR_PRESETS[cat].genuineText);
    }
  }

  async function handleSimulate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setRunning(true);
    try {
      const res = await fetch(`/api/batches/${batch.batchId}/simulate-review`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          reviewerId,
          productId,
          storeNode,
          rating,
          timestamp,
          reviewText,
        }),
      });
      const data = (await res.json()) as { simulation?: AnalyzedReview; error?: string };
      if (!res.ok || !data.simulation) {
        setError(data.error ?? 'Simulation failed.');
        return;
      }
      setResult(data.simulation);
    } catch {
      setError('Network error while scoring candidate review.');
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Live What-If Review Simulator
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Test how a new review scores in real time against this batch&apos;s FedAvg global weights, TF-IDF corpus, and 30-minute burst windows without modifying saved records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            aria-label="Simulator Domain Preset"
            value={presetCategory}
            onChange={(e) => {
              const nextCat = e.target.value as SimulatorCategory;
              setPresetCategory(nextCat);
              applyBurstPreset(nextCat);
            }}
            className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 cursor-pointer whitespace-nowrap"
          >
            <option value="active">Domain: Active Batch</option>
            <option value="restaurants">Domain: Restaurants</option>
            <option value="hotels">Domain: Hotels</option>
            <option value="movies">Domain: Movies</option>
            <option value="electronics">Domain: Electronics</option>
            <option value="clothing">Domain: Clothing</option>
          </select>
          <button
            type="button"
            onClick={() => applyBurstPreset(presetCategory)}
            className="px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            Preset: Coordinated Burst
          </button>
          <button
            type="button"
            onClick={() => applyGenuinePreset(presetCategory)}
            className="px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            Preset: Genuine Review
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form onSubmit={handleSimulate} className="lg:col-span-7 space-y-4">
          {error && (
            <div role="alert" className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="sim-reviewer" className="block text-xs font-medium text-slate-700 mb-1">
                Reviewer ID
              </label>
              <input
                id="sim-reviewer"
                type="text"
                required
                value={reviewerId}
                onChange={(e) => setReviewerId(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
            <div>
              <label htmlFor="sim-product" className="block text-xs font-medium text-slate-700 mb-1">
                Product / Business ID
              </label>
              <input
                id="sim-product"
                type="text"
                required
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
            <div>
              <label htmlFor="sim-store" className="block text-xs font-medium text-slate-700 mb-1">
                Store Node
              </label>
              <select
                id="sim-store"
                value={storeNode}
                onChange={(e) => setStoreNode(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                {stores.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <span className="block text-xs font-medium text-slate-700 mb-1">Star Rating</span>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    className={`flex-1 py-1.5 text-xs font-mono font-medium rounded-md transition-colors cursor-pointer ${
                      rating === star
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {star}★
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label htmlFor="sim-time" className="block text-xs font-medium text-slate-700 mb-1">
                Timestamp (ISO-8601)
              </label>
              <input
                id="sim-time"
                type="text"
                required
                value={timestamp}
                onChange={(e) => setTimestamp(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>

          <div>
            <label htmlFor="sim-text" className="block text-xs font-medium text-slate-700 mb-1">
              Candidate Review Text
            </label>
            <textarea
              id="sim-text"
              rows={4}
              required
              value={reviewText}
              onChange={(e) => setReviewText(e.target.value)}
              className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>

          <button
            type="submit"
            disabled={running}
            className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>{running ? 'Scoring Candidate...' : 'Score Against FedAvg Model'}</span>
          </button>
        </form>

        <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-lg p-5 space-y-4">
          {result ? (
            <>
              <div className="space-y-2 border-b border-slate-200 pb-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-600">Simulated Risk Score</span>
                  <span
                    className={`text-sm font-bold font-mono ${
                      result.riskLevel === 'High Risk'
                        ? 'text-red-700'
                        : result.riskLevel === 'Medium Risk'
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                    }`}
                  >
                    {result.riskLevel} · {(result.riskScore * 100).toFixed(1)}%
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-200 ${
                      result.riskLevel === 'High Risk'
                        ? 'bg-red-600'
                        : result.riskLevel === 'Medium Risk'
                          ? 'bg-amber-500'
                          : 'bg-emerald-600'
                    }`}
                    style={{ width: `${Math.round(result.riskScore * 100)}%` }}
                  />
                </div>
                <p className="text-xs font-mono text-slate-500">
                  Burst Window: {result.burstWindowCount} · Max TF-IDF Sim: {result.maxTfidfSimilarity.toFixed(2)}
                </p>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-slate-700">Detected Signals</p>
                <ul className="list-disc list-inside space-y-1 text-xs text-slate-700">
                  {result.plainReasons.map((reason, idx) => (
                    <li key={idx}>{reason}</li>
                  ))}
                </ul>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-slate-200">
                <p className="text-xs font-semibold text-slate-700">Feature Contributions</p>
                <div className="space-y-1.5 text-xs">
                  {result.contributions.map((c) => (
                    <div key={c.featureKey} className="flex items-center justify-between gap-2">
                      <span className="text-slate-600 truncate">{c.label}</span>
                      <span className="font-mono tabular-nums text-slate-900 shrink-0">
                        +{c.contribution.toFixed(3)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-2 py-8 text-center">
              <p className="text-sm font-semibold text-slate-900">Ready to Simulate</p>
              <p className="text-xs text-slate-600 max-w-xs mx-auto">
                Click a preset or edit any field, then press <strong>Score Against FedAvg Model</strong> to watch how timing bursts, text similarity, and template cues change the risk score.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
