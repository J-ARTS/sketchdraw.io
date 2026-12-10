import type { ComponentDefinition, ComponentSet } from '../domain';
import type { LibraryMatch } from './types';

/**
 * The search an agent runs over the component libraries (#330): the sets of the document, the sets the app ships and
 * the libraries the app loads on demand. It answers with what an agent needs to add a component - the type and where
 * it comes from - and never with the icon itself.
 */
export interface LibrarySource { readonly set: ComponentSet; readonly inDocument: boolean }

/** Words are compared without case and without the separators of type names. */
const plain = (text: string): string => text.toLowerCase().replace(/[-_.:/]+/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * The initials of the capitalised words of a name: "Amazon Elastic Container Service" gives "aecs". The libraries
 * rarely list an abbreviation as an alias, and an agent asks for "ECS", "ELB" or "RDS" as people do.
 */
const initials = (name: string): string => (name.match(/(?<![A-Za-z0-9])[A-Z0-9]/g) ?? []).join('').toLowerCase();
/** An abbreviation is at least three characters; shorter words would match half of a library by their initials. */
const MIN_ABBREVIATION = 3;

function rank(query: string, words: readonly string[], definition: ComponentDefinition): number {
  const name = plain(definition.name);
  const type = plain(definition.type);
  if (name === query || type === query) return 0;
  if (name.startsWith(query)) return 1;
  if (words.every(word => name.includes(word))) return 2;
  if (words.every(word => type.includes(word))) return 3;
  return 4;
}

/**
 * Every component whose type, name, provider, category, aliases or set name hold all words of the query, best match
 * first. A word also matches the initials of a name. The first source that defines a type wins, so list the sets of the document before the others. An empty
 * query lists everything.
 */
export function searchLibrary(sources: readonly LibrarySource[], query: string, provider: ComponentDefinition['provider'] | undefined, limit: number): { totalMatches: number; matches: LibraryMatch[] } {
  const wanted = plain(query);
  const words = wanted ? wanted.split(' ') : [];
  const seen = new Set<string>();
  const found: Array<{ match: LibraryMatch; rank: number; order: number }> = [];
  for (const { set, inDocument } of sources) {
    const setName = plain(set.name);
    for (const definition of set.components) {
      if (seen.has(definition.type)) continue;
      seen.add(definition.type);
      if (provider && definition.provider !== provider) continue;
      const haystack = `${plain(definition.type)} ${plain(definition.name)} ${definition.provider} ${plain(definition.category)} ${plain((definition.aliases ?? []).join(' '))} ${setName}`;
      const short = initials(definition.name);
      if (!words.every(word => haystack.includes(word) || (word.length >= MIN_ABBREVIATION && short.includes(word)))) continue;
      found.push({ match: { type: definition.type, name: definition.name, provider: definition.provider, category: definition.category, setId: set.id, setName: set.name, inDocument }, rank: words.length ? rank(wanted, words, definition) : 0, order: found.length });
    }
  }
  found.sort((a, b) => a.rank - b.rank || Number(b.match.inDocument) - Number(a.match.inDocument) || a.order - b.order);
  return { totalMatches: found.length, matches: found.slice(0, limit).map(entry => entry.match) };
}
