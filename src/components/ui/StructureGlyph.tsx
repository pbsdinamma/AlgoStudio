import type { StructureGlyphKind } from '@/features/workspace/catalog';

export interface StructureGlyphProps {
  kind: StructureGlyphKind;
  className?: string;
}

export function StructureGlyph({ kind, className = '' }: StructureGlyphProps) {
  const shared = `h-4 w-6 shrink-0 text-text-muted ${className}`;

  switch (kind) {
    case 'bars-swap':
    case 'bars-select':
    case 'bars-insert':
    case 'bars-merge':
    case 'bars-quick':
    case 'bars-heap':
    case 'bars-count': {
      const heights: Record<string, readonly number[]> = {
        'bars-swap': [7, 11, 5, 13, 9],
        'bars-select': [12, 4, 8, 10, 6],
        'bars-insert': [4, 7, 9, 3, 12],
        'bars-merge': [5, 8, 11, 13, 15],
        'bars-quick': [7, 12, 15, 10, 5],
        'bars-heap': [14, 11, 9, 6, 4],
        'bars-count': [6, 12, 12, 4, 9],
      };
      const cols = heights[kind] ?? [6, 10, 14, 8, 5];
      return (
        <svg className={shared} viewBox="0 0 24 16" fill="currentColor" aria-hidden="true">
          {cols.map((h, i) => (
            <rect key={i} x={1 + i * 5} y={16 - h} width={3} height={h} rx={0.5} />
          ))}
        </svg>
      );
    }

    case 'stack':
      return (
        <svg
          className={shared}
          viewBox="0 0 24 16"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.25}
          aria-hidden="true"
        >
          <path d="M5 2v12h14V2" />
          <rect x={8} y={9.5} width={8} height={2.5} fill="currentColor" stroke="none" />
          <rect x={8} y={5.5} width={8} height={2.5} />
        </svg>
      );

    case 'queue':
    case 'deque':
      return (
        <svg
          className={shared}
          viewBox="0 0 24 16"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.25}
          aria-hidden="true"
        >
          <line x1={2} y1={4} x2={22} y2={4} />
          <line x1={2} y1={12} x2={22} y2={12} />
          <rect x={5} y={6} width={3.5} height={4} fill="currentColor" stroke="none" />
          <rect x={10.25} y={6} width={3.5} height={4} />
          <rect x={15.5} y={6} width={3.5} height={4} />
        </svg>
      );

    case 'ring':
      return (
        <svg
          className={shared}
          viewBox="0 0 24 16"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.25}
          aria-hidden="true"
        >
          <circle cx={12} cy={8} r={5.5} />
          <circle cx={12} cy={2.5} r={1.3} fill="currentColor" stroke="none" />
          <circle cx={17.5} cy={8} r={1.3} fill="currentColor" stroke="none" />
        </svg>
      );

    case 'sll':
    case 'dll':
      return (
        <svg
          className={shared}
          viewBox="0 0 24 16"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.25}
          aria-hidden="true"
        >
          <rect x={1} y={5} width={5} height={6} />
          <rect x={9.5} y={5} width={5} height={6} />
          <rect x={18} y={5} width={5} height={6} />
          <line x1={6} y1={8} x2={9.5} y2={8} />
          <line x1={14.5} y1={8} x2={18} y2={8} />
          {kind === 'dll' && (
            <>
              <line x1={6} y1={9.8} x2={9.5} y2={9.8} />
              <line x1={14.5} y1={9.8} x2={18} y2={9.8} />
            </>
          )}
        </svg>
      );

    case 'bst':
    case 'avl':
    case 'heap-tree':
    case 'trie':
      return (
        <svg
          className={shared}
          viewBox="0 0 24 16"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.25}
          aria-hidden="true"
        >
          <line x1={12} y1={3} x2={6} y2={9} />
          <line x1={12} y1={3} x2={18} y2={9} />
          {kind !== 'bst' && <line x1={6} y1={9} x2={3} y2={14} />}
          <line x1={18} y1={9} x2={21} y2={14} />
          <circle cx={12} cy={3} r={1.8} fill="currentColor" stroke="none" />
          <circle cx={6} cy={9} r={1.8} fill="currentColor" stroke="none" />
          <circle cx={18} cy={9} r={1.8} fill="currentColor" stroke="none" />
          {kind !== 'bst' && <circle cx={3} cy={14} r={1.5} fill="currentColor" stroke="none" />}
          <circle cx={21} cy={14} r={1.5} fill="currentColor" stroke="none" />
        </svg>
      );

    case 'hash-chain':
      return (
        <svg
          className={shared}
          viewBox="0 0 24 16"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.2}
          aria-hidden="true"
        >
          <rect x={2} y={2} width={4} height={3.5} />
          <rect x={10} y={2} width={4} height={3.5} fill="currentColor" stroke="none" />
          <rect x={18} y={2} width={4} height={3.5} />
          <line x1={6} y1={3.75} x2={10} y2={3.75} />
          <line x1={14} y1={3.75} x2={18} y2={3.75} />
          <rect x={2} y={6.5} width={4} height={3.5} />
          <rect x={2} y={11} width={4} height={3.5} />
          <line x1={6} y1={12.75} x2={10} y2={12.75} />
          <rect x={10} y={11} width={4} height={3.5} />
        </svg>
      );

    case 'hash-probe':
      return (
        <svg
          className={shared}
          viewBox="0 0 24 16"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.2}
          aria-hidden="true"
        >
          <rect x={2} y={5} width={4} height={6} fill="currentColor" stroke="none" />
          <rect x={7} y={5} width={4} height={6} />
          <rect x={12} y={5} width={4} height={6} fill="currentColor" stroke="none" />
          <rect x={17} y={5} width={4} height={6} />
          <path d="M4 4C6 1 12 1 14 4" />
        </svg>
      );

    case 'graph-bfs':
    case 'graph-dfs':
    case 'graph-sp':
    case 'graph-mst':
    case 'graph-dag':
      return (
        <svg
          className={shared}
          viewBox="0 0 24 16"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.25}
          aria-hidden="true"
        >
          <line x1={4} y1={8} x2={12} y2={3} />
          <line x1={4} y1={8} x2={12} y2={13} />
          <line x1={12} y1={3} x2={20} y2={8} />
          {kind !== 'graph-mst' && <line x1={12} y1={13} x2={20} y2={8} />}
          <circle cx={4} cy={8} r={2} fill="currentColor" stroke="none" />
          <circle cx={12} cy={3} r={2} fill="currentColor" stroke="none" />
          <circle cx={12} cy={13} r={2} fill="currentColor" stroke="none" />
          <circle cx={20} cy={8} r={2} fill="currentColor" stroke="none" />
        </svg>
      );

    case 'dp-grid':
      return (
        <svg
          className={shared}
          viewBox="0 0 24 16"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.2}
          aria-hidden="true"
        >
          <rect x={2} y={2} width={20} height={12} rx={1} />
          <line x1={2} y1={6} x2={22} y2={6} />
          <line x1={2} y1={10} x2={22} y2={10} />
          <line x1={8.5} y1={2} x2={8.5} y2={14} />
          <line x1={15.5} y1={2} x2={15.5} y2={14} />
        </svg>
      );

    case 'dp-seq':
      return (
        <svg
          className={shared}
          viewBox="0 0 24 16"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.2}
          aria-hidden="true"
        >
          <rect x={2} y={5} width={4} height={6} />
          <rect x={7} y={5} width={4} height={6} fill="currentColor" stroke="none" />
          <rect x={12} y={5} width={4} height={6} />
          <rect x={17} y={5} width={4} height={6} fill="currentColor" stroke="none" />
        </svg>
      );
  }
}
