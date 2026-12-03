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

export interface TextNodeSnapshot {
  node: Text;
  value: string;
}

export interface CopyChangeRecord {
  id: string;
  kind: 'copy';
  pageUrl: string;
  element: HTMLElement;
  context: ElementContext;
  before: string; // Texto ou HTML para exibir no diff
  beforeHtml: string; // HTML limpo original para fallback de Undo/Reset
  beforeTextNodes?: TextNodeSnapshot[]; // Snapshots de nós reais para Undo React-safe (sem recriar nós)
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
  timestamp: number;
}

export type ChangeRecord =
  | StyleChangeRecord
  | CopyChangeRecord
  | TokenChangeRecord
  | RemoveChangeRecord;
