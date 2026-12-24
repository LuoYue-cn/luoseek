import { memo, useMemo, useState, type ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeHighlight from 'rehype-highlight';
import { Check, Copy } from 'lucide-react';
import type { ThemeMode } from '../types';
import { normalizeLatexDelimiters } from '../lib/format';

interface MarkdownRendererProps {
  content: string;
  theme?: ThemeMode;
  className?: string;
}

function extractTextFromNode(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractTextFromNode).join('');
  }
  if (node && typeof node === 'object' && 'props' in node) {
    const props = (node as { props?: { children?: ReactNode } }).props;
    return extractTextFromNode(props?.children);
  }
  return '';
}

/**
 * Reuses the exact upstream DeepSeek code block DOM structure from reference/main.e6c5aea396.js:
 * .md-code-block (.md-code-block-dark | .md-code-block-light)
 *   > .md-code-block-banner-wrap > .md-code-block-banner
 *       > .md-code-block-infostring + .md-code-block-action
 *   > pre
 */
function UpstreamCodeBlock({ children, theme }: { children?: ReactNode; theme: ThemeMode }) {
  const [copied, setCopied] = useState(false);

  let infostring = 'text';
  if (children && typeof children === 'object' && 'props' in children) {
    const className = (children as { props?: { className?: string } }).props?.className || '';
    const match = /language-([\w-]+)/.exec(className);
    if (match?.[1]) {
      infostring = match[1];
    }
  }

  const rawCode = extractTextFromNode(children).replace(/\n$/, '');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(rawCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className={`md-code-block ${
        theme === 'dark' ? 'md-code-block-dark' : 'md-code-block-light'
      }`}
    >
      <div className="md-code-block-banner-wrap">
        <div className="md-code-block-banner">
          <div className="md-code-block-infostring">{infostring}</div>
          <div className="md-code-block-action">
            <button
              type="button"
              onClick={handleCopy}
              className="ds-markdown-code-copy-button inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs text-[var(--dsw-alias-label-secondary)] hover:text-[var(--dsw-alias-label-primary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] transition-colors cursor-pointer border-0 bg-transparent"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                  <span>已复制</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>复制</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
      <pre>{children}</pre>
    </div>
  );
}

export const MarkdownRenderer = memo(function MarkdownRenderer({
  content,
  theme = 'light',
  className = '',
}: MarkdownRendererProps) {
  const normalized = useMemo(() => normalizeLatexDelimiters(content), [content]);

  return (
    <div className={`ds-markdown ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[
          [rehypeKatex, { strict: false, throwOnError: false }],
          [rehypeHighlight, { detect: true, ignoreMissing: true }],
        ]}
        components={{
          p({ children }) {
            return <p className="ds-markdown-paragraph">{children}</p>;
          },
          pre({ children }) {
            return <UpstreamCodeBlock theme={theme}>{children}</UpstreamCodeBlock>;
          },
          table({ children }) {
            return (
              <div className="ds-table-wrap">
                <table>{children}</table>
              </div>
            );
          },
          a({ href, children }) {
            return (
              <a href={href} target="_blank" rel="noopener noreferrer">
                {children}
              </a>
            );
          },
        }}
      >
        {normalized}
      </ReactMarkdown>
    </div>
  );
});
