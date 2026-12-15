import 'dotenv/config';
import dns from 'node:dns/promises';
import express from 'express';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { runFederatedDetection, scoreCandidateAgainstBatch } from './server/algorithms.ts';
import {
  buildAssistantContextSummary,
  classifyAssistantError,
  inspectCsvForAssistant,
  streamAssistantReply,
  type AttachedCsvInput,
  type ChatTurnInput,
  type CsvInspectionSummary,
} from './server/assistant.ts';
import {
  type AuthenticatedRequest,
  type AuthUser,
  hasClaimedAdminAccount,
  hashPassword,
  isEnvAdminPasscodeSet,
  requireAdmin,
  requireAuth,
  signSessionToken,
  verifyEnvAdminPasscode,
  verifyPassword,
  verifySessionToken,
} from './server/auth.ts';
import { validateAndParseYelpCsv } from './server/csvParser.ts';
import { db } from './server/db.ts';
import { buildFederationStatus } from './server/federation.ts';
import { SAMPLE_DATASETS, SAMPLE_YELP_CSV, getSampleDataset } from './server/sampleYelpData.ts';

const MAX_REMOTE_CSV_BYTES = 5_000_000;
const REMOTE_FETCH_TIMEOUT_MS = 8_000;

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((part) => Number(part));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b, c] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // Carrier-grade NAT
  if (a === 169 && b === 254) return true; // Link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // Private 172.16.0.0/12
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
  if (a === 192 && b === 168) return true; // Private 192.168.0.0/16
  if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking
  if (a === 198 && b === 51 && c === 100) return true;
  if (a === 203 && b === 0 && c === 113) return true;
  if (a >= 224) return true; // Multicast & reserved
  return false;
}

function isPrivateOrReservedIp(rawIp: string): boolean {
  let ip = rawIp.trim().toLowerCase();
  if (ip.startsWith('[') && ip.endsWith(']')) {
    ip = ip.slice(1, -1);
  }
  const zoneIdx = ip.indexOf('%');
  if (zoneIdx !== -1) {
    ip = ip.slice(0, zoneIdx);
  }
  if (ip.startsWith('::ffff:')) {
    const mapped = ip.slice('::ffff:'.length);
    if (net.isIPv4(mapped)) {
      return isPrivateOrReservedIpv4(mapped);
    }
  }
  if (net.isIPv4(ip)) {
    return isPrivateOrReservedIpv4(ip);
  }
  if (net.isIPv6(ip)) {
    if (ip === '::' || ip === '::1') return true;
    if (ip.startsWith('fc') || ip.startsWith('fd')) return true; // Unique local fc00::/7
    if (/^fe[89ab]/.test(ip)) return true; // Link-local fe80::/10
    if (ip.startsWith('ff')) return true; // Multicast
    if (ip.startsWith('2001:db8:')) return true; // Documentation
    return false;
  }
  return true;
}

async function validatePublicHttpsCsvUrl(rawUrl: string): Promise<URL> {
  if (!rawUrl || rawUrl.length > 2048) {
    throw new Error('Please enter a valid HTTPS CSV URL (up to 2,048 characters).');
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL format. Please include https:// at the start.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Only public HTTPS URLs (https://...) are permitted for online CSV import.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('URLs containing embedded usernames or passwords are not permitted.');
  }

  const hostname = parsed.hostname.trim().toLowerCase();
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.arpa')
  ) {
    throw new Error('Local or internal hostnames are not permitted.');
  }

  const normalizedHost =
    hostname.startsWith('[') && hostname.endsWith(']') ? hostname.slice(1, -1) : hostname;
  if (net.isIP(normalizedHost)) {
    if (isPrivateOrReservedIp(normalizedHost)) {
      throw new Error('Private, loopback, or reserved IP addresses are not permitted.');
    }
    return parsed;
  }

  let records: Array<{ address: string }>;
  try {
    records = await dns.lookup(hostname, { all: true });
  } catch {
    throw new Error('Could not resolve that domain name. Check the URL and try again.');
  }

  if (!records || records.length === 0) {
    throw new Error('Could not resolve that domain name.');
  }
  for (const record of records) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new Error('That domain resolves to a restricted private or internal network address.');
    }
  }

  return parsed;
}

