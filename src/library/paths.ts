// A recommended route through the skill library for each of the three of us (spec/skills).
// Routes are suggestions: the map and the formulator show what is next; anyone can pick any skill.
// Russian texts: src/i18n/ru.library.json (paths).
import type { PersonId } from '../model/types';

export interface Path {
  headline: string;
  style: string;
  /** default time box for a new short goal, in days */
  days: number;
  route: string[];
}

export const PATHS: Record<PersonId, Path> = {
  // Senior full-stack developer, 7 years: build security into what already ships, then a pentest crash course.
  p1: {
    headline: 'Proactive AppSec, then a pentest crash course',
    style: 'Concrete and tool-first: every goal ends in a merged PR, a solved lab or a written finding.',
    days: 14,
    route: ['w-tm', 'w-top10', 'w-proxy', 'd-secrets', 'd-sca', 'w-sqli', 'w-xss', 'w-access', 'w-auth', 'd-sast', 'd-dast',
      'd-container', 'o-method', 'o-recon', 'o-enum', 'o-exploit', 'o-privesc', 'o-report', 'w-ssrf', 'd-supply', 'd-iac',
      'd-cloud', 'w-asvs', 'o-box'],
  },
  // Complete beginner: only security basics, in the smallest possible steps.
  p2: {
    headline: 'Security basics, one small win at a time',
    style: 'Goals of a few days with tiny steps. Only what security needs: no general networking or programming detours.',
    days: 7,
    // The first CTF comes right after the shell (it needs it): puzzles early help find out what is fun.
    route: ['b-map', 'b-accounts', 'b-phishing', 'b-cia', 'b-lab', 'b-shell', 'b-ctf', 'b-crypto', 'b-http', 'b-vulns',
      'w-top10', 'b-attack', 'b-secplus'],
  },
  // System administrator, strong on protocols, not DevOps: short bursts that pay off on real servers.
  p3: {
    headline: 'Harden, watch and respond on the servers you run',
    style: 'Short, sharp bursts that end in a safer server you can show: a config diff, a score or a working alert.',
    days: 7,
    // Heading for a startup full of bots and compliance: Wireshark and Windows pay off least there, so they come last.
    route: ['s-ssh', 's-firewall', 's-patch', 's-sudo', 's-baseline', 's-f2b', 's-backup', 's-logs', 's-tls', 's-mail',
      'b-attack', 's-siem', 's-detect', 's-ir', 'o-recon', 'g-risk', 's-wireshark', 's-windows'],
  },
};
