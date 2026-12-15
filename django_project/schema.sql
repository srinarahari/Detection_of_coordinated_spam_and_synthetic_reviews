-- FedReview Guard — Normalized SQLite Database Schema (SQL Reference)
-- Compatible with Django ORM models in detector/models.py

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS auth_user (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    password VARCHAR(128) NOT NULL,
    last_login DATETIME NULL,
    is_superuser BOOLEAN NOT NULL DEFAULT 0,
    username VARCHAR(150) NOT NULL UNIQUE,
    first_name VARCHAR(150) NOT NULL DEFAULT '',
    last_name VARCHAR(150) NOT NULL DEFAULT '',
    email VARCHAR(254) NOT NULL DEFAULT '',
    is_staff BOOLEAN NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT 1,
    date_joined DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS detector_analysisbatch (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER NOT NULL,
    title VARCHAR(120) NOT NULL,
    source_type VARCHAR(20) NOT NULL DEFAULT 'csv_upload'
        CHECK (source_type IN ('csv_upload', 'demo_yelp', 'url_import')),
    total_reviews INTEGER NOT NULL CHECK (total_reviews >= 0),
    flagged_count INTEGER NOT NULL CHECK (flagged_count >= 0),
    medium_count INTEGER NOT NULL CHECK (medium_count >= 0),
    low_count INTEGER NOT NULL CHECK (low_count >= 0),
    node_count INTEGER NOT NULL CHECK (node_count >= 0),
    cluster_count INTEGER NOT NULL CHECK (cluster_count >= 0),
    has_ground_truth BOOLEAN NOT NULL DEFAULT 0,
    evaluation_json TEXT NULL,
    global_weights_json TEXT NOT NULL,
    graph_json TEXT NOT NULL DEFAULT '{}',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (owner_id) REFERENCES auth_user(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS detector_federatednodesummary (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    batch_id INTEGER NOT NULL,
    store_node VARCHAR(100) NOT NULL,
    local_review_count INTEGER NOT NULL CHECK (local_review_count >= 0),
    local_flagged_count INTEGER NOT NULL CHECK (local_flagged_count >= 0),
    avg_burst_score REAL NOT NULL,
    avg_similarity REAL NOT NULL,
    weight_delta_norm REAL NOT NULL,
    training_mode VARCHAR(40) NOT NULL,
    local_weights_json TEXT NOT NULL,
    FOREIGN KEY (batch_id) REFERENCES detector_analysisbatch(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS detector_reviewresult (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    batch_id INTEGER NOT NULL,
    review_id VARCHAR(80) NOT NULL,
    reviewer_id VARCHAR(80) NOT NULL,
    product_id VARCHAR(80) NOT NULL,
    store_node VARCHAR(100) NOT NULL,
    rating REAL NOT NULL CHECK (rating >= 1 AND rating <= 5),
    timestamp VARCHAR(64) NOT NULL,
    review_text TEXT NOT NULL,
    ground_truth_label INTEGER NULL,
    risk_score REAL NOT NULL,
    risk_level VARCHAR(20) NOT NULL,
    cluster_id INTEGER NULL,
    cluster_size INTEGER NOT NULL DEFAULT 1,
    burst_window_count INTEGER NOT NULL DEFAULT 1,
    max_tfidf_similarity REAL NOT NULL,
    synthetic_score REAL NOT NULL,
    signals_json TEXT NOT NULL,
    FOREIGN KEY (batch_id) REFERENCES detector_analysisbatch(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_batch_owner_created ON detector_analysisbatch(owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_nodes_batch ON detector_federatednodesummary(batch_id);
CREATE INDEX IF NOT EXISTS idx_reviews_batch_risk ON detector_reviewresult(batch_id, risk_score DESC);
CREATE INDEX IF NOT EXISTS idx_reviews_cluster ON detector_reviewresult(batch_id, cluster_id);
