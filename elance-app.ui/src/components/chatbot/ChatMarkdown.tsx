'use client';

import React from 'react';
import { cn } from '@/lib/utils';

interface ChatMarkdownProps {
  content: string;
  className?: string;
}

/**
 * Validates Markdown link URLs against an explicit safe allow-list.
 * Prevents javascript:, data:, vbscript: and other unsafe URI schemes.
 */
function sanitizeHref(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  if (/^tel:\+?[0-9\s\-().]{6,24}$/.test(trimmed)) {
    return trimmed.replace(/\s+/g, '');
  }
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'mailto:'
    ) {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Parses inline Markdown syntax (bold, italic, inline code, safe links) into React nodes.
 * Relies strictly on React JSX auto-escaping without dangerouslySetInnerHTML.
 */
function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const tokenRegex =
    /(`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|\[[^\]]+\]\(([^)]+)\)|<(https?:\/\/[^\s>]+)>|\*[^*\n]+\*|_[^_\n]+_)/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let tokenIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    const key = `${keyPrefix}-t-${tokenIdx++}`;

    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key}
          className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[0.82em] font-medium text-slate-800 border border-slate-200/70"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (
      (token.startsWith('**') && token.endsWith('**')) ||
      (token.startsWith('__') && token.endsWith('__'))
    ) {
      nodes.push(
        <strong key={key} className="font-semibold text-slate-900">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('<') && token.endsWith('>')) {
      const safeHref = sanitizeHref(token.slice(1, -1));
      if (safeHref) {
        nodes.push(
          <a
            key={key}
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-corp-blue-600 underline decoration-corp-blue-600/40 underline-offset-2 hover:decoration-corp-blue-600 transition-colors"
          >
            {safeHref}
          </a>
        );
      } else {
        nodes.push(token);
      }
    } else if (
      (token.startsWith('*') && token.endsWith('*')) ||
      (token.startsWith('_') && token.endsWith('_'))
    ) {
      nodes.push(
        <em key={key} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith('[')) {
      const linkMatch = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch) {
        const [, label, rawHref] = linkMatch;
        const safeHref = sanitizeHref(rawHref);
        if (safeHref) {
          const isExternal = safeHref.startsWith('http://') || safeHref.startsWith('https://');
          nodes.push(
            <a
              key={key}
              href={safeHref}
              target={isExternal ? '_blank' : undefined}
              rel={isExternal ? 'noopener noreferrer' : undefined}
              className="font-medium text-corp-blue-600 underline decoration-corp-blue-600/40 underline-offset-2 hover:decoration-corp-blue-600 transition-colors"
            >
              {label}
            </a>
          );
        } else {
          nodes.push(label);
        }
      } else {
        nodes.push(token);
      }
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  return /^\|?(\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?$/.test(trimmed);
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

export function ChatMarkdown({ content, className }: ChatMarkdownProps) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const elements: React.ReactNode[] = [];

  let i = 0;
  let blockKey = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    if (line.trimStart().startsWith('```')) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trimStart().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1; // skip closing fence
      elements.push(
        <pre
          key={`b-${blockKey++}`}
          className="my-2 overflow-x-auto rounded-lg bg-slate-900 px-3 py-2.5 text-xs leading-relaxed text-slate-100"
        >
          <code>{codeLines.join('\n')}</code>
        </pre>
      );
      continue;
    }

    // Blank line
    if (line.trim() === '') {
      i += 1;
      continue;
    }

    // Headings
    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2].trim();
      const key = `b-${blockKey++}`;
      if (level === 1) {
        elements.push(
          <h4 key={key} className="mt-2.5 mb-1 text-sm font-bold text-slate-900 first:mt-0">
            {renderInline(text, key)}
          </h4>
        );
      } else if (level === 2) {
        elements.push(
          <h5 key={key} className="mt-2 mb-1 text-[13px] font-semibold text-slate-900 first:mt-0">
            {renderInline(text, key)}
          </h5>
        );
      } else {
        elements.push(
          <h6 key={key} className="mt-2 mb-1 text-[13px] font-semibold text-slate-800 first:mt-0">
            {renderInline(text, key)}
          </h6>
        );
      }
      i += 1;
      continue;
    }

    // Blockquote
    if (line.trimStart().startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trimStart().startsWith('>')) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/, ''));
        i += 1;
      }
      const key = `b-${blockKey++}`;
      elements.push(
        <blockquote
          key={key}
          className="my-2 border-l-2 border-corp-blue-500/60 bg-corp-blue-50/50 pl-3 py-1.5 text-slate-600 rounded-r-md"
        >
          {renderInline(quoteLines.join(' '), key)}
        </blockquote>
      );
      continue;
    }

    // Unordered list
    if (/^\s*[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*•]\s+/, '').trim());
        i += 1;
      }
      const key = `b-${blockKey++}`;
      elements.push(
        <ul key={key} className="my-1.5 space-y-1 pl-4 list-disc marker:text-corp-blue-500/80">
          {items.map((item, idx) => (
            <li key={`${key}-li-${idx}`} className="leading-relaxed">
              {renderInline(item, `${key}-li-${idx}`)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+[.)]\s+/, '').trim());
        i += 1;
      }
      const key = `b-${blockKey++}`;
      elements.push(
        <ol key={key} className="my-1.5 space-y-1 pl-4 list-decimal marker:text-slate-500 marker:font-medium">
          {items.map((item, idx) => (
            <li key={`${key}-oli-${idx}`} className="leading-relaxed">
              {renderInline(item, `${key}-oli-${idx}`)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Markdown Table (header row + separator row + optional data rows)
    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparatorLine(lines[i + 1])
    ) {
      const headers = splitTableRow(line);
      i += 2; // skip header and separator
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim() !== '' && lines[i].includes('|')) {
        rows.push(splitTableRow(lines[i]));
        i += 1;
      }
      const key = `b-${blockKey++}`;
      elements.push(
        <div
          key={key}
          className="my-2 overflow-x-auto rounded-lg border border-slate-200/80 bg-white"
        >
          <table className="w-full border-collapse text-left text-[12px] tabular-nums">
            <thead className="bg-slate-50 text-slate-700">
              <tr>
                {headers.map((header, hIdx) => (
                  <th
                    key={`${key}-h-${hIdx}`}
                    className="border-b border-slate-200/80 px-2.5 py-1.5 font-semibold"
                  >
                    {renderInline(header, `${key}-h-${hIdx}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rIdx) => (
                <tr key={`${key}-r-${rIdx}`} className="border-b border-slate-100 last:border-b-0">
                  {headers.map((_, cIdx) => (
                    <td key={`${key}-r-${rIdx}-c-${cIdx}`} className="px-2.5 py-1.5 text-slate-600">
                      {renderInline(row[cIdx] ?? '', `${key}-r-${rIdx}-c-${cIdx}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Paragraph (group consecutive plain lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trimStart().startsWith('```') &&
      !/^#{1,3}\s+/.test(lines[i]) &&
      !lines[i].trimStart().startsWith('>') &&
      !/^\s*[-*•]\s+/.test(lines[i]) &&
      !/^\s*\d+[.)]\s+/.test(lines[i]) &&
      !(lines[i].includes('|') && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1]))
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }

    const key = `b-${blockKey++}`;
    elements.push(
      <p key={key} className="my-1.5 leading-relaxed first:mt-0 last:mb-0">
        {renderInline(paraLines.join(' '), key)}
      </p>
    );
  }

  return (
    <div className={cn('text-[13.5px] leading-relaxed text-slate-700 break-words', className)}>
      {elements}
    </div>
  );
}
