export interface ParsedSource {
  /** Displayed TypeScript source with `//@anchor` comments stripped. */
  readonly code: string;
  /** Individual display lines (0-indexed; display line number is index + 1). */
  readonly lines: readonly string[];
  /** Map of anchor name -> 1-based display line number. */
  readonly anchors: Readonly<Record<string, number>>;
}

const ANCHOR_PATTERN = /\s*\/\/@([A-Za-z0-9_.:-]+)\s*$/;

/**
 * Strips trailing `//@anchor` annotations while recording their 1-based line numbers.
 * Throws if an anchor name appears more than once.
 */
export function parseSourceAnchors(rawSource: string): ParsedSource {
  const rawLines = rawSource.replace(/\r\n/g, '\n').split('\n');
  const displayLines: string[] = [];
  const anchors: Record<string, number> = {};

  for (let i = 0; i < rawLines.length; i++) {
    const rawLine = rawLines[i] ?? '';
    const match = ANCHOR_PATTERN.exec(rawLine);
    if (match) {
      const name = match[1];
      if (name) {
        if (Object.prototype.hasOwnProperty.call(anchors, name)) {
          throw new Error(`Duplicate source anchor "@${name}" on line ${i + 1}`);
        }
        anchors[name] = i + 1;
      }
      displayLines.push(rawLine.slice(0, match.index));
    } else {
      displayLines.push(rawLine);
    }
  }

  return {
    code: displayLines.join('\n'),
    lines: displayLines,
    anchors,
  };
}
