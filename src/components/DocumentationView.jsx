import { Download } from "lucide-react";
function DocumentationView() {
  return <div className="space-y-8 max-w-4xl">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-slate-900">
            Architecture, Full Project Code &amp; Documentation
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Technical reference covering the live React JavaScript + Express + SQLite workbench AND the complete downloadable Python + Django + SQLite + JavaScript edition.
          </p>
        </div>
        <a
    href="/api/download-django-zip"
    className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
  >
          <Download className="w-4 h-4" />
          <span>Download Python + Django Project (.zip)</span>
        </a>
      </div>

      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">01. Two Complete Implementations Included</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
            <p className="font-semibold text-sm text-slate-900">Live Preview App (JavaScript + Express + SQLite)</p>
            <p className="text-slate-600 leading-relaxed">
              Runs the interactive React JavaScript (<code className="font-mono">.jsx</code>) UI, Express API routes, SQLite persistence (<code className="font-mono">data/fedreview.db</code>), 6 multi-domain sample datasets, HTTPS CSV URL importer, and free public AI assistant.
            </p>
          </div>
          <div className="p-4 bg-teal-50/50 border border-teal-200 rounded-lg space-y-1.5">
            <p className="font-semibold text-sm text-slate-900">Downloadable Archive (Python + Django + SQLite + JS)</p>
            <p className="text-slate-600 leading-relaxed">
              Full <code className="font-mono">fedreview_guard_django.zip</code> package containing Django 5 views, pure-Python detection &amp; What-If simulator (<code className="font-mono">detector/algorithms.py</code>), <code className="font-mono">schema.sql</code> DDL, 6 category datasets, and interactive vanilla JavaScript (<code className="font-mono">app.js</code>).
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs pt-1">
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
            <p className="font-semibold text-slate-900">Frontend UI (JS)</p>
            <p className="text-slate-600">
              React <code className="font-mono">.jsx</code> SPA (live) and <code className="font-mono">app.js</code> (Django) for SVG graphs, sliders, and AI chat.
            </p>
          </div>
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
            <p className="font-semibold text-slate-900">Auth &amp; Validation</p>
            <p className="text-slate-600">
              Scrypt/PBKDF2 password hashing, row-level CSV schema checks, and safe HTTPS-only URL import.
            </p>
          </div>
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
            <p className="font-semibold text-slate-900">Detection Engine</p>
            <p className="text-slate-600">
              TF-IDF cosine similarity, bipartite BFS graph clustering, FedAvg, and Logistic Regression.
            </p>
          </div>
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
            <p className="font-semibold text-slate-900">SQLite &amp; SQL</p>
            <p className="text-slate-600">
              Normalized relational SQLite tables storing users, batches, store nodes, and review signals.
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
                <td className="py-2.5 pl-4">Stores analyst and admin credentials with salted password hashes.</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-mono font-semibold text-slate-900">analysis_batches</td>
                <td className="py-2.5 px-4 font-mono">id, user_id (FK), title, source_type, total_reviews, flagged_count, global_weights_json</td>
                <td className="py-2.5 pl-4">Links each CSV batch to its owning analyst and stores aggregated FedAvg weights.</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-mono font-semibold text-slate-900">federated_nodes</td>
                <td className="py-2.5 px-4 font-mono">id, batch_id (FK), store_node, local_review_count, weight_delta_norm, local_weights_json</td>
                <td className="py-2.5 pl-4">Records per-store local training statistics without mixing raw text across stores.</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-mono font-semibold text-slate-900">review_results</td>
                <td className="py-2.5 px-4 font-mono">id, batch_id (FK), review_id, reviewer_id, product_id, risk_score, cluster_id, signals_json</td>
                <td className="py-2.5 pl-4">Stores per-review risk scores, cluster IDs, and plain-English explanations.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">03. Run Locally in VS Code (Python/Django vs. React/Node)</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="space-y-2">
            <p className="font-semibold text-slate-900">Option A: Python + Django + SQLite + JS (from .zip)</p>
            <pre className="p-3.5 bg-slate-900 text-slate-100 rounded-lg font-mono overflow-x-auto leading-relaxed">
{`cd fedreview_guard_django
python -m venv venv
# Windows: venv\\Scripts\\activate
# Mac/Linux: source venv/bin/activate
pip install -r requirements.txt
python manage.py makemigrations detector
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver`}
            </pre>
          </div>
          <div className="space-y-2">
            <p className="font-semibold text-slate-900">Option B: React (.jsx) + Express + SQLite (this workspace)</p>
            <pre className="p-3.5 bg-slate-900 text-slate-100 rounded-lg font-mono overflow-x-auto leading-relaxed">
{`npm install
npm run dev
# Opens http://localhost:3000`}
            </pre>
          </div>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">04. Algorithm Pipeline &amp; Honest Assumptions</h2>
        <ul className="list-disc list-inside space-y-2 text-sm text-slate-700">
          <li>
            <strong>Simulated Federated Nodes:</strong> All <code className="font-mono">store_node</code> partitions run inside a single server process so experiments are reproducible on one machine; real production deployment would run separate node daemons exchanging encrypted weight updates.
          </li>
          <li>
            <strong>Unlabeled Batch Calibration:</strong> When an uploaded CSV omits the optional <code className="font-mono">label</code> column, local node updates use graph-text consensus calibration and no fabricated accuracy metrics are reported.
          </li>
          <li>
            <strong>Template-Based Synthetic Detection:</strong> Synthetic scoring relies on TF-IDF similarity, lexical diversity, and template cues rather than heavy transformer embeddings, keeping explanations transparent and fast.
          </li>
        </ul>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">05. Demonstration Script &amp; Examiner Q&amp;A</h2>
        <div className="space-y-3 text-sm text-slate-700">
          <p>
            <strong>Live Demo Flow:</strong> Register an analyst account → Open <em>Analyze CSV</em> → Pick any of the 6 categories (<em>Restaurants, Hotels, Movies, Electronics, Clothing, or All-Category Marketplace</em>) → Run Federated Analysis → Inspect the <em>FedAvg</em> node table, click a node in the bipartite graph, test the <em>What-If Simulator</em>, or ask the <em>AI Assistant</em> in Simple Words.
          </p>
          <div className="border-t border-slate-100 pt-3 space-y-2 text-xs text-slate-600">
            <p>
              <strong className="text-slate-900">Q: Why use Logistic Regression + Graph Signals instead of a deep neural network?</strong>
              <br />
              A: Linear feature weights expose exact positive/negative contributions per signal (<code className="font-mono">burst × weight</code>), giving moderators verifiable explanations rather than opaque probabilities.
            </p>
            <p>
              <strong className="text-slate-900">Q: How does FedAvg protect store privacy in this system?</strong>
              <br />
              A: Local weight updates are computed strictly within each <code className="font-mono">store_node</code> partition. Only learned parameter vectors and summary counts are combined via sample-weighted averaging.
            </p>
          </div>
        </div>
      </section>
    </div>;
}
export {
  DocumentationView
};
