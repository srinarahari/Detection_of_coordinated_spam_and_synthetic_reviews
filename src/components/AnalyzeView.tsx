import { useState } from 'react';
import { Download, FileSpreadsheet, Play, Upload } from 'lucide-react';
import type { DetectionBatchResult } from '../types';

interface AnalyzeViewProps {
  token: string;
  onAnalysisComplete: (result: DetectionBatchResult) => void;
}

export function AnalyzeView({ token, onAnalysisComplete }: AnalyzeViewProps) {
  const [title, setTitle] = useState('Yelp Multi-Store Review Audit');
  const [csvText, setCsvText] = useState('');
  const [sourceType, setSourceType] = useState<'csv_upload' | 'demo_yelp'>('csv_upload');
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileNotice, setFileNotice] = useState<string | null>(null);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [loadingDemo, setLoadingDemo] = useState(false);

  async function handleLoadDemo() {
    setValidationErrors([]);
    setFileNotice(null);
    setLoadingDemo(true);
    try {
      const res = await fetch('/api/sample-csv-preview');
      const data = (await res.json()) as { csvText?: string };
      if (data.csvText) {
        setCsvText(data.csvText);
        setSourceType('demo_yelp');
        setTitle('Demonstration Dataset — Yelp 3-Store Sample');
        setFileName('yelp_federated_demo.csv (Demonstration Data)');
      }
    } catch {
      setValidationErrors(['Could not load demonstration dataset from server.']);
    } finally {
      setLoadingDemo(false);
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
        // Non-JSON response (e.g. proxy payload error)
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

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-slate-900">Analyze Yelp CSV Batch</h1>
          <p className="text-sm text-slate-600">
            Upload a Yelp-formatted CSV partitioned by <code className="text-xs bg-slate-100 px-1.5 py-0.5 rounded">store_node</code> or load the clearly labeled demonstration dataset.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={handleLoadDemo}
            disabled={loadingDemo}
            className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-slate-300 text-slate-800 text-sm font-medium rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-teal-700" />
            <span>{loadingDemo ? 'Loading Demo...' : 'Load Demonstration Data'}</span>
          </button>
          <a
            href="/api/sample-csv"
            className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-slate-300 text-slate-700 text-sm font-medium rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>Download Sample CSV</span>
          </a>
        </div>
      </div>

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
              placeholder="e.g. Yelp Restaurant Subset — March 2026"
              className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-transparent"
            />
          </div>

          <div>
            <label
              htmlFor="csv-file-input"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Upload CSV File
            </label>
            <label
              htmlFor="csv-file-input"
              className="flex flex-col items-center justify-center border border-dashed border-slate-300 rounded-lg p-6 bg-slate-50 hover:bg-slate-100/70 transition-colors cursor-pointer text-center"
            >
              <Upload className="w-5 h-5 text-slate-500 mb-2" />
              <span className="text-sm font-medium text-slate-800">
                {fileName ? fileName : 'Select a .csv file from your computer'}
              </span>
              <span className="text-xs text-slate-500 mt-1">
                Supports up to 5,000 rows / 20 MB per batch (larger files automatically sample the first 2,500 rows)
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
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="csv-textarea"
                className="block text-sm font-medium text-slate-700"
              >
                CSV Payload Preview / Direct Edit
              </label>
              <span className="text-xs text-slate-500 font-mono">
                {sourceType === 'demo_yelp' ? 'Demonstration Dataset' : 'Custom CSV Input'}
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
              <dd className="text-xs text-slate-600">Business or restaurant ID targeted by the review.</dd>
            </div>
            <div className="border-b border-slate-100 pb-2">
              <dt className="font-mono text-xs font-semibold text-slate-900">store_node</dt>
              <dd className="text-xs text-slate-600">Federated partition name (e.g. Yelp_Downtown).</dd>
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
