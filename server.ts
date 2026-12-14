import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { runFederatedDetection, scoreCandidateAgainstBatch } from './server/algorithms.ts';
import {
  type AuthenticatedRequest,
  hasClaimedAdminAccount,
  hashPassword,
  isEnvAdminPasscodeSet,
  requireAdmin,
  requireAuth,
  signSessionToken,
  verifyEnvAdminPasscode,
  verifyPassword,
} from './server/auth.ts';
import { validateAndParseYelpCsv } from './server/csvParser.ts';
import { db } from './server/db.ts';
import { SAMPLE_YELP_CSV } from './server/sampleYelpData.ts';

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

  app.get('/api/sample-csv', (_req, res) => {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="yelp_federated_demo.csv"');
    res.send(SAMPLE_YELP_CSV);
  });

  app.get('/api/sample-csv-preview', (_req, res) => {
    res.json({ csvText: SAMPLE_YELP_CSV });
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
    const sourceType = body.sourceType === 'demo_yelp' ? 'demo_yelp' : 'csv_upload';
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
