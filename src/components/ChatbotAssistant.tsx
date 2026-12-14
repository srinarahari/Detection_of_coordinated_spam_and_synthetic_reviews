import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileSpreadsheet,
  FolderOpen,
  HelpCircle,
  History,
  Maximize2,
  MessageSquare,
  Minimize2,
  Paperclip,
  RotateCcw,
  Send,
  Square,
  X,
} from 'lucide-react';
import type { BatchListItem, DetectionBatchResult, SampleDatasetMeta } from '../types';

export interface AssistantFocusContext {
  batch: DetectionBatchResult | null;
  focusedReviewId: string | null;
  highThreshold: number;
}

interface AttachedHistoryItem {
  id: number;
  title: string;
  totalReviews: number;
  flaggedCount: number;
  mediumCount?: number;
  lowCount?: number;
  nodeCount?: number;
  clusterCount?: number;
  createdAt?: string;
}

interface CsvInspectionPreviewReview {
  reviewId: string;
  reviewerId: string;
  productId: string;
  storeNode: string;
  rating: number;
  riskScore: number;
  riskLevel: 'High Risk' | 'Medium Risk' | 'Low Risk';
  clusterId: number | null;
  plainReasons: string[];
}

interface CsvInspectionStorePreview {
  storeNode: string;
  localReviewCount: number;
  localFlaggedCount: number;
}

interface CsvInspectionSummary {
  fileName: string;
  valid: boolean;
  rowCount: number;
  nodeCount: number;
  flaggedCount: number;
  mediumCount: number;
  lowCount: number;
  clusterCount: number;
  errors: string[];
  stores: CsvInspectionStorePreview[];
  topFlagged: CsvInspectionPreviewReview[];
}

interface AttachedCsvState {
  fileName: string;
  csvText: string;
  inspection: CsvInspectionSummary;
  sliceNotice?: string;
}

interface ChatbotAssistantProps {
  isOpen: boolean;
  onToggle: (open: boolean) => void;
  token: string | null;
  context: AssistantFocusContext;
  pendingPrompt: string | null;
  onConsumePendingPrompt: () => void;
  onOpenBatch?: (batchId: number) => void;
  onAnalysisComplete?: (result: DetectionBatchResult) => void;
  onGoAuth?: () => void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
}

function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failures in restricted iframes
    }
  }

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
    >
      {copied ? <Check className="w-3 h-3 text-teal-700" /> : <Copy className="w-3 h-3" />}
      <span>{copied ? 'Copied' : label}</span>
    </button>
  );
}

