import { Download } from 'lucide-react';

export function DocumentationView() {
  return (
    <div className="space-y-8 max-w-4xl">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-slate-900">
            Architecture, Algorithms &amp; Project Documentation
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Technical reference covering the implemented architecture, SQLite schema, algorithm classifications, honest scope assumptions, and the runnable Python + Django + SQLite source package.
          </p>
        </div>
        <a
          href="/api/download-django-zip"
          className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          <span>Download Django Project (.zip)</span>
        </a>
      </div>

      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">01. System Architecture &amp; Data Flow</h2>
        <p className="text-sm text-slate-600 leading-relaxed">
          The application separates presentation, HTTP validation/auth, detection algorithms, and SQLite persistence into clear boundaries:
        </p>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
            <p className="font-semibold text-slate-900">Client Workspace</p>
            <p className="text-slate-600">
              React SPA handling analyst sign-in, CSV upload, interactive SVG bipartite graph inspection, and history views.
            </p>
          </div>
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
            <p className="font-semibold text-slate-900">Express API &amp; Auth</p>
            <p className="text-slate-600">
              Scrypt password hashing, HMAC-signed Bearer sessions, row-level CSV schema validation, and ownership checks.
            </p>
          </div>
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
            <p className="font-semibold text-slate-900">Standalone Algorithms</p>
            <p className="text-slate-600">
              Isolated <code className="font-mono">server/algorithms.ts</code> module executing TF-IDF, graph clustering, FedAvg, and Logistic Regression.
            </p>
          </div>
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
            <p className="font-semibold text-slate-900">SQLite Storage</p>
            <p className="text-slate-600">
              Normalized relational tables in <code className="font-mono">data/fedreview.db</code> storing users, batches, store nodes, and signals.
            </p>
          </div>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">02. SQLite Database Schema</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-4 font-medium">Table</th>
                <th className="py-2 px-4 font-medium">Key Columns</th>
                <th className="py-2 pl-4 font-medium">Purpose &amp; Relationships</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              <tr>
                <td className="py-2.5 pr-4 font-mono font-semibold text-slate-900">users</td>
                <td className="py-2.5 px-4 font-mono">id, username, display_name, password_hash, role</td>
                <td className="py-2.5 pl-4">Stores analyst and admin credentials with salted scrypt hashes.</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-mono font-semibold text-slate-900">analysis_batches</td>
                <td className="py-2.5 px-4 font-mono">id, user_id (FK), title, total_reviews, flagged_count, global_weights_json, graph_json</td>
                <td className="py-2.5 pl-4">Links each uploaded CSV batch to its owning analyst and stores aggregated FedAvg weights.</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-mono font-semibold text-slate-900">federated_nodes</td>
                <td className="py-2.5 px-4 font-mono">id, batch_id (FK), store_node, local_review_count, weight_delta_norm, local_weights_json</td>
                <td className="py-2.5 pl-4">Records per-store local training statistics without mixing raw text across stores.</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-mono font-semibold text-slate-900">review_results</td>
                <td className="py-2.5 px-4 font-mono">id, batch_id (FK), review_id, reviewer_id, product_id, risk_score, cluster_id, signals_json</td>
                <td className="py-2.5 pl-4">Stores per-review scores, cluster IDs, and plain-English feature explanations.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">03. Algorithm Pipeline (Type, Inputs &amp; Outputs)</h2>
        <div className="space-y-4 text-sm text-slate-700">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="font-semibold text-slate-900">
              1. TF-IDF + Cosine Similarity &amp; Synthetic Cues (Mathematical / NLP Method)
            </h3>
            <p className="text-xs text-slate-600 mt-1">
              <strong>Inputs:</strong> <code className="font-mono">review_text</code> across the batch.{' '}
              <strong>Outputs:</strong> Sparse L2-normalized TF-IDF vectors, max pairwise cosine similarity, lexical diversity, and template phrase density.
            </p>
          </div>
          <div className="border-b border-slate-100 pb-3">
            <h3 className="font-semibold text-slate-900">
              2. Bipartite Reviewer–Product Graph &amp; Burstiness (Mathematical / Graph Method)
            </h3>
            <p className="text-xs text-slate-600 mt-1">
              <strong>Inputs:</strong> <code className="font-mono">reviewer_id, product_id, rating, timestamp</code>.{' '}
              <strong>Outputs:</strong> 30-minute synchronized burst counts, co-review overlap edges, BFS connected cluster IDs, and interactive node-edge coordinates.
            </p>
          </div>
          <div className="border-b border-slate-100 pb-3">
            <h3 className="font-semibold text-slate-900">
              3. Logistic Regression with Feature Attributions (Machine Learning Method)
            </h3>
            <p className="text-xs text-slate-600 mt-1">
              <strong>Inputs:</strong> 6 normalized graph and text features.{' '}
              <strong>Outputs:</strong> Sigmoid spam probability, risk tier, and exact per-feature weight contributions (<code className="font-mono">value × weight</code>) plus human-readable reasons.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-slate-900">
              4. Federated Averaging — FedAvg (Distributed Learning Coordination)
            </h3>
            <p className="text-xs text-slate-600 mt-1">
              <strong>Inputs:</strong> Reviews partitioned strictly by <code className="font-mono">store_node</code>.{' '}
              <strong>Outputs:</strong> Per-node locally updated weight vectors averaged proportionally by local sample size into a single global model.
            </p>
          </div>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">04. Assumptions, Limitations &amp; Future Improvements</h2>
        <ul className="list-disc list-inside space-y-2 text-sm text-slate-700">
          <li>
            <strong>Simulated Federated Nodes:</strong> All <code className="font-mono">store_node</code> partitions run inside a single application server process to keep demonstration reproducible on one machine; real production deployment would run separate node daemons exchanging encrypted/HTTPS weight updates.
          </li>
          <li>
            <strong>Unlabeled Batch Calibration:</strong> When an uploaded CSV omits the optional <code className="font-mono">label</code> column, local node updates use graph-text consensus calibration rather than supervised ground truth, and no fabricated accuracy metrics are reported.
          </li>
          <li>
            <strong>Template-Based Synthetic Detection:</strong> Current synthetic scoring relies on TF-IDF similarity, lexical diversity, and known template cues rather than heavy transformer embeddings, making it fast and explainable though less sensitive to sophisticated paraphrased LLM output.
          </li>
          <li>
            <strong>Future Improvements:</strong> Integrating differential privacy noise on shared FedAvg gradients, multi-round communication tracking across asynchronous uploads, and cross-node reviewer ID hashing (Private Set Intersection).
          </li>
        </ul>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">05. Demonstration Script &amp; Examiner Q&amp;A</h2>
        <div className="space-y-3 text-sm text-slate-700">
          <p>
            <strong>Live Demo Flow:</strong> Register an analyst account → Open <em>Analyze CSV</em> → Click <em>Load Demonstration Data</em> (Yelp 3-Store Sample) → Run Federated Analysis → Inspect the <em>FedAvg</em> node table, click Cluster #1 in the interactive graph, expand a High Risk review to show feature contributions → Verify private <em>History</em> and <em>Admin Console</em>.
          </p>
          <div className="border-t border-slate-100 pt-3 space-y-2 text-xs text-slate-600">
            <p>
              <strong className="text-slate-900">Q: Why use Logistic Regression + Graph Signals instead of a deep neural network?</strong>
              <br />
              A: Linear feature weights expose exact positive/negative contributions per signal (<code className="font-mono">burst × weight</code>), so moderators get verifiable, transparent explanations rather than opaque black-box probabilities.
            </p>
            <p>
              <strong className="text-slate-900">Q: How does FedAvg protect store privacy in this system?</strong>
              <br />
              A: Local weight updates are computed strictly within each <code className="font-mono">store_node</code> partition. Only the learned parameter vectors and summary counts are combined via sample-weighted averaging.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
