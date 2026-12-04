export type InspectorTab = 'design' | 'tokens' | 'changes';
export type BoxAlign = 'left' | 'center' | 'right';
export type ParentLayoutKind = 'block' | 'flex-col' | 'grid';

export interface ElementContext {
  selector: string;
  tag: string;
  id: string | null;
  testId: string | null;
  classes: string[];
  textPreview: string;
  ancestors: string[];
  rect: { width: number; height: number };
}

export interface ComputedSnapshot {
  // Typography
  fontSize: string;
  fontWeight: string;
  lineHeight: string;
  letterSpacing: string;
  color: string;
  textAlign: string;
  fontFamily: string;
  // Dimensions & Layout
  width: string;
  maxWidth: string;
  height: string;
  boxSizing: string;
  horizontalExtras: number; // padding L/R + border L/R para compensar content-box
  boxAlign: BoxAlign;
  canAlignBox: boolean;
  parentLayout: ParentLayoutKind;
  display: string;
  gap: string;
  rowGap: string;
  columnGap: string;
  borderRadius: string;
  // Spacing
  paddingTop: string;
  paddingRight: string;
  paddingBottom: string;
  paddingLeft: string;
  marginTop: string;
  marginRight: string;
  marginBottom: string;
  marginLeft: string;
  marginLeftAuto: boolean;
  marginRightAuto: boolean;
}

export interface RootToken {
  name: string;
  rawValue: string;
  computedValue: string;
  kind: 'color' | 'size' | 'other';
  hexColor: string | null;
}

export type ChangeKind = 'style' | 'copy' | 'token' | 'remove';

export interface StyleChangeRecord {
  id: string;
  kind: 'style';
  pageUrl: string;
  element: HTMLElement;
  context: ElementContext;
  property: string; // CSS kebab-case, ex: 'font-size'
  beforeComputed: string;
  beforeInline: string;
  beforeInlinePriority: string;
  after: string;
  timestamp: number;
}

export interface DomNodeSnapshot {
  node: Node;
  textValue?: string;
  children?: DomNodeSnapshot[];
}

export interface CopyChangeRecord {
  id: string;
  kind: 'copy';
  pageUrl: string;
  element: HTMLElement;
  context: ElementContext;
  before: string; // Texto ou HTML para exibir no diff
  beforeHtml: string; // HTML limpo original para fallback de Undo/Reset
  beforeDomSnapshot?: DomNodeSnapshot[]; // Snapshots dos nós reais para Undo 100% React-safe
  after: string;
  isHtml?: boolean;
  timestamp: number;
}

export interface TokenChangeRecord {
  id: string;
  kind: 'token';
  pageUrl: string;
  tokenName: string; // ex: '--color-primary'
  before: string;
  beforeInline: string;
  beforeInlinePriority: string;
  after: string;
  timestamp: number;
}

export interface RemoveChangeRecord {
  id: string;
  kind: 'remove';
  pageUrl: string;
  element: HTMLElement;
  context: ElementContext;
  beforeDisplay: string;
  beforeDisplayPriority: string;
  wasOpenDialog?: boolean;
  timestamp: number;
}

export type ChangeRecord =
  | StyleChangeRecord
  | CopyChangeRecord
  | TokenChangeRecord
  | RemoveChangeRecord;
