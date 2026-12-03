import { getCleanPageUrl } from './dom-utils';
import type {
  ChangeRecord,
  CopyChangeRecord,
  RemoveChangeRecord,
  StyleChangeRecord,
  TokenChangeRecord,
} from './types';

export type ExportFormat = 'prompt' | 'json';

export interface PublishOptions {
  repo?: string;
}

/** Gera uma fence Markdown maior que qualquer sequência de crases presente no conteúdo. */
function makeSafeFence(content: string): string {
  const matches = content.match(/`+/g);
  const maxLen = matches ? Math.max(...matches.map((m) => m.length)) : 0;
  return '`'.repeat(Math.max(3, maxLen + 1));
}

/** Formata strings multi-linha em bloco diff prefixando cada linha com - / +. */
function formatDiffLines(before: string, after: string): string[] {
  const beforeLines = before.split(/\r?\n/).map((line) => `- ${line}`);
  const afterLines = after.split(/\r?\n/).map((line) => `+ ${line}`);
  return [...beforeLines, ...afterLines];
}

/** Gera o handoff estruturado ("Publish") para colar na LLM/IDE e abrir PR. */
export function buildPublishPayload(
  changes: ChangeRecord[],
  format: ExportFormat,
  options?: PublishOptions,
): string {
  const fallbackUrl = getCleanPageUrl();
  const uniqueUrls = Array.from(new Set(changes.map((c) => c.pageUrl).filter(Boolean)));
  const primaryUrl = uniqueUrls[0] ?? fallbackUrl;
  const hasMultipleRoutes = uniqueUrls.length > 1;
  const viewport = `${window.innerWidth}x${window.innerHeight}`;
  const repo = options?.repo?.trim() || undefined;

  const tokenChanges = changes.filter((c): c is TokenChangeRecord => c.kind === 'token');
  const styleChanges = changes.filter((c): c is StyleChangeRecord => c.kind === 'style');
  const copyChanges = changes.filter((c): c is CopyChangeRecord => c.kind === 'copy');
  const removeChanges = changes.filter((c): c is RemoveChangeRecord => c.kind === 'remove');

  if (format === 'json') {
    return JSON.stringify(
      {
        tool: 'LiveDesign',
        url: primaryUrl,
        ...(hasMultipleRoutes ? { pages: uniqueUrls } : {}),
        ...(repo ? { repository: repo } : {}),
        viewport,
        exportedAt: new Date().toISOString(),
        tokens: tokenChanges.map((t) => ({
          page: t.pageUrl,
          variable: t.tokenName,
          before: t.before,
          after: t.after,
        })),
        elements: groupElementChanges(styleChanges, copyChanges, removeChanges).map((g) => ({
          page: g.pageUrl,
          selector: g.selector,
          tag: g.tag,
          testId: g.testId,
          classes: g.classes,
          ancestors: g.ancestors,
          textPreview: g.textPreview,
          ...(g.removed
            ? { removed: true }
            : {
                styles: g.styles.map((s) => ({
                  property: s.property,
                  before: s.beforeComputed,
                  after: s.after,
                })),
                copy: g.copy
                  ? {
                      isHtml: Boolean(g.copy.isHtml),
                      before: g.copy.before,
                      after: g.copy.after,
                    }
                  : undefined,
              }),
        })),
      },
      null,
      2,
    );
  }

  // Formato Markdown Prompt: direto ao ponto para agentes de código (Claude, Cursor, Antigravity)
  const lines: string[] = [
    '# LiveDesign Patch Request',
    '',
    `Apply the exact visual, token, and copy adjustments below to the source codebase (prefer existing CSS variables, Tailwind classes, or component styles instead of inline styles). Do not redesign or modify unrelated elements. When done, summarize the diff and prepare a PR.`,
    '',
    `- **Page:** ${primaryUrl}`,
    ...(repo ? [`- **Repository:** ${repo}`] : []),
    `- **Viewport:** ${viewport}`,
    `- **Total edits:** ${changes.length}`,
    '',
  ];

  if (tokenChanges.length > 0) {
    const tokenDiffBody = tokenChanges
      .flatMap((t) => [`- ${t.tokenName}: ${t.before};`, `+ ${t.tokenName}: ${t.after};`])
      .join('\n');
    const fence = makeSafeFence(tokenDiffBody);
    lines.push('## Design Tokens (`:root`)', '');
    lines.push(`${fence}diff`);
    lines.push(tokenDiffBody);
    lines.push(fence, '');
  }

  const grouped = groupElementChanges(styleChanges, copyChanges, removeChanges);
  if (grouped.length > 0) {
    lines.push('## Element Adjustments', '');
    grouped.forEach((group, idx) => {
      lines.push(`### ${idx + 1}. \`${group.selector}\``);
      if (hasMultipleRoutes) lines.push(`- **Page:** ${group.pageUrl}`);
      if (group.testId) lines.push(`- **data-testid:** \`${group.testId}\``);
      if (group.classes.length > 0) {
        lines.push(`- **Classes:** \`${group.classes.join(' ')}\``);
      }
      if (group.ancestors.length > 0) {
        lines.push(`- **Path:** \`${group.ancestors.join(' > ')} > ${group.tag}\``);
      }
      if (group.textPreview && !group.copy) {
        lines.push(`- **Text context:** "${group.textPreview}"`);
      }

      if (group.removed) {
        lines.push('', '- **Action:** Remove this element from the codebase (do not leave it hidden with `display: none`).');
      } else {
        if (group.styles.length > 0) {
          const styleDiff = group.styles
            .flatMap((s) => [`- ${s.property}: ${s.beforeComputed};`, `+ ${s.property}: ${s.after};`])
            .join('\n');
          const fence = makeSafeFence(styleDiff);
          lines.push('', `${fence}diff`);
          lines.push(styleDiff);
          lines.push(fence);
        }

        if (group.copy) {
          const copyDiff = formatDiffLines(group.copy.before, group.copy.after).join('\n');
          const fence = makeSafeFence(copyDiff);
          lines.push('', group.copy.isHtml ? '**Copy (HTML):**' : '**Copy:**', `${fence}diff`);
          lines.push(copyDiff);
          lines.push(fence);
        }
      }

      lines.push('');
    });
  }

  return lines.join('\n').trim();
}

interface GroupedElement {
  pageUrl: string;
  selector: string;
  tag: string;
  testId: string | null;
  classes: string[];
  ancestors: string[];
  textPreview: string;
  styles: StyleChangeRecord[];
  copy: CopyChangeRecord | null;
  removed: boolean;
}

function groupElementChanges(
  styles: StyleChangeRecord[],
  copies: CopyChangeRecord[],
  removes: RemoveChangeRecord[],
): GroupedElement[] {
  const map = new Map<HTMLElement, GroupedElement>();

  const ensure = (el: HTMLElement, pageUrl: string, ctx: StyleChangeRecord['context']) => {
    let group = map.get(el);
    if (!group) {
      group = {
        pageUrl,
        selector: ctx.selector,
        tag: ctx.tag,
        testId: ctx.testId,
        classes: ctx.classes,
        ancestors: ctx.ancestors,
        textPreview: ctx.textPreview,
        styles: [],
        copy: null,
        removed: false,
      };
      map.set(el, group);
    }
    return group;
  };

  for (const s of styles) {
    ensure(s.element, s.pageUrl, s.context).styles.push(s);
  }
  for (const c of copies) {
    ensure(c.element, c.pageUrl, c.context).copy = c;
  }
  for (const r of removes) {
    ensure(r.element, r.pageUrl, r.context).removed = true;
  }

  return Array.from(map.values());
}
