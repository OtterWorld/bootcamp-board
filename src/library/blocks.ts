// Goal builder blocks (spec/short-goals/motivation.md): pieces a person picks, one level at a
// time, to build a short goal without typing. Written per person (Momon, Arch, Baksas), each with a
// style of their own (STYLE).
// Our own text. Russian: src/i18n/ru.library.json (blocks). Control numbers: ISO/IEC 27001:2022
// (Annex A, or a clause) and the AICPA Trust Services Criteria used for SOC 2.
// In proofs, {a} is the number before and {b} the number after; they become the goal's measure.
import type { PersonId } from '../model/types';

export type LeadKind = 'bots' | 'audit' | 'explain' | 'work' | 'role' | 'pentest' | 'interview';
/** What the skill leads to. Audit leads name the controls they give evidence for; explain leads
 *  are what the person can then explain to a friend; Momon's four kinds say where it pays off. */
export interface Lead { id: string; kind: LeadKind; text: string; line: string; iso?: string; soc?: string }
/** What comes with a proof: a half-page write-up, a 5-minute show to a teammate, or a merged pull request. */
export type With = 'writeUp' | 'show' | 'pr';
/** A result to show. With a label it has two number slots, {a} → {b}, stored as the goal's measure.
 *  `with` overrides what the person's style puts with every proof. */
export interface Proof { id: string; title: string; text: string; line: string; label?: string; base?: number; target?: number; with?: With }
export interface Step { id: string; text: string }
export interface BlockSet {
  leads: Lead[];
  proofs: Proof[];
  steps: Step[];
  /** time boxes offered at the size level: suggested first, then one alternative */
  days: [number, number];
}

const bots = (id: string, text: string, line: string): Lead => ({ id, kind: 'bots', text, line });
const audit = (id: string, iso: string, soc: string, text: string, line: string): Lead => ({ id, kind: 'audit', iso, soc, text, line });
const explain = (id: string, text: string, line: string): Lead => ({ id, kind: 'explain', text, line });

/** How the builder speaks to one person (spec/short-goals/motivation.md §11). */
export interface Style {
  /** how many route skills the first level offers */
  offer: number;
  /** the lead kinds written for this person */
  kinds: LeadKind[];
  /** the centre sentence: an interview line, or "Now I can …" */
  line: 'interview' | 'now';
  /** what comes with a proof unless the proof names its own */
  with: With;
  /** finished goals ask "Did you enjoy it?" */
  fun: boolean;
}
export const STYLE: Partial<Record<PersonId, Style>> = {
  p1: { offer: 3, kinds: ['work', 'role', 'pentest', 'interview'], line: 'interview', with: 'writeUp', fun: false },
  p2: { offer: 1, kinds: ['explain'], line: 'now', with: 'show', fun: true },
  p3: { offer: 3, kinds: ['bots', 'audit'], line: 'interview', with: 'writeUp', fun: false },
};

