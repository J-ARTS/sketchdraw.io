import { applyCommand, createElement, isConnectorTarget, routeBoundConnector, TEXT_CHAR_WIDTH, TEXT_LINE_HEIGHT, wrapTextLines } from '../domain';
import { DomainConflictError, DomainValidationError } from '../domain/errors';
import type { ComponentDefinition, ComponentSet, DocumentCommand, ElementKind, SketchDocument, SketchElement, ValidationIssue } from '../domain';

/**
 * Agent-facing leniency for `sketchdraw_apply_commands` (#176). The domain stays the only authority: this module only
 * completes what an agent may leave out when adding elements, and explains a rejection in the domain's own words.
 */
export const MAX_REPORTED_ISSUES = 20;
const CENTERED_KINDS: ReadonlySet<string> = new Set(['rectangle', 'ellipse', 'diamond']);

type Box = Pick<SketchElement, 'x' | 'y' | 'width' | 'height' | 'rotation'>;
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * The component types an agent may name (#325). A type of a set in the document is usable as it is. A type of a set the
 * app ships is usable as well: its set is put into the document in the same step, as the library panel does it.
 */
interface Library {
  /** Types of the sets in the document. */
  readonly present: Map<string, ComponentDefinition>;
  /** Types of the sets the app ships that are not in the document. */
  readonly shipped: Map<string, { set: ComponentSet; definition: ComponentDefinition }>;
  /** Shipped sets this command uses, by ID. */
  readonly needed: Map<string, ComponentSet>;
  /** The command sets the component sets itself; then nothing is added on its behalf. */
  readonly managed: boolean;
}
function setsComponentSets(command: unknown): boolean {
  if (!isRecord(command)) return false;
  return command.type === 'set-component-sets' || (command.type === 'batch' && Array.isArray(command.commands) && command.commands.some(setsComponentSets));
}
function libraryOf(document: SketchDocument, shippedSets: readonly ComponentSet[], command: unknown): Library {
  const present = new Map<string, ComponentDefinition>();
  for (const set of document.componentSets) for (const definition of set.components) present.set(definition.type, definition);
  const shipped = new Map<string, { set: ComponentSet; definition: ComponentDefinition }>();
  for (const set of shippedSets) for (const definition of set.components) if (!present.has(definition.type) && !shipped.has(definition.type)) shipped.set(definition.type, { set, definition });
  return { present, shipped, needed: new Map(), managed: setsComponentSets(command) };
}
const MAX_SUGGESTED_TYPES = 6;
/** Types that share a word with the one that was not found, best match first. */
function similarTypes(type: string, library: Library): string[] {
  const words = type.toLowerCase().split(/[^a-z0-9]+/).filter(word => word.length >= 3);
  const scored: Array<{ type: string; name: string; score: number }> = [];
  for (const definition of [...library.present.values(), ...[...library.shipped.values()].map(entry => entry.definition)]) {
    const haystack = [definition.type, definition.name, ...(definition.aliases ?? [])].join(' ').toLowerCase();
    const score = words.filter(word => haystack.includes(word)).length;
    if (score) scored.push({ type: definition.type, name: definition.name, score });
  }
  return scored.sort((a, b) => b.score - a.score || a.type.localeCompare(b.type)).slice(0, MAX_SUGGESTED_TYPES).map(entry => `"${entry.type}" (${entry.name})`);
}
/**
 * The component types a command names that neither the document nor `shippedSets` know. The app loads its further
 * libraries only when this is not empty (#330).
 */
export function unknownComponentTypes(command: unknown, document: SketchDocument, shippedSets: readonly ComponentSet[] = []): string[] {
  const library = libraryOf(document, shippedSets, command);
  const unknown = new Set<string>();
  const note = (type: unknown) => { if (typeof type === 'string' && type && !library.present.has(type) && !library.shipped.has(type)) unknown.add(type); };
  const walk = (entry: unknown): void => {
    if (!isRecord(entry)) return;
    if (entry.type === 'batch' && Array.isArray(entry.commands)) entry.commands.forEach(walk);
    if ((entry.type === 'add' || entry.type === 'add-page') && Array.isArray(entry.elements)) for (const element of entry.elements) if (isRecord(element) && element.kind === 'component') note(element.componentType);
    if (entry.type === 'update' && Array.isArray(entry.changes)) for (const change of entry.changes) if (isRecord(change) && isRecord(change.patch)) note(change.patch.componentType);
  };
  if (!library.managed) walk(command);
  return [...unknown];
}
/** Uses a shipped set in this command; a type the document has, or one the command brings itself, needs nothing. */
function useType(type: unknown, library: Library): ComponentDefinition | undefined {
  if (typeof type !== 'string') return undefined;
  const present = library.present.get(type);
  if (present) return present;
  const shipped = library.shipped.get(type);
  if (shipped && !library.managed) library.needed.set(shipped.set.id, shipped.set);
  return shipped?.definition;
}
/** A component may name only its type: size, look, caption and the links of its definition are filled in. */
function completeComponent(raw: Record<string, unknown>, path: string, library: Library, issues: ValidationIssue[]): Record<string, unknown> | null {
  const type = raw.componentType;
  if (typeof type !== 'string' || !type) {
    issues.push({ path: `${path}.componentType`, code: 'MISSING_COMPONENT_TYPE', message: 'A component needs "componentType", for example "generic.service". sketchdraw_analyze_document lists the types of the sets in the document.' });
    return null;
  }
  const definition = useType(type, library);
  if (!definition) {
    // A command that sets the component sets itself may define the type there; the domain judges the result.
    if (library.managed) return raw;
    const similar = similarTypes(type, library);
    issues.push({ path: `${path}.componentType`, code: 'UNKNOWN_COMPONENT_TYPE', message: `No component type "${type}" in the document or in the sets the app ships.${similar.length ? ` Similar: ${similar.join(', ')}.` : ''} sketchdraw_search_library finds the types of all libraries.` });
    return null;
  }
  const captioned = raw.text !== undefined || raw.label !== undefined;
  const metadata = raw.metadata === undefined ? definition.metadata : isRecord(raw.metadata) ? { ...definition.metadata, ...raw.metadata } : raw.metadata;
  return {
    ...raw,
    width: raw.width ?? definition.defaultWidth,
    height: raw.height ?? definition.defaultHeight,
    style: raw.style === undefined || isRecord(raw.style) ? { ...definition.style, ...(raw.style as Record<string, unknown> | undefined) } : raw.style,
    ...(captioned ? {} : { text: definition.name, label: definition.name }),
    ...(raw.documentationUrl === undefined && definition.documentationUrl !== undefined ? { documentationUrl: definition.documentationUrl } : {}),
    ...(metadata !== undefined ? { metadata } : {}),
  };
}
/** The widest a text without a width becomes before it wraps. */
const MAX_FITTED_TEXT_WIDTH = 960;
/**
 * A text element is not grown on the canvas: what does not fit its box is cut off. An agent that gives no size gets a
 * box that holds the caption (#325): as wide as its longest line up to a limit, and as high as its lines. A size the
 * agent chose is kept, and the default size stays the least.
 */
function fitText(raw: Record<string, unknown>): Record<string, unknown> {
  if (raw.kind !== 'text' || typeof raw.text !== 'string' || !raw.text || raw.height !== undefined) return raw;
  const size = isRecord(raw.style) && typeof raw.style.fontSize === 'number' && raw.style.fontSize > 0 ? raw.style.fontSize : 16;
  const longest = Math.max(...raw.text.split('\n').map(line => Array.from(line).length));
  const width = typeof raw.width === 'number' && raw.width > 0 ? raw.width : Math.min(MAX_FITTED_TEXT_WIDTH, Math.max(160, Math.ceil((longest + 1) * size * TEXT_CHAR_WIDTH)));
  const lines = wrapTextLines(raw.text, width, size, 0).length;
  return { ...raw, width, height: Math.max(32, Math.ceil(lines * size * TEXT_LINE_HEIGHT)) };
}
function completeElement(raw: unknown, path: string, known: Map<string, Box>, library: Library, issues: ValidationIssue[]): unknown {
  if (!isRecord(raw)) return raw;
  if (typeof raw.id !== 'string' || !raw.id) { issues.push({ path: `${path}.id`, code: 'MISSING_ID', message: 'Every added element needs an "id" you choose, for example "box:api".' }); return raw; }
  if (raw.kind === 'web-embed' && raw.embedUrl === undefined) { issues.push({ path: `${path}.embedUrl`, code: 'MISSING_EMBED_URL', message: 'A web-embed needs "embedUrl".' }); return raw; }
  if (raw.kind === 'image' && raw.assetId === undefined) { issues.push({ path: `${path}.assetId`, code: 'MISSING_ASSET', message: 'An image needs "assetId" of an asset in the document or in this command\'s "assets".' }); return raw; }
  const component = raw.kind === 'component' ? completeComponent(raw, path, library, issues) : fitText(raw);
  if (!component) return raw;
  const routed = routeBoundConnector(component, id => known.get(id));
  if (routed === component && raw.kind === 'connector' && !Array.isArray(raw.points)) {
    // Bound ends without a route, but nothing to compute it from: say which element is missing instead of "points required".
    for (const side of ['from', 'to'] as const) {
      const end = raw[side];
      if (isRecord(end) && typeof end.elementId === 'string' && !known.has(end.elementId)) issues.push({ path: `${path}.${side}.elementId`, code: 'UNKNOWN_CONNECTOR_TARGET', message: `Cannot attach to "${end.elementId}": no such shape in the document or in this command.` });
    }
    if (issues.some(issue => issue.path.startsWith(`${path}.`))) return raw;
  }
  const style = isRecord(routed.style) ? routed.style : undefined;
  const input = typeof routed.kind === 'string' && CENTERED_KINDS.has(routed.kind) && (routed.style === undefined || (style && style.textAlign === undefined))
    ? { ...routed, style: { ...style, textAlign: 'center' } } : routed;
  try {
    const element = createElement(input.kind as ElementKind, input as Partial<SketchElement>);
    if (element.kind !== 'connector') known.set(element.id, element);
    // The page stays the domain's decision: it uses the command's page or the only page, and refuses to guess otherwise.
    if (raw.pageId === undefined) { const { pageId: _page, ...withoutPage } = element; return withoutPage; }
    return element;
  } catch (error) {
    if (!(error instanceof DomainValidationError)) throw error;
    for (const issue of error.issues) {
      const local = issue.path.replace(/^overrides\.?/, '');
      issues.push({ ...issue, path: local ? `${path}.${local}` : path });
    }
    return raw;
  }
}
function completeCommand(command: unknown, path: string, known: Map<string, Box>, library: Library, issues: ValidationIssue[]): unknown {
  if (!isRecord(command)) return command;
  if (command.type === 'batch' && Array.isArray(command.commands)) {
    return { ...command, commands: command.commands.map((entry, index) => completeCommand(entry, `${path}commands[${index}].`, known, library, issues)) };
  }
  if (command.type === 'update' && Array.isArray(command.changes)) {
    // Later lean connectors in a batch choose anchors from the geometry after earlier updates.
    // The domain still validates the complete command and applies all changes atomically.
    for (const change of command.changes) {
      if (!isRecord(change) || typeof change.id !== 'string' || !isRecord(change.patch)) continue;
      // Changing a component to a type the app ships brings its set along, like adding one.
      useType(change.patch.componentType, library);
      const current = known.get(change.id);
      if (!current) continue;
      const next = { ...current };
      for (const key of ['x', 'y', 'width', 'height', 'rotation'] as const) {
        const value = change.patch[key];
        if (typeof value === 'number' && Number.isFinite(value)) next[key] = value;
      }
      known.set(change.id, next);
    }
  }
  if ((command.type === 'add' || command.type === 'add-page') && Array.isArray(command.elements)) {
    // Shapes first, so a connector may name an element that follows it in the same command.
    const elements = [...command.elements];
    const order = [...elements.keys()].sort((a, b) => Number(isRecord(elements[a]) && elements[a].kind === 'connector') - Number(isRecord(elements[b]) && elements[b].kind === 'connector'));
    for (const index of order) elements[index] = completeElement(elements[index], `${path}elements[${index}]`, known, library, issues);
    return { ...command, elements };
  }
  return command;
}

/**
 * Fills what an agent may omit in `add` commands: rotation, style, default size, structured content of tables and
 * annotations, the geometry of a connector bound at both ends, and what a component takes from its definition.
 * A component of a set the app ships (`shippedSets`) brings that set into the document in the same atomic step.
 * Returns issues instead of a command when an element cannot be completed; all other commands pass through unchanged.
 */
export function prepareAgentCommand(command: DocumentCommand, document: SketchDocument, shippedSets: readonly ComponentSet[] = []): { command: DocumentCommand; issues: ValidationIssue[] } {
  const known = new Map<string, Box>();
  for (const element of document.elements) if (element.kind !== 'connector' && isConnectorTarget(element)) known.set(element.id, element);
  const issues: ValidationIssue[] = [];
  const library = libraryOf(document, shippedSets, command);
  let completed = completeCommand(command, '', known, library, issues) as DocumentCommand;
  if (!issues.length && library.needed.size) {
    // The whole list is set, so the sets of the document stay in it. A batch takes the step in front; that keeps its depth.
    const sets: DocumentCommand = { type: 'set-component-sets', sets: [...document.componentSets, ...library.needed.values()] };
    completed = completed.type === 'batch' ? { ...completed, commands: [sets, ...completed.commands] } : { type: 'batch', commands: [sets, completed] };
  }
  return { command: issues.length ? command : completed, issues: issues.slice(0, MAX_REPORTED_ISSUES) };
}

/** Why the domain refuses `command` on `document`, in its own validation issues; empty when it would be accepted. */
export function explainCommandRejection(document: SketchDocument, command: DocumentCommand): ValidationIssue[] {
  try { applyCommand(document, command); return []; }
  catch (error) {
    if (error instanceof DomainValidationError) return error.issues.slice(0, MAX_REPORTED_ISSUES);
    if (error instanceof DomainConflictError) return [{ path: '', code: error.code, message: error.message }];
    return [];
  }
}

/** One line for the error message; the full list travels in `issues`. */
export function summarizeIssues(issues: readonly ValidationIssue[]): string {
  const first = issues[0];
  if (!first) return 'Change was rejected by the shared document authority.';
  const more = issues.length > 1 ? ` (+${issues.length - 1} more in "issues")` : '';
  return `Command rejected: ${first.path ? `${first.path}: ` : ''}${first.message}${more}`;
}
