import type { RawReviewInput } from './algorithms.ts';

export interface CsvValidationResult {
  ok: true;
  rows: RawReviewInput[];
}

export interface CsvValidationFailure {
  ok: false;
  errors: string[];
}

const REQUIRED_COLUMNS = [
  'review_id',
  'reviewer_id',
  'product_id',
  'store_node',
  'rating',
  'timestamp',
  'review_text',
] as const;

function parseCsvMatrix(csvText: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  const normalized = csvText
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');

  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    if (inQuotes) {
      if (ch === '"') {
        if (normalized[i + 1] === '"') {
          currentField += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentField.trim());
      currentField = '';
    } else if (ch === '\n') {
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((cell) => cell.length > 0)) {
      rows.push(currentRow);
    }
  }

  return rows;
}

export function validateAndParseYelpCsv(
  csvText: string
): CsvValidationResult | CsvValidationFailure {
  if (typeof csvText !== 'string' || csvText.trim().length === 0) {
    return {
      ok: false,
      errors: ['CSV content is empty. Please upload a CSV file or paste valid CSV rows.'],
    };
  }

  if (csvText.length > 20_000_000) {
    return {
      ok: false,
      errors: ['CSV file exceeds the 20 MB limit. Please upload a subset of up to 5,000 rows.'],
    };
  }

  const matrix = parseCsvMatrix(csvText);
  if (matrix.length < 2) {
    return {
      ok: false,
      errors: ['CSV must include a header row and at least 1 review row.'],
    };
  }

  if (matrix.length > 5001) {
    return {
      ok: false,
      errors: ['Batch exceeds 5,000 rows. Please split your dataset into smaller batches.'],
    };
  }

  const headers = matrix[0].map((h) => h.toLowerCase().trim());
  const colIndex = new Map<string, number>();
  headers.forEach((h, idx) => {
    if (!colIndex.has(h)) colIndex.set(h, idx);
  });

  const ALIASES: Record<string, string[]> = {
    review_id: ['review_id', 'id'],
    reviewer_id: ['reviewer_id', 'user_id', 'author_id'],
    product_id: ['product_id', 'business_id', 'item_id'],
    store_node: ['store_node', 'node', 'store', 'city', 'state', 'platform'],
    rating: ['rating', 'stars', 'score'],
    timestamp: ['timestamp', 'date', 'created_at', 'review_date'],
    review_text: ['review_text', 'text', 'comment', 'review', 'content'],
    label: ['label', 'is_spam', 'spam', 'fake'],
  };

  const resolvedCol = new Map<string, number>();
  for (const [canonical, candidates] of Object.entries(ALIASES)) {
    for (const candidate of candidates) {
      if (colIndex.has(candidate)) {
        resolvedCol.set(canonical, colIndex.get(candidate)!);
        break;
      }
    }
  }

  const coreRequired = ['reviewer_id', 'product_id', 'rating', 'timestamp', 'review_text'] as const;
  const missingColumns = coreRequired.filter((col) => !resolvedCol.has(col));
  if (!resolvedCol.has('store_node') && !resolvedCol.has('product_id')) {
    missingColumns.push('store_node' as never);
  }

  if (missingColumns.length > 0) {
    return {
      ok: false,
      errors: [
        `Missing required column(s): ${missingColumns.join(', ')}. Expected headers: ${REQUIRED_COLUMNS.join(', ')} (also accepts Yelp aliases user_id, business_id, stars, date, text).`,
      ],
    };
  }

  const hasLabelCol = resolvedCol.has('label');
  const hasReviewIdCol = resolvedCol.has('review_id');
  const hasStoreNodeCol = resolvedCol.has('store_node');
  const errors: string[] = [];
  const parsedRows: RawReviewInput[] = [];
  const seenReviewIds = new Set<string>();

  for (let rowIdx = 1; rowIdx < matrix.length; rowIdx += 1) {
    const row = matrix[rowIdx];
    const lineNum = rowIdx + 1;

    const getVal = (name: string): string => {
      const idx = resolvedCol.get(name);
      return idx !== undefined && idx < row.length ? row[idx].trim() : '';
    };

    const reviewId = hasReviewIdCol ? getVal('review_id') : `YLP-${rowIdx}`;
    const reviewerId = getVal('reviewer_id');
    const productId = getVal('product_id');
    const storeNode = hasStoreNodeCol
      ? getVal('store_node')
      : `Yelp_Node_${(Math.abs(productId.charCodeAt(0) || 0) % 3) + 1}`;
    const ratingStr = getVal('rating');
    const timestamp = getVal('timestamp');
    const reviewText = getVal('review_text');

    if (!reviewId || !reviewerId || !productId || !storeNode) {
      errors.push(
        `Row ${lineNum}: review_id, reviewer_id, product_id, and store_node must all be non-empty.`
      );
      if (errors.length >= 8) break;
      continue;
    }

    if (seenReviewIds.has(reviewId)) {
      errors.push(`Row ${lineNum}: duplicate review_id "${reviewId}".`);
      if (errors.length >= 8) break;
      continue;
    }
    seenReviewIds.add(reviewId);

    const rating = Number(ratingStr);
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      errors.push(`Row ${lineNum}: rating "${ratingStr}" must be a number between 1 and 5.`);
      if (errors.length >= 8) break;
      continue;
    }

    const parsedTime = Date.parse(timestamp);
    if (Number.isNaN(parsedTime)) {
      errors.push(
        `Row ${lineNum}: timestamp "${timestamp}" is not a valid date/ISO timestamp (e.g. 2026-03-14T18:02:00Z).`
      );
      if (errors.length >= 8) break;
      continue;
    }

    if (reviewText.length < 4) {
      errors.push(`Row ${lineNum}: review_text is too short (minimum 4 characters).`);
      if (errors.length >= 8) break;
      continue;
    }

    let groundTruthLabel: number | null = null;
    if (hasLabelCol) {
      const labelRaw = getVal('label').toLowerCase();
      if (labelRaw !== '') {
        if (labelRaw === '1' || labelRaw === 'spam' || labelRaw === 'fake' || labelRaw === 'true') {
          groundTruthLabel = 1;
        } else if (labelRaw === '0' || labelRaw === 'genuine' || labelRaw === 'real' || labelRaw === 'false') {
          groundTruthLabel = 0;
        } else {
          errors.push(`Row ${lineNum}: optional label "${labelRaw}" must be 0 or 1 (or genuine/spam).`);
          if (errors.length >= 8) break;
          continue;
        }
      }
    }

    parsedRows.push({
      reviewId,
      reviewerId,
      productId,
      storeNode,
      rating,
      timestamp: new Date(parsedTime).toISOString(),
      reviewText,
      groundTruthLabel,
    });
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return { ok: true, rows: parsedRows };
}
