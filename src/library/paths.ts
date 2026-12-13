// A recommended route through the skill library for each of the three of us, plus starter goals
// and probes. Routes are suggestions: the map shows what is next, and anyone can pick any skill.
import type { PersonId } from '../model/types';

export interface StarterGoal { title: string; doneWhen: string; skills: string[] }
export interface StarterProbe { question: string; hours: number; skills: string[] }
export interface Path {
  headline: string;
  style: string;
  route: string[];
  goals: StarterGoal[];
  probes: StarterProbe[];
}

export const PATHS: Record<PersonId, Path> = {
  // Senior full-stack developer, 7 years: build security into what he already ships, then a pentest crash course.
  p1: {
    headline: 'Proactive AppSec, then a pentest crash course',
    style: 'Concrete and tool-first: every step ends in a merged PR, a solved lab or a written finding.',
    route: ['w-tm', 'w-top10', 'w-proxy', 'd-secrets', 'd-sca', 'w-sqli', 'w-xss', 'w-access', 'w-auth', 'd-sast', 'd-dast',
      'd-container', 'o-method', 'o-recon', 'o-enum', 'o-exploit', 'o-privesc', 'o-report', 'w-ssrf', 'd-supply', 'd-iac',
      'd-cloud', 'w-asvs', 'o-box'],
    goals: [
      { title: 'Threat model one real service I work on', doneWhen: 'Data-flow diagram plus five STRIDE threats with owners, reviewed by a teammate', skills: ['w-tm'] },
      { title: 'Solve 10 Juice Shop challenges with Burp', doneWhen: 'Score board screenshot with 10 solved, and notes on the three that surprised me', skills: ['w-proxy', 'w-top10'] },
      { title: 'gitleaks and Trivy in the CI of a real repo', doneWhen: 'Merged PR and the first scan results shared with the team', skills: ['d-secrets', 'd-sca'] },
    ],
    probes: [
      { question: 'Which pentest certificate is worth it for a developer: OSCP, PNPT or a web-only one?', hours: 3, skills: ['o-method'] },
      { question: 'Can our CI run SAST without making builds more than 2 minutes slower?', hours: 2, skills: ['d-sast'] },
    ],
  },
  // Complete beginner: only security basics, in the smallest possible steps.
  p2: {
    headline: 'Security basics, one small win at a time',
    style: 'Short goals of an hour or two. Only what security needs: no general networking or programming detours.',
    route: ['b-map', 'b-accounts', 'b-phishing', 'b-cia', 'b-lab', 'b-shell', 'b-crypto', 'b-http', 'b-vulns', 'w-top10',
      'b-ctf', 'b-attack', 'b-secplus'],
    goals: [
      { title: 'Lock down my own accounts', doneWhen: 'Password manager in use, MFA on three key accounts, my emails checked on Have I Been Pwned', skills: ['b-accounts'] },
      { title: 'Get a perfect score on the phishing quiz', doneWhen: 'Screenshot of the score, plus three warning signs found in a real spam message', skills: ['b-phishing'] },
      { title: 'Bandit levels 0 to 10', doneWhen: 'The command that solved each level written in my notes', skills: ['b-shell'] },
    ],
    probes: [
      { question: 'Which security job sounds most like me?', hours: 2, skills: ['b-map'] },
      { question: 'Should a total beginner start with picoCTF or with TryHackMe free rooms?', hours: 1, skills: ['b-ctf'] },
    ],
  },
  // System administrator, strong on protocols, not DevOps: short bursts that pay off on his own servers.
  p3: {
    headline: 'Harden, watch and respond on the servers you run',
    style: 'Short, sharp bursts that end in a safer server you can show: a config diff, a score or a working alert.',
    route: ['s-ssh', 's-firewall', 's-patch', 's-sudo', 's-baseline', 's-f2b', 's-backup', 's-logs', 's-tls', 's-mail',
      'b-attack', 's-wireshark', 's-siem', 's-windows', 's-detect', 's-ir', 'o-recon', 'g-risk'],
    goals: [
      { title: 'Harden SSH on one server', doneWhen: 'ssh-audit shows no red findings, login is key-only, and fail2ban bans a test IP', skills: ['s-ssh', 's-f2b'] },
      { title: 'Lynis baseline and raise the hardening index by 10', doneWhen: 'Before and after Lynis reports, with the list of changes', skills: ['s-baseline'] },
      { title: 'Backups with a timed restore test', doneWhen: 'Encrypted off-host backup, and a restore done and timed from scratch', skills: ['s-backup'] },
    ],
    probes: [
      { question: 'What does a SOC analyst do all day, and would I enjoy it?', hours: 2, skills: ['s-siem'] },
      { question: 'Is Wazuh light enough to run next to our small servers?', hours: 3, skills: ['s-siem'] },
    ],
  },
};

/** Day job and track for a brand-new board. */
export const STARTER_PEOPLE = {
  p1: { role: 'Senior full-stack developer', track: 'appsec', goal: '' },
  p2: { role: 'Starting from zero', track: 'undecided', goal: '' },
  p3: { role: 'System administrator', track: 'blue', goal: '' },
} as const;
