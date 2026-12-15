import { useState } from "react";
import { ArrowRight, GitBranch, Lock, Network, ShieldCheck } from "lucide-react";
const PIPELINE_STAGES = [
  {
    id: "01",
    title: "01. CSV Validation",
    tag: "Schema & types",
    detail: "Checks required Yelp columns (or user_id/business_id/stars/date/text aliases), enforces 1\u20135 ratings, validates ISO timestamps, and rejects malformed rows with line-level feedback."
  },
  {
    id: "02",
    title: "02. TF-IDF & Synthetic Cues",
    tag: "Cosine NLP",
    detail: "Vectorizes review text via smoothed TF-IDF to catch near-duplicate cross-store campaigns while scoring lexical diversity and repeated template phrases."
  },
  {
    id: "03",
    title: "03. Bipartite Burst Graph",
    tag: "BFS clusters",
    detail: "Builds a reviewer\u2013product network, flags polarized spikes within 30-minute windows, and connects co-reviewing accounts into numbered coordinated clusters."
  },
  {
    id: "04",
    title: "04. FedAvg Aggregation",
    tag: "Store weights",
    detail: "Partitions reviews by store_node so each store updates local Logistic Regression weights independently; only parameter vectors are averaged centrally."
  }
];
function OverviewPage({ user, onNavigate }) {
  const [selectedStageId, setSelectedStageId] = useState("01");
  const activeStage = PIPELINE_STAGES.find((s) => s.id === selectedStageId) ?? PIPELINE_STAGES[0];
  return <div className="space-y-10">
      <section className="bg-white border border-slate-200 rounded-xl p-8 lg:p-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-8 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <p className="text-xs font-medium text-teal-700 tracking-wide">
                Federated Review Integrity Workbench
              </p>
              <h1 className="text-3xl lg:text-4xl font-bold text-slate-900 tracking-tight text-balance leading-tight">
                Federated Detection of Coordinated Spam and Synthetic Reviews with Explainable Graph Signals
              </h1>
              <p className="text-base text-slate-600 leading-relaxed max-w-2xl">
                Analyze customer reviews across Restaurants, Hotels, Movies, Electronics, and Clothing without pooling raw data centrally. Combines TF-IDF text similarity, bipartite reviewer–product burst graphs, and federated logistic regression to surface coordinated spam rings with plain-English explanations.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
    type="button"
    onClick={() => onNavigate(user ? "analyze" : "auth")}
    className="inline-flex items-center gap-2 px-5 py-2.5 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
  >
                <span>{user ? "Analyze Review CSV Batch" : "Sign In or Register Analyst"}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
    type="button"
    onClick={() => onNavigate("nodes")}
    className="inline-flex items-center gap-2 px-4 py-2.5 bg-white text-slate-800 border border-slate-300 text-sm font-medium rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
  >
                <span>Node Status</span>
              </button>
              {user && <button
    type="button"
    onClick={() => onNavigate("history")}
    className="inline-flex items-center gap-2 px-4 py-2.5 bg-white text-slate-800 border border-slate-300 text-sm font-medium rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
  >
                  <span>Saved History</span>
                </button>}
              <button
    type="button"
    onClick={() => onNavigate("docs")}
    className="inline-flex items-center gap-2 px-4 py-2.5 bg-white text-slate-700 border border-slate-300 text-sm font-medium rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
  >
                <span>Docs &amp; Python/Django (.zip)</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-4 bg-slate-50 border border-slate-200 rounded-lg p-5 flex flex-col justify-between space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Interactive Pipeline Explorer
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Select a stage to inspect how data is processed
              </p>
            </div>

            <div className="space-y-1.5">
              {PIPELINE_STAGES.map((stage) => {
    const active = stage.id === activeStage.id;
    return <button
      key={stage.id}
      type="button"
      onClick={() => setSelectedStageId(stage.id)}
      className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-md text-left text-xs transition-colors cursor-pointer ${active ? "bg-slate-900 text-white" : "bg-white border border-slate-200 text-slate-800 hover:bg-slate-100"}`}
    >
                    <span className="font-medium">{stage.title}</span>
                    <span
      className={`font-mono ${active ? "text-slate-300" : "text-slate-500"}`}
    >
                      {stage.tag}
                    </span>
                  </button>;
  })}
            </div>

            <div className="bg-white border border-slate-200 rounded-md p-3.5 text-xs text-slate-700 leading-relaxed">
              {activeStage.detail}
            </div>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2.5">
          <Lock className="w-5 h-5 text-teal-700" />
          <h3 className="text-base font-semibold text-slate-900">Isolated Store Nodes</h3>
          <p className="text-sm text-slate-600 leading-relaxed">
            Each simulated store node updates logistic weights locally on its own records. Only parameter vectors are averaged centrally via FedAvg.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2.5">
          <Network className="w-5 h-5 text-teal-700" />
          <h3 className="text-base font-semibold text-slate-900">Coordinated Burst Rings</h3>
          <p className="text-sm text-slate-600 leading-relaxed">
            Links reviewers and products in a bipartite graph to surface synchronized rating spikes within 30-minute windows and shared target overlap.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2.5">
          <GitBranch className="w-5 h-5 text-teal-700" />
          <h3 className="text-base font-semibold text-slate-900">Synthetic Phrasing Signals</h3>
          <p className="text-sm text-slate-600 leading-relaxed">
            Computes TF-IDF cosine similarity across reviews alongside lexical diversity and repeated template n-grams to spot generated campaigns.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2.5">
          <ShieldCheck className="w-5 h-5 text-teal-700" />
          <h3 className="text-base font-semibold text-slate-900">Explainable Attributions</h3>
          <p className="text-sm text-slate-600 leading-relaxed">
            Every flagged review includes plain-English reasoning and exact feature weight contributions stored in SQLite for analyst and admin audit.
          </p>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1.5 max-w-2xl">
            <h2 className="text-lg font-semibold text-slate-900">
              Ready to inspect multi-category review data?
            </h2>
            <p className="text-sm text-slate-600">
              Upload your own CSV, fetch a public HTTPS dataset, or load built-in samples for Restaurants, Hotels, Movies, Electronics, and Clothing with full SQLite history tracking.
            </p>
          </div>
          <button
    type="button"
    onClick={() => onNavigate(user ? "analyze" : "auth")}
    className="px-4 py-2 bg-teal-700 text-white text-sm font-medium rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
  >
            {user ? "Go to CSV Analyzer" : "Open Analyst Access"}
          </button>
        </div>
      </section>
    </div>;
}
export {
  OverviewPage
};