function renderInlineFormatting(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyCounter = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={`b-${keyCounter++}`} className="font-semibold text-slate-900">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={`c-${keyCounter++}`}
          className="px-1.5 py-0.5 bg-slate-100 border border-slate-200 rounded text-[12px] font-mono text-slate-900"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={`i-${keyCounter++}`} className="italic text-slate-800">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

function renderTextSegment(segment: string, keyPrefix: string): ReactNode[] {
  const lines = segment.split('\n');
  const blocks: ReactNode[] = [];
  let ulItems: string[] = [];
  let olItems: string[] = [];
  let tableRows: string[][] = [];

  const flushUl = (k: string) => {
    if (ulItems.length === 0) return;
    blocks.push(
      <ul key={k} className="list-disc pl-5 space-y-1.5 my-2 text-slate-700">
        {ulItems.map((item, idx) => (
          <li key={idx} className="leading-relaxed">
            {renderInlineFormatting(item)}
          </li>
        ))}
      </ul>
    );
    ulItems = [];
  };

  const flushOl = (k: string) => {
    if (olItems.length === 0) return;
    blocks.push(
      <ol key={k} className="list-decimal pl-5 space-y-1.5 my-2 text-slate-700">
        {olItems.map((item, idx) => (
          <li key={idx} className="leading-relaxed">
            {renderInlineFormatting(item)}
          </li>
        ))}
      </ol>
    );
    olItems = [];
  };

  const flushTable = (k: string) => {
    if (tableRows.length === 0) return;
    const header = tableRows[0];
    const bodyRows = tableRows.slice(1).filter((row) => !row.every((c) => /^[-:\s]+$/.test(c)));
    blocks.push(
      <div key={k} className="overflow-x-auto my-2.5 border border-slate-200 rounded-lg bg-white">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50">
              {header.map((cell, cIdx) => (
                <th key={cIdx} className="px-3 py-2 font-semibold text-slate-800 whitespace-nowrap">
                  {renderInlineFormatting(cell)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {bodyRows.map((row, rIdx) => (
              <tr key={rIdx}>
                {row.map((cell, cIdx) => (
                  <td key={cIdx} className="px-3 py-2 text-slate-700">
                    {renderInlineFormatting(cell)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
    tableRows = [];
  };

  const flushAll = (k: string) => {
    flushUl(`${k}-ul`);
    flushOl(`${k}-ol`);
    flushTable(`${k}-tbl`);
  };

  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    const k = `${keyPrefix}-${idx}`;

    if (!trimmed) {
      flushAll(k);
      return;
    }

    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      flushUl(`${k}-ul`);
      flushOl(`${k}-ol`);
      const cells = trimmed
        .slice(1, -1)
        .split('|')
        .map((c) => c.trim());
      tableRows.push(cells);
      return;
    }
    flushTable(`${k}-tbl`);

    if (/^[-*_]{3,}$/.test(trimmed)) {
      flushAll(k);
      blocks.push(<hr key={`${k}-hr`} className="border-slate-200 my-2.5" />);
      return;
    }

    const ulMatch = trimmed.match(/^[-*•]\s+(.*)$/);
    if (ulMatch) {
      flushOl(`${k}-ol`);
      ulItems.push(ulMatch[1]);
      return;
    }

    const olMatch = trimmed.match(/^\d+[.)]\s+(.*)$/);
    if (olMatch) {
      flushUl(`${k}-ul`);
      olItems.push(olMatch[1]);
      return;
    }

    flushAll(k);

    const headingMatch = trimmed.match(/^(#{1,4})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      blocks.push(
        <p
          key={`${k}-h`}
          className={`font-semibold text-slate-900 mt-3 mb-1 ${
            level <= 2 ? 'text-sm' : 'text-[13px]'
          }`}
        >
          {renderInlineFormatting(text)}
        </p>
      );
      return;
    }

    blocks.push(
      <p key={`${k}-p`} className="leading-relaxed my-1.5 text-slate-800">
        {renderInlineFormatting(trimmed)}
      </p>
    );
  });

  flushAll(`${keyPrefix}-end`);
  return blocks;
}

function FormattedMessage({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  const codeBlockRegex = /```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let blockIdx = 0;

  while ((match = codeBlockRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(...renderTextSegment(text.slice(lastIndex, match.index), `seg-${blockIdx++}`));
    }
    const lang = match[1] || 'text';
    const code = match[2].replace(/\n$/, '');
    parts.push(
      <div key={`code-${blockIdx++}`} className="my-2.5 rounded-lg border border-slate-800 bg-slate-900 overflow-hidden">
        <div className="px-3 py-1.5 bg-slate-800/80 flex items-center justify-between text-[11px] font-mono text-slate-300">
          <span>{lang}</span>
          <CopyButton text={code} label="Copy" />
        </div>
        <pre className="p-3 text-xs font-mono text-slate-100 overflow-x-auto leading-relaxed">
          <code>{code}</code>
        </pre>
      </div>
    );
    lastIndex = codeBlockRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(...renderTextSegment(text.slice(lastIndex), `seg-${blockIdx++}`));
  }

  return <div className="text-[13.5px] leading-relaxed">{parts}</div>;
}

export function ChatbotAssistant({
  isOpen,
  onToggle,
  token,
  context,
  pendingPrompt,
  onConsumePendingPrompt,
  onOpenBatch,
  onAnalysisComplete,
  onGoAuth,
}: ChatbotAssistantProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [simpleMode, setSimpleMode] = useState<boolean>(true);
  const [expanded, setExpanded] = useState<boolean>(false);
  const [showCompactPreview, setShowCompactPreview] = useState<boolean>(true);
  const [showSuggestions, setShowSuggestions] = useState<boolean>(false);

  const [attachedBatches, setAttachedBatches] = useState<AttachedHistoryItem[]>([]);
  const [historyPickerOpen, setHistoryPickerOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyItems, setHistoryItems] = useState<BatchListItem[]>([]);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const [attachedCsv, setAttachedCsv] = useState<AttachedCsvState | null>(null);
  const [csvBusy, setCsvBusy] = useState(false);
  const [savingCsv, setSavingCsv] = useState(false);

  const [sampleDatasets, setSampleDatasets] = useState<SampleDatasetMeta[]>([]);
  const [samplePickerOpen, setSamplePickerOpen] = useState(false);

  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const autoAttachedHistoryRef = useRef(false);

  useEffect(() => {
    let active = true;
    fetch('/api/sample-datasets')
      .then((res) => (res.ok ? res.json() : { datasets: [] }))
      .then((data: { datasets?: SampleDatasetMeta[] }) => {
        if (active && Array.isArray(data.datasets)) {
          setSampleDatasets(data.datasets);
        }
      })
      .catch(() => {
        // Fallback single sample remains supported
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!context.batch) return;
    const active = context.batch;
    setAttachedBatches((prev) => {
      const existing = prev.find((b) => b.id === active.batchId);
      if (existing) {
        return prev.map((b) =>
          b.id === active.batchId
            ? {
                ...b,
                mediumCount: active.mediumCount,
                lowCount: active.lowCount,
                nodeCount: active.nodeCount,
                clusterCount: active.clusterCount,
              }
            : b
        );
      }
      return [
        {
          id: active.batchId,
          title: active.title,
          totalReviews: active.totalReviews,
          flaggedCount: active.flaggedCount,
          mediumCount: active.mediumCount,
          lowCount: active.lowCount,
          nodeCount: active.nodeCount,
          clusterCount: active.clusterCount,
          createdAt: active.createdAt,
        },
        ...prev,
      ].slice(0, 3);
    });
  }, [context.batch?.batchId]);

  useEffect(() => {
    if (!token) {
      setAttachedBatches([]);
      setHistoryItems([]);
      setHistoryPickerOpen(false);
      autoAttachedHistoryRef.current = false;
    }
  }, [token]);

  useEffect(() => {
    if (!isOpen || !token || attachedBatches.length > 0 || autoAttachedHistoryRef.current) {
      return;
    }
    autoAttachedHistoryRef.current = true;
    let active = true;
    fetch('/api/batches', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : { batches: [] }))
      .then((data: { batches?: BatchListItem[] }) => {
        if (!active || !Array.isArray(data.batches) || data.batches.length === 0) return;
        setHistoryItems(data.batches);
        const latest = data.batches[0];
        setAttachedBatches((prev) => {
          if (prev.length > 0) return prev;
          return [
            {
              id: latest.id,
              title: latest.title,
              totalReviews: latest.total_reviews,
              flaggedCount: latest.flagged_count,
              mediumCount: latest.medium_count,
              lowCount: latest.low_count,
              nodeCount: latest.node_count,
              clusterCount: latest.cluster_count,
              createdAt: latest.created_at,
            },
          ];
        });
      })
      .catch(() => {
        // Ignore silent preload failure; user can still click Attach History manually
      });
    return () => {
      active = false;
    };
  }, [isOpen, token, attachedBatches.length]);

  useEffect(() => {
    if (isOpen && chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages, isOpen, isStreaming]);

  useEffect(() => {
    if (isOpen && pendingPrompt && !isStreaming) {
      const promptToRun = pendingPrompt;
      onConsumePendingPrompt();
      void sendPrompt(promptToRun);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, pendingPrompt]);

  async function loadHistoryList() {
    if (!token) return;
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const res = await fetch('/api/batches', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as { batches?: BatchListItem[]; error?: string };
      if (!res.ok) {
        setHistoryError(data.error ?? 'Could not load saved history.');
        return;
      }
      setHistoryItems(data.batches ?? []);
    } catch {
      setHistoryError('Network error while loading saved history.');
    } finally {
      setHistoryLoading(false);
    }
  }

  function handleToggleHistoryPicker() {
    const next = !historyPickerOpen;
    setHistoryPickerOpen(next);
    if (next && token) {
      void loadHistoryList();
    }
  }

  function toggleAttachBatch(item: BatchListItem) {
    setErrorMsg(null);
    setShowCompactPreview(true);
    setAttachedBatches((prev) => {
      const exists = prev.some((b) => b.id === item.id);
      if (exists) {
        return prev.filter((b) => b.id !== item.id);
      }
      const nextItem: AttachedHistoryItem = {
        id: item.id,
        title: item.title,
        totalReviews: item.total_reviews,
        flaggedCount: item.flagged_count,
        mediumCount: item.medium_count,
        lowCount: item.low_count,
        nodeCount: item.node_count,
        clusterCount: item.cluster_count,
        createdAt: item.created_at,
      };
      return [nextItem, ...prev].slice(0, 3);
    });
  }

  async function inspectAndAttachCsv(fileName: string, csvText: string, sliceNotice?: string) {
    setCsvBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/assistant/inspect-csv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName, csvText }),
      });
      const data = (await res.json()) as {
        inspection?: CsvInspectionSummary;
        error?: string;
      };
      if (!res.ok || !data.inspection) {
        setErrorMsg(data.error ?? 'Could not inspect the attached CSV file.');
        return;
      }
      setAttachedCsv({
        fileName,
        csvText,
        inspection: data.inspection,
        sliceNotice,
      });
      setShowCompactPreview(true);
      setHistoryPickerOpen(false);
    } catch {
      setErrorMsg('Network error while inspecting the attached CSV file.');
    } finally {
      setCsvBusy(false);
    }
  }

  function handleCsvFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const MAX_BROWSER_SLICE_BYTES = 4_000_000;
    const isLargeFile = file.size > MAX_BROWSER_SLICE_BYTES;
    const blobToRead = isLargeFile ? file.slice(0, MAX_BROWSER_SLICE_BYTES) : file;

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      let text = reader.result;
      let sliceNotice: string | undefined;
      if (isLargeFile) {
        const lastNewline = text.lastIndexOf('\n');
        if (lastNewline > 0) text = text.slice(0, lastNewline);
        const lines = text.split(/\r?\n/).slice(0, 2501);
        text = lines.join('\n');
        const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
        sliceNotice = `Loaded first ${Math.max(0, lines.length - 1)} rows from ${sizeMb} MB file`;
      }
      void inspectAndAttachCsv(file.name, text, sliceNotice);
    };
    reader.readAsText(blobToRead);
  }

  async function handleAttachDemoCsv(datasetId = 'restaurants') {
    setCsvBusy(true);
    setErrorMsg(null);
    setSamplePickerOpen(false);
    try {
      const res = await fetch(`/api/sample-csv-preview?dataset=${encodeURIComponent(datasetId)}`);
      const data = (await res.json()) as {
        csvText?: string;
        dataset?: SampleDatasetMeta;
      };
      if (!data.csvText) {
        setErrorMsg('Could not load demonstration CSV.');
        return;
      }
      const label = data.dataset?.fileName
        ? `${data.dataset.fileName} (Demo)`
        : 'sample_reviews_demo.csv (Demo)';
      await inspectAndAttachCsv(label, data.csvText);
    } catch {
      setErrorMsg('Network error while loading demonstration CSV.');
      setCsvBusy(false);
    }
  }

  async function handleSaveAttachedCsv() {
    if (!token || !attachedCsv || !attachedCsv.inspection.valid || savingCsv) return;
    setSavingCsv(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: attachedCsv.fileName.replace(/\.csv$/i, ''),
          csvText: attachedCsv.csvText,
          sourceType: attachedCsv.fileName.includes('(Demo)') ? 'demo_yelp' : 'csv_upload',
        }),
      });
      const data = (await res.json()) as DetectionBatchResult & { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? 'Could not save CSV batch.');
        return;
      }
      onAnalysisComplete?.(data);
    } catch {
      setErrorMsg('Network error while saving CSV batch.');
    } finally {
      setSavingCsv(false);
    }
  }

  const starterPrompts = (() => {
    if (attachedCsv && !attachedCsv.inspection.valid) {
      return [
        'Explain in simple words what is wrong with this CSV file and how to fix it.',
        'Show me a 2-row example of the exact CSV format I need.',
      ];
    }
    if (attachedCsv && attachedCsv.inspection.valid) {
      return [
        'Explain in simple words what spam patterns you found in this CSV.',
        'Which reviewers or stores look suspicious in this CSV?',
        'Why was the top high-risk review flagged?',
      ];
    }
    if (attachedBatches.length > 1) {
      return [
        'Compare my attached History batches in simple words.',
        'Which attached batch has more coordinated spam rings?',
        'How did the store nodes compare across these batches?',
      ];
    }
    if (attachedBatches.length === 1) {
      const activeBatchId = attachedBatches[0].id;
      const hasFocus =
        context.batch?.batchId === activeBatchId && Boolean(context.focusedReviewId);
      return [
        'Explain the results of this batch in simple words.',
        hasFocus
          ? `Explain why review ${context.focusedReviewId} was flagged in simple words.`
          : 'Why was the highest-risk review flagged?',
        'How did each store help train the model without sharing raw reviews?',
      ];
    }
    return [
      'Explain how this whole project works in simple words.',
      'What is a coordinated burst ring in plain English?',
      'How does the system spot synthetic or copy-paste spam reviews?',
      'What CSV columns do I need to upload my review data?',
    ];
  })();

  const followUpPrompts =
    attachedCsv && !attachedCsv.inspection.valid
      ? [
          'Give me a fixed sample row',
          'Which columns are required?',
        ]
      : [
          'Explain that even simpler',
          'Show a specific example from the data',
          'What should I check next?',
        ];

  function processSseEventBlock(evt: string, assistantMsgId: string) {
    const lines = evt.split(/\r?\n/);
    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const jsonText = line.slice('data:'.length).trim();
      if (!jsonText) continue;
      const parsed = JSON.parse(jsonText) as {
        chunk?: string;
        done?: boolean;
        error?: string;
      };
      if (parsed.error) {
        throw new Error(parsed.error);
      }
      if (parsed.chunk) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId ? { ...m, text: m.text + parsed.chunk } : m
          )
        );
      }
    }
  }

  async function sendPrompt(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed) return;

    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }

    setErrorMsg(null);
    setHistoryPickerOpen(false);
    setShowSuggestions(false);
    if (!expanded) {
      setShowCompactPreview(false);
    }

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };
    const assistantMsgId = `m-${Date.now() + 1}`;
    const historyPayload = messages
      .filter((m) => m.text.trim().length > 0)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [
      ...prev.filter((m) => m.text.trim().length > 0),
      userMsg,
      { id: assistantMsgId, role: 'model', text: '' },
    ]);
    setInput('');
    setIsStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const batchIds = attachedBatches.map((b) => b.id);
      const focusedId =
        context.batch && batchIds.includes(context.batch.batchId)
          ? context.focusedReviewId ?? undefined
          : undefined;

      const res = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          message: trimmed,
          history: historyPayload,
          batchIds,
          focusedReviewId: focusedId,
          highThreshold: context.highThreshold,
          attachedCsvSummary: attachedCsv?.inspection,
          simpleMode,
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('text/event-stream')) {
        const errPayload = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errPayload.error || `Request failed with status ${res.status}.`);
      }

      const reader = res.body?.getReader();
      if (!reader) {
        throw new Error('Streaming response body unavailable.');
      }

      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          if (buffer.trim()) {
            processSseEventBlock(buffer, assistantMsgId);
          }
          break;
        }

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split(/\r?\n\r?\n/);
        buffer = events.pop() ?? '';

        for (const evt of events) {
          if (evt.trim()) {
            processSseEventBlock(evt, assistantMsgId);
          }
        }
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      const msg =
        err instanceof Error ? err.message : 'Unable to reach the AI assistant right now.';
      setErrorMsg(msg);
      setMessages((prev) =>
        prev.filter((m) => !(m.id === assistantMsgId && m.text.trim().length === 0))
      );
    } finally {
      if (abortRef.current === controller) {
        setIsStreaming(false);
        abortRef.current = null;
      }
    }
  }

  function handleStopStreaming() {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setIsStreaming(false);
  }

  function handleReset() {
    abortRef.current?.abort();
    abortRef.current = null;
    setMessages([]);
    setErrorMsg(null);
    setIsStreaming(false);
    setShowCompactPreview(true);
    setShowSuggestions(false);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendPrompt(input);
    }
  }

  const hasAttachments = attachedBatches.length > 0 || Boolean(attachedCsv);

  function renderAttachmentCards() {
    return (
      <div className="space-y-3">
        {!hasAttachments && (
          <div className="p-4 bg-white border border-slate-200 rounded-lg space-y-2.5">
            <p className="text-xs font-semibold text-slate-900">
              Ask any doubt or attach History / CSV summary
            </p>
            <p className="text-xs text-slate-600 leading-relaxed">
              Your saved <strong>History</strong> is read automatically when signed in, or attach a{' '}
              <strong>CSV</strong> to inspect a compact summary (the whole raw CSV is never sent to the AI).
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={handleToggleHistoryPicker}
                className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Attach History
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-800 rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Upload CSV
              </button>
              <button
                type="button"
                onClick={() => setSamplePickerOpen((v) => !v)}
                className="px-3 py-1.5 text-xs font-medium bg-teal-50 border border-teal-200 text-teal-800 rounded-md hover:bg-teal-100 transition-colors cursor-pointer"
              >
                Sample CSVs (Hotels, Movies, Tech...)
              </button>
            </div>
          </div>
        )}

        {attachedBatches.map((b) => (
          <div
            key={b.id}
            className="p-3.5 bg-white border border-slate-200 rounded-lg space-y-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-mono text-slate-500">Saved History #{b.id}</p>
                <p className="text-sm font-semibold text-slate-900 truncate">{b.title}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  autoAttachedHistoryRef.current = true;
                  setAttachedBatches((prev) => prev.filter((item) => item.id !== b.id));
                }}
                aria-label={`Detach batch ${b.title}`}
                className="p-1 text-slate-400 hover:text-slate-800 rounded cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center bg-slate-50 border border-slate-200 rounded-md p-2">
              <div>
                <span className="block text-[10px] text-slate-500">Reviews</span>
                <span className="text-sm font-mono tabular-nums font-semibold text-slate-900">
                  {b.totalReviews}
                </span>
              </div>
              <div>
                <span className="block text-[10px] text-slate-500">High Risk</span>
                <span className="text-sm font-mono tabular-nums font-semibold text-red-700">
                  {b.flaggedCount}
                </span>
              </div>
              <div>
                <span className="block text-[10px] text-slate-500">Clusters</span>
                <span className="text-sm font-mono tabular-nums font-semibold text-slate-900">
                  {b.clusterCount ?? '—'}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  void sendPrompt(
                    `Explain Batch #${b.id} ("${b.title}") in simple words: what was checked, what spam rings were found, and what should I look at first?`
                  )
                }
                className="px-2.5 py-1.5 text-xs font-medium bg-teal-700 text-white rounded-md hover:bg-teal-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                Explain This Batch
              </button>
              {onOpenBatch && context.batch?.batchId !== b.id && (
                <button
                  type="button"
                  onClick={() => onOpenBatch(b.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded-md hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>Open Graph</span>
                </button>
              )}
            </div>
          </div>
        ))}

        {attachedBatches.length > 1 && (
          <button
            type="button"
            onClick={() =>
              void sendPrompt(
                'Compare my attached History batches side-by-side in simple words.'
              )
            }
            className="w-full py-2 px-3 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Compare {attachedBatches.length} Attached History Batches
          </button>
        )}

        {attachedCsv && (
          <div className="p-3.5 bg-white border border-slate-200 rounded-lg space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-mono text-slate-500">
                  {attachedCsv.inspection.valid
                    ? 'CSV Summary Ready (whole CSV stays local)'
                    : 'CSV Needs Fixing (summary only)'}
                </p>
                <p className="text-sm font-semibold text-slate-900 truncate">
                  {attachedCsv.fileName}
                </p>
                {attachedCsv.sliceNotice && (
                  <p className="text-[11px] text-teal-700 mt-0.5">{attachedCsv.sliceNotice}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setAttachedCsv(null)}
                aria-label="Remove attached CSV"
                className="p-1 text-slate-400 hover:text-slate-800 rounded cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {attachedCsv.inspection.valid ? (
              <>
                <div className="grid grid-cols-4 gap-2 text-center bg-slate-50 border border-slate-200 rounded-md p-2">
                  <div>
                    <span className="block text-[10px] text-slate-500">Total</span>
                    <span className="text-sm font-mono tabular-nums font-semibold text-slate-900">
                      {attachedCsv.inspection.rowCount}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-slate-500">Flagged</span>
                    <span className="text-sm font-mono tabular-nums font-semibold text-red-700">
                      {attachedCsv.inspection.flaggedCount}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-slate-500">Safe</span>
                    <span className="text-sm font-mono tabular-nums font-semibold text-emerald-700">
                      {attachedCsv.inspection.lowCount}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-slate-500">Groups</span>
                    <span className="text-sm font-mono tabular-nums font-semibold text-slate-900">
                      {attachedCsv.inspection.clusterCount}
                    </span>
                  </div>
                </div>

                {attachedCsv.inspection.topFlagged.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold text-slate-700">
                      Top Flagged Reviews (click to ask AI why):
                    </p>
                    <div className="space-y-1">
                      {attachedCsv.inspection.topFlagged.slice(0, 3).map((rev) => (
                        <button
                          key={rev.reviewId}
                          type="button"
                          onClick={() =>
                            void sendPrompt(
                              `Explain in simple words why review ${rev.reviewId} (by ${rev.reviewerId} on ${rev.productId} at ${rev.storeNode}) got a ${(rev.riskScore * 100).toFixed(0)}% risk score.`
                            )
                          }
                          className="w-full text-left px-2.5 py-1.5 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 transition-colors cursor-pointer"
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-mono font-semibold text-slate-900">
                              {rev.reviewId} · {rev.storeNode}
                            </span>
                            <span className="font-mono tabular-nums font-semibold text-red-700">
                              {(rev.riskScore * 100).toFixed(0)}% risk
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600 truncate mt-0.5">
                            {rev.plainReasons[0] ?? `${rev.reviewerId} → ${rev.productId}`}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void sendPrompt(
                        `Explain "${attachedCsv.fileName}" in simple words: summarize the risk level, suspicious groups, and store findings.`
                      )
                    }
                    className="px-2.5 py-1.5 text-xs font-medium bg-teal-700 text-white rounded-md hover:bg-teal-800 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Explain This CSV
                  </button>
                  {token && onAnalysisComplete && (
                    <button
                      type="button"
                      disabled={savingCsv}
                      onClick={() => void handleSaveAttachedCsv()}
                      className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-800 rounded-md hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {savingCsv ? 'Saving...' : 'Save & Open Graph'}
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div className="space-y-2">
                <div className="p-2.5 bg-red-50 border border-red-200 rounded text-xs text-red-800 space-y-1">
                  {attachedCsv.inspection.errors.slice(0, 3).map((err, idx) => (
                    <p key={idx}>{err}</p>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void sendPrompt(
                      `Explain in simple words what is wrong with "${attachedCsv.fileName}" and show me a short corrected example.`
                    )
                  }
                  className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Show Me How to Fix This CSV
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      {!isOpen && (
        <button
          type="button"
          onClick={() => onToggle(true)}
          aria-label="Open AI Chatbot Assistant"
          className="fixed bottom-5 right-5 z-30 inline-flex items-center gap-2 px-4 py-2.5 bg-slate-900 text-white text-xs font-medium rounded-lg shadow-lg border border-slate-800 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <MessageSquare className="w-4 h-4 text-teal-400" />
          <span>AI Assistant</span>
        </button>
      )}

      {isOpen && (
        <aside
          aria-label="FedReview Guard AI Assistant"
          className={`fixed bottom-4 right-4 z-40 bg-white border border-slate-200 rounded-xl shadow-2xl flex flex-col overflow-hidden transition-all duration-200 ${
            expanded
              ? 'w-[calc(100vw-2rem)] lg:w-[960px] max-w-[96vw] h-[88vh] max-h-[820px]'
              : 'w-[calc(100vw-2rem)] sm:w-[540px] h-[86vh] max-h-[780px]'
          }`}
        >
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 truncate">
                FedReview AI Assistant
              </h2>
              <p className="text-xs text-slate-500 font-mono truncate mt-0.5">
                {hasAttachments
                  ? [
                      attachedBatches.length > 0
                        ? `${attachedBatches.length} History ${
                            attachedBatches.length === 1 ? 'batch' : 'batches'
                          }`
                        : null,
                      attachedCsv ? attachedCsv.fileName : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')
                  : 'Free Public AI · Explains History & Clears Doubts'}
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                title={expanded ? 'Compact view' : 'Expand workspace'}
                aria-label={expanded ? 'Compact view' : 'Expand workspace'}
                className="hidden sm:inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 rounded-md transition-colors cursor-pointer whitespace-nowrap"
              >
                {expanded ? (
                  <>
                    <Minimize2 className="w-3.5 h-3.5" />
                    <span>Compact</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>Expand</span>
                  </>
                )}
              </button>
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={handleReset}
                  title="New conversation"
                  aria-label="Clear conversation"
                  className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 rounded-md transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onToggle(false)}
                title="Close assistant"
                aria-label="Close AI Assistant"
                className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 rounded-md transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="px-4 py-2.5 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={handleToggleHistoryPicker}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  historyPickerOpen
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span>Attach History</span>
              </button>

              <button
                type="button"
                disabled={csvBusy}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Paperclip className="w-3.5 h-3.5" />
                <span>{csvBusy ? 'Inspecting...' : 'Attach CSV'}</span>
              </button>

              <button
                type="button"
                disabled={csvBusy}
                onClick={() => {
                  setSamplePickerOpen((v) => !v);
                  setHistoryPickerOpen(false);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                  samplePickerOpen
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Sample CSVs</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={handleCsvFileChange}
                className="sr-only"
              />
            </div>

            <div
              className="flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-md shrink-0"
              role="group"
              aria-label="Explanation style"
            >
              <button
                type="button"
                onClick={() => setSimpleMode(true)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  simpleMode
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Simple Words
              </button>
              <button
                type="button"
                onClick={() => setSimpleMode(false)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  !simpleMode
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Technical
              </button>
            </div>
          </div>

          {historyPickerOpen && (
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 max-h-52 overflow-y-auto space-y-2 shrink-0">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-800">
                  Select Saved History Batches (up to 3)
                </p>
                <button
                  type="button"
                  onClick={() => setHistoryPickerOpen(false)}
                  className="text-xs font-medium text-teal-700 hover:text-teal-900 cursor-pointer"
                >
                  Done
                </button>
              </div>

              {!token ? (
                <div className="flex items-center justify-between gap-3 py-1">
                  <p className="text-xs text-slate-600">
                    Sign in to attach batches from your saved SQLite history.
                  </p>
                  {onGoAuth && (
                    <button
                      type="button"
                      onClick={onGoAuth}
                      className="px-3 py-1.5 bg-slate-900 text-white text-xs font-medium rounded-md hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Sign In
                    </button>
                  )}
                </div>
              ) : historyLoading ? (
                <p className="text-xs text-slate-500 py-2">Loading saved batches...</p>
              ) : historyError ? (
                <p className="text-xs text-red-700 py-1">{historyError}</p>
              ) : historyItems.length === 0 ? (
                <p className="text-xs text-slate-600 py-1">
                  No saved batches yet. Run an analysis or attach a CSV file directly.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {historyItems.map((item) => {
                    const isSelected = attachedBatches.some((b) => b.id === item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleAttachBatch(item)}
                        className={`w-full text-left px-3 py-2 rounded-lg border text-xs transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                          isSelected
                            ? 'bg-teal-50 border-teal-300 text-slate-900'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900 truncate">{item.title}</p>
                          <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                            #{item.id} · {item.total_reviews} reviews · {item.flagged_count} flagged
                          </p>
                        </div>
                        <span className="text-[11px] font-medium text-teal-700 shrink-0">
                          {isSelected ? 'Attached' : 'Attach'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {samplePickerOpen && (
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 max-h-60 overflow-y-auto space-y-2 shrink-0">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-800">
                  Attach a Demonstration CSV by Category
                </p>
                <button
                  type="button"
                  onClick={() => setSamplePickerOpen(false)}
                  className="text-xs font-medium text-teal-700 hover:text-teal-900 cursor-pointer"
                >
                  Close
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {sampleDatasets.map((ds) => (
                  <button
                    key={ds.id}
                    type="button"
                    disabled={csvBusy}
                    onClick={() => void handleAttachDemoCsv(ds.id)}
                    className="text-left px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-teal-50/60 hover:border-teal-300 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 truncate">
                        {ds.name}
                      </span>
                      <span className="text-[10px] font-mono tabular-nums text-slate-500 shrink-0">
                        {ds.rowCount} rows
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">{ds.category}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
            {expanded && (
              <div className="w-full lg:w-[360px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 bg-slate-50/70 p-4 overflow-y-auto space-y-3">
                <p className="text-xs font-semibold text-slate-700">
                  Attached Data &amp; Quick Summary
                </p>
                {renderAttachmentCards()}
              </div>
            )}

            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              {!expanded && hasAttachments && (
                <div className="border-b border-slate-200 bg-slate-50/80 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowCompactPreview((v) => !v)}
                    className="w-full px-4 py-2 flex items-center justify-between text-xs font-medium text-slate-700 hover:bg-slate-100/70 transition-colors cursor-pointer"
                  >
                    <span>
                      Attached Context ({attachedBatches.length + (attachedCsv ? 1 : 0)}) —{' '}
                      {showCompactPreview ? 'Hide preview' : 'Show summary & flagged reviews'}
                    </span>
                    {showCompactPreview ? (
                      <ChevronUp className="w-4 h-4 text-slate-500" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-500" />
                    )}
                  </button>
                  {showCompactPreview && (
                    <div className="px-4 pb-3 max-h-64 overflow-y-auto">
                      {renderAttachmentCards()}
                    </div>
                  )}
                </div>
              )}

              <div ref={chatScrollRef} className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
                {messages.length === 0 ? (
                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <p className="text-sm font-semibold text-slate-900">
                        {simpleMode
                          ? 'Ask anything in simple, everyday words.'
                          : 'Technical model & graph signal analysis.'}
                      </p>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {hasAttachments
                          ? 'Click a quick button below or type your own question about the attached data.'
                          : 'Click Attach History or Attach CSV above—or tap a question below to get started.'}
                      </p>
                    </div>

                    <div className="space-y-2">
                      <p className="text-xs font-medium text-slate-500">Suggested questions</p>
                      <div className="space-y-1.5">
                        {starterPrompts.map((prompt) => (
                          <button
                            key={prompt}
                            type="button"
                            onClick={() => void sendPrompt(prompt)}
                            className="w-full text-left px-3.5 py-2.5 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 hover:border-slate-300 transition-colors cursor-pointer"
                          >
                            {prompt}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    {messages.map((msg, idx) => {
                      const isUser = msg.role === 'user';
                      const isLatestModel =
                        !isUser && idx === messages.length - 1 && !isStreaming && Boolean(msg.text);
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                        >
                          <div className="flex items-center gap-2 mb-1 px-1">
                            <span className="text-[11px] font-medium text-slate-400">
                              {isUser ? 'You' : 'FedReview Assistant'}
                            </span>
                            {!isUser && msg.text && <CopyButton text={msg.text} />}
                          </div>
                          <div
                            className={`max-w-[94%] rounded-lg px-4 py-3 ${
                              isUser
                                ? 'bg-slate-900 text-white text-sm'
                                : 'bg-slate-50 border border-slate-200 text-slate-800 w-full'
                            }`}
                          >
                            {isUser ? (
                              <p className="leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                            ) : msg.text ? (
                              <FormattedMessage text={msg.text} />
                            ) : (
                              <p className="text-xs text-slate-500">
                                Reading attached data and writing response...
                              </p>
                            )}
                          </div>

                          {isLatestModel && (
                            <div className="flex flex-wrap items-center gap-1.5 mt-2">
                              {followUpPrompts.map((fp) => (
                                <button
                                  key={fp}
                                  type="button"
                                  onClick={() => void sendPrompt(fp)}
                                  className="px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100 transition-colors cursor-pointer"
                                >
                                  {fp}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </>
                )}

                {errorMsg && (
                  <div
                    role="alert"
                    className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 leading-relaxed flex items-center justify-between gap-3"
                  >
                    <span>{errorMsg}</span>
                    {onGoAuth && errorMsg.toLowerCase().includes('sign in') && (
                      <button
                        type="button"
                        onClick={onGoAuth}
                        className="px-2.5 py-1 bg-slate-900 text-white text-xs font-medium rounded-md hover:bg-slate-800 shrink-0 cursor-pointer"
                      >
                        Sign In
                      </button>
                    )}
                  </div>
                )}
              </div>

              {messages.length > 0 && showSuggestions && (
                <div className="px-4 py-2.5 border-t border-slate-200 bg-slate-50 space-y-1.5 max-h-44 overflow-y-auto shrink-0">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-700">
                      Suggested questions
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowSuggestions(false)}
                      className="text-[11px] text-slate-500 hover:text-slate-900 cursor-pointer"
                    >
                      Hide
                    </button>
                  </div>
                  <div className="space-y-1">
                    {starterPrompts.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void sendPrompt(prompt)}
                        className="w-full text-left px-3 py-1.5 text-xs text-slate-800 bg-white border border-slate-200 rounded-md hover:bg-slate-100 transition-colors cursor-pointer"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendPrompt(input);
                }}
                className="p-4 border-t border-slate-200 bg-white space-y-2 shrink-0"
              >
                <div className="flex items-end gap-2">
                  <textarea
                    rows={2}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    disabled={isStreaming}
                    placeholder={
                      hasAttachments
                        ? 'Ask in simple words about your attached CSV or History...'
                        : 'Ask anything, or attach History / CSV above...'
                    }
                    className="flex-1 resize-none px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:bg-slate-50"
                  />
                  {isStreaming ? (
                    <button
                      type="button"
                      onClick={handleStopStreaming}
                      aria-label="Stop response"
                      className="inline-flex items-center gap-1.5 px-3 py-2.5 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                      <span>Stop</span>
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={!input.trim()}
                      aria-label="Send message"
                      className="px-3.5 py-2.5 bg-teal-700 text-white rounded-lg hover:bg-teal-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shrink-0 cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span>Press Enter to send · Shift+Enter for new line</span>
                  {messages.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowSuggestions((v) => !v)}
                      className="inline-flex items-center gap-1 text-teal-700 hover:text-teal-900 font-medium cursor-pointer"
                    >
                      <HelpCircle className="w-3 h-3" />
                      <span>{showSuggestions ? 'Hide Suggestions' : 'Suggested Questions'}</span>
                    </button>
                  )}
                </div>
              </form>
            </div>
          </div>
        </aside>
      )}
    </>
  );
}
