import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Chip, Text, useTheme } from 'react-native-paper';
import Svg, { G, Path, Rect, Text as SvgText } from 'react-native-svg';

export interface MindMapData {
  label: string;
  children?: MindMapData[];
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
const NODE_H = 38;
const X_STEP = 195;
const Y_STEP = 56;

function layoutTree(
  root: MindMapData,
  expanded: Set<string>,
): { nodes: PositionedNode[]; width: number; height: number } {
  const nodes: PositionedNode[] = [];
  let leafIndex = 0;

  function visit(
    node: MindMapData,
    path: string,
    depth: number,
    parentId?: string,
  ): number {
    const kids = node.children ?? [];
    const hasChildren = kids.length > 0;
    // Guardrail: branches beyond depth 2 default to collapsed until tapped.
    const isExpanded = depth < 2 || expanded.has(path);

    let yCenter: number;
    if (!hasChildren || !isExpanded) {
      yCenter = leafIndex * Y_STEP + 36;
      leafIndex += 1;
    } else {
      const childYs = kids.map((c, idx) => visit(c, `${path}.${idx}`, depth + 1, path));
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
  const theme = useTheme();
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
        <Chip compact>Tap node to expand/collapse</Chip>
        <View style={styles.zoomBtns}>
          <Button compact mode="outlined" onPress={() => setZoom((z) => Math.max(0.6, z - 0.15))}>
            -
          </Button>
          <Button compact mode="text" onPress={() => setZoom(1)}>
            {Math.round(zoom * 100)}%
          </Button>
          <Button compact mode="outlined" onPress={() => setZoom((z) => Math.min(1.8, z + 0.15))}>
            +
          </Button>
        </View>
      </View>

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
                  stroke={theme.colors.outline}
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
                    rx={8}
                    fill={
                      n.depth === 0 ? theme.colors.primaryContainer : theme.colors.surfaceVariant
                    }
                    stroke={theme.colors.primary}
                    strokeWidth={n.collapsed ? 2 : 1}
                  />
                  <SvgText
                    x={n.x + 10}
                    y={n.y + 4}
                    fontSize={12}
                    fill={theme.colors.onSurface}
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
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 },
  zoomBtns: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  scroller: { maxHeight: 340, borderRadius: 8 },
  innerScroll: { maxHeight: 340 },
});
