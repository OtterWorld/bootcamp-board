// Topics (spec/map): a destination anyone can look at. Its tree is the end skills plus everything
// they build on, all the way down. One topic for now; more are written one at a time with the
// person who wants them. Russian texts: src/i18n/ru.library.json (topics).
import { SKILL } from './skills';

export interface Topic {
  id: string;
  name: string;
  blurb: string;
  /** the deepest skills of the topic; the tree adds what they build on */
  ends: string[];
}

export const TOPICS: Topic[] = [
  {
    id: 'users-apps',
    name: 'Users and access in apps',
    blurb: 'Sign-in, passwords, MFA, roles, OAuth and single sign-on, and how they break.',
    ends: ['i-mfa', 'i-rbac', 'i-saml', 'i-oauth-attacks', 'w-access'],
  },
];

/** Every skill in the topic's tree: its ends and all they build on. */
export function treeOf(t: Topic): Set<string> {
  const out = new Set<string>();
  const add = (id: string) => {
    if (out.has(id) || !SKILL.has(id)) return;
    out.add(id);
    SKILL.get(id)!.needs.forEach(add);
  };
  t.ends.forEach(add);
  return out;
}
