'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { parseSourceAnchors } from '@/core';
import { usePreferencesStore } from '@/stores/preferences';

export interface CodePanelProps {
  source: string;
  fileName: string;
  activeAnchor: string | null;
}

interface HighlightToken {
  readonly content: string;
  readonly color?: string;
}

type HighlighterPromise = ReturnType<typeof loadShiki>;

let cachedHighlighter: HighlighterPromise | null = null;

async function loadShiki() {
  const [{ createHighlighterCore }, { createJavaScriptRegexEngine }, tsLang, darkTheme, lightTheme] =
    await Promise.all([
      import('shiki/core'),
      import('shiki/engine/javascript'),
      import('shiki/langs/typescript.mjs'),
      import('shiki/themes/github-dark-default.mjs'),
      import('shiki/themes/github-light-default.mjs'),
    ]);

  return createHighlighterCore({
    themes: [darkTheme.default, lightTheme.default],
    langs: [tsLang.default],
    engine: createJavaScriptRegexEngine(),
  });
}

function getHighlighter() {
  if (!cachedHighlighter) {
    cachedHighlighter = loadShiki().catch((err) => {
      cachedHighlighter = null;
      throw err;
    });
  }
  return cachedHighlighter;
}

export function CodePanel({ source, fileName, activeAnchor }: CodePanelProps) {
  const theme = usePreferencesStore((state) => state.theme);
  const parsed = useMemo(() => parseSourceAnchors(source), [source]);
  const [tokenLines, setTokenLines] = useState<readonly (readonly HighlightToken[])[] | null>(null);
  const activeLineRef = useRef<HTMLDivElement>(null);

  const activeLineNumber =
    activeAnchor && Object.prototype.hasOwnProperty.call(parsed.anchors, activeAnchor)
      ? (parsed.anchors[activeAnchor] ?? null)
      : null;

  useEffect(() => {
    let cancelled = false;
    getHighlighter()
      .then((highlighter) => {
        if (cancelled) return;
        const themeName = theme === 'light' ? 'github-light-default' : 'github-dark-default';
        const result = highlighter.codeToTokens(parsed.code, {
          lang: 'typescript',
          theme: themeName,
        });
        setTokenLines(
          result.tokens.map((line) =>
            line.map((tok) => ({
              content: tok.content,
              ...(tok.color ? { color: tok.color } : {}),
            })),
          ),
        );
      })
      .catch(() => {
        if (!cancelled) {
          setTokenLines(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [parsed.code, theme]);

  useEffect(() => {
    if (activeLineNumber !== null && activeLineRef.current) {
      activeLineRef.current.scrollIntoView({ block: 'nearest' });
    }
  }, [activeLineNumber]);

  return (
    <div className="flex flex-col border-b border-border" data-testid="code-panel">
      <div className="flex h-[38px] shrink-0 items-center justify-between border-b border-border px-3">
        <span className="text-[12px] font-semibold text-text">Code</span>
        <span className="font-mono text-[11px] text-text-muted">{fileName}</span>
      </div>

      <div className="max-h-[320px] overflow-auto bg-bg py-2 font-mono text-[11px] leading-[18px]">
        {parsed.lines.map((plainLine, idx) => {
          const lineNumber = idx + 1;
          const isActive = lineNumber === activeLineNumber;
          const tokens = tokenLines?.[idx];

          return (
            <div
              key={lineNumber}
              ref={isActive ? activeLineRef : undefined}
              data-line={lineNumber}
              data-active={isActive ? 'true' : 'false'}
              className={`flex px-3 whitespace-pre ${
                isActive
                  ? 'border-l-2 border-compare bg-compare-bg pl-[10px]'
                  : 'border-l-2 border-transparent pl-[10px]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`mr-3 w-5 shrink-0 text-right tabular-nums select-none ${
                  isActive ? 'text-compare font-medium' : 'text-text-muted opacity-70'
                }`}
              >
                {lineNumber}
              </span>
              <code className="min-w-0 flex-1">
                {tokens
                  ? tokens.map((tok, ti) => (
                      <span
                        key={ti}
                        style={tok.color ? { color: tok.color } : undefined}
                      >
                        {tok.content}
                      </span>
                    ))
                  : <span className={isActive ? 'text-text' : 'text-text-muted'}>{plainLine}</span>}
              </code>
            </div>
          );
        })}
      </div>
    </div>
  );
}
