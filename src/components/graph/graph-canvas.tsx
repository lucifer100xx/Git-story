"use client";

import * as React from "react";
import { Background, BaseEdge, Controls, Handle, MiniMap, Position, ReactFlow, ReactFlowProvider, useReactFlow, type Edge, type EdgeProps, type Node, type NodeProps } from "@xyflow/react";
import { SERIES } from "@/components/charts/chart-card";
import { cn } from "@/lib/utils";

export const ROW = 34;
export const LANE = 20;

export interface CommitNodeData extends Record<string, unknown> {
  kind: "commit" | "cluster";
  lane: number;
  laneCount: number;
  label: string;
  sub: string;
  isMerge: boolean;
  truncated: boolean;
  tags: string[];
  branches: string[];
  count?: number;
  highlighted: boolean;
  selected: boolean;
}

export interface EdgeData extends Record<string, unknown> {
  kind: "straight" | "merge" | "fork";
  color: string;
}

export const laneColor = (lane: number) => SERIES[lane % SERIES.length];

export const NODE = 14;
const handleStyle: React.CSSProperties = { opacity: 0, width: 1, height: 1, minWidth: 1, minHeight: 1, border: 0, left: "50%", top: "50%", transform: "translate(-50%, -50%)" };

function CommitNode({ data }: NodeProps<Node<CommitNodeData>>) {
  const color = laneColor(data.lane);
  const textLeft = (data.laneCount - data.lane) * LANE + 10;
  return (
    <div className="relative" style={{ width: NODE, height: NODE }}>
      <Handle type="target" position={Position.Top} style={handleStyle} isConnectable={false} />
      <Handle type="source" position={Position.Bottom} style={handleStyle} isConnectable={false} />
      {data.truncated && <span aria-hidden="true" className="absolute left-1/2 top-1/2 -translate-x-1/2 border-l-2 border-dashed" style={{ height: ROW * 0.75, borderColor: color }} />}
      {data.kind === "cluster" ? (
        <span className="absolute left-1/2 top-1/2 grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 bg-card font-mono text-[9px] font-semibold" style={{ width: 22, height: 22, borderColor: color, color }}>
          {data.count! > 99 ? "99+" : data.count}
        </span>
      ) : (
        <span
          className={cn("absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 transition-transform", data.highlighted && "ring-4 ring-primary/30", data.selected && "scale-125")}
          style={{ width: data.isMerge ? 12 : 11, height: data.isMerge ? 12 : 11, borderColor: color, background: data.isMerge ? "var(--card)" : color }}
        />
      )}
      <div className="absolute top-1/2 flex -translate-y-1/2 items-center gap-1.5 whitespace-nowrap" style={{ left: textLeft + NODE / 2 }}>
        {data.branches.map((b) => (
          <span key={b} className="rounded border border-secondary/40 bg-secondary-soft px-1.5 py-px text-[10px] font-medium text-secondary">
            {b}
          </span>
        ))}
        {data.tags.map((t) => (
          <span key={t} className="rounded bg-primary-soft px-1.5 py-px text-[10px] font-medium text-primary">
            {t}
          </span>
        ))}
        <span className={cn("max-w-[460px] truncate text-[12px]", data.kind === "cluster" ? "italic text-muted-foreground" : "text-foreground", data.selected && "font-semibold")}>{data.label}</span>
        <span className="text-[11px] text-muted-foreground">{data.sub}</span>
      </div>
    </div>
  );
}

function GitEdge({ sourceX, sourceY, targetX, targetY, data }: EdgeProps<Edge<EdgeData>>) {
  let path: string;
  const r = ROW * 0.85;
  if (Math.abs(sourceX - targetX) < 0.5) path = `M${sourceX},${sourceY} L${targetX},${targetY}`;
  else if (data?.kind === "merge") path = `M${sourceX},${sourceY} C${sourceX},${sourceY + r * 0.6} ${targetX},${sourceY + r * 0.4} ${targetX},${sourceY + r} L${targetX},${targetY}`;
  else path = `M${sourceX},${sourceY} L${sourceX},${targetY - r} C${sourceX},${targetY - r * 0.4} ${targetX},${targetY - r * 0.6} ${targetX},${targetY}`;
  return <BaseEdge path={path} style={{ stroke: data?.color ?? "var(--muted-foreground)", strokeWidth: 2 }} />;
}

const nodeTypes = { commit: CommitNode };
const edgeTypes = { git: GitEdge };

function Inner({ nodes, edges, onSelect, focus }: { nodes: Node<CommitNodeData>[]; edges: Edge<EdgeData>[]; onSelect: (id: string) => void; focus: { id: string; n: number } | null }) {
  const rf = useReactFlow();
  React.useEffect(() => {
    if (!focus) return;
    const n = nodes.find((x) => x.id === focus.id);
    if (n) void rf.setCenter(n.position.x + 200, n.position.y, { zoom: 1.1, duration: 400 });
  }, [focus, nodes, rf]);
  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      onNodeClick={(_, n) => onSelect(n.id)}
      nodesDraggable={false}
      nodesConnectable={false}
      elementsSelectable
      onlyRenderVisibleElements
      minZoom={0.15}
      maxZoom={2.5}
      defaultViewport={{ x: 40, y: 56, zoom: 1 }}
      proOptions={{ hideAttribution: true }}
      aria-label="Commit graph"
    >
      <Background gap={ROW} size={1} color="var(--grid)" />
      <Controls showInteractive={false} position="bottom-left" />
      <MiniMap pannable zoomable nodeColor={(n) => laneColor((n.data as CommitNodeData).lane)} nodeStrokeWidth={0} maskColor="color-mix(in srgb, var(--background) 70%, transparent)" position="bottom-right" />
    </ReactFlow>
  );
}

export default function GraphCanvas(props: { nodes: Node<CommitNodeData>[]; edges: Edge<EdgeData>[]; onSelect: (id: string) => void; focus: { id: string; n: number } | null }) {
  return (
    <ReactFlowProvider>
      <Inner {...props} />
    </ReactFlowProvider>
  );
}
