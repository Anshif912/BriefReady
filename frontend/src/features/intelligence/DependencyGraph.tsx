import { useMemo } from 'react'
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { AlertTriangle, CheckCircle2, CircleSlash } from 'lucide-react'
import { useI18n } from '../../i18n/useI18n'
import type { Dependency, Requirement } from '../../types/briefready'

interface ReqNodeData extends Record<string, unknown> {
  reqId: string
  title: string
  status: Requirement['status']
  statusLabel: string
  blockerLabel: string
  isCriticalBlocker: boolean
  isSelected: boolean
  weight?: number
}

function RequirementNode({ data }: NodeProps<Node<ReqNodeData>>) {
  const Icon =
    data.status === 'confirmed'
      ? CheckCircle2
      : data.status === 'unclear'
        ? AlertTriangle
        : CircleSlash

  const borderClass = data.isSelected
    ? 'border-olive ring-2 ring-olive/25'
    : data.status === 'missing'
      ? 'border-missing-border'
      : data.status === 'unclear'
        ? 'border-unclear-border'
        : 'border-confirmed-border'

  const topEdgeClass =
    data.status === 'missing'
      ? 'border-t-[2.5px] border-t-missing-ink'
      : data.status === 'unclear'
        ? 'border-t-[2.5px] border-t-brass'
        : 'border-t-[2.5px] border-t-confirmed-ink'

  const badgeTone =
    data.status === 'missing'
      ? 'text-missing-ink'
      : data.status === 'unclear'
        ? 'text-unclear-ink'
        : 'text-confirmed-ink'

  const statusText =
    data.status === 'missing'
      ? 'Missing'
      : data.status === 'unclear'
        ? 'Unclear'
        : 'Confirmed'

  return (
    <div
      className={`w-[224px] rounded-[9px] border bg-paper px-3 py-2.5 shadow-[var(--shadow-sheet)] ${borderClass} ${topEdgeClass}`}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2 !w-2 !border-paper !bg-border-strong"
      />
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono-data text-[10.5px] font-medium text-ink-muted">
          {data.reqId}
          {data.weight ? ` · w=${data.weight}` : ''}
        </span>
        <span className={`inline-flex items-center gap-1 text-[11px] font-medium ${badgeTone}`}>
          <Icon className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
          {data.statusLabel || statusText}
        </span>
      </div>
      <p className="mt-1 line-clamp-2 text-[12px] font-medium leading-snug text-ink">
        {data.title}
      </p>
      {data.isCriticalBlocker ? (
        <span className="mt-1.5 inline-block rounded-[4px] bg-missing-bg px-1.5 py-0.5 text-[10.5px] font-medium text-missing-ink">
          {data.blockerLabel || 'Critical blocker'}
        </span>
      ) : null}
      <Handle
        type="source"
        position={Position.Right}
        className="!h-2 !w-2 !border-surface !bg-olive"
      />
    </div>
  )
}

const NODE_TYPES = { requirementNode: RequirementNode }

/**
 * Deterministic layered layout (left = upstream prerequisites, right = dependents)
 * that works cleanly for arbitrary DAGs, disconnected graphs, and cyclic graphs.
 */
function computeLayeredPositions(
  nodeIds: string[],
  dependencies: Dependency[],
): Record<string, { x: number; y: number }> {
  const inDegree = new Map<string, number>()
  const outgoing = new Map<string, string[]>()
  for (const id of nodeIds) {
    inDegree.set(id, 0)
    outgoing.set(id, [])
  }
  for (const d of dependencies) {
    if (!inDegree.has(d.sourceId) || !inDegree.has(d.targetId)) continue
    inDegree.set(d.targetId, (inDegree.get(d.targetId) ?? 0) + 1)
    outgoing.get(d.sourceId)!.push(d.targetId)
  }

  const layer = new Map<string, number>()
  const queue: string[] = nodeIds.filter((id) => (inDegree.get(id) ?? 0) === 0).sort()
  for (const id of queue) layer.set(id, 0)

  let cursor = 0
  while (cursor < queue.length) {
    const current = queue[cursor++]!
    const curLayer = layer.get(current) ?? 0
    for (const nxt of outgoing.get(current) ?? []) {
      const nextLayer = Math.max(layer.get(nxt) ?? 0, Math.min(curLayer + 1, 5))
      layer.set(nxt, nextLayer)
      inDegree.set(nxt, (inDegree.get(nxt) ?? 1) - 1)
      if ((inDegree.get(nxt) ?? 0) === 0) {
        queue.push(nxt)
      }
    }
  }

  // Place any cycle members cleanly in middle column without crashing
  for (const id of nodeIds) {
    if (!layer.has(id)) {
      layer.set(id, 1)
    }
  }

  const buckets = new Map<number, string[]>()
  for (const id of nodeIds) {
    const l = layer.get(id) ?? 0
    const arr = buckets.get(l) ?? []
    arr.push(id)
    buckets.set(l, arr)
  }

  const positions: Record<string, { x: number; y: number }> = {}
  const sortedLayers = Array.from(buckets.keys()).sort((a, b) => a - b)
  const rowStep = 152
  const colStep = 340
  // Center shorter columns vertically against the tallest column so fan-out edges
  // radiate cleanly without plunging directly behind sibling cards.
  const maxRows = Math.max(1, ...sortedLayers.map((k) => (buckets.get(k) ?? []).length))
  const totalHeight = (maxRows - 1) * rowStep
  sortedLayers.forEach((lKey, colIdx) => {
    const items = (buckets.get(lKey) ?? []).sort()
    const colHeight = (items.length - 1) * rowStep
    const yOffset = 32 + Math.round((totalHeight - colHeight) / 2)
    items.forEach((id, rowIdx) => {
      positions[id] = { x: 28 + colIdx * colStep, y: yOffset + rowIdx * rowStep }
    })
  })
  return positions
}

