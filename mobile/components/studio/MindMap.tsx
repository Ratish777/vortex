import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Svg, { G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { useTokens } from '../../theme/useTokens';
import { AppButton } from '../ui/AppButton';
import { AppChip } from '../ui/AppChip';
import { AppText } from '../ui/AppText';

export interface MindMapNode {
  label: string;
  children?: MindMapNode[];
}

export interface MindMapData {
  label: string;
  children?: MindMapNode[];
}

interface PositionedNode {
  id: string;
  label: string;
  depth: number;
  x: number;
  y: number;
  hasChildren: boolean;
  collapsed: boolean;
  parentId?: string;
}

const NODE_W = 152;
const NODE_H = 34;
const X_STEP = 186;
const Y_STEP = 48;

function layoutTree(root: MindMapData, expandedIds: Set<string>) {
  const nodes: PositionedNode[] = [];
  let leafIndex = 0;

  function visit(node: MindMapNode, path: string, depth: number, parentId?: string): number {
    const children = node.children ?? [];
    const hasChildren = children.length > 0;
    const isExpanded = depth < 2 || expandedIds.has(path);

    let yCenter: number;
    if (!hasChildren || !isExpanded) {
      yCenter = leafIndex * Y_STEP + 30;
      leafIndex += 1;
    } else {
      const childYs = children.map((child, idx) => visit(child, `${path}.${idx}`, depth + 1, path));
      yCenter = (childYs[0] + childYs[childYs.length - 1]) / 2;
    }

    nodes.push({
      id: path,
      label: node.label,
      depth,
      x: depth * X_STEP + 20,
      y: yCenter,
      hasChildren,
      collapsed: hasChildren && !isExpanded,
      parentId,
    });
    return yCenter;
  }

  visit(root, 'root', 0);
  const maxDepth = Math.max(...nodes.map((n) => n.depth), 0);
  return {
    nodes,
    width: (maxDepth + 1) * X_STEP + 40,
    height: Math.max(leafIndex * Y_STEP + 50, 180),
  };
}

export function MindMap({ data }: { data: MindMapData }) {
  const { tokens, radius } = useTokens();
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [zoom, setZoom] = useState(1);

  const layout = useMemo(() => layoutTree(data, expanded), [data, expanded]);
  const byId = useMemo(() => new Map(layout.nodes.map((n) => [n.id, n])), [layout.nodes]);

  function toggleNode(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.controls}>
        <AppChip label="Tap node to expand" icon="graph-outline" tone="neutral" />
        <View style={styles.zoomBtns}>
          <AppButton
            variant="outline"
            compact
            icon="minus"
            accessibilityLabel="Zoom out"
            onPress={() => setZoom((z) => Math.max(0.6, z - 0.15))}
          />
          <AppButton
            variant="text"
            compact
            label={`${Math.round(zoom * 100)}%`}
            accessibilityLabel="Reset zoom"
            onPress={() => setZoom(1)}
          />
          <AppButton
            variant="outline"
            compact
            icon="plus"
            accessibilityLabel="Zoom in"
            onPress={() => setZoom((z) => Math.min(1.8, z + 0.15))}
          />
        </View>
      </View>

      <View
        style={[
          styles.canvasBox,
          {
            backgroundColor: tokens.surface2,
            borderColor: tokens.border,
            borderRadius: radius.md,
          },
        ]}
      >
        <ScrollView horizontal style={styles.scroller}>
          <ScrollView style={styles.innerScroll}>
            <Svg
              width={layout.width * zoom}
              height={layout.height * zoom}
              viewBox={`0 0 ${layout.width} ${layout.height}`}
            >
              {layout.nodes.map((n) => {
                if (!n.parentId) return null;
                const parent = byId.get(n.parentId);
                if (!parent) return null;
                const x1 = parent.x + NODE_W;
                const y1 = parent.y;
                const x2 = n.x;
                const y2 = n.y;
                const mx = (x1 + x2) / 2;
                return (
                  <Path
                    key={`edge-${n.id}`}
                    d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`}
                    stroke={tokens.border}
                    strokeWidth={1.5}
                    fill="none"
                  />
                );
              })}

              {layout.nodes.map((n) => {
                const title = n.label.length > 20 ? `${n.label.slice(0, 19)}…` : n.label;
                return (
                  <G key={n.id} onPress={() => (n.hasChildren ? toggleNode(n.id) : undefined)}>
                    <Rect
                      x={n.x}
                      y={n.y - NODE_H / 2}
                      width={NODE_W}
                      height={NODE_H}
                      rx={10}
                      fill={n.depth === 0 ? tokens.primaryContainer : tokens.surface}
                      stroke={n.depth === 0 ? tokens.primary : tokens.border}
                      strokeWidth={n.collapsed ? 2 : 1.2}
                    />
                    <SvgText
                      x={n.x + 12}
                      y={n.y + 4}
                      fontSize={12}
                      fontWeight={n.depth === 0 ? '600' : '400'}
                      fill={tokens.text}
                    >
                      {n.collapsed ? `+ ${title}` : title}
                    </SvgText>
                  </G>
                );
              })}
            </Svg>
          </ScrollView>
        </ScrollView>
      </View>

      <AppText variant="caption" color="muted">
        Scroll horizontally or vertically inside the canvas to inspect branches.
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  zoomBtns: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  canvasBox: { borderWidth: 1, overflow: 'hidden' },
  scroller: { maxHeight: 360 },
  innerScroll: { maxHeight: 360 },
});
