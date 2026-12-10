import type { AgentSkillClientId } from '@/domain';
import { logosById } from '@/renderer/lib/plugin-logos';

/**
 * Vendor logos for the agents in the settings (#325): a file named after the agent id in `assets/agent-logos` is shown
 * unmodified; an agent without a file keeps its letter. Sources and terms are recorded in THIRD_PARTY_ICONS.md.
 */
const logos = logosById(import.meta.glob<string>('../assets/agent-logos/*.{svg,png}', { import: 'default', eager: true }));

export function agentLogoUrl(id: AgentSkillClientId): string | null { return logos.get(id) ?? null; }
