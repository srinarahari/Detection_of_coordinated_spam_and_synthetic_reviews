/* FedReview Guard — Vanilla JavaScript Module for Django Templates
 * Handles:
 *   1. Multi-category sample dataset loader & HTTPS CSV URL importer (analyze.html)
 *   2. Interactive threshold slider, live review search/filter, SVG bipartite graph,
 *      and What-If simulator (results.html)
 *   3. Floating AI Assistant grounded in SQLite History + compact CSV summary (base.html)
 */

(function () {
  function getCsrfToken() {
    const meta = document.querySelector('meta[name="csrf-token"]');
    if (meta && meta.content) return meta.content;
    const match = document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/);
    return match ? decodeURIComponent(match[1]) : "";
  }

  function el(tag, attrs, text) {
    const node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach((k) => {
        if (k === "className") node.className = attrs[k];
        else if (k === "style") node.setAttribute("style", attrs[k]);
        else node.setAttribute(k, attrs[k]);
      });
    }
    if (text !== undefined && text !== null) {
      node.textContent = String(text);
    }
    return node;
  }

  // -------------------------------------------------------------------------
  // 1. Analyze Page: Sample Category Loader + HTTPS CSV URL Import
  // -------------------------------------------------------------------------
  function initAnalyzePage() {
    const categoryButtons = document.querySelectorAll("[data-load-dataset]");
    const csvTextarea = document.getElementById("id_csv_text");
    const titleInput = document.getElementById("id_title");
    const datasetSelect = document.getElementById("id_dataset_id");
    const sourceTypeInput = document.getElementById("id_source_type");
    const noticeBox = document.getElementById("js-analyze-notice");

    function showNotice(msg, isError) {
      if (!noticeBox) return;
      noticeBox.className = isError ? "alert-error" : "alert-info";
      noticeBox.textContent = msg;
      noticeBox.style.display = "block";
    }

    categoryButtons.forEach((btn) => {
      btn.addEventListener("click", async () => {
        const dsId = btn.getAttribute("data-load-dataset");
        if (!dsId) return;
        btn.disabled = true;
        try {
          const res = await fetch(`/api/sample-csv/?dataset=${encodeURIComponent(dsId)}`);
          const data = await res.json();
          if (!res.ok || !data.csv_text) {
            showNotice("Could not load demonstration dataset.", true);
            return;
          }
          if (csvTextarea) csvTextarea.value = data.csv_text;
          if (titleInput && data.dataset) {
            titleInput.value = `Demonstration Dataset — ${data.dataset.name}`;
          }
          if (datasetSelect) datasetSelect.value = dsId;
          if (sourceTypeInput) sourceTypeInput.value = "demo_yelp";
          showNotice(
            `Loaded ${data.dataset.name} (${data.dataset.row_count} reviews across ${data.dataset.node_count} store nodes). Click "Run Federated Detection" below.`,
            false
          );
        } catch {
          showNotice("Network error while loading sample dataset.", true);
        } finally {
          btn.disabled = false;
        }
      });
    });

    const urlBtn = document.getElementById("js-fetch-url-btn");
    const urlInput = document.getElementById("js-csv-url-input");
    if (urlBtn && urlInput) {
      urlBtn.addEventListener("click", async () => {
        const url = urlInput.value.trim();
        if (!url) {
          showNotice("Enter a public https:// link to a CSV file first.", true);
          return;
        }
        urlBtn.disabled = true;
        urlBtn.textContent = "Fetching...";
        try {
          const res = await fetch("/api/fetch-csv-url/", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-CSRFToken": getCsrfToken(),
            },
            body: JSON.stringify({ url }),
          });
          const data = await res.json();
          if (!res.ok || !data.csv_text) {
            showNotice(data.error || "Could not import CSV from that URL.", true);
            return;
          }
          if (csvTextarea) csvTextarea.value = data.csv_text;
          if (titleInput && data.file_name) {
            titleInput.value = `Online CSV Import — ${data.file_name.replace(/\.csv$/i, "")}`;
          }
          if (sourceTypeInput) sourceTypeInput.value = "url_import";
          showNotice(`Imported ${data.row_count} verified rows from ${data.file_name}.`, false);
        } catch {
          showNotice("Network error while fetching online CSV.", true);
        } finally {
          urlBtn.disabled = false;
          urlBtn.textContent = "Fetch CSV";
        }
      });
    }
  }

  // -------------------------------------------------------------------------
  // 2. Results Page: Live Threshold, Search Filter, SVG Graph & What-If Simulator
  // -------------------------------------------------------------------------
  function initResultsPage() {
    const graphDataEl = document.getElementById("js-graph-data");
    const reviewsDataEl = document.getElementById("js-reviews-data");
    if (!graphDataEl || !reviewsDataEl) return;

    let graphData = { nodes: [], edges: [] };
    let reviewsData = [];
    try {
      graphData = JSON.parse(graphDataEl.textContent || "{}");
      reviewsData = JSON.parse(reviewsDataEl.textContent || "[]");
    } catch {
      return;
    }

    // Render interactive SVG bipartite graph
    const svgWrap = document.getElementById("js-bipartite-svg");
    if (svgWrap && Array.isArray(graphData.nodes) && graphData.nodes.length > 0) {
      const svgNS = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(svgNS, "svg");
      svg.setAttribute("viewBox", "0 0 720 420");
      svg.setAttribute("style", "width:100%; height:auto; display:block; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px;");

      const nodeById = {};
      graphData.nodes.forEach((n) => { nodeById[n.id] = n; });

      // Column headers
      const hLeft = document.createElementNS(svgNS, "text");
      hLeft.setAttribute("x", "150");
      hLeft.setAttribute("y", "22");
      hLeft.setAttribute("text-anchor", "middle");
      hLeft.setAttribute("fill", "#475569");
      hLeft.setAttribute("font-size", "11");
      hLeft.setAttribute("font-weight", "700");
      hLeft.textContent = "REVIEWERS (CLUSTERS)";
      svg.appendChild(hLeft);

      const hRight = document.createElementNS(svgNS, "text");
      hRight.setAttribute("x", "570");
      hRight.setAttribute("y", "22");
      hRight.setAttribute("text-anchor", "middle");
      hRight.setAttribute("fill", "#475569");
      hRight.setAttribute("font-size", "11");
      hRight.setAttribute("font-weight", "700");
      hRight.textContent = "TARGET PRODUCTS / STORES";
      svg.appendChild(hRight);

      (graphData.edges || []).forEach((edge) => {
        const s = nodeById[edge.source];
        const t = nodeById[edge.target];
        if (!s || !t) return;
        const line = document.createElementNS(svgNS, "line");
        line.setAttribute("x1", s.x);
        line.setAttribute("y1", s.y);
        line.setAttribute("x2", t.x);
        line.setAttribute("y2", t.y);
        line.setAttribute("stroke", edge.risk_score >= 0.68 ? "#dc2626" : "#94a3b8");
        line.setAttribute("stroke-width", edge.is_burst ? "2" : "1.1");
        line.setAttribute("stroke-opacity", edge.risk_score >= 0.68 ? "0.75" : "0.45");
        svg.appendChild(line);
      });

      const searchInput = document.getElementById("js-review-search");
      graphData.nodes.forEach((n) => {
        const g = document.createElementNS(svgNS, "g");
        g.setAttribute("style", "cursor:pointer;");
        const circle = document.createElementNS(svgNS, "circle");
        circle.setAttribute("cx", n.x);
        circle.setAttribute("cy", n.y);
        circle.setAttribute("r", n.kind === "product" ? "7" : "5.5");
        circle.setAttribute("fill", n.avg_risk >= 0.68 ? "#b91c1c" : n.avg_risk >= 0.4 ? "#b45309" : "#0f766e");
        g.appendChild(circle);

        const lbl = document.createElementNS(svgNS, "text");
        lbl.setAttribute("x", n.kind === "reviewer" ? n.x - 10 : n.x + 12);
        lbl.setAttribute("y", n.y + 3);
        lbl.setAttribute("text-anchor", n.kind === "reviewer" ? "end" : "start");
        lbl.setAttribute("font-size", "10.5");
        lbl.setAttribute("fill", "#0f172a");
        lbl.textContent = n.cluster_id ? `${n.label} (#${n.cluster_id})` : n.label;
        g.appendChild(lbl);

        g.addEventListener("click", () => {
          if (searchInput) {
            searchInput.value = n.label;
            searchInput.dispatchEvent(new Event("input"));
            searchInput.scrollIntoView({ behavior: "smooth", block: "center" });
          }
        });
        svg.appendChild(g);
      });
      svgWrap.appendChild(svg);
    }

    // Live threshold + search filtering on review rows
    const slider = document.getElementById("js-threshold-slider");
    const sliderLabel = document.getElementById("js-threshold-label");
    const highCountEl = document.getElementById("js-high-risk-count");
    const searchInput = document.getElementById("js-review-search");
    const rows = document.querySelectorAll("tr[data-review-row]");

    function updateTableAndCounts() {
      const thresh = slider ? Number(slider.value) : 0.68;
      if (sliderLabel) sliderLabel.textContent = `${Math.round(thresh * 100)}%`;

      let highCount = 0;
      reviewsData.forEach((r) => {
        if (r.risk_score >= thresh) highCount += 1;
      });
      if (highCountEl) highCountEl.textContent = String(highCount);

      const q = (searchInput ? searchInput.value : "").trim().toLowerCase();
      rows.forEach((row) => {
        const score = Number(row.getAttribute("data-risk-score") || 0);
        const searchable = (row.getAttribute("data-search") || "").toLowerCase();
        const badge = row.querySelector("[data-risk-badge]");
        if (badge) {
          if (score >= thresh) {
            badge.textContent = "High Risk";
            badge.className = "risk-high";
          } else if (score >= Math.min(0.4, thresh - 0.1)) {
            badge.textContent = "Medium Risk";
            badge.className = "risk-medium";
          } else {
            badge.textContent = "Low Risk";
            badge.className = "risk-low";
          }
        }
        row.style.display = !q || searchable.includes(q) ? "" : "none";
      });
    }

    if (slider) slider.addEventListener("input", updateTableAndCounts);
    if (searchInput) searchInput.addEventListener("input", updateTableAndCounts);

    // What-If Review Simulator
    const simForm = document.getElementById("js-simulator-form");
    const simOut = document.getElementById("js-simulator-output");
    if (simForm && simOut) {
      simForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const batchId = simForm.getAttribute("data-batch-id");
        const payload = {
          reviewer_id: document.getElementById("sim-reviewer").value.trim(),
          product_id: document.getElementById("sim-product").value.trim(),
          rating: Number(document.getElementById("sim-rating").value),
          timestamp: document.getElementById("sim-timestamp").value.trim(),
          review_text: document.getElementById("sim-text").value.trim(),
        };
        simOut.style.display = "block";
        simOut.textContent = "Scoring candidate review against trained FedAvg model...";
        try {
          const res = await fetch(`/api/batches/${batchId}/simulate/`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-CSRFToken": getCsrfToken(),
            },
            body: JSON.stringify(payload),
          });
          const data = await res.json();
          if (!res.ok) {
            simOut.className = "alert-error";
            simOut.textContent = data.error || "Could not simulate review.";
            return;
          }
          simOut.className = "alert-info";
          simOut.innerHTML = "";
          const heading = el("strong", null, `${data.risk_level} — ${(data.risk_score * 100).toFixed(1)}% Risk`);
          simOut.appendChild(heading);
          const ul = el("ul", { style: "margin:0.4rem 0 0 1.2rem; padding:0;" });
          (data.plain_reasons || []).forEach((reason) => {
            ul.appendChild(el("li", null, reason));
          });
          simOut.appendChild(ul);
        } catch {
          simOut.className = "alert-error";
          simOut.textContent = "Network error while scoring candidate review.";
        }
      });
    }
  }

  // -------------------------------------------------------------------------
  // 3. Floating AI Assistant (Grounded in History + Compact CSV Summary)
  // -------------------------------------------------------------------------
  function initAssistantWidget() {
    const toggleBtn = document.getElementById("js-ai-toggle");
    const panel = document.getElementById("js-ai-panel");
    const closeBtn = document.getElementById("js-ai-close");
    const chatBox = document.getElementById("js-ai-messages");
    const form = document.getElementById("js-ai-form");
    const input = document.getElementById("js-ai-input");
    const csvInput = document.getElementById("js-ai-csv-file");
    const attachCsvBtn = document.getElementById("js-ai-attach-csv");
    const attachHistoryBtn = document.getElementById("js-ai-attach-history");
    const historyPicker = document.getElementById("js-ai-history-picker");
    const simpleToggle = document.getElementById("js-ai-simple");
    const statusLine = document.getElementById("js-ai-status");

    if (!toggleBtn || !panel) return;

    let attachedBatchIds = [];
    let attachedCsvSummary = null;
    const chatHistory = [];

    function updateStatus() {
      const parts = [];
      if (attachedBatchIds.length > 0) parts.push(`${attachedBatchIds.length} History batch(es)`);
      if (attachedCsvSummary) parts.push(`${attachedCsvSummary.file_name} (summary)`);
      statusLine.textContent = parts.length > 0
        ? `Grounded in: ${parts.join(" · ")}`
        : "Free Public AI · Reads History & CSV summaries";
    }

    function appendMessage(role, text) {
      const bubble = el("div", {
        style: role === "user"
          ? "align-self:flex-end; background:#0f172a; color:#ffffff; padding:0.55rem 0.75rem; border-radius:8px; max-width:85%; font-size:0.84rem; white-space:pre-wrap;"
          : "align-self:flex-start; background:#f1f5f9; color:#0f172a; border:1px solid #e2e8f0; padding:0.65rem 0.8rem; border-radius:8px; max-width:92%; font-size:0.84rem; white-space:pre-wrap; line-height:1.5;",
      }, text);
      chatBox.appendChild(bubble);
      chatBox.scrollTop = chatBox.scrollHeight;
    }

    async function sendMessage(text) {
      const trimmed = (text || "").trim();
      if (!trimmed) return;
      appendMessage("user", trimmed);
      chatHistory.push({ role: "user", text: trimmed });
      if (input) input.value = "";

      const pending = el("div", { style: "font-size:0.8rem; color:#64748b;" }, "Thinking...");
      chatBox.appendChild(pending);
      chatBox.scrollTop = chatBox.scrollHeight;

      try {
        const res = await fetch("/api/assistant/chat/", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-CSRFToken": getCsrfToken(),
          },
          body: JSON.stringify({
            message: trimmed,
            history: chatHistory.slice(-8),
            batch_ids: attachedBatchIds,
            csv_summary: attachedCsvSummary,
            simple_mode: simpleToggle ? simpleToggle.checked : true,
          }),
        });
        const data = await res.json();
        pending.remove();
        const reply = data.reply || data.error || "Unable to reach AI assistant.";
        appendMessage("model", reply);
        chatHistory.push({ role: "model", text: reply });
      } catch {
        pending.remove();
        appendMessage("model", "Network error reaching AI assistant.");
      }
    }

    toggleBtn.addEventListener("click", () => {
      panel.style.display = panel.style.display === "none" ? "flex" : "none";
    });
    if (closeBtn) {
      closeBtn.addEventListener("click", () => { panel.style.display = "none"; });
    }
    if (form) {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        void sendMessage(input ? input.value : "");
      });
    }

    document.querySelectorAll("[data-ai-question]").forEach((btn) => {
      btn.addEventListener("click", () => {
        void sendMessage(btn.getAttribute("data-ai-question"));
      });
    });

    if (attachCsvBtn && csvInput) {
      attachCsvBtn.addEventListener("click", () => csvInput.click());
      csvInput.addEventListener("change", () => {
        const file = csvInput.files && csvInput.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async () => {
          const text = typeof reader.result === "string" ? reader.result : "";
          const res = await fetch("/api/assistant/inspect-csv/", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-CSRFToken": getCsrfToken(),
            },
            body: JSON.stringify({ file_name: file.name, csv_text: text }),
          });
          const data = await res.json();
          if (data.inspection) {
            attachedCsvSummary = data.inspection;
            updateStatus();
            const ins = data.inspection;
            appendMessage(
              "model",
              ins.valid
                ? `Attached "${ins.file_name}" (summary only kept): ${ins.row_count} rows, ${ins.flagged_count} high-risk flagged across ${ins.cluster_count} cluster(s). Ask me to explain it!`
                : `Checked "${ins.file_name}" and found schema errors: ${(ins.errors || []).join(" ")}`
            );
          }
        };
        reader.readAsText(file.slice(0, 4000000));
      });
    }

    if (attachHistoryBtn && historyPicker) {
      attachHistoryBtn.addEventListener("click", async () => {
        if (historyPicker.style.display !== "none") {
          historyPicker.style.display = "none";
          return;
        }
        historyPicker.style.display = "block";
        historyPicker.textContent = "Loading saved history...";
        try {
          const res = await fetch("/api/history/");
          const data = await res.json();
          historyPicker.textContent = "";
          if (!data.batches || data.batches.length === 0) {
            historyPicker.textContent = "Sign in and analyze a batch first to attach saved History.";
            return;
          }
          data.batches.forEach((b) => {
            const btn = el(
              "button",
              {
                type: "button",
                className: "btn btn-secondary",
                style: "width:100%; text-align:left; margin-bottom:0.35rem; font-size:0.78rem;",
              },
              `#${b.id} ${b.title} (${b.flagged_count}/${b.total_reviews} flagged)`
            );
            btn.addEventListener("click", () => {
              if (!attachedBatchIds.includes(b.id)) {
                attachedBatchIds = [b.id].concat(attachedBatchIds).slice(0, 3);
              }
              updateStatus();
              historyPicker.style.display = "none";
              appendMessage("model", `Attached History Batch #${b.id} ("${b.title}"). Ask any question about it!`);
            });
            historyPicker.appendChild(btn);
          });
        } catch {
          historyPicker.textContent = "Could not load history.";
        }
      });
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    initAnalyzePage();
    initResultsPage();
    initAssistantWidget();
  });
})();
