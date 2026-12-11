import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { AGENT_SKILL_CLIENT_IDS } from '../../electron/agent-skill-service';
import { COMMAND_TYPES, ELEMENT_KINDS, operations } from '../../src/agent-access/schema';
import { builtInComponentSets } from '../../src/catalog';
import { SHAPE_VARIANTS } from '../../src/domain';
import { SERVER_INSTRUCTIONS } from '../../src/mcp/guide';

// #325: the skill is the reference an agent works from. What it lists must be what the tools accept.
// Windows checks the file out with CRLF line ends; the searches below look for "\n".
const skill = readFileSync(path.resolve(__dirname, '../../skills/sketchdraw-desktop/SKILL.md'), 'utf8').replace(/\r\n/g, '\n');
const section = (title: string): string => {
  const start = skill.indexOf(`\n## ${title}\n`);
  expect(start, `section "${title}"`).toBeGreaterThan(-1);
  const end = skill.indexOf('\n## ', start + 4);
  return skill.slice(start, end === -1 ? undefined : end);
};
const quoted = (text: string): Set<string> => new Set([...text.matchAll(/`([^`\n]+)`/g)].map((match) => match[1]!));

describe('the skill the app ships', () => {
  it('has the frontmatter every client needs', () => {
    expect(skill).toMatch(/^---\nname: sketchdraw-desktop\ndescription: .{40,}\n---\n/);
  });

  it('tells an agent how to reach the server without the private part of the runtime file', () => {
    const connect = section('Connect');
    for (const text of ['io.sketchdraw.de/agent-runtime/active-v1.json', 'clientConfiguration', '`command`, `args`, `env`', 'never print, copy or pass on']) expect(connect).toContain(text);
    // One row per agent the app sets the skill up for.
    for (const name of ['Claude Code', 'Codex', 'Antigravity', 'OpenCode', 'Hermes']) expect(connect).toContain(`| ${name} |`);
    expect(AGENT_SKILL_CLIENT_IDS).toEqual(['claude', 'codex', 'antigravity', 'opencode', 'hermes']);
    // The capability itself never appears, in no section.
    expect(skill).not.toMatch(/SKETCHDRAW_MCP_CAPABILITY|[0-9a-f]{64}/);
  });

  it('names every tool and every command an agent may send', () => {
    for (const operation of operations) expect(skill).toContain(`\`${operation}\``);
    const commands = quoted(section('Commands'));
    // Comments, tasks and the replacement of the whole document are not for agents; code replaces a document.
    const internal = new Set(['set-comments', 'set-tasks', 'replace']);
    for (const type of COMMAND_TYPES) if (!internal.has(type)) expect(commands, type).toContain(type);
    for (const kind of ELEMENT_KINDS) expect(commands, kind).toContain(kind);
  });

  it('lists exactly the shape variants of the domain', () => {
    const variants = [...section('Shapes').matchAll(/`([a-z-]+)`/g)].map((match) => match[1]!);
    for (const variant of SHAPE_VARIANTS) expect(variants, variant).toContain(variant);
    const list = section('Shapes').split('\n').find((line) => line.startsWith('`circle`'))!;
    expect([...quoted(list)].sort()).toEqual([...SHAPE_VARIANTS].sort());
  });

  it('lists exactly the component types of the sets the app ships', () => {
    const components = section('Components and icons');
    const named = quoted(components);
    const prefix = 'generic.isometric.';
    const shipped = builtInComponentSets.flatMap((set) => set.components.map((component) => component.type));
    for (const type of shipped) {
      if (type.startsWith(prefix)) expect(named, type).toContain(type.slice(prefix.length));
      else expect(named, type).toContain(type);
    }
    // No type in the table that the app does not ship.
    const table = components.split('\n').filter((line) => /^\s*\| (Generic|Isometric icons|AWS|Azure|Google Cloud|Kubernetes) \|/.test(line));
    expect(table).toHaveLength(6);
    const listed = table.flatMap((line) => [...quoted(line)]).filter((name) => name !== prefix);
    expect(listed.map((name) => (name.includes('.') ? name : `${prefix}${name}`)).sort()).toEqual([...shipped].sort());
  });

  it('describes every page command with the field the domain reads', () => {
    const pages = section('Pages');
    for (const text of ['"type": "add-page"', '"index"', '"elements"', '"type": "rename-page"', '"type": "reorder-pages"', '"type": "delete-page"', 'The last page cannot be deleted', '`update` cannot change `pageId`']) expect(pages).toContain(text);
  });

  it('agrees with what the server tells a client without the skill', () => {
    for (const text of ['shapeVariant', 'add-page', 'reorder-pages', 'delete-page', 'componentType', 'componentSets']) expect(SERVER_INSTRUCTIONS).toContain(text);
  });
});
