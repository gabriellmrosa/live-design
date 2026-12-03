import type {
  ChangeRecord,
  CopyChangeRecord,
  StyleChangeRecord,
  TokenChangeRecord,
} from './types';

export type ExportFormat = 'prompt' | 'json';

export interface PublishOptions {
  repo?: string;
}

/** Gera o handoff estruturado ("Publish") para colar na LLM/IDE e abrir PR. */
export function buildPublishPayload(
  changes: ChangeRecord[],
  format: ExportFormat,
  options?: PublishOptions,
): string {
  const url = window.location.href;
  const viewport = `${window.innerWidth}x${window.innerHeight}`;
  const repo = options?.repo?.trim() || undefined;

  const tokenChanges = changes.filter((c): c is TokenChangeRecord => c.kind === 'token');
  const styleChanges = changes.filter((c): c is StyleChangeRecord => c.kind === 'style');
  const copyChanges = changes.filter((c): c is CopyChangeRecord => c.kind === 'copy');

  if (format === 'json') {
    return JSON.stringify(
      {
        tool: 'LiveDesign',
        url,
        ...(repo ? { repository: repo } : {}),
        viewport,
        exportedAt: new Date().toISOString(),
        tokens: tokenChanges.map((t) => ({
          variable: t.tokenName,
          before: t.before,
          after: t.after,
        })),
        elements: groupElementChanges(styleChanges, copyChanges).map((g) => ({
          selector: g.selector,
          tag: g.tag,
          testId: g.testId,
          classes: g.classes,
          ancestors: g.ancestors,
          textPreview: g.textPreview,
          styles: g.styles.map((s) => ({
            property: s.property,
            before: s.beforeComputed,
            after: s.after,
          })),
          copy: g.copy ? { before: g.copy.before, after: g.copy.after } : undefined,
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
    `- **Page:** ${url}`,
    ...(repo ? [`- **Repository:** ${repo}`] : []),
    `- **Viewport:** ${viewport}`,
    `- **Total edits:** ${changes.length}`,
    '',
  ];

  if (tokenChanges.length > 0) {
    lines.push('## Design Tokens (`:root`)', '');
    lines.push('```diff');
    for (const t of tokenChanges) {
      lines.push(`- ${t.tokenName}: ${t.before};`);
      lines.push(`+ ${t.tokenName}: ${t.after};`);
    }
    lines.push('```', '');
  }

  const grouped = groupElementChanges(styleChanges, copyChanges);
  if (grouped.length > 0) {
    lines.push('## Element Adjustments', '');
    grouped.forEach((group, idx) => {
      lines.push(`### ${idx + 1}. \`${group.selector}\``);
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

      if (group.styles.length > 0) {
        lines.push('', '```diff');
        for (const s of group.styles) {
          lines.push(`- ${s.property}: ${s.beforeComputed};`);
          lines.push(`+ ${s.property}: ${s.after};`);
        }
        lines.push('```');
      }

      if (group.copy) {
        lines.push('', group.copy.isHtml ? '**Copy (HTML):**' : '**Copy:**', '```diff');
        lines.push(`- ${group.copy.before}`);
        lines.push(`+ ${group.copy.after}`);
        lines.push('```');
      }

      lines.push('');
    });
  }

  return lines.join('\n').trim();
}

interface GroupedElement {
  selector: string;
  tag: string;
  testId: string | null;
  classes: string[];
  ancestors: string[];
  textPreview: string;
  styles: StyleChangeRecord[];
  copy: CopyChangeRecord | null;
}

function groupElementChanges(
  styles: StyleChangeRecord[],
  copies: CopyChangeRecord[],
): GroupedElement[] {
  const map = new Map<HTMLElement, GroupedElement>();

  const ensure = (el: HTMLElement, ctx: StyleChangeRecord['context']) => {
    let group = map.get(el);
    if (!group) {
      group = {
        selector: ctx.selector,
        tag: ctx.tag,
        testId: ctx.testId,
        classes: ctx.classes,
        ancestors: ctx.ancestors,
        textPreview: ctx.textPreview,
        styles: [],
        copy: null,
      };
      map.set(el, group);
    }
    return group;
  };

  for (const s of styles) {
    ensure(s.element, s.context).styles.push(s);
  }
  for (const c of copies) {
    ensure(c.element, c.context).copy = c;
  }

  return Array.from(map.values());
}