// Baksas: a sysadmin heading for a startup where bots and compliance (SOC 2, ISO 27001) are
// everywhere. Proofs happen in a lab and come with a half-page write-up to show in an interview.
const P3: Record<string, BlockSet> = {
  's-ssh': {
    leads: [
      bots('ssh-bots', 'Password-guessing bots get nothing: key-only login, no root login.',
        'Password-guessing bots get nothing from SSH on my lab server'),
      audit('ssh-audit', 'A.8.5', 'CC6.1', 'Evidence for secure authentication: the SSH config and a clean ssh-audit report.',
        'I can show an auditor secure admin login (ISO 27001 A.8.5, SOC 2 CC6.1)'),
    ],
    proofs: [{ id: 'ssh-red', title: 'SSH: ssh-audit red findings {a} → {b}',
      text: 'ssh-audit red findings down from {a} to {b}; password and root login are off.',
      line: 'ssh-audit red findings went from {a} to {b}', label: 'ssh-audit red findings', base: 6, target: 0 }],
    steps: [{ id: 'ssh-scan', text: 'Run ssh-audit on the lab server and save the report' }],
    days: [5, 7],
  },
  's-firewall': {
    leads: [
      bots('fw-bots', 'Scanning bots see only the ports you meant to open.',
        'Scanning bots see only the ports I meant to open on my lab server'),
      audit('fw-audit', 'A.8.20', 'CC6.6', 'Evidence for network security: a default-deny rule set and an outside scan.',
        'I can show an auditor network security evidence (ISO 27001 A.8.20, SOC 2 CC6.6)'),
    ],
    proofs: [{ id: 'fw-ports', title: 'Firewall: open ports seen from outside {a} → {b}',
      text: 'Open ports in an outside Nmap scan down from {a} to {b}, behind a default-deny rule set.',
      line: 'open ports seen from outside went from {a} to {b}', label: 'open ports from outside', base: 6, target: 2 }],
    steps: [{ id: 'fw-nmap', text: 'Scan the lab server with Nmap from another machine and save the list' }],
    days: [5, 7],
  },
  's-patch': {
    leads: [
      bots('patch-bots', 'Bots that scan for known CVEs find nothing old.',
        'Bots hunting known CVEs find nothing old on my lab server'),
      audit('patch-audit', 'A.8.8', 'CC7.1', 'Evidence for vulnerability management: automatic security updates and their log.',
        'I can show an auditor vulnerability management (ISO 27001 A.8.8, SOC 2 CC7.1)'),
    ],
    proofs: [{ id: 'patch-pending', title: 'Patching: pending security updates {a} → {b}',
      text: 'Pending security updates down from {a} to {b}, unattended upgrades on, and the log shows an automatic install.',
      line: 'pending security updates went from {a} to {b}', label: 'pending security updates', base: 12, target: 0 }],
    steps: [{ id: 'patch-list', text: 'List the pending security updates on the lab server' }],
    days: [5, 7],
  },
  's-sudo': {
    leads: [
      bots('sudo-bots', 'A login a bot steals reaches little: no spare accounts, no full sudo.',
        'A login stolen by a bot would reach little on my lab server'),
      audit('sudo-audit', 'A.8.2', 'CC6.3', 'Evidence for privileged access: an account review and a narrowed sudoers file.',
        'I can show an auditor a privileged access review (ISO 27001 A.8.2, SOC 2 CC6.3)'),
    ],
    proofs: [{ id: 'sudo-full', title: 'Least privilege: accounts with full sudo {a} → {b}',
      text: 'Accounts with full sudo down from {a} to {b}; every account reviewed and unused ones removed.',
      line: 'accounts with full sudo went from {a} to {b}', label: 'accounts with full sudo', base: 4, target: 1 }],
    steps: [{ id: 'sudo-list', text: 'List every account and who can use sudo' }],
    days: [5, 7],
  },
  's-baseline': {
    leads: [
      audit('base-audit', 'A.8.9', 'CC7.1', 'Evidence for configuration management: a hardening score before and after.',
        'I can show an auditor a configuration baseline (ISO 27001 A.8.9, SOC 2 CC7.1)'),
    ],
    proofs: [{ id: 'base-index', title: 'Lynis hardening index {a} → {b}',
      text: 'Lynis hardening index up from {a} to {b} on the lab server, with the changes listed.',
      line: 'the Lynis hardening index went from {a} to {b}', label: 'Lynis hardening index', base: 60, target: 75 }],
    steps: [{ id: 'base-run', text: 'Run Lynis on the lab server and note the hardening index' }],
    days: [7, 10],
  },
  's-f2b': {
    leads: [
      bots('f2b-bots', 'Bots that keep guessing SSH passwords get banned after a few tries.',
        'Bots that keep guessing SSH passwords get banned on my lab server'),
      audit('f2b-audit', 'A.8.16', 'CC6.6', 'Evidence for monitoring: outside attacks blocked automatically, with a log.',
        'I can show an auditor attacks blocked automatically (ISO 27001 A.8.16, SOC 2 CC6.6)'),
    ],
    proofs: [{ id: 'f2b-ban', title: 'fail2ban bans my test IP after 5 failed logins',
      text: 'A test from my lab is banned after 5 failed SSH logins, and the ban shows in fail2ban-client status.',
      line: 'fail2ban banned my test IP after 5 failed logins' }],
    steps: [{ id: 'f2b-jail', text: 'Install fail2ban and turn on the sshd jail' }],
    days: [3, 5],
  },
  's-backup': {
    leads: [
      bots('backup-bots', 'If automated ransomware gets in, you restore instead of paying.',
        'Automated ransomware could not hold my lab server hostage'),
      audit('backup-audit', 'A.8.13', 'A1.2, A1.3', 'Evidence for backups: encrypted off-host copies and a timed restore test.',
        'I can show an auditor a tested backup (ISO 27001 A.8.13, SOC 2 A1.2, A1.3)'),
    ],
    proofs: [{ id: 'backup-restore', title: 'Backups: a timed restore that works',
      text: 'Encrypted off-host backups with restic or borg, and one full restore timed and written down.',
      line: 'a timed restore from encrypted off-host backups worked' }],
    steps: [{ id: 'backup-init', text: 'Create an encrypted restic repository on another host' }],
    days: [7, 10],
  },
  's-logs': {
    leads: [
      bots('logs-bots', 'You can show what the bots tried: failed logins by source, counted.',
        'I can tell what the bots tried on my lab server from its logs'),
      audit('logs-audit', 'A.8.15', 'CC7.2', 'Evidence for logging: saved queries for failed logins, sudo use and new services.',
        'I can show an auditor how I review logs (ISO 27001 A.8.15, SOC 2 CC7.2)'),
    ],
    proofs: [{ id: 'logs-queries', title: 'Logs: saved journal queries {a} → {b}',
      text: 'Saved journalctl queries up from {a} to {b} (failed logins, sudo use, new services), each run on the lab server.',
      line: 'my saved log queries went from {a} to {b}', label: 'saved log queries', base: 0, target: 3 }],
    steps: [{ id: 'logs-fail', text: 'Find today\'s failed SSH logins with journalctl' }],
    days: [5, 7],
  },
  's-tls': {
    leads: [
      audit('tls-audit', 'A.8.24', 'CC6.7', 'Evidence for encryption in transit: a modern TLS config and a clean scan.',
        'I can show an auditor encryption in transit (ISO 27001 A.8.24, SOC 2 CC6.7)'),
    ],
    proofs: [{ id: 'tls-weak', title: 'TLS: testssl.sh weak findings {a} → {b}',
      text: 'Weak protocols and ciphers found by testssl.sh down from {a} to {b}, on a lab web service using the Mozilla intermediate config.',
      line: 'weak TLS findings went from {a} to {b}', label: 'testssl.sh weak findings', base: 5, target: 0 }],
    steps: [{ id: 'tls-scan', text: 'Run testssl.sh against a web service in the lab and save the output' }],
    days: [5, 7],
  },
  's-mail': {
    leads: [
      bots('mail-bots', 'Spam bots can no longer send mail as your domain.',
        'Spam bots can no longer send mail as my test domain'),
    ],
    proofs: [{ id: 'mail-pass', title: 'Mail: SPF, DKIM, DMARC checks passing {a} → {b}',
      text: 'A test domain passes {b} of 3 checks (SPF, DKIM, DMARC at p=quarantine or stricter) in an online checker.',
      line: 'my test domain passes {b} of 3 mail checks', label: 'mail checks passing', base: 0, target: 3 }],
    steps: [{ id: 'mail-check', text: 'Check a domain you control with an online SPF, DKIM and DMARC checker' }],
    days: [5, 7],
  },
  'b-attack': {
    leads: [
      bots('attack-bots', 'Name what bots do in ATT&CK terms: scanning is T1595, password guessing T1110.',
        'I can name what bots do in ATT&CK terms'),
    ],
    proofs: [{ id: 'attack-map', title: 'ATT&CK: lab events mapped {a} → {b}',
      text: 'Events from my lab logs mapped to ATT&CK techniques, each with its ID: up from {a} to {b}.',
      line: 'lab events mapped to ATT&CK went from {a} to {b}', label: 'events mapped to ATT&CK', base: 0, target: 5 }],
    steps: [{ id: 'attack-find', text: 'Find the ATT&CK techniques for scanning and brute force' }],
    days: [5, 7],
  },
  's-siem': {
    leads: [
      bots('siem-bots', 'Brute-force bots raise an alert instead of hiding in the logs.',
        'Brute-force bots raise an alert in my lab instead of hiding in logs'),
      audit('siem-audit', 'A.8.16', 'CC7.2', 'Evidence for monitoring: logs from every host in one place, with alerts.',
        'I can show an auditor central monitoring (ISO 27001 A.8.16, SOC 2 CC7.2)'),
    ],
    proofs: [{ id: 'siem-hosts', title: 'Wazuh: hosts sending logs {a} → {b}',
      text: 'Hosts sending logs to Wazuh up from {a} to {b}, and a brute-force test raises an alert.',
      line: 'hosts sending logs to Wazuh went from {a} to {b}, and a brute-force test raised an alert', label: 'hosts sending logs', base: 0, target: 2 }],
    steps: [{ id: 'siem-install', text: 'Install the Wazuh server on a lab VM' }],
    days: [10, 14],
  },
  's-detect': {
    leads: [
      bots('detect-bots', 'A rule fires on the brute-force pattern, not on every failed login.',
        'My detection rule catches brute-force bots, not every typo'),
      audit('detect-audit', 'A.8.16', 'CC7.2', 'Evidence for monitoring: a written, tested detection rule mapped to ATT&CK.',
        'I can show an auditor a tested detection rule (ISO 27001 A.8.16, SOC 2 CC7.2)'),
    ],
    proofs: [{ id: 'detect-rule', title: 'A Sigma rule for brute force fires in a test',
      text: 'One Sigma rule for brute force (T1110), mapped to ATT&CK and firing in my SIEM during a test.',
      line: 'my Sigma rule for T1110 fired in a test' }],
    steps: [{ id: 'detect-read', text: 'Read two SigmaHQ rules for brute force and note what they match' }],
    days: [7, 10],
  },
  's-ir': {
    leads: [
      audit('ir-audit', 'A.5.24, A.5.26', 'CC7.3, CC7.4', 'Evidence for incident response: a tested plan with lessons written down.',
        'I can show an auditor a tested incident plan (ISO 27001 A.5.24, A.5.26, SOC 2 CC7.3, CC7.4)'),
    ],
    proofs: [{ id: 'ir-drill', title: 'Tabletop drill: a compromised server in one hour',
      text: 'A one-hour tabletop of a compromised server, run with the team through the NIST phases, lessons written down.',
      line: 'I ran a one-hour tabletop of a compromised server with the team' }],
    steps: [{ id: 'ir-scenario', text: 'Write a one-paragraph scenario: what the team notices first' }],
    days: [7, 10],
  },
  'o-recon': {
    leads: [
      bots('recon-bots', 'See your servers the way scanning bots see them, before they do.',
        'I see my lab the way scanning bots see it'),
      audit('recon-audit', 'A.8.8', 'CC7.1', 'Evidence for vulnerability management: outside scans with the results kept.',
        'I can show an auditor regular outside scans (ISO 27001 A.8.8, SOC 2 CC7.1)'),
    ],
    proofs: [{ id: 'recon-extra', title: 'Recon: unexpected services {a} → {b}',
      text: 'Unexpected services in an Nmap service scan of the lab down from {a} to {b}; each one explained or closed.',
      line: 'unexpected services in my scans went from {a} to {b}', label: 'unexpected services', base: 3, target: 0 }],
    steps: [{ id: 'recon-scan', text: 'Run an Nmap service scan of the lab network and save it' }],
    days: [5, 7],
  },
  'g-risk': {
    leads: [
      audit('risk-audit', '6.1.2', 'CC3.2', 'Evidence for risk assessment: a one-page register with owners and next actions.',
        'I can show an auditor a risk assessment (ISO 27001 clause 6.1.2, SOC 2 CC3.2)'),
    ],
    proofs: [{ id: 'risk-register', title: 'Risk register: risks with an owner {a} → {b}',
      text: 'Risks in a one-page register with likelihood, impact, owner and next action: up from {a} to {b}.',
      line: 'risks in my register with an owner and a next action went from {a} to {b}', label: 'risks with an owner', base: 0, target: 5 }],
    steps: [{ id: 'risk-list', text: 'List five things that could go wrong with the lab servers' }],
    days: [5, 7],
  },
  's-wireshark': {
    leads: [
      bots('pcap-bots', 'See exactly what a bot sends: one scan, packet by packet.',
        'I can show exactly what a scanning bot sends'),
    ],
    proofs: [{ id: 'pcap-find', title: 'Packets: a plaintext login and a scan, explained',
      text: 'A plaintext login and a port scan pulled out of captures, with what an attacker sees explained.',
      line: 'I pulled a plaintext login and a port scan out of packet captures' }],
    steps: [{ id: 'pcap-sample', text: 'Open a Wireshark sample capture that holds a plaintext login' }],
    days: [5, 7],
  },
  's-windows': {
    leads: [
      bots('win-bots', 'Password-spraying bots show up as failed logons (event 4625) you can count.',
        'I can count password-spraying bots in Windows logon events'),
      audit('win-audit', 'A.8.15', 'CC7.2', 'Evidence for logging on Windows: logon events and Sysmon process events.',
        'I can show an auditor Windows logging (ISO 27001 A.8.15, SOC 2 CC7.2)'),
    ],
    proofs: [{ id: 'win-events', title: 'Windows: event types found {a} → {b}',
      text: 'On a Windows VM: logon events 4624 and 4625 read, Sysmon installed, and a process event (ID 1) found.',
      line: 'I found logon and Sysmon process events on a Windows VM', label: 'event types found', base: 0, target: 3 }],
    steps: [{ id: 'win-sysmon', text: 'Install Sysmon with a community config on a Windows VM' }],
    days: [7, 10],
  },
};