async function fetchPublicCsvText(url: URL): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REMOTE_FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(url.toString(), {
      method: 'GET',
      redirect: 'error',
      signal: controller.signal,
      headers: {
        Accept: 'text/csv,text/plain;q=0.9,*/*;q=0.5',
        'User-Agent': 'FedReviewGuard-CSV-Importer/1.0',
      },
    });

    if (!response.ok) {
      throw new Error(`Remote server returned HTTP ${response.status}.`);
    }

    const contentLengthHeader = response.headers.get('content-length');
    if (contentLengthHeader) {
      const expectedBytes = Number(contentLengthHeader);
      if (Number.isFinite(expectedBytes) && expectedBytes > MAX_REMOTE_CSV_BYTES) {
        throw new Error('Remote CSV exceeds the 5 MB download limit.');
      }
    }

    const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
    if (contentType.includes('text/html') || contentType.includes('application/xhtml+xml')) {
      throw new Error(
        'That link points to an HTML webpage instead of a raw CSV file. Use a direct raw CSV link.'
      );
    }

    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error('Remote server returned an empty response body.');
    }

    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_REMOTE_CSV_BYTES) {
        await reader.cancel().catch(() => {});
        throw new Error('Remote CSV exceeds the 5 MB download limit.');
      }
      chunks.push(value);
    }

    const merged = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }

    const text = new TextDecoder('utf-8').decode(merged).replace(/^\uFEFF/, '');
    const trimmedHead = text.trimStart().slice(0, 64).toLowerCase();
    if (trimmedHead.startsWith('<!doctype') || trimmedHead.startsWith('<html')) {
      throw new Error(
        'That link returned an HTML page rather than raw CSV text. Use a direct raw CSV URL.'
      );
    }
    return text;
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') {
      throw new Error('Timed out waiting for the remote CSV server (8s limit).');
    }
    if (err instanceof TypeError) {
      throw new Error('Could not fetch that URL (redirects and unreachable hosts are blocked).');
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '25mb' }));

  // Health & public sample CSV download
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/sample-datasets', (_req, res) => {
    res.json({
      datasets: SAMPLE_DATASETS.map(({ csvText: _csv, ...meta }) => meta),
    });
  });

  app.get('/api/sample-csv', (req, res) => {
    const datasetId = typeof req.query.dataset === 'string' ? req.query.dataset : undefined;
    const ds = getSampleDataset(datasetId);
    const safeFileName = ds.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"`);
    res.send(ds.csvText);
  });

  app.get('/api/sample-csv-preview', (req, res) => {
    const datasetId = typeof req.query.dataset === 'string' ? req.query.dataset : undefined;
    const ds = getSampleDataset(datasetId);
    res.json({
      csvText: ds.csvText,
      dataset: {
        id: ds.id,
        name: ds.name,
        category: ds.category,
        description: ds.description,
        rowCount: ds.rowCount,
        nodeCount: ds.nodeCount,
        fileName: ds.fileName,
      },
    });
  });

  app.post('/api/fetch-csv-url', requireAuth, async (req: AuthenticatedRequest, res) => {
    const body = req.body as { url?: unknown };
    const rawUrl = typeof body.url === 'string' ? body.url.trim() : '';

    let validatedUrl: URL;
    try {
      validatedUrl = await validatePublicHttpsCsvUrl(rawUrl);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Invalid CSV URL.',
      });
      return;
    }

    let csvText: string;
    try {
      csvText = await fetchPublicCsvText(validatedUrl);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to fetch CSV from URL.';
      const status = msg.includes('5 MB') ? 413 : 400;
      res.status(status).json({ error: msg });
      return;
    }

    const parsed = validateAndParseYelpCsv(csvText);
    if (!parsed.ok) {
      res.status(400).json({
        error: 'The downloaded CSV does not match the required review schema.',
        details: parsed.errors,
      });
      return;
    }

    const baseName = path.posix.basename(validatedUrl.pathname) || 'online_reviews.csv';
    const fileName = baseName.toLowerCase().endsWith('.csv') ? baseName : `${baseName}.csv`;

    res.json({
      ok: true,
      fileName: fileName.slice(0, 120),
      csvText,
      rowCount: parsed.rows.length,
    });
  });

  app.get('/api/download-django-zip', (_req, res) => {
    const zipPath = path.resolve(process.cwd(), 'data', 'fedreview_guard_django.zip');
    if (!fs.existsSync(zipPath)) {
      res.status(404).json({ error: 'Django project archive not found.' });
      return;
    }
    res.download(zipPath, 'fedreview_guard_django.zip');
  });

  // Auth status (exposes only boolean bootstrap flags, never secrets)
  app.get('/api/auth/status', (_req, res) => {
    res.json({
      envAdminConfigured: isEnvAdminPasscodeSet(),
      adminClaimed: hasClaimedAdminAccount(),
    });
  });

  // Analyst registration
  app.post('/api/auth/register', (req, res) => {
    const body = req.body as { username?: unknown; displayName?: unknown; password?: unknown };
    const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
    const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!/^[a-z0-9_]{3,32}$/.test(username)) {
      res.status(400).json({
        error: 'Username must be 3–32 characters using lowercase letters, numbers, or underscores.',
      });
      return;
    }
    if (displayName.length < 2 || displayName.length > 50) {
      res.status(400).json({ error: 'Display name must be between 2 and 50 characters.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }

    const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(username) as
      | { id: number }
      | undefined;
    if (existing) {
      res.status(409).json({ error: 'This username is already taken.' });
      return;
    }

    const passwordHash = hashPassword(password);
    const createdAt = new Date().toISOString();
    const info = db
      .prepare(
        'INSERT INTO users (username, display_name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)'
      )
      .run(username, displayName, passwordHash, 'analyst', createdAt);

    const user = {
      id: Number(info.lastInsertRowid),
      username,
      displayName,
      role: 'analyst' as const,
    };
    const token = signSessionToken(user);
    res.status(201).json({ token, user });
  });

  // First-run atomic admin claim (locked once claimed or when ADMIN_PASSCODE is set)
  app.post('/api/auth/claim-admin', (req, res) => {
    if (isEnvAdminPasscodeSet()) {
      res.status(403).json({
        error: 'Admin access is managed by server environment configuration (ADMIN_PASSCODE).',
      });
      return;
    }

    const body = req.body as { username?: unknown; displayName?: unknown; password?: unknown };
    const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
    const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!/^[a-z0-9_]{3,32}$/.test(username)) {
      res.status(400).json({
        error: 'Admin username must be 3–32 characters (letters, numbers, underscores).',
      });
      return;
    }
    if (displayName.length < 2 || displayName.length > 50) {
      res.status(400).json({ error: 'Display name must be between 2 and 50 characters.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Admin password must be at least 8 characters.' });
      return;
    }

    db.exec('BEGIN IMMEDIATE');
    try {
      if (hasClaimedAdminAccount()) {
        db.exec('ROLLBACK');
        res.status(409).json({ error: 'An administrator account has already been claimed.' });
        return;
      }

      const usernameExists = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
      if (usernameExists) {
        db.exec('ROLLBACK');
        res.status(409).json({ error: 'This username is already in use.' });
        return;
      }

      const passwordHash = hashPassword(password);
      const createdAt = new Date().toISOString();
      const info = db
        .prepare(
          'INSERT INTO users (username, display_name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)'
        )
        .run(username, displayName, passwordHash, 'admin', createdAt);

      db.exec('COMMIT');

      const user = {
        id: Number(info.lastInsertRowid),
        username,
        displayName,
        role: 'admin' as const,
      };
      const token = signSessionToken(user);
      res.status(201).json({ token, user });
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  });

  // Analyst or Admin sign-in
  app.post('/api/auth/login', (req, res) => {
    const body = req.body as {
      username?: unknown;
      password?: unknown;
      mode?: unknown;
    };
    const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const mode = body.mode === 'admin' ? 'admin' : 'analyst';

    if (mode === 'admin' && isEnvAdminPasscodeSet()) {
      if (!verifyEnvAdminPasscode(password)) {
        res.status(401).json({ error: 'Invalid administrator passcode.' });
        return;
      }
      // Ensure an admin record exists for session tracking
      let adminRow = db
        .prepare("SELECT id, username, display_name, role FROM users WHERE role = 'admin' LIMIT 1")
        .get() as
        | { id: number; username: string; display_name: string; role: 'admin' }
        | undefined;

      if (!adminRow) {
        const info = db
          .prepare(
            'INSERT INTO users (username, display_name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)'
          )
          .run(
            'admin',
            'Platform Administrator',
            hashPassword(password),
            'admin',
            new Date().toISOString()
          );
        adminRow = {
          id: Number(info.lastInsertRowid),
          username: 'admin',
          display_name: 'Platform Administrator',
          role: 'admin',
        };
      }

      const user = {
        id: adminRow.id,
        username: adminRow.username,
        displayName: adminRow.display_name,
        role: 'admin' as const,
      };
      res.json({ token: signSessionToken(user), user });
      return;
    }

    if (!username || !password) {
      res.status(400).json({ error: 'Username and password are required.' });
      return;
    }

    const row = db
      .prepare('SELECT id, username, display_name, password_hash, role FROM users WHERE username = ?')
      .get(username) as
      | {
          id: number;
          username: string;
          display_name: string;
          password_hash: string;
          role: 'analyst' | 'admin';
        }
      | undefined;

    if (!row || !verifyPassword(password, row.password_hash)) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }

    if (mode === 'admin' && row.role !== 'admin') {
      res.status(403).json({ error: 'This account does not have administrator privileges.' });
      return;
    }

    const user = {
      id: row.id,
      username: row.username,
      displayName: row.display_name,
      role: row.role,
    };
    const token = signSessionToken(user);
    res.json({ token, user });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.user });
  });

  // Run federated detection on uploaded Yelp CSV or clearly labeled demo dataset
  app.post('/api/analyze', requireAuth, (req: AuthenticatedRequest, res) => {
    const body = req.body as {
      title?: unknown;
      csvText?: unknown;
      sourceType?: unknown;
    };

    const titleRaw = typeof body.title === 'string' ? body.title.trim() : '';
    const title = titleRaw.length > 0 ? titleRaw.slice(0, 120) : 'Untitled Review Batch';
    const sourceType =
      body.sourceType === 'demo_yelp'
        ? 'demo_yelp'
        : body.sourceType === 'url_import'
          ? 'url_import'
          : 'csv_upload';
    const csvText =
      sourceType === 'demo_yelp' && typeof body.csvText !== 'string'
        ? SAMPLE_YELP_CSV
        : typeof body.csvText === 'string'
          ? body.csvText
          : '';

    const parsed = validateAndParseYelpCsv(csvText);
    if (!parsed.ok) {
      res.status(400).json({
        error: 'CSV validation failed.',
        details: parsed.errors,
      });
      return;
    }

    const result = runFederatedDetection(parsed.rows);
    const createdAt = new Date().toISOString();

    db.exec('BEGIN');
    try {
      const batchInfo = db
        .prepare(
          `INSERT INTO analysis_batches (
            user_id, title, source_type, total_reviews, flagged_count, medium_count,
            low_count, node_count, cluster_count, has_ground_truth, evaluation_json,
            global_weights_json, graph_json, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          req.user!.id,
          title,
          sourceType,
          result.totalReviews,
          result.flaggedCount,
          result.mediumCount,
          result.lowCount,
          result.nodeCount,
          result.clusterCount,
          result.hasGroundTruth ? 1 : 0,
          result.evaluation ? JSON.stringify(result.evaluation) : null,
          JSON.stringify(result.globalWeights),
          JSON.stringify(result.graph),
          createdAt
        );

      const batchId = Number(batchInfo.lastInsertRowid);

      const insertNode = db.prepare(
        `INSERT INTO federated_nodes (
          batch_id, store_node, local_review_count, local_flagged_count,
          avg_burst_score, avg_similarity, weight_delta_norm, training_mode, local_weights_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );

      for (const node of result.federatedNodes) {
        insertNode.run(
          batchId,
          node.storeNode,
          node.localReviewCount,
          node.localFlaggedCount,
          node.avgBurstScore,
          node.avgSimilarity,
          node.weightDeltaNorm,
          node.trainingMode,
          JSON.stringify(node.localWeights)
        );
      }

      const insertReview = db.prepare(
        `INSERT INTO review_results (
          batch_id, review_id, reviewer_id, product_id, store_node, rating, timestamp,
          review_text, ground_truth_label, risk_score, risk_level, cluster_id, cluster_size,
          burst_window_count, max_tfidf_similarity, synthetic_score, signals_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );

      for (const rev of result.reviews) {
        insertReview.run(
          batchId,
          rev.reviewId,
          rev.reviewerId,
          rev.productId,
          rev.storeNode,
          rev.rating,
          rev.timestamp,
          rev.reviewText,
          rev.groundTruthLabel,
          rev.riskScore,
          rev.riskLevel,
          rev.clusterId,
          rev.clusterSize,
          rev.burstWindowCount,
          rev.maxTfidfSimilarity,
          rev.syntheticScore,
          JSON.stringify({
            plainReasons: rev.plainReasons,
            contributions: rev.contributions,
            matchedReviewIds: rev.matchedReviewIds,
          })
        );
      }

      db.exec('COMMIT');

      res.status(201).json({
        batchId,
        createdAt,
        title,
        sourceType,
        ...result,
      });
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  });

  // Private analyst history (only the authenticated user's batches)
  app.get('/api/batches', requireAuth, (req: AuthenticatedRequest, res) => {
    const rows = db
      .prepare(
        `SELECT id, title, source_type, total_reviews, flagged_count, medium_count, low_count,
                node_count, cluster_count, has_ground_truth, created_at
         FROM analysis_batches
         WHERE user_id = ?
         ORDER BY created_at DESC`
      )
      .all(req.user!.id);

    res.json({ batches: rows });
  });

  // Federated Learning Node Status, Round Sync Progress & Model Weights Integrity
  app.get('/api/federation/status', (req, res) => {
    let currentUser: AuthUser | null = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const decoded = verifySessionToken(authHeader.slice('Bearer '.length).trim());
      if (decoded) {
        const row = db
          .prepare('SELECT id, username, display_name, role FROM users WHERE id = ?')
          .get(decoded.id) as
          | { id: number; username: string; display_name: string; role: 'analyst' | 'admin' }
          | undefined;
        if (row) {
          currentUser = {
            id: row.id,
            username: row.username,
            displayName: row.display_name,
            role: row.role,
          };
        }
      }
    }

    let requestedBatchId: number | null = null;
    if (typeof req.query.batchId === 'string' && req.query.batchId.trim().length > 0) {
      const parsedId = Number(req.query.batchId);
      if (!Number.isInteger(parsedId) || parsedId <= 0) {
        res.status(400).json({ error: 'Invalid batchId query parameter.' });
        return;
      }
      requestedBatchId = parsedId;
    }

    const status = buildFederationStatus(currentUser, requestedBatchId);
    if (status.error) {
      res.status(status.error.status).json({ error: status.error.message });
      return;
    }
    res.json(status);
  });

  // Execute & persist a live FedAvg synchronization round directly from a sample domain
  app.post('/api/federation/sync-round', requireAuth, (req: AuthenticatedRequest, res) => {
    const body = req.body as { datasetId?: unknown };
    const datasetId = typeof body.datasetId === 'string' ? body.datasetId : 'multi_domain';
    const ds = getSampleDataset(datasetId);

    const parsed = validateAndParseYelpCsv(ds.csvText);
    if (!parsed.ok) {
      res.status(400).json({ error: 'Sample dataset validation failed.', details: parsed.errors });
      return;
    }

    const result = runFederatedDetection(parsed.rows);
    const createdAt = new Date().toISOString();
    const title = `FedAvg Sync Round — ${ds.name}`;

    db.exec('BEGIN');
    try {
      const batchInfo = db
        .prepare(
          `INSERT INTO analysis_batches (
            user_id, title, source_type, total_reviews, flagged_count, medium_count,
            low_count, node_count, cluster_count, has_ground_truth, evaluation_json,
            global_weights_json, graph_json, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          req.user!.id,
          title,
          'demo_yelp',
          result.totalReviews,
          result.flaggedCount,
          result.mediumCount,
          result.lowCount,
          result.nodeCount,
          result.clusterCount,
          result.hasGroundTruth ? 1 : 0,
          result.evaluation ? JSON.stringify(result.evaluation) : null,
          JSON.stringify(result.globalWeights),
          JSON.stringify(result.graph),
          createdAt
        );

      const batchId = Number(batchInfo.lastInsertRowid);

      const insertNode = db.prepare(
        `INSERT INTO federated_nodes (
          batch_id, store_node, local_review_count, local_flagged_count,
          avg_burst_score, avg_similarity, weight_delta_norm, training_mode, local_weights_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const node of result.federatedNodes) {
        insertNode.run(
          batchId,
          node.storeNode,
          node.localReviewCount,
          node.localFlaggedCount,
          node.avgBurstScore,
          node.avgSimilarity,
          node.weightDeltaNorm,
          node.trainingMode,
          JSON.stringify(node.localWeights)
        );
      }

      const insertReview = db.prepare(
        `INSERT INTO review_results (
          batch_id, review_id, reviewer_id, product_id, store_node, rating, timestamp,
          review_text, ground_truth_label, risk_score, risk_level, cluster_id, cluster_size,
          burst_window_count, max_tfidf_similarity, synthetic_score, signals_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const rev of result.reviews) {
        insertReview.run(
          batchId,
          rev.reviewId,
          rev.reviewerId,
          rev.productId,
          rev.storeNode,
          rev.rating,
          rev.timestamp,
          rev.reviewText,
          rev.groundTruthLabel,
          rev.riskScore,
          rev.riskLevel,
          rev.clusterId,
          rev.clusterSize,
          rev.burstWindowCount,
          rev.maxTfidfSimilarity,
          rev.syntheticScore,
          JSON.stringify({
            plainReasons: rev.plainReasons,
            contributions: rev.contributions,
            matchedReviewIds: rev.matchedReviewIds,
          })
        );
      }

      db.exec('COMMIT');
      const status = buildFederationStatus(req.user!, batchId);
      res.status(201).json(status);
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  });

  // Get single batch detail (owner or admin only)
  app.get('/api/batches/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const batchId = Number(req.params.id);
    if (!Number.isInteger(batchId) || batchId <= 0) {
      res.status(400).json({ error: 'Invalid batch ID.' });
      return;
    }

    const batch = db
      .prepare(
        `SELECT b.*, u.username AS owner_username, u.display_name AS owner_display_name
         FROM analysis_batches b
         JOIN users u ON u.id = b.user_id
         WHERE b.id = ?`
      )
      .get(batchId) as
      | {
          id: number;
          user_id: number;
          title: string;
          source_type: string;
          total_reviews: number;
          flagged_count: number;
          medium_count: number;
          low_count: number;
          node_count: number;
          cluster_count: number;
          has_ground_truth: number;
          evaluation_json: string | null;
          global_weights_json: string;
          graph_json: string;
          created_at: string;
          owner_username: string;
          owner_display_name: string;
        }
      | undefined;

    if (!batch) {
      res.status(404).json({ error: 'Analysis batch not found.' });
      return;
    }

    if (batch.user_id !== req.user!.id && req.user!.role !== 'admin') {
      res.status(403).json({ error: 'You do not have permission to view this batch.' });
      return;
    }

    const nodesRaw = db
      .prepare('SELECT * FROM federated_nodes WHERE batch_id = ? ORDER BY local_review_count DESC')
      .all(batchId) as Array<{
      store_node: string;
      local_review_count: number;
      local_flagged_count: number;
      avg_burst_score: number;
      avg_similarity: number;
      weight_delta_norm: number;
      training_mode: 'supervised_csv_labels' | 'graph_consensus_calibration';
      local_weights_json: string;
    }>;

    const reviewsRaw = db
      .prepare('SELECT * FROM review_results WHERE batch_id = ? ORDER BY risk_score DESC')
      .all(batchId) as Array<{
      review_id: string;
      reviewer_id: string;
      product_id: string;
      store_node: string;
      rating: number;
      timestamp: string;
      review_text: string;
      ground_truth_label: number | null;
      risk_score: number;
      risk_level: 'High Risk' | 'Medium Risk' | 'Low Risk';
      cluster_id: number | null;
      cluster_size: number;
      burst_window_count: number;
      max_tfidf_similarity: number;
      synthetic_score: number;
      signals_json: string;
    }>;

    res.json({
      batchId: batch.id,
      title: batch.title,
      sourceType: batch.source_type,
      createdAt: batch.created_at,
      ownerUsername: batch.owner_username,
      ownerDisplayName: batch.owner_display_name,
      totalReviews: batch.total_reviews,
      flaggedCount: batch.flagged_count,
      mediumCount: batch.medium_count,
      lowCount: batch.low_count,
      nodeCount: batch.node_count,
      clusterCount: batch.cluster_count,
      hasGroundTruth: Boolean(batch.has_ground_truth),
      evaluation: batch.evaluation_json ? JSON.parse(batch.evaluation_json) : null,
      globalWeights: JSON.parse(batch.global_weights_json),
      graph: JSON.parse(batch.graph_json),
      federatedNodes: nodesRaw.map((n) => ({
        storeNode: n.store_node,
        localReviewCount: n.local_review_count,
        localFlaggedCount: n.local_flagged_count,
        avgBurstScore: n.avg_burst_score,
        avgSimilarity: n.avg_similarity,
        weightDeltaNorm: n.weight_delta_norm,
        trainingMode: n.training_mode,
        localWeights: JSON.parse(n.local_weights_json),
      })),
      reviews: reviewsRaw.map((r) => {
        const sig = JSON.parse(r.signals_json) as {
          plainReasons: string[];
          contributions: unknown[];
          matchedReviewIds: string[];
        };
        return {
          reviewId: r.review_id,
          reviewerId: r.reviewer_id,
          productId: r.product_id,
          storeNode: r.store_node,
          rating: r.rating,
          timestamp: r.timestamp,
          reviewText: r.review_text,
          groundTruthLabel: r.ground_truth_label,
          riskScore: r.risk_score,
          riskLevel: r.risk_level,
          clusterId: r.cluster_id,
          clusterSize: r.cluster_size,
          burstWindowCount: r.burst_window_count,
          maxTfidfSimilarity: r.max_tfidf_similarity,
          syntheticScore: r.synthetic_score,
          plainReasons: sig.plainReasons,
          contributions: sig.contributions,
          matchedReviewIds: sig.matchedReviewIds,
        };
      }),
    });
  });

  // Live single-review simulation against a saved batch's FedAvg model & graph corpus
  app.post('/api/batches/:id/simulate-review', requireAuth, (req: AuthenticatedRequest, res) => {
    const batchId = Number(req.params.id);
    if (!Number.isInteger(batchId) || batchId <= 0) {
      res.status(400).json({ error: 'Invalid batch ID.' });
      return;
    }

    const batch = db
      .prepare('SELECT id, user_id, global_weights_json FROM analysis_batches WHERE id = ?')
      .get(batchId) as
      | { id: number; user_id: number; global_weights_json: string }
      | undefined;

    if (!batch) {
      res.status(404).json({ error: 'Analysis batch not found.' });
      return;
    }

    if (batch.user_id !== req.user!.id && req.user!.role !== 'admin') {
      res.status(403).json({ error: 'You do not have permission to access this batch.' });
      return;
    }

    const body = req.body as {
      reviewerId?: unknown;
      productId?: unknown;
      storeNode?: unknown;
      rating?: unknown;
      timestamp?: unknown;
      reviewText?: unknown;
    };

    const reviewerId = typeof body.reviewerId === 'string' ? body.reviewerId.trim() : '';
    const productId = typeof body.productId === 'string' ? body.productId.trim() : '';
    const storeNode = typeof body.storeNode === 'string' ? body.storeNode.trim() : '';
    const rating = Number(body.rating);
    const timestampRaw = typeof body.timestamp === 'string' ? body.timestamp.trim() : '';
    const reviewText = typeof body.reviewText === 'string' ? body.reviewText.trim() : '';

    if (!reviewerId || !productId || !storeNode) {
      res.status(400).json({ error: 'Reviewer ID, product ID, and store node are required.' });
      return;
    }
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      res.status(400).json({ error: 'Rating must be between 1 and 5.' });
      return;
    }
    const parsedTime = Date.parse(timestampRaw);
    if (Number.isNaN(parsedTime)) {
      res.status(400).json({ error: 'Invalid timestamp format.' });
      return;
    }
    if (reviewText.length < 4) {
      res.status(400).json({ error: 'Review text must be at least 4 characters.' });
      return;
    }

    const existingRaw = db
      .prepare(
        `SELECT review_id, reviewer_id, product_id, store_node, rating, timestamp,
                review_text, ground_truth_label, cluster_id, cluster_size
         FROM review_results WHERE batch_id = ?`
      )
      .all(batchId) as Array<{
      review_id: string;
      reviewer_id: string;
      product_id: string;
      store_node: string;
      rating: number;
      timestamp: string;
      review_text: string;
      ground_truth_label: number | null;
      cluster_id: number | null;
      cluster_size: number;
    }>;

    const existingReviews = existingRaw.map((r) => ({
      reviewId: r.review_id,
      reviewerId: r.reviewer_id,
      productId: r.product_id,
      storeNode: r.store_node,
      rating: r.rating,
      timestamp: r.timestamp,
      reviewText: r.review_text,
      groundTruthLabel: r.ground_truth_label,
      clusterId: r.cluster_id,
      clusterSize: r.cluster_size,
    }));

    const globalWeights = JSON.parse(batch.global_weights_json) as {
      bias: number;
      weights: number[];
    };

    const scored = scoreCandidateAgainstBatch(
      existingReviews,
      {
        reviewId: 'SIM-LIVE',
        reviewerId,
        productId,
        storeNode,
        rating,
        timestamp: new Date(parsedTime).toISOString(),
        reviewText,
        groundTruthLabel: null,
      },
      globalWeights
    );

    res.json({ simulation: scored });
  });

  // Delete a batch (owner or admin)
  app.delete('/api/batches/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const batchId = Number(req.params.id);
    if (!Number.isInteger(batchId) || batchId <= 0) {
      res.status(400).json({ error: 'Invalid batch ID.' });
      return;
    }

    const batch = db
      .prepare('SELECT id, user_id FROM analysis_batches WHERE id = ?')
      .get(batchId) as { id: number; user_id: number } | undefined;

    if (!batch) {
      res.status(404).json({ error: 'Analysis batch not found.' });
      return;
    }

    if (batch.user_id !== req.user!.id && req.user!.role !== 'admin') {
      res.status(403).json({ error: 'You do not have permission to delete this batch.' });
      return;
    }

    db.prepare('DELETE FROM analysis_batches WHERE id = ?').run(batchId);
    res.json({ deleted: true, batchId });
  });

  // Admin overview: inspect all saved records and accounts
  app.get('/api/admin/overview', requireAuth, requireAdmin, (_req, res) => {
    const totals = db
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM users) AS user_count,
           (SELECT COUNT(*) FROM analysis_batches) AS batch_count,
           (SELECT COALESCE(SUM(total_reviews), 0) FROM analysis_batches) AS total_reviews,
           (SELECT COALESCE(SUM(flagged_count), 0) FROM analysis_batches) AS total_flagged`
      )
      .get();

    const users = db
      .prepare(
        `SELECT u.id, u.username, u.display_name, u.role, u.created_at,
                COUNT(b.id) AS batch_count
         FROM users u
         LEFT JOIN analysis_batches b ON b.user_id = u.id
         GROUP BY u.id
         ORDER BY u.created_at DESC`
      )
      .all();

    const batches = db
      .prepare(
        `SELECT b.id, b.title, b.source_type, b.total_reviews, b.flagged_count,
                b.medium_count, b.low_count, b.node_count, b.cluster_count,
                b.created_at, u.username AS owner_username, u.display_name AS owner_display_name
         FROM analysis_batches b
         JOIN users u ON u.id = b.user_id
         ORDER BY b.created_at DESC`
      )
      .all();

    res.json({ totals, users, batches });
  });

  // Admin: promote or demote user role (cannot demote self)
  app.patch('/api/admin/users/:id/role', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const targetId = Number(req.params.id);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      res.status(400).json({ error: 'Invalid user ID.' });
      return;
    }

    const body = req.body as { role?: unknown };
    const nextRole = body.role === 'admin' ? 'admin' : body.role === 'analyst' ? 'analyst' : null;
    if (!nextRole) {
      res.status(400).json({ error: 'Role must be "analyst" or "admin".' });
      return;
    }

    if (targetId === req.user!.id && nextRole !== 'admin') {
      res.status(400).json({ error: 'You cannot remove your own administrator role.' });
      return;
    }

    const target = db.prepare('SELECT id, username, role FROM users WHERE id = ?').get(targetId) as
      | { id: number; username: string; role: 'analyst' | 'admin' }
      | undefined;

    if (!target) {
      res.status(404).json({ error: 'User account not found.' });
      return;
    }

    db.prepare('UPDATE users SET role = ? WHERE id = ?').run(nextRole, targetId);
    res.json({ updated: true, id: targetId, role: nextRole });
  });

  // Quick in-memory CSV inspection for the AI Assistant drawer (works signed in or signed out)
  app.post('/api/assistant/inspect-csv', (req, res) => {
    const body = req.body as { fileName?: unknown; csvText?: unknown };
    const fileName = typeof body.fileName === 'string' ? body.fileName.trim() : 'uploaded.csv';
    const csvText = typeof body.csvText === 'string' ? body.csvText : '';
    if (!csvText.trim()) {
      res.status(400).json({ error: 'Attached CSV file is empty.' });
      return;
    }
    const { summary } = inspectCsvForAssistant(fileName, csvText);
    res.json({ inspection: summary });
  });

  // Streaming Free Public AI assistant endpoint (uses History + compact CSV summary, never sends whole CSV to AI)
  app.post('/api/assistant/chat', async (req, res) => {
    const body = req.body as {
      message?: unknown;
      history?: unknown;
      batchId?: unknown;
      batchIds?: unknown;
      focusedReviewId?: unknown;
      highThreshold?: unknown;
      attachedCsv?: unknown;
      attachedCsvSummary?: unknown;
      simpleMode?: unknown;
    };

    const message = typeof body.message === 'string' ? body.message.trim() : '';
    if (!message || message.length > 4000) {
      res.status(400).json({ error: 'Please enter a message between 1 and 4,000 characters.' });
      return;
    }

    const history: ChatTurnInput[] = [];
    if (Array.isArray(body.history)) {
      for (const item of body.history.slice(-16)) {
        if (
          item &&
          typeof item === 'object' &&
          ((item as { role?: unknown }).role === 'user' ||
            (item as { role?: unknown }).role === 'model') &&
          typeof (item as { text?: unknown }).text === 'string'
        ) {
          history.push({
            role: (item as { role: 'user' | 'model' }).role,
            text: ((item as { text: string }).text || '').slice(0, 4000),
          });
        }
      }
    }

    let currentUser: AuthUser | null = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const decoded = verifySessionToken(authHeader.slice('Bearer '.length).trim());
      if (decoded) {
        const row = db
          .prepare('SELECT id, username, display_name, role FROM users WHERE id = ?')
          .get(decoded.id) as
          | { id: number; username: string; display_name: string; role: 'analyst' | 'admin' }
          | undefined;
        if (row) {
          currentUser = {
            id: row.id,
            username: row.username,
            displayName: row.display_name,
            role: row.role,
          };
        }
      }
    }

    const batchIds: number[] = [];
    if (Array.isArray(body.batchIds)) {
      for (const rawId of body.batchIds) {
        if (typeof rawId === 'number' && Number.isInteger(rawId) && rawId > 0) {
          batchIds.push(rawId);
        }
      }
    }
    if (typeof body.batchId === 'number' && Number.isInteger(body.batchId) && body.batchId > 0) {
      batchIds.push(body.batchId);
    }

    const focusedReviewId =
      typeof body.focusedReviewId === 'string' && body.focusedReviewId.trim().length > 0
        ? body.focusedReviewId.trim().slice(0, 64)
        : undefined;
    const highThreshold =
      typeof body.highThreshold === 'number' && Number.isFinite(body.highThreshold)
        ? body.highThreshold
        : undefined;

    let attachedCsvSummary: CsvInspectionSummary | undefined;
    if (
      body.attachedCsvSummary &&
      typeof body.attachedCsvSummary === 'object' &&
      typeof (body.attachedCsvSummary as { fileName?: unknown }).fileName === 'string' &&
      typeof (body.attachedCsvSummary as { valid?: unknown }).valid === 'boolean'
    ) {
      const s = body.attachedCsvSummary as CsvInspectionSummary;
      attachedCsvSummary = {
        fileName: String(s.fileName).slice(0, 140),
        valid: Boolean(s.valid),
        rowCount: Number(s.rowCount) || 0,
        nodeCount: Number(s.nodeCount) || 0,
        flaggedCount: Number(s.flaggedCount) || 0,
        mediumCount: Number(s.mediumCount) || 0,
        lowCount: Number(s.lowCount) || 0,
        clusterCount: Number(s.clusterCount) || 0,
        errors: Array.isArray(s.errors) ? s.errors.slice(0, 6).map(String) : [],
        stores: Array.isArray(s.stores) ? s.stores.slice(0, 6) : [],
        topFlagged: Array.isArray(s.topFlagged) ? s.topFlagged.slice(0, 5) : [],
      };
    }

    let attachedCsv: AttachedCsvInput | undefined;
    if (
      !attachedCsvSummary &&
      body.attachedCsv &&
      typeof body.attachedCsv === 'object' &&
      typeof (body.attachedCsv as { csvText?: unknown }).csvText === 'string'
    ) {
      const rawName = (body.attachedCsv as { fileName?: unknown }).fileName;
      attachedCsv = {
        fileName: typeof rawName === 'string' && rawName.trim() ? rawName.trim() : 'uploaded.csv',
        csvText: (body.attachedCsv as { csvText: string }).csvText,
      };
    }

    const simpleMode = body.simpleMode !== false;

    const contextResult = buildAssistantContextSummary(currentUser, {
      batchIds,
      focusedReviewId,
      highThreshold,
      attachedCsv,
      attachedCsvSummary,
      simpleMode,
    });

    if (contextResult.error) {
      res.status(contextResult.error.status).json({ error: contextResult.error.message });
      return;
    }

    let sseStarted = false;
    try {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();
      sseStarted = true;

      await streamAssistantReply({
        history,
        message,
        contextSummary: contextResult.summary,
        simpleMode,
        onChunk: (chunk) => {
          if (!res.writableEnded) {
            res.write(`data: ${JSON.stringify({ chunk })}\n\n`);
          }
        },
      });

      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
        res.end();
      }
    } catch (err) {
      const mapped = classifyAssistantError(err);
      const statusOverride =
        typeof (err as { status?: unknown })?.status === 'number'
          ? (err as { status: number }).status
          : mapped.status;
      const errorMessage = mapped.message;

      if (!sseStarted && !res.headersSent) {
        res.status(statusOverride).json({ error: errorMessage });
      } else if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify({ error: errorMessage })}\n\n`);
        res.end();
      }
    }
  });

  app.use(
    (
      err: { type?: string; status?: number; message?: string },
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (err && (err.type === 'entity.too.large' || err.status === 413)) {
        res.status(413).json({
          error:
            'Uploaded CSV batch exceeds the 25 MB server limit. Please upload a smaller subset (up to 5,000 rows).',
        });
        return;
      }
      if (req.path.startsWith('/api/')) {
        res.status(err?.status || 500).json({ error: err?.message || 'Internal server error.' });
        return;
      }
      next(err);
    }
  );

  if (IS_PROD) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Production build missing. Run npm run build.');
      }
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FedReview Guard listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
