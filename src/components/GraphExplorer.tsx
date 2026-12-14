import { useMemo, useState } from 'react';
import type { GraphEdgePayload, GraphNodePayload } from '../types';

interface GraphExplorerProps {
  nodes: GraphNodePayload[];
  edges: GraphEdgePayload[];
  onFilterByEntity?: (entityLabel: string) => void;
}

export function GraphExplorer({ nodes, edges, onFilterByEntity }: GraphExplorerProps) {
  const [filterMode, setFilterMode] = useState<'all' | 'flagged'>('all');
  const [clusterFilter, setClusterFilter] = useState<string>('all');
  const [storeFilter, setStoreFilter] = useState<string>('all');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);

  const clusterOptions = useMemo(() => {
    const ids = new Set<number>();
    for (const n of nodes) {
      if (n.clusterId !== null) ids.add(n.clusterId);
    }
    return Array.from(ids).sort((a, b) => a - b);
  }, [nodes]);

  const storeOptions = useMemo(() => {
    return Array.from(new Set(nodes.map((n) => n.storeNode))).sort();
  }, [nodes]);

  const visibleNodes = useMemo(() => {
    let reviewerPool = nodes.filter((n) => n.kind === 'reviewer');

    if (filterMode === 'flagged') {
      reviewerPool = reviewerPool.filter(
        (n) => n.riskLevel !== 'Low Risk' || n.clusterId !== null
      );
    }
    if (clusterFilter !== 'all') {
      const targetCluster = Number(clusterFilter);
      reviewerPool = reviewerPool.filter((n) => n.clusterId === targetCluster);
    }
    if (storeFilter !== 'all') {
      reviewerPool = reviewerPool.filter((n) => n.storeNode === storeFilter);
    }

    const activeReviewerIds = new Set(reviewerPool.map((n) => n.id));
    const connectedProducts = new Set<string>();
    for (const edge of edges) {
      if (activeReviewerIds.has(edge.source) && edge.target.startsWith('P:')) {
        connectedProducts.add(edge.target);
      }
    }

    return nodes.filter(
      (n) => activeReviewerIds.has(n.id) || connectedProducts.has(n.id)
    );
  }, [nodes, edges, filterMode, clusterFilter, storeFilter]);

  const visibleNodeIds = useMemo(() => new Set(visibleNodes.map((n) => n.id)), [visibleNodes]);

  const visibleEdges = useMemo(
    () => edges.filter((e) => visibleNodeIds.has(e.source) && visibleNodeIds.has(e.target)),
    [edges, visibleNodeIds]
  );

  const layout = useMemo(() => {
    const reviewers = visibleNodes
      .filter((n) => n.kind === 'reviewer')
      .sort((a, b) => (a.clusterId ?? 999) - (b.clusterId ?? 999));
    const products = visibleNodes.filter((n) => n.kind === 'product');

    const width = 760;
    const rowCount = Math.max(reviewers.length, products.length, 4);
    const height = Math.max(360, rowCount * 36 + 60);

    const positions = new Map<string, { x: number; y: number }>();
    reviewers.forEach((n, idx) => {
      const spacing = (height - 60) / Math.max(1, reviewers.length);
      positions.set(n.id, { x: 210, y: 40 + idx * spacing });
    });
    products.forEach((n, idx) => {
      const spacing = (height - 60) / Math.max(1, products.length);
      positions.set(n.id, { x: 560, y: 40 + idx * spacing });
    });

    return { width, height, positions, reviewers, products };
  }, [visibleNodes]);

  const focusedNodeId = hoveredNodeId ?? selectedNodeId;

  const selectedNode = useMemo(
    () => visibleNodes.find((n) => n.id === selectedNodeId) ?? null,
    [visibleNodes, selectedNodeId]
  );

  const incidentEdges = useMemo(() => {
    if (!selectedNode) return [];
    return visibleEdges.filter(
      (e) => e.source === selectedNode.id || e.target === selectedNode.id
    );
  }, [visibleEdges, selectedNode]);

  function getRiskColor(level: GraphNodePayload['riskLevel']) {
    if (level === 'High Risk') return '#dc2626';
    if (level === 'Medium Risk') return '#d97706';
    return '#16a34a';
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Bipartite Reviewer–Product &amp; Coordination Graph
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Hover to trace connections, filter by cluster or store node, or click any node to inspect signals and filter reviews.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {clusterOptions.length > 0 && (
            <select
              aria-label="Filter by cluster"
              value={clusterFilter}
              onChange={(e) => {
                setClusterFilter(e.target.value);
                setSelectedNodeId(null);
              }}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600 cursor-pointer"
            >
              <option value="all">All Clusters</option>
              {clusterOptions.map((cid) => (
                <option key={cid} value={String(cid)}>
                  Cluster #{cid}
                </option>
              ))}
            </select>
          )}

          {storeOptions.length > 1 && (
            <select
              aria-label="Filter graph by store node"
              value={storeFilter}
              onChange={(e) => {
                setStoreFilter(e.target.value);
                setSelectedNodeId(null);
              }}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600 cursor-pointer"
            >
              <option value="all">All Store Nodes</option>
              {storeOptions.map((sn) => (
                <option key={sn} value={sn}>
                  {sn}
                </option>
              ))}
            </select>
          )}

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filterMode === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Nodes
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('flagged')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filterMode === 'flagged'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Flagged &amp; Clustered Only
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-6 text-xs text-slate-600 border-b border-slate-100 pb-3">
        <span>Node Risk:</span>
        <span className="font-medium text-red-700">Red = High Risk</span>
        <span className="font-medium text-amber-700">Amber = Medium Risk</span>
        <span className="font-medium text-emerald-700">Green = Low Risk</span>
        <span className="text-slate-400">·</span>
        <span>Dashed Red Arc = Coordination Link</span>
        <span>Solid Line = Review Submission</span>
      </div>

      {visibleNodes.length === 0 ? (
        <div className="py-12 text-center text-sm text-slate-500">
          No graph nodes match the selected filter combination.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 overflow-x-auto border border-slate-200 rounded-lg bg-slate-50/60">
            <svg
              viewBox={`0 0 ${layout.width} ${layout.height}`}
              className="w-full h-auto min-w-[600px]"
              role="img"
              aria-label="Reviewer and product bipartite coordination graph"
            >
              <text x="210" y="20" textAnchor="middle" className="fill-slate-500 text-[11px] font-semibold">
                Reviewers (Clustered)
              </text>
              <text x="560" y="20" textAnchor="middle" className="fill-slate-500 text-[11px] font-semibold">
                Products / Businesses
              </text>

              {visibleEdges.map((edge, idx) => {
                const src = layout.positions.get(edge.source);
                const tgt = layout.positions.get(edge.target);
                if (!src || !tgt) return null;

                const isHighlighted =
                  focusedNodeId !== null &&
                  (edge.source === focusedNodeId || edge.target === focusedNodeId);
                const dimmed = focusedNodeId !== null && !isHighlighted;

                if (edge.edgeKind === 'coordination') {
                  const midY = (src.y + tgt.y) / 2;
                  const curveX = Math.max(30, 155 - Math.abs(src.y - tgt.y) * 0.25);
                  return (
                    <path
                      key={`c-${idx}`}
                      d={`M ${src.x} ${src.y} Q ${curveX} ${midY} ${tgt.x} ${tgt.y}`}
                      fill="none"
                      stroke={isHighlighted ? '#b91c1c' : '#ef4444'}
                      strokeWidth={isHighlighted ? 2.4 : 1.3}
                      strokeDasharray="4 3"
                      opacity={dimmed ? 0.12 : 0.78}
                    />
                  );
                }

                return (
                  <line
                    key={`r-${idx}`}
                    x1={src.x}
                    y1={src.y}
                    x2={tgt.x}
                    y2={tgt.y}
                    stroke={edge.riskScore >= 0.68 ? '#dc2626' : '#94a3b8'}
                    strokeWidth={isHighlighted ? 2.4 : 1.1}
                    opacity={dimmed ? 0.12 : edge.riskScore >= 0.68 ? 0.72 : 0.45}
                  />
                );
              })}

              {visibleNodes.map((node) => {
                const pos = layout.positions.get(node.id);
                if (!pos) return null;
                const isSelected = selectedNode?.id === node.id;
                const isHovered = hoveredNodeId === node.id;
                const color = getRiskColor(node.riskLevel);

                return (
                  <g
                    key={node.id}
                    onMouseEnter={() => setHoveredNodeId(node.id)}
                    onMouseLeave={() => setHoveredNodeId(null)}
                    onClick={() =>
                      setSelectedNodeId((prev) => (prev === node.id ? null : node.id))
                    }
                    className="cursor-pointer"
                  >
                    {node.kind === 'reviewer' ? (
                      <circle
                        cx={pos.x}
                        cy={pos.y}
                        r={isSelected || isHovered ? 9.5 : 7}
                        fill={color}
                        stroke={isSelected ? '#0f172a' : '#ffffff'}
                        strokeWidth={isSelected ? 2.5 : 1.5}
                      />
                    ) : (
                      <rect
                        x={pos.x - (isSelected || isHovered ? 8.5 : 7)}
                        y={pos.y - (isSelected || isHovered ? 8.5 : 7)}
                        width={isSelected || isHovered ? 17 : 14}
                        height={isSelected || isHovered ? 17 : 14}
                        rx={3}
                        fill={color}
                        stroke={isSelected ? '#0f172a' : '#ffffff'}
                        strokeWidth={isSelected ? 2.5 : 1.5}
                      />
                    )}
                    <text
                      x={pos.x + 14}
                      y={pos.y + 4}
                      className={`text-[11px] font-mono ${
                        isSelected ? 'fill-slate-950 font-bold' : 'fill-slate-800'
                      }`}
                    >
                      {node.label}
                      {node.clusterId ? ` (C${node.clusterId})` : ''}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="lg:col-span-4 bg-slate-50 border border-slate-200 rounded-lg p-5 space-y-4">
            {selectedNode ? (
              <>
                <div className="space-y-1 border-b border-slate-200 pb-3">
                  <p className="text-xs font-medium text-slate-500">
                    {selectedNode.kind === 'reviewer' ? 'Reviewer Node' : 'Product Node'} ·{' '}
                    {selectedNode.storeNode}
                  </p>
                  <h3 className="text-base font-bold font-mono text-slate-900">
                    {selectedNode.label}
                  </h3>
                  <p className="text-xs font-medium text-slate-700">
                    {selectedNode.riskLevel} · Degree {selectedNode.degree}
                    {selectedNode.clusterId ? ` · Cluster #${selectedNode.clusterId}` : ''}
                  </p>
                </div>

                {onFilterByEntity && (
                  <button
                    type="button"
                    onClick={() => onFilterByEntity(selectedNode.label)}
                    className="w-full px-3 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    Filter Reviews for {selectedNode.label}
                  </button>
                )}

                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-slate-700">
                    Connected Graph Signals ({incidentEdges.length})
                  </h4>
                  <ul className="space-y-2 max-h-64 overflow-y-auto text-xs">
                    {incidentEdges.map((edge, idx) => {
                      const peer =
                        edge.source === selectedNode.id ? edge.target : edge.source;
                      return (
                        <li
                          key={idx}
                          className="p-2.5 bg-white border border-slate-200 rounded-md space-y-1"
                        >
                          <div className="flex items-center justify-between font-mono text-slate-900">
                            <span>
                              {edge.edgeKind === 'coordination' ? 'Linked Peer' : 'Target'}:{' '}
                              {peer.replace(/^[RP]:/, '')}
                            </span>
                            <span>{edge.riskScore.toFixed(2)}</span>
                          </div>
                          <p className="text-slate-600">{edge.reason}</p>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </>
            ) : (
              <div className="space-y-2 text-sm text-slate-600">
                <h3 className="font-semibold text-slate-900">Graph Signal Inspector</h3>
                <p className="text-xs leading-relaxed">
                  Click any circular reviewer node or square product node in the graph to trace coordinated edges, burst timings, and jump straight to its reviews.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
