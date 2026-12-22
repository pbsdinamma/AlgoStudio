import type { Id } from '@/core';

export interface LayoutTreeNode {
  readonly id: Id;
  readonly children: readonly LayoutTreeNode[];
  /** Optional binary side hint so single-child BST/AVL nodes lean left or right visually. */
  readonly side?: 'left' | 'right';
}

export interface PositionedNode {
  readonly id: Id;
  readonly x: number;
  readonly y: number;
  readonly depth: number;
}

export interface PositionedEdge {
  readonly from: Id;
  readonly to: Id;
}

export interface TidyLayoutResult {
  readonly nodes: readonly PositionedNode[];
  readonly edges: readonly PositionedEdge[];
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly width: number;
  readonly height: number;
}

export interface TidyLayoutOptions {
  readonly xGap?: number;
  readonly yGap?: number;
}

interface SubtreeLayout {
  readonly leftContour: number[];
  readonly rightContour: number[];
  readonly relX: number;
  readonly mod: number;
  readonly children: SubtreeLayout[];
  readonly node: LayoutTreeNode;
  readonly depth: number;
}

/**
 * Deterministic contour-merging tidy tree layout (Reingold–Tilford family).
 * Supports both binary trees (honoring left/right single-child lean) and
 * arbitrary-branching tries, guaranteeing zero node overlap at the same depth
 * for trees up to 500+ nodes in O(n) / near-linear time.
 */
export function computeTidyTreeLayout(
  root: LayoutTreeNode | null,
  options?: TidyLayoutOptions,
): TidyLayoutResult {
  if (!root) {
    return {
      nodes: [],
      edges: [],
      minX: 0,
      maxX: 0,
      minY: 0,
      maxY: 0,
      width: 1,
      height: 1,
    };
  }

  const xGap = options?.xGap ?? 64;
  const yGap = options?.yGap ?? 82;

  function layoutSubtree(node: LayoutTreeNode, depth: number): SubtreeLayout {
    if (node.children.length === 0) {
      return {
        node,
        depth,
        relX: 0,
        mod: 0,
        children: [],
        leftContour: [0],
        rightContour: [0],
      };
    }

    const laidChildren: SubtreeLayout[] = [];
    let mergedLeft: number[] = [];
    let mergedRight: number[] = [];

    for (let i = 0; i < node.children.length; i++) {
      const childNode = node.children[i]!;
      const child = layoutSubtree(childNode, depth + 1);

      let shift = 0;
      if (i > 0) {
        const overlapLen = Math.min(mergedRight.length, child.leftContour.length);
        for (let d = 0; d < overlapLen; d++) {
          const required = (mergedRight[d] ?? 0) + xGap - (child.leftContour[d] ?? 0);
          if (required > shift) shift = required;
        }
      }

      const finalChild: SubtreeLayout =
        shift !== 0
          ? {
              ...child,
              relX: child.relX + shift,
              mod: child.mod + shift,
              leftContour: child.leftContour.map((v) => v + shift),
              rightContour: child.rightContour.map((v) => v + shift),
            }
          : child;

      laidChildren.push(finalChild);

      if (i === 0) {
        mergedLeft = [...finalChild.leftContour];
        mergedRight = [...finalChild.rightContour];
      } else {
        for (let d = 0; d < finalChild.leftContour.length; d++) {
          if (d >= mergedLeft.length) {
            mergedLeft.push(finalChild.leftContour[d]!);
          } else if (finalChild.leftContour[d]! < mergedLeft[d]!) {
            mergedLeft[d] = finalChild.leftContour[d]!;
          }
        }
        for (let d = 0; d < finalChild.rightContour.length; d++) {
          if (d >= mergedRight.length) {
            mergedRight.push(finalChild.rightContour[d]!);
          } else if (finalChild.rightContour[d]! > mergedRight[d]!) {
            mergedRight[d] = finalChild.rightContour[d]!;
          }
        }
      }
    }

    // Center parent over children, or lean left/right for single-child BST/AVL nodes.
    let parentX = 0;
    if (laidChildren.length === 1) {
      const only = laidChildren[0]!;
      if (only.node.side === 'left') {
        parentX = only.relX + xGap * 0.55;
      } else if (only.node.side === 'right') {
        parentX = only.relX - xGap * 0.55;
      } else {
        parentX = only.relX;
      }
    } else {
      const first = laidChildren[0]!;
      const last = laidChildren[laidChildren.length - 1]!;
      parentX = (first.relX + last.relX) / 2;
    }

    // Re-center subtree so its root sits at relative x = 0 for clean parent placement.
    const recenter = -parentX;
    const adjustedChildren = laidChildren.map((c) => ({
      ...c,
      relX: c.relX + recenter,
      mod: c.mod + recenter,
    }));

    return {
      node,
      depth,
      relX: 0,
      mod: 0,
      children: adjustedChildren,
      leftContour: [0, ...mergedLeft.map((v) => v + recenter)],
      rightContour: [0, ...mergedRight.map((v) => v + recenter)],
    };
  }

  const rootLayout = layoutSubtree(root, 0);
  const nodes: PositionedNode[] = [];
  const edges: PositionedEdge[] = [];
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  function flatten(sub: SubtreeLayout, absOffset: number): void {
    const x = sub.relX + absOffset;
    const y = sub.depth * yGap;
    nodes.push({ id: sub.node.id, x, y, depth: sub.depth });
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;

    for (const child of sub.children) {
      edges.push({ from: sub.node.id, to: child.node.id });
      flatten(child, absOffset + sub.mod);
    }
  }

  flatten(rootLayout, 0);

  return {
    nodes,
    edges,
    minX,
    maxX,
    minY,
    maxY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };
}