interface DependencyGraphProps {
  requirements: Requirement[]
  dependencies: Dependency[]
  selectedId: string | null
  onSelectNode: (reqId: string) => void
}

export function DependencyGraph({
  requirements,
  dependencies,
  selectedId,
  onSelectNode,
}: DependencyGraphProps) {
  const { t } = useI18n()
  const connectedReqs = useMemo(() => {
    const ids = new Set<string>()
    for (const d of dependencies) {
      ids.add(d.sourceId)
      ids.add(d.targetId)
    }
    return requirements.filter((r) => ids.has(r.id))
  }, [requirements, dependencies])

  const positions = useMemo(
    () =>
      computeLayeredPositions(
        connectedReqs.map((r) => r.id),
        dependencies,
      ),
    [connectedReqs, dependencies],
  )

  const nodes: Node<ReqNodeData>[] = useMemo(
    () =>
      connectedReqs.map((req, idx) => ({
        id: req.id,
        type: 'requirementNode',
        position: positions[req.id] ?? { x: (idx % 3) * 280 + 20, y: Math.floor(idx / 3) * 140 },
        data: {
          reqId: req.id,
          title: req.title,
          status: req.status,
          statusLabel:
            req.status === 'missing'
              ? t.status.missing
              : req.status === 'unclear'
                ? t.status.unclear
                : t.status.confirmed,
          blockerLabel: t.intelligence.blockerLabel,
          isCriticalBlocker: req.isCriticalBlocker,
          isSelected: req.id === selectedId,
          weight: req.importanceWeight,
        },
      })),
    [connectedReqs, positions, selectedId, t],
  )

  const edges: Edge[] = useMemo(
    () =>
      dependencies.map((dep) => {
        const isHighlighted =
          selectedId !== null && (dep.sourceId === selectedId || dep.targetId === selectedId)
        const strokeColor = dep.isCritical
          ? '#842922'
          : isHighlighted
            ? '#3D4B2D'
            : '#8F9B87'

        return {
          id: dep.id,
          source: dep.sourceId,
          target: dep.targetId,
          type: 'default',
          label: dep.type === 'blocks' ? 'blocks' : dep.type === 'clarifies' ? 'clarifies' : 'impacts',
          labelStyle: {
            fill: isHighlighted ? '#1d2616' : '#43503a',
            fontSize: 10,
            fontWeight: 500,
            fontFamily: '"IBM Plex Mono", ui-monospace, monospace',
          },
          labelBgStyle: {
            fill: '#fdfdf9',
            fillOpacity: 0.96,
            stroke: '#c7d1bf',
            strokeWidth: 1,
          },
          labelBgPadding: [6, 3],
          labelBgBorderRadius: 4,
          markerEnd: {
            type: MarkerType.ArrowClosed,
            width: 14,
            height: 14,
            color: strokeColor,
          },
          style: {
            stroke: strokeColor,
            strokeWidth: dep.isCritical || isHighlighted ? 2 : 1.35,
            strokeDasharray: dep.provenance === 'inferred_candidate' || dep.type === 'clarifies' ? '4 4' : undefined,
          },
        }
      }),
    [dependencies, selectedId],
  )

  return (
    <div
      className="h-[460px] w-full overflow-hidden rounded-[14px] border border-border-strong bg-sage-tint shadow-[var(--shadow-folio)] sm:h-[520px]"
      role="region"
      aria-label="Interactive requirement dependency graph. Use the readable list view toggle for keyboard table navigation."
    >
      <ReactFlow
        className="light"
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        fitView
        fitViewOptions={{ padding: 0.16 }}
        minZoom={0.4}
        maxZoom={1.5}
        nodesDraggable={false}
        onNodeClick={(_event, node) => onSelectNode(node.id)}
        style={{ backgroundColor: '#eef2e8' }}
      >
        <Background color="#c5cfbc" gap={22} size={1.15} />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  )
}