// Arch: a complete beginner, curious and not sure yet where to go. Small wins of 3 or 5 days: each
// lead is something Arch can then explain to a friend, each proof a 5-minute show to a teammate.
// Lead lines continue the sentence "Now I can …".
const P2: Record<string, BlockSet> = {
  'b-map': {
    leads: [
      explain('map-jobs', 'What five security jobs do all day, one sentence each.', 'explain what five security jobs do all day'),
      explain('map-me', 'Which of those jobs sounds most like you, and why.', 'explain which security job sounds most like me, and why'),
    ],
    proofs: [{ id: 'map-count', title: 'Security jobs I can explain {a} → {b}',
      text: 'Security jobs I can explain from memory, one sentence each: up from {a} to {b}.',
      line: 'the security jobs I can explain went from {a} to {b}', label: 'security jobs I can explain', base: 0, target: 5 }],
    steps: [{ id: 'map-day', text: 'Read one day-in-the-life story of a SOC analyst' }],
    days: [3, 5],
  },
  'b-accounts': {
    leads: [
      explain('acc-mfa', 'Why a second factor stops most account takeovers.', 'explain why a second factor stops most account takeovers'),
      explain('acc-pm', 'Why a password manager beats a good memory.', 'explain why a password manager beats a good memory'),
    ],
    proofs: [
      { id: 'acc-mfa-on', title: 'Important accounts with MFA {a} → {b}',
        text: 'Important accounts with a second factor (email, bank, GitHub): up from {a} to {b}, shown in their settings with no codes on screen.',
        line: 'my important accounts with MFA went from {a} to {b}', label: 'important accounts with MFA', base: 1, target: 4 },
      { id: 'acc-pwned', title: 'Have I Been Pwned: my addresses checked',
        text: 'Every email address I use checked on Have I Been Pwned, and the password changed wherever one showed up in a breach.',
        line: 'every address of mine is checked on Have I Been Pwned' },
    ],
    steps: [{ id: 'acc-pm-try', text: 'Install a password manager and save one login in it' }],
    days: [3, 5],
  },
  'b-phishing': {
    leads: [
      explain('ph-link', 'The three things to check before clicking a link.', 'explain the three things to check before clicking a link'),
      explain('ph-urgent', 'Why urgent, scary emails are a red flag.', 'explain why urgent, scary emails are a red flag'),
    ],
    proofs: [
      { id: 'ph-quiz', title: 'Phishing quiz: score {a} → {b} of 8',
        text: 'Google phishing quiz score up from {a} to {b} out of 8, with the trick behind each mistake explained.',
        line: 'my phishing quiz score went from {a} to {b} out of 8', label: 'phishing quiz score (of 8)', base: 5, target: 8 },
      { id: 'ph-spam', title: 'Warning signs found in my spam {a} → {b}',
        text: 'Warning signs found and explained on real messages from my own spam folder: up from {a} to {b}.',
        line: 'the warning signs I found in my own spam went from {a} to {b}', label: 'warning signs found', base: 0, target: 3 },
    ],
    steps: [{ id: 'ph-cold', text: 'Take the phishing quiz once, cold, and note the score' }],
    days: [3, 5],
  },
  'b-cia': {
    leads: [
      explain('cia-three', 'Confidentiality, integrity and availability, with an everyday example each.',
        'explain confidentiality, integrity and availability with an everyday example each'),
    ],
    proofs: [{ id: 'cia-match', title: 'C, I or A: real attacks matched {a} → {b}',
      text: 'Real attacks matched to C, I or A, each with the control that would have stopped it: up from {a} to {b}.',
      line: 'the real attacks I can match to C, I or A went from {a} to {b}', label: 'attacks matched to C, I or A', base: 0, target: 3 }],
    steps: [{ id: 'cia-news', text: 'Pick one security news story and decide: C, I or A?' }],
    days: [3, 5],
  },
  'b-lab': {
    leads: [
      explain('lab-own', 'Why you only practise attacks on machines you own.', 'explain why I only practise attacks on machines I own'),
      explain('lab-snap', 'What a snapshot is, and why it makes breaking things safe.', 'explain why a snapshot makes breaking things safe'),
    ],
    proofs: [{ id: 'lab-vms', title: 'Home lab: VMs on a host-only network {a} → {b}',
      text: 'VMs on a host-only network up from {a} to {b} (Kali and Ubuntu), and a snapshot rolled back live.',
      line: 'the VMs in my home lab went from {a} to {b}, and a rollback worked', label: 'lab VMs on a host-only network', base: 0, target: 2 }],
    steps: [{ id: 'lab-vbox', text: 'Install VirtualBox and download the Kali VM image' }],
    days: [3, 5],
  },
  'b-shell': {
    leads: [
      explain('sh-moves', 'How to move around, read files and search them in a terminal.', 'explain how to move around, read and search files in a terminal'),
      explain('sh-why', 'Why almost every security tool runs in a terminal.', 'explain why almost every security tool runs in a terminal'),
    ],
    proofs: [{ id: 'sh-bandit', title: 'Bandit: levels solved {a} → {b}',
      text: 'OverTheWire Bandit levels solved up from {a} to {b}, the command for each in my notes, one level replayed live.',
      line: 'my Bandit levels went from {a} to {b}', label: 'Bandit levels solved', base: 0, target: 5 }],
    steps: [{ id: 'sh-login', text: 'Log in to Bandit level 0 over SSH' }],
    days: [3, 5],
  },
  'b-ctf': {
    leads: [
      explain('ctf-flag', 'What a capture-the-flag is, and how a flag gets found.', 'explain what a CTF is and how a flag gets found'),
      explain('ctf-stuck', 'How to get unstuck: read the hint, try one idea, ask, then read a write-up.', 'explain how to get unstuck on a puzzle without giving up'),
    ],
    proofs: [{ id: 'ctf-solved', title: 'picoCTF: challenges solved {a} → {b}',
      text: 'picoGym practice challenges solved up from {a} to {b}, from at least two categories, one solved again live.',
      line: 'my solved picoCTF challenges went from {a} to {b}', label: 'picoCTF challenges solved', base: 0, target: 3 }],
    steps: [{ id: 'ctf-join', text: 'Make a picoCTF account and open the picoGym' }],
    days: [3, 5],
  },
  'b-crypto': {
    leads: [
      explain('cr-three', 'Hashing, encryption and signing, in plain words.', 'explain hashing, encryption and signing in plain words'),
      explain('cr-weak', 'Why a weak password hash falls in seconds.', 'explain why a weak password hash falls in seconds'),
    ],
    proofs: [{ id: 'cr-crack', title: 'hashcat: lab hashes cracked {a} → {b}',
      text: 'Weak MD5 hashes I made in my lab and cracked with hashcat: up from {a} to {b}, one cracked live.',
      line: 'the weak lab hashes I cracked went from {a} to {b}', label: 'lab hashes cracked', base: 0, target: 3 }],
    steps: [{ id: 'cr-md5', text: 'Make an MD5 hash of a test word in the terminal' }],
    days: [3, 5],
  },
  'b-http': {
    leads: [
      explain('http-req', 'What is inside one HTTP request and its answer: method, headers, cookies, status code.',
        'explain what is inside one HTTP request and its answer'),
    ],
    proofs: [{ id: 'http-hdrs', title: 'Dev tools: request headers explained {a} → {b}',
      text: 'Headers of a login request explained in browser dev tools, with its cookies and status code: up from {a} to {b}. Test account only.',
      line: 'the request headers I can explain went from {a} to {b}', label: 'headers explained', base: 0, target: 5 }],
    steps: [{ id: 'http-net', text: 'Open the Network tab in dev tools and reload any page' }],
    days: [3, 5],
  },
  'b-vulns': {
    leads: [
      explain('vu-cve', 'What a CVE is, and what its CVSS score says.', 'explain what a CVE is and what its CVSS score says'),
    ],
    proofs: [{ id: 'vu-looked', title: 'CVEs looked up {a} → {b}',
      text: 'Real CVEs looked up in five lines each (score, who is affected, the fix): up from {a} to {b}.',
      line: 'the CVEs I can explain went from {a} to {b}', label: 'CVEs looked up', base: 0, target: 3 }],
    steps: [{ id: 'vu-first', text: 'Look up one CVE for software you use on cve.org' }],
    days: [3, 5],
  },
  'w-top10': {
    leads: [
      explain('top-three', 'Three OWASP Top 10 risks, each with an everyday example.', 'explain three OWASP Top 10 risks with an example each'),
    ],
    proofs: [{ id: 'top-cats', title: 'OWASP Top 10: categories explained {a} → {b}',
      text: 'OWASP Top 10 categories explained with an everyday example each: up from {a} to {b}.',
      line: 'the Top 10 categories I can explain went from {a} to {b}', label: 'Top 10 categories explained', base: 0, target: 3 }],
    steps: [{ id: 'top-first', text: 'Read the first category of the OWASP Top 10' }],
    days: [3, 5],
  },
  'b-attack': {
    leads: [
      explain('att-steps', 'How an attack unfolds step by step, with the ATT&CK name of each step.', 'explain how an attack unfolds, step by step'),
    ],
    proofs: [{ id: 'att-story', title: 'ATT&CK: techniques found in a breach story {a} → {b}',
      text: 'Techniques found in one real breach report, each with its ATT&CK ID: up from {a} to {b}.',
      line: 'the ATT&CK techniques I found in a breach story went from {a} to {b}', label: 'ATT&CK techniques found', base: 0, target: 3 }],
    steps: [{ id: 'att-tactics', text: 'Read the list of ATT&CK tactics on the MITRE site' }],
    days: [3, 5],
  },
  'b-secplus': {
    leads: [
      explain('sp-map', 'What entry-level security covers, with the Security+ objectives as a map.', 'explain what entry-level security covers'),
    ],
    proofs: [{ id: 'sp-rated', title: 'Security+: objectives rated {a} → {b}',
      text: 'Security+ exam objectives rated know, partly or not yet: up from {a} to {b}, and the weakest one explained after study.',
      line: 'the Security+ objectives I rated went from {a} to {b}', label: 'Security+ objectives rated', base: 0, target: 10 }],
    steps: [{ id: 'sp-pdf', text: 'Download the Security+ exam objectives' }],
    days: [3, 5],
  },
};

