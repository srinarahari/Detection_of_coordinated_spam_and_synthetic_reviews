import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const DB_PATH = path.join(DATA_DIR, 'fedreview.db');

export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('analyst', 'admin')) DEFAULT 'analyst',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS analysis_batches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    source_type TEXT NOT NULL,
    total_reviews INTEGER NOT NULL,
    flagged_count INTEGER NOT NULL,
    medium_count INTEGER NOT NULL,
    low_count INTEGER NOT NULL,
    node_count INTEGER NOT NULL,
    cluster_count INTEGER NOT NULL,
    has_ground_truth INTEGER NOT NULL DEFAULT 0,
    evaluation_json TEXT,
    global_weights_json TEXT NOT NULL,
    graph_json TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS federated_nodes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    batch_id INTEGER NOT NULL REFERENCES analysis_batches(id) ON DELETE CASCADE,
    store_node TEXT NOT NULL,
    local_review_count INTEGER NOT NULL,
    local_flagged_count INTEGER NOT NULL,
    avg_burst_score REAL NOT NULL,
    avg_similarity REAL NOT NULL,
    weight_delta_norm REAL NOT NULL,
    training_mode TEXT NOT NULL,
    local_weights_json TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS review_results (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    batch_id INTEGER NOT NULL REFERENCES analysis_batches(id) ON DELETE CASCADE,
    review_id TEXT NOT NULL,
    reviewer_id TEXT NOT NULL,
    product_id TEXT NOT NULL,
    store_node TEXT NOT NULL,
    rating REAL NOT NULL,
    timestamp TEXT NOT NULL,
    review_text TEXT NOT NULL,
    ground_truth_label INTEGER,
    risk_score REAL NOT NULL,
    risk_level TEXT NOT NULL,
    cluster_id INTEGER,
    cluster_size INTEGER NOT NULL DEFAULT 1,
    burst_window_count INTEGER NOT NULL DEFAULT 1,
    max_tfidf_similarity REAL NOT NULL,
    synthetic_score REAL NOT NULL,
    signals_json TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_batches_user ON analysis_batches(user_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_reviews_batch ON review_results(batch_id, risk_score DESC);
  CREATE INDEX IF NOT EXISTS idx_nodes_batch ON federated_nodes(batch_id);
`);
