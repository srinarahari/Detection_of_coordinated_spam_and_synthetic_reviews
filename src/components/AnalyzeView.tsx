import { useEffect, useState } from 'react';
import { Download, FileSpreadsheet, Globe, Play, Upload } from 'lucide-react';
import type { DetectionBatchResult, SampleDatasetMeta } from '../types';

interface AnalyzeViewProps {
  token: string;
  onAnalysisComplete: (result: DetectionBatchResult) => void;
}

export function AnalyzeView({ token, onAnalysisComplete }: AnalyzeViewProps) {
  const [title, setTitle] = useState('Multi-Category Review Fraud Audit');
  const [csvText, setCsvText] = useState('');
  const [sourceType, setSourceType] = useState<'csv_upload' | 'demo_yelp' | 'url_import'>('csv_upload');
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileNotice, setFileNotice] = useState<string | null>(null);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const [sampleDatasets, setSampleDatasets] = useState<SampleDatasetMeta[]>([]);
  const [selectedDatasetId, setSelectedDatasetId] = useState<string>('restaurants');
  const [loadingDemoId, setLoadingDemoId] = useState<string | null>(null);

  const [csvUrl, setCsvUrl] = useState('');
  const [fetchingUrl, setFetchingUrl] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/sample-datasets')
      .then((res) => (res.ok ? res.json() : { datasets: [] }))
      .then((data: { datasets?: SampleDatasetMeta[] }) => {
        if (active && Array.isArray(data.datasets) && data.datasets.length > 0) {
          setSampleDatasets(data.datasets);
        }
      })
      .catch(() => {
        // Ignore catalog preload failure; fallback endpoint remains available
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleLoadDemo(datasetId = selectedDatasetId) {
    setValidationErrors([]);
    setFileNotice(null);
    setSelectedDatasetId(datasetId);
    setLoadingDemoId(datasetId);
    try {
      const res = await fetch(`/api/sample-csv-preview?dataset=${encodeURIComponent(datasetId)}`);
      const data = (await res.json()) as {
        csvText?: string;
        dataset?: SampleDatasetMeta;
      };
      if (data.csvText) {
        const meta = data.dataset;
        setCsvText(data.csvText);
        setSourceType('demo_yelp');
        setTitle(
          meta
            ? `Demonstration Dataset — ${meta.name}`
            : 'Demonstration Dataset — Review Sample'
        );
        setFileName(
          meta
            ? `${meta.fileName} (Demonstration Data)`
            : 'sample_reviews_demo.csv (Demonstration Data)'
        );
        if (meta) {
          setFileNotice(
            `Loaded ${meta.name} (${meta.rowCount} reviews across ${meta.nodeCount} federated store nodes). Ready to run analysis.`
          );
        }
      }
    } catch {
      setValidationErrors(['Could not load demonstration dataset from server.']);
    } finally {
      setLoadingDemoId(null);
    }
  }

  async function handleFetchFromUrl() {
    const trimmed = csvUrl.trim();
    if (!trimmed) {
      setValidationErrors(['Enter an HTTPS link to a raw .csv file first.']);
      return;
    }

    setValidationErrors([]);
    setFileNotice(null);
    setFetchingUrl(true);

    try {
      const res = await fetch('/api/fetch-csv-url', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ url: trimmed }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        fileName?: string;
        csvText?: string;
        rowCount?: number;
        error?: string;
        details?: string[];
      };

      if (!res.ok || !data.csvText) {
        if (Array.isArray(data.details) && data.details.length > 0) {
          setValidationErrors(data.details);
        } else {
          setValidationErrors([data.error ?? 'Could not import CSV from that URL.']);
        }
        return;
      }

      const importedName = data.fileName ?? 'online_reviews.csv';
      setCsvText(data.csvText);
      setSourceType('url_import');
      setFileName(`${importedName} (Online URL)`);
      setTitle(`Online CSV Import — ${importedName.replace(/\.csv$/i, '')}`);
      setFileNotice(
        `Imported ${data.rowCount ?? 0} verified rows from online CSV (${importedName}).`
      );
    } catch {
      setValidationErrors(['Network error while fetching online CSV URL.']);
    } finally {
      setFetchingUrl(false);
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    setValidationErrors([]);
    setFileNotice(null);
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setSourceType('csv_upload');

    const MAX_BROWSER_SLICE_BYTES = 4_000_000;
    const isLargeFile = file.size > MAX_BROWSER_SLICE_BYTES;
    const blobToRead = isLargeFile ? file.slice(0, MAX_BROWSER_SLICE_BYTES) : file;

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        let text = reader.result;
        if (isLargeFile) {
          const lastNewline = text.lastIndexOf('\n');
          if (lastNewline > 0) {
            text = text.slice(0, lastNewline);
          }
          const lines = text.split(/\r?\n/);
          const cappedLines = lines.slice(0, 2501);
          text = cappedLines.join('\n');
          const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
          setFileNotice(
            `Large CSV (${sizeMb} MB) detected. Loaded the first ${Math.max(0, cappedLines.length - 1)} complete rows cleanly to avoid payload limits and keep graph analysis fast.`
          );
        }
        setCsvText(text);
      }
    };
    reader.readAsText(blobToRead);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setValidationErrors([]);
    setSubmitting(true);

    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: title.trim() || 'Untitled Review Batch',
          csvText,
          sourceType,
        }),
      });

      const rawText = await res.text();
      let data: Partial<DetectionBatchResult> & { error?: string; details?: string[] } = {};
      try {
        data = JSON.parse(rawText) as Partial<DetectionBatchResult> & {
          error?: string;
          details?: string[];
        };
      } catch {
        // Non-JSON response
      }

      if (!res.ok) {
        if (Array.isArray(data.details) && data.details.length > 0) {
          setValidationErrors(data.details);
        } else if (res.status === 413) {
          setValidationErrors([
            data.error ??
              'CSV payload is too large for the server. Please upload a smaller batch (up to 5,000 rows).',
          ]);
        } else {
          setValidationErrors([data.error ?? `Failed to analyze CSV batch (HTTP ${res.status}).`]);
        }
        return;
      }

      onAnalysisComplete(data as DetectionBatchResult);
    } catch {
      setValidationErrors(['Network error while submitting CSV batch.']);
    } finally {
      setSubmitting(false);
    }
  }

  const activeDataset =
    sampleDatasets.find((ds) => ds.id === selectedDatasetId) ?? sampleDatasets[0];

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-slate-900">Analyze Review CSV Batch</h1>
          <p className="text-sm text-slate-600">
            Upload a review CSV, import from a public HTTPS CSV link, or load a multi-category demonstration dataset (Restaurants, Hotels, Movies, Electronics, Clothing, or Mixed).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => void handleLoadDemo(selectedDatasetId)}
            disabled={loadingDemoId !== null}
            className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-slate-300 text-slate-800 text-sm font-medium rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-teal-700" />
            <span>
              {loadingDemoId ? 'Loading Dataset...' : 'Load Selected Sample'}
            </span>
          </button>
          <a
            href={`/api/sample-csv?dataset=${encodeURIComponent(selectedDatasetId)}`}
            className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-slate-300 text-slate-700 text-sm font-medium rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>{activeDataset ? `Download ${activeDataset.name}` : 'Download Sample CSV'}</span>
          </a>
        </div>
      </div>

      {sampleDatasets.length > 0 && (
        <section
          aria-label="Demonstration Datasets by Category"
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Sample Online Review Datasets (Demonstration Data)
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Pick any domain to inspect cross-store spam rings vs. authentic customer reviews, or download the raw CSV file.
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500 whitespace-nowrap shrink-0">
              {sampleDatasets.length} Domains Available
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {sampleDatasets.map((ds) => {
              const isSelected = ds.id === selectedDatasetId && sourceType === 'demo_yelp';
              const isLoadingThis = loadingDemoId === ds.id;
              return (
                <div
                  key={ds.id}
                  className={`flex flex-col justify-between p-4 rounded-lg border transition-colors ${
                    isSelected
                      ? 'border-teal-600 bg-teal-50/40'
                      : 'border-slate-200 bg-slate-50/50 hover:border-slate-300'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono text-teal-800 font-medium truncate">
                        {ds.category}
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-slate-500 whitespace-nowrap shrink-0">
                        {ds.rowCount} rows · {ds.nodeCount} nodes
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900">{ds.name}</h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{ds.description}</p>
                  </div>

                  <div className="flex items-center gap-2 pt-4">
                    <button
                      type="button"
                      disabled={loadingDemoId !== null}
                      onClick={() => void handleLoadDemo(ds.id)}
                      className="flex-1 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {isLoadingThis ? 'Loading...' : isSelected ? 'Loaded' : 'Load Dataset'}
                    </button>
                    <a
                      href={`/api/sample-csv?dataset=${encodeURIComponent(ds.id)}`}
                      title={`Download ${ds.fileName}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>CSV</span>
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 lg:p-8 space-y-6"
        >
          {fileNotice && (
            <div className="p-3.5 bg-teal-50 border border-teal-200 rounded-lg text-sm text-teal-900">
              {fileNotice}
            </div>
          )}

          {validationErrors.length > 0 && (
            <div
              role="alert"
              className="p-4 bg-red-50 border border-red-200 rounded-lg space-y-1.5"
            >
              <p className="text-sm font-semibold text-red-900">
                Server-Side Validation Errors
              </p>
              <ul className="list-disc list-inside text-sm text-red-800 space-y-1">
                {validationErrors.map((err, idx) => (
                  <li key={idx}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <label
              htmlFor="batch-title"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Analysis Batch Title
            </label>
            <input
              id="batch-title"
              type="text"
              required
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Hotels & Electronics Cross-Node Audit"
              className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-transparent"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="csv-file-input"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Upload Local CSV File
              </label>
              <label
                htmlFor="csv-file-input"
                className="flex flex-col items-center justify-center border border-dashed border-slate-300 rounded-lg p-5 bg-slate-50 hover:bg-slate-100/70 transition-colors cursor-pointer text-center h-[132px]"
              >
                <Upload className="w-5 h-5 text-slate-500 mb-2" />
                <span className="text-xs font-medium text-slate-800 truncate max-w-full px-2">
                  {fileName ? fileName : 'Select a .csv file from your computer'}
                </span>
                <span className="text-[11px] text-slate-500 mt-1">
                  Up to 5,000 rows / 20 MB per batch
                </span>
                <input
                  id="csv-file-input"
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
            </div>

            <div>
              <label
                htmlFor="csv-url-input"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Import from Online CSV URL
              </label>
              <div className="border border-slate-200 rounded-lg p-4 bg-slate-50 flex flex-col justify-between h-[132px]">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-xs text-slate-600">
                    <Globe className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                    <span>Fetch a public raw HTTPS CSV dataset</span>
                  </div>
                  <input
                    id="csv-url-input"
                    type="url"
                    value={csvUrl}
                    onChange={(e) => setCsvUrl(e.target.value)}
                    placeholder="https://example.com/reviews.csv"
                    className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-md text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500 truncate">
                    5 MB max · Schema checked
                  </span>
                  <button
                    type="button"
                    disabled={fetchingUrl}
                    onClick={() => void handleFetchFromUrl()}
                    className="px-3 py-1.5 bg-white border border-slate-300 text-slate-800 text-xs font-medium rounded-md hover:bg-slate-100 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {fetchingUrl ? 'Fetching...' : 'Fetch CSV'}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="csv-textarea"
                className="block text-sm font-medium text-slate-700"
              >
                CSV Payload Preview / Direct Edit
              </label>
              <span className="text-xs text-slate-500 font-mono">
                {sourceType === 'demo_yelp'
                  ? 'Demonstration Dataset'
                  : sourceType === 'url_import'
                    ? 'Online URL Import'
                    : 'Custom CSV Input'}
              </span>
            </div>
            <textarea
              id="csv-textarea"
              rows={10}
              value={csvText}
              onChange={(e) => {
                setCsvText(e.target.value);
                setSourceType('csv_upload');
              }}
              placeholder="review_id,reviewer_id,product_id,store_node,rating,timestamp,review_text,label"
              className="w-full px-3.5 py-3 bg-white border border-slate-300 rounded-lg text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-transparent"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setCsvText('');
                setFileName(null);
                setFileNotice(null);
                setValidationErrors([]);
                setSourceType('csv_upload');
              }}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Clear
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4" />
              <span>{submitting ? 'Running Federated Detection...' : 'Run Federated Analysis'}</span>
            </button>
          </div>
        </form>

        <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Required CSV Schema</h2>
            <p className="text-xs text-slate-600 mt-1">
              Server-side validation checks every row before executing federated scoring.
            </p>
          </div>

          <dl className="space-y-3 text-sm">
            <div className="border-b border-slate-100 pb-2">
              <dt className="font-mono text-xs font-semibold text-slate-900">review_id</dt>
              <dd className="text-xs text-slate-600">Unique identifier per review row.</dd>
            </div>
            <div className="border-b border-slate-100 pb-2">
              <dt className="font-mono text-xs font-semibold text-slate-900">reviewer_id</dt>
              <dd className="text-xs text-slate-600">Account ID used to build co-review graph edges.</dd>
            </div>
            <div className="border-b border-slate-100 pb-2">
              <dt className="font-mono text-xs font-semibold text-slate-900">product_id</dt>
              <dd className="text-xs text-slate-600">
                Hotel, movie, electronics, apparel, or restaurant ID targeted by the review.
              </dd>
            </div>
            <div className="border-b border-slate-100 pb-2">
              <dt className="font-mono text-xs font-semibold text-slate-900">store_node</dt>
              <dd className="text-xs text-slate-600">
                Federated partition name (e.g. Hotel_Metro, TechMart_West, Yelp_Downtown).
              </dd>
            </div>
            <div className="border-b border-slate-100 pb-2">
              <dt className="font-mono text-xs font-semibold text-slate-900">rating</dt>
              <dd className="text-xs text-slate-600">Numeric score strictly between 1 and 5.</dd>
            </div>
            <div className="border-b border-slate-100 pb-2">
              <dt className="font-mono text-xs font-semibold text-slate-900">timestamp</dt>
              <dd className="text-xs text-slate-600">ISO-8601 date string for 30-min burst detection.</dd>
            </div>
            <div className="border-b border-slate-100 pb-2">
              <dt className="font-mono text-xs font-semibold text-slate-900">review_text</dt>
              <dd className="text-xs text-slate-600">Text body analyzed via TF-IDF and synthetic cues.</dd>
            </div>
            <div>
              <dt className="font-mono text-xs font-semibold text-slate-700">label (optional)</dt>
              <dd className="text-xs text-slate-600">
                Optional 0 (genuine) / 1 (spam) ground truth for supervised local updates &amp; real evaluation metrics.
              </dd>
            </div>
          </dl>
        </aside>
      </div>
    </div>
  );
}