// Momon: a senior full-stack developer. Security should pay off at work, toward an AppSec role, on a
// pentest side track and in interviews; each skill gets the two kinds that fit it best. AppSec skills
// end in a merged change, pentest skills in a lab result with a write-up. Proofs count things in
// "one repo" and never name work repos, services or findings (the board rule).
const lead = (kind: LeadKind) => (id: string, text: string, line: string): Lead => ({ id, kind, text, line });
const work = lead('work'), role = lead('role'), pentest = lead('pentest'), interview = lead('interview');
const P1: Record<string, BlockSet> = {
  'w-tm': {
    leads: [
      interview('tm-live', 'Threat-model a service live: data flow, trust boundaries, STRIDE, an owner for each fix.',
        'I can threat-model a service live, from trust boundaries to owners'),
      work('tm-work', 'Threats in one service you know, found before they ship, each with an owner.',
        'The threats in one service I know are found before they ship'),
    ],
    proofs: [{ id: 'tm-owned', with: 'pr', title: 'Threat model: threats with an owner {a} → {b}',
      text: 'A data-flow diagram with trust boundaries in the repo docs, and STRIDE threats with an owner: up from {a} to {b}.',
      line: 'threats with an owner went from {a} to {b}', label: 'threats with an owner', base: 0, target: 5 }],
    steps: [{ id: 'tm-dfd', text: 'Draw the data flow of one service with its trust boundaries' }],
    days: [7, 10],
  },
  'w-top10': {
    leads: [
      interview('top10-map', 'How each Top 10 risk would show up in code you know.', 'I can map every OWASP Top 10 risk to code I know'),
      role('top10-sheet', 'A Top 10 cheat sheet for your own stack, kept in a repo.', 'I keep an OWASP Top 10 cheat sheet for my stack'),
    ],
    proofs: [{ id: 'top10-mapped', with: 'pr', title: 'Top 10 mapped to my stack {a} → {b}',
      text: 'OWASP Top 10 categories, each with one line on how it looks in my stack, in a repo doc: up from {a} to {b}.',
      line: 'the Top 10 categories mapped to my stack went from {a} to {b}', label: 'Top 10 categories mapped', base: 0, target: 10 }],
    steps: [{ id: 'top10-a01', text: 'Read A01 Broken Access Control and find one example in code you know' }],
    days: [7, 10],
  },
  'w-proxy': {
    leads: [
      pentest('proxy-replay', 'Intercept, change and replay any request: the base move of web testing.',
        'I can intercept, change and replay any request of a web app'),
      role('proxy-own', 'A proxy set up to test your own apps, with Juice Shop as practice.', 'I test my own web apps through an intercepting proxy'),
    ],
    proofs: [{ id: 'proxy-juice', with: 'writeUp', title: 'Juice Shop challenges solved through the proxy {a} → {b}',
      text: 'OWASP Juice Shop challenges solved by changing requests in Burp or ZAP: up from {a} to {b}.',
      line: 'the Juice Shop challenges I solved through the proxy went from {a} to {b}', label: 'Juice Shop challenges solved', base: 0, target: 3 }],
    steps: [{ id: 'proxy-run', text: 'Run Juice Shop locally and send the browser through Burp or ZAP' }],
    days: [7, 10],
  },
  'd-secrets': {
    leads: [
      work('sec-gate', 'Leaked keys never reach main: gitleaks blocks them in CI.', "Leaked keys can't reach main in my repos"),
      role('sec-demo', 'A secret-scanning gate set up end to end, ready to demo.', 'I set up secret scanning in CI end to end'),
    ],
    proofs: [{ id: 'sec-history', with: 'pr', title: 'Secrets: gitleaks findings in history {a} → {b}',
      text: "gitleaks findings in one repo's history down from {a} to {b} (rotated or proven false), and a gitleaks gate in CI.",
      line: 'gitleaks findings in the history went from {a} to {b}', label: 'gitleaks findings in history', base: 3, target: 0 }],
    steps: [{ id: 'sec-scan', text: "Run gitleaks on one repo's full history" }],
    days: [7, 10],
  },
  'd-sca': {
    leads: [
      work('sca-work', 'Known-vulnerable dependencies are caught in CI, not in production.', 'Known-vulnerable dependencies get caught in CI in my repos'),
      interview('sca-talk', 'How you decide which CVEs in dependencies to fix first, and which to accept.', 'I can explain how I triage dependency CVEs'),
    ],
    proofs: [{ id: 'sca-high', with: 'pr', title: 'Dependencies: high and critical CVEs {a} → {b}',
      text: 'High and critical CVEs reported by Trivy or Dependabot in one repo down from {a} to {b}; any left are justified in writing.',
      line: 'high and critical dependency CVEs went from {a} to {b}', label: 'high and critical CVEs', base: 5, target: 0 }],
    steps: [{ id: 'sca-run', text: 'Run Trivy on one repo and sort the findings by severity' }],
    days: [7, 10],
  },
  'w-sqli': {
    leads: [
      pentest('sqli-find', 'Find and exploit SQL injection by hand, the way the labs teach it.', 'I can find and exploit SQL injection by hand'),
      interview('sqli-why', 'Why parameterised queries stop SQL injection, and where ORMs still let it in.',
        'I can explain why parameterised queries stop SQL injection and where ORMs still leak'),
    ],
    proofs: [
      { id: 'sqli-labs', with: 'writeUp', title: 'PortSwigger SQL injection labs solved {a} → {b}',
        text: 'PortSwigger SQL injection labs solved, apprentice first: up from {a} to {b}.',
        line: 'my solved SQL injection labs went from {a} to {b}', label: 'SQL injection labs solved', base: 0, target: 3 },
      { id: 'sqli-params', with: 'pr', title: 'Queries built from strings {a} → {b}',
        text: 'SQL queries built by string concatenation in one repo down from {a} to {b}, replaced by parameterised queries.',
        line: 'queries built from strings went from {a} to {b}', label: 'queries built from strings', base: 3, target: 0 },
    ],
    steps: [{ id: 'sqli-first', text: 'Solve the first PortSwigger SQL injection lab' }],
    days: [7, 10],
  },
  'w-xss': {
    leads: [
      pentest('xss-find', 'Reflected, stored and DOM XSS, found by hand.', 'I can find reflected, stored and DOM XSS by hand'),
      work('xss-csp', 'A Content Security Policy that blocks injected scripts in an app you ship.',
        'A Content Security Policy blocks injected scripts in an app I ship'),
    ],
    proofs: [
      { id: 'xss-labs', with: 'writeUp', title: 'PortSwigger XSS labs solved {a} → {b}',
        text: 'PortSwigger cross-site scripting labs solved, apprentice first: up from {a} to {b}.',
        line: 'my solved XSS labs went from {a} to {b}', label: 'XSS labs solved', base: 0, target: 5 },
      { id: 'xss-csp-on', with: 'pr', title: 'CSP: report-only violations {a} → {b}',
        text: 'A Content Security Policy in report-only mode on one app, violations down from {a} to {b}, then switched to enforce.',
        line: 'CSP violations went from {a} to {b} before enforcing', label: 'CSP violations', base: 10, target: 0 },
    ],
    steps: [{ id: 'xss-first', text: 'Solve the first PortSwigger reflected XSS lab' }],
    days: [7, 10],
  },
  'w-access': {
    leads: [
      work('ac-work', 'Every endpoint checks who owns the data, not just who is logged in.', 'Every endpoint I review checks who owns the data'),
      interview('ac-idor', 'IDOR explained with a real request: what changed, why it worked, how to stop it.',
        'I can explain IDOR with one request and its fix'),
    ],
    proofs: [
      { id: 'ac-labs', with: 'writeUp', title: 'PortSwigger access control labs solved {a} → {b}',
        text: 'PortSwigger access control labs solved, apprentice first: up from {a} to {b}.',
        line: 'my solved access control labs went from {a} to {b}', label: 'access control labs solved', base: 0, target: 5 },
      { id: 'ac-checks', with: 'pr', title: 'Endpoints missing an ownership check {a} → {b}',
        text: 'Endpoints in one app that miss an ownership check down from {a} to {b}, each fixed with a test.',
        line: 'endpoints missing an ownership check went from {a} to {b}', label: 'endpoints missing ownership checks', base: 3, target: 0 },
    ],
    steps: [{ id: 'ac-list', text: 'List the endpoints of one app that take an object ID' }],
    days: [7, 10],
  },
  'w-auth': {
    leads: [
      interview('auth-jwt', "Sessions versus JWT: what each gets wrong, and how you'd design login for a new service.",
        'I can design login for a service and explain sessions versus JWT'),
      pentest('auth-break', 'Break weak logins in the labs: user enumeration, 2FA bypass, a broken password reset.',
        'I can break weak logins: user enumeration, 2FA bypass, broken resets'),
    ],
    proofs: [
      { id: 'auth-labs', with: 'writeUp', title: 'PortSwigger authentication labs solved {a} → {b}',
        text: 'PortSwigger authentication labs solved, apprentice first: up from {a} to {b}.',
        line: 'my solved authentication labs went from {a} to {b}', label: 'authentication labs solved', base: 0, target: 3 },
      { id: 'auth-gaps', with: 'pr', title: 'Login gaps against the OWASP cheat sheet {a} → {b}',
        text: 'Gaps between one real login and the OWASP Authentication Cheat Sheet down from {a} to {b}, each closed in code.',
        line: 'gaps against the OWASP authentication cheat sheet went from {a} to {b}', label: 'gaps against the cheat sheet', base: 4, target: 0 },
    ],
    steps: [{ id: 'auth-read', text: 'Read the OWASP Authentication Cheat Sheet and note three checks for your login' }],
    days: [7, 10],
  },
  'd-sast': {
    leads: [
      work('sast-ci', 'Semgrep flags risky code in every pull request, with a rule for your own patterns.',
        'Semgrep flags risky code in every pull request of my repo'),
      role('sast-rule', 'Custom Semgrep rules you wrote and can show.', 'I write custom Semgrep rules for my own code patterns'),
    ],
    proofs: [{ id: 'sast-triage', with: 'pr', title: 'Semgrep: findings triaged {a} → {b}',
      text: 'Semgrep in CI with a standard ruleset; findings triaged (fixed or marked false) up from {a} to {b}, and one custom rule added.',
      line: 'triaged Semgrep findings went from {a} to {b}, with one custom rule', label: 'Semgrep findings triaged', base: 0, target: 10 }],
    steps: [{ id: 'sast-run', text: 'Run Semgrep with the default ruleset on one repo locally' }],
    days: [7, 10],
  },
  'd-dast': {
    leads: [
      work('dast-stage', 'A ZAP baseline scan runs against staging on every deploy.', 'A ZAP baseline scan checks staging on every deploy'),
      interview('dast-vs', 'When DAST finds what SAST misses, and the other way round.', 'I can explain what DAST finds that SAST misses'),
    ],
    proofs: [{ id: 'dast-warn', with: 'pr', title: 'ZAP baseline: unexplained warnings {a} → {b}',
      text: 'Warnings from a ZAP baseline scan of a staging app left unexplained: down from {a} to {b}, each fixed or written off with a reason.',
      line: 'unexplained ZAP warnings went from {a} to {b}', label: 'unexplained ZAP warnings', base: 8, target: 0 }],
    steps: [{ id: 'dast-run', text: 'Run the ZAP baseline scan in Docker against a staging or local app' }],
    days: [7, 10],
  },
  'd-container': {
    leads: [
      work('ctr-root', 'Containers run as non-root on a slim base, with no critical CVEs.', "My service's container runs as non-root with no critical CVEs"),
      pentest('ctr-escape', 'Why root in a container matters: what an attacker gains after an app exploit.',
        'I can explain what an attacker gains from root in a container'),
    ],
    proofs: [{ id: 'ctr-crit', with: 'pr', title: 'Container: critical and high CVEs {a} → {b}',
      text: 'Critical and high CVEs in one image (Trivy) down from {a} to {b}, rebuilt on a slim base and running as non-root.',
      line: 'critical and high CVEs in my image went from {a} to {b}', label: 'critical and high CVEs in the image', base: 12, target: 0 }],
    steps: [{ id: 'ctr-scan', text: 'Scan one Docker image with Trivy and note the critical CVEs' }],
    days: [7, 10],
  },
  'o-method': {
    leads: [
      pentest('meth-roe', 'Scope and rules of engagement first: what you may touch, when, and who to call.',
        'I write a scope and rules of engagement before touching a target'),
      interview('meth-phases', 'The phases of a test (NIST SP 800-115), and why the paperwork protects you.',
        'I can walk through the phases of a pentest and why the scope protects me'),
    ],
    proofs: [{ id: 'meth-scope', with: 'writeUp', title: 'Scope and rules of engagement for a lab target',
      text: 'A one-page scope and rules of engagement for a lab target, following the NIST SP 800-115 phases.',
      line: 'I wrote a one-page scope and rules of engagement for a lab target' }],
    steps: [{ id: 'meth-read', text: 'Read the planning and execution sections of NIST SP 800-115' }],
    days: [7, 10],
  },
  'o-recon': {
    leads: [
      pentest('nmap-map', 'Map a network with Nmap: hosts, ports, services and versions.', 'I can map a network with Nmap, down to service versions'),
      interview('nmap-talk', 'What a SYN scan does on the wire, and how a defender sees it.', 'I can explain what a SYN scan does and how a defender sees it'),
    ],
    proofs: [{ id: 'nmap-found', with: 'writeUp', title: 'Recon: lab services identified {a} → {b}',
      text: 'Open services in my lab network identified with Nmap, versions included, saved as XML: up from {a} to {b}.',
      line: 'the lab services I identified went from {a} to {b}', label: 'lab services identified', base: 0, target: 10 }],
    steps: [{ id: 'nmap-first', text: 'Run an Nmap service scan of your lab network and save it as XML' }],
    days: [7, 10],
  },
  'o-enum': {
    leads: [
      pentest('enum-svc', 'Enumerate SMB, HTTP and SSH until each one gives up a weakness.', 'I can enumerate SMB, HTTP and SSH until each gives up a weakness'),
      interview('enum-why', 'Why enumeration, not exploitation, is most of a pentest.', 'I can explain why enumeration is most of a pentest'),
    ],
    proofs: [{ id: 'enum-weak', with: 'writeUp', title: 'Enumeration: weaknesses found on Metasploitable {a} → {b}',
      text: 'Weaknesses found by enumerating SMB, HTTP and SSH on a Metasploitable VM, at least one per service: up from {a} to {b}.',
      line: 'the weaknesses I found by enumeration went from {a} to {b}', label: 'weaknesses found', base: 0, target: 3 }],
    steps: [{ id: 'enum-vm', text: 'Start a Metasploitable 2 VM on your host-only lab network' }],
    days: [7, 10],
  },
  'o-exploit': {
    leads: [
      pentest('exp-hand', 'A shell by hand from a public exploit, not only with Metasploit, as PNPT and OSCP expect.',
        'I can get a shell by hand from a public exploit, not only with Metasploit'),
      interview('exp-root', 'The root cause of one exploit, and the fix a developer would ship.',
        "I can explain one exploit's root cause and the fix a developer would ship"),
    ],
    proofs: [{ id: 'exp-shells', with: 'writeUp', title: 'Exploitation: shells on Metasploitable {a} → {b}',
      text: 'Shells on Metasploitable, each with Metasploit and again by hand from a public exploit, root cause explained: up from {a} to {b}.',
      line: 'my shells on Metasploitable went from {a} to {b}', label: 'shells, by hand and with Metasploit', base: 0, target: 2 }],
    steps: [{ id: 'exp-msf', text: 'Get one shell on Metasploitable with Metasploit and note the module' }],
    days: [7, 10],
  },
  'o-privesc': {
    leads: [
      pentest('pe-paths', 'From a normal user to root: SUID, sudo and cron paths, found and used.',
        'I can go from a normal user to root through SUID, sudo or cron'),
      work('pe-harden', 'The same paths seen from the other side: what to check on your own servers.',
        'I check my own servers for the SUID, sudo and cron paths attackers use'),
    ],
    proofs: [{ id: 'pe-root', with: 'writeUp', title: 'Privilege escalation: lab machines rooted {a} → {b}',
      text: 'Lab machines taken from a normal user to root through SUID, sudo or cron, each path in my notes: up from {a} to {b}.',
      line: 'the lab machines I took to root went from {a} to {b}', label: 'lab machines rooted', base: 0, target: 3 }],
    steps: [{ id: 'pe-gtfo', text: 'Look up three SUID binaries from a lab machine on GTFOBins' }],
    days: [7, 10],
  },
  'o-report': {
    leads: [
      pentest('rep-two', 'A two-page report: a summary for managers, findings with severity, steps and fixes.',
        'I write pentest reports that managers and developers can both act on'),
      role('rep-sample', 'A sample report from a lab box that you can show.', 'I have a sample pentest report to show'),
    ],
    // The report is the write-up, so it is shown to the team instead.
    proofs: [{ id: 'rep-findings', with: 'show', title: 'Report: findings written up {a} → {b}',
      text: 'A two-page report of one lab box, with findings rated, reproduced and given a fix: up from {a} to {b}.',
      line: 'the findings in my sample report went from {a} to {b}', label: 'findings written up', base: 0, target: 3 }],
    steps: [{ id: 'rep-template', text: 'Pick a public pentest report template and copy its structure' }],
    days: [7, 10],
  },
  'w-ssrf': {
    leads: [
      interview('ssrf-cloud', 'Why SSRF is worse in the cloud: metadata endpoints and the credentials behind them.',
        'I can explain why SSRF is worse in the cloud'),
      pentest('ssrf-fetch', "Make a server fetch what it shouldn't, as in the labs.", 'I can make a server fetch internal URLs it should never reach'),
    ],
    proofs: [{ id: 'ssrf-labs', with: 'writeUp', title: 'PortSwigger SSRF labs solved {a} → {b}',
      text: 'PortSwigger SSRF labs solved, apprentice first, with a note on cloud metadata endpoints: up from {a} to {b}.',
      line: 'my solved SSRF labs went from {a} to {b}', label: 'SSRF labs solved', base: 0, target: 2 }],
    steps: [{ id: 'ssrf-read', text: 'Read the PortSwigger SSRF topic and solve its first lab' }],
    days: [7, 10],
  },
  'd-supply': {
    leads: [
      role('sup-sbom', 'An SBOM and a supply-chain score for a service, the way auditors and customers ask for them.',
        'I can produce an SBOM and a supply-chain score for a service'),
      interview('sup-talk', 'How a dependency or a build step gets hijacked, and what stops it.',
        'I can explain how supply-chain attacks work and what stops them'),
    ],
    proofs: [{ id: 'sup-score', with: 'pr', title: 'Supply chain: failing Scorecard checks {a} → {b}',
      text: 'An SBOM generated for one service, and failing OpenSSF Scorecard checks of its repo down from {a} to {b}.',
      line: 'failing OpenSSF Scorecard checks went from {a} to {b}', label: 'failing Scorecard checks', base: 6, target: 4 }],
    steps: [{ id: 'sup-sbom-gen', text: 'Generate an SBOM for one service with Syft or Trivy' }],
    days: [7, 10],
  },
  'd-iac': {
    leads: [
      work('iac-ci', 'Misconfigured infrastructure is caught in the pull request, before it is applied.',
        'Misconfigured infrastructure gets caught in the pull request, before apply'),
      role('iac-demo', 'IaC scanning in CI you can show: Checkov or Trivy on Terraform or Kubernetes.',
        'I set up infrastructure-as-code scanning in CI'),
    ],
    proofs: [{ id: 'iac-fails', with: 'pr', title: 'IaC: high-severity misconfigurations {a} → {b}',
      text: "High-severity misconfigurations Checkov or Trivy finds in one repo's Terraform or Kubernetes files: down from {a} to {b}, with the scan in CI.",
      line: 'high-severity misconfigurations went from {a} to {b}', label: 'high-severity misconfigurations', base: 5, target: 2 }],
    steps: [{ id: 'iac-run', text: "Run Checkov on one repo's Terraform or Kubernetes files" }],
    days: [7, 10],
  },
  'd-cloud': {
    leads: [
      work('cloud-worst', 'The worst cloud misconfigurations, found and fixed before someone else finds them.',
        'The worst misconfigurations in a cloud account are fixed before anyone finds them'),
      interview('cloud-talk', 'The shared responsibility model, and where cloud breaches usually start.',
        'I can explain where cloud breaches usually start and who owns the fix'),
    ],
    proofs: [{ id: 'cloud-prowler', with: 'writeUp', title: 'Cloud: high-severity Prowler findings {a} → {b}',
      text: 'High-severity Prowler findings in a sandbox cloud account down from {a} to {b}.',
      line: 'high-severity Prowler findings went from {a} to {b}', label: 'high-severity Prowler findings', base: 10, target: 7 }],
    steps: [{ id: 'cloud-sandbox', text: 'Create a sandbox cloud account with a budget alert and run Prowler once' }],
    days: [7, 10],
  },
  'w-asvs': {
    leads: [
      work('asvs-check', 'One service checked against ASVS level 1, with the gaps planned as tickets.',
        'I can check a service against OWASP ASVS and plan its gaps'),
      role('asvs-std', 'Speak the standard: ASVS levels, and how teams turn them into requirements.',
        'I use OWASP ASVS as the security requirements for a service'),
    ],
    proofs: [{ id: 'asvs-l1', with: 'pr', title: 'ASVS level 1: requirements checked {a} → {b}',
      text: 'ASVS level 1 requirements checked for one service, in a checklist in the repo docs: up from {a} to {b}, the three biggest gaps written up as tickets.',
      line: 'the ASVS level 1 requirements I checked went from {a} to {b}', label: 'ASVS level 1 requirements checked', base: 0, target: 30 }],
    steps: [{ id: 'asvs-read', text: 'Read the ASVS chapter on authentication and mark what your service meets' }],
    days: [7, 10],
  },
  'o-box': {
    leads: [
      pentest('box-full', 'A whole box without a walkthrough: recon, foothold, privilege escalation, report.',
        'I can root a retired box start to finish without a walkthrough'),
      interview('box-story', 'One box as a story: where you got stuck and what got you through.',
        'I can tell the story of one box: where I got stuck and how I got through'),
    ],
    proofs: [{ id: 'box-flags', with: 'writeUp', title: 'A full box: flags captured {a} → {b}',
      text: 'One retired Hack The Box or VulnHub machine without a walkthrough: flags (user, root) up from {a} to {b}, write-up shared with the team.',
      line: 'flags on a box without a walkthrough went from {a} to {b}', label: 'flags captured', base: 0, target: 2 }],
    steps: [{ id: 'box-pick', text: 'Pick one easy retired Hack The Box or VulnHub machine' }],
    days: [7, 10],
  },
};

export const BLOCKS: Partial<Record<PersonId, Record<string, BlockSet>>> = { p1: P1, p2: P2, p3: P3 };

/** The block set for a person and skill, if one is written. */
export const blockSet = (pid: string, skill: string): BlockSet | undefined =>
  (BLOCKS as Record<string, Record<string, BlockSet> | undefined>)[pid]?.[skill];
/** True when the person builds goals from blocks (otherwise: the typed formulator). */
export const buildsWithBlocks = (pid: string): boolean => !!(BLOCKS as Record<string, unknown>)[pid];
/** The builder style of someone who builds with blocks. */
export const styleOf = (pid: string): Style => (STYLE as Record<string, Style | undefined>)[pid] ?? STYLE.p3!;
/** What comes with this proof for this person: the proof's own note, or the style's. */
export const withOf = (pid: string, p: Proof): With => p.with ?? styleOf(pid).with;
/** True when the person's finished goals ask "Did you enjoy it?". */
export const asksFun = (pid: string): boolean => !!(STYLE as Record<string, Style | undefined>)[pid]?.fun;
