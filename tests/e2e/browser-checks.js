// Runs inside the built page (headless Chrome) and writes PASS/FAIL lines into <pre id="RESULT">.
// React owns the inputs, so values are set through the native setter plus an input/change event.
const out = [];
const $ = id => document.getElementById(id);
const qa = (s, root = document) => [...root.querySelectorAll(s)];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 40000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (f()) return true; } catch { /* not yet */ } await sleep(150); } return false; };
// Results are written as they come, so a run cut short by Chrome's time budget still shows how far it got.
const show = () => { let d = document.getElementById('RESULT'); if (!d) { d = document.createElement('pre'); d.id = 'RESULT'; document.body.appendChild(d); } d.textContent = out.join('\n'); };
const P = (name, cond, extra) => { out.push((cond ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  -> ' + extra : '')); show(); };
const api = async (fn, b) => { const r = await fetch('/rest/v1/rpc/' + fn, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: 'x' }, body: JSON.stringify(b) }); const t = await r.text(); return t ? JSON.parse(t) : null; };
function setv(el, v) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
}
const synced = () => $('sync') && $('sync').dataset.s === 'ok';
const tab = async name => { const b = document.querySelector(`[data-tab="${name}"]`); b.click(); await until(() => b.getAttribute('aria-selected') === 'true', 5000); await sleep(100); };
const cardByTitle = t => qa('.card').find(c => c.querySelector('.t').textContent === t);
const goalByTitle = t => qa('[data-goal]').find(g => g.querySelector('h4').textContent.startsWith(t));
const btn = (root, text) => qa('button', typeof root === 'string' ? $(root) : root).find(b => b.textContent === text);
const cancel = id => btn(id, 'Cancel').click();
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const plus = n => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };
const TODAY = ymd(new Date());
// The map (spec/map): nodes and edges drawn, no two nodes overlapping, every "builds on" edge left to right.
const mapCheck = () => {
  const rect = id => document.querySelector(`.react-flow__node[data-id="${id}"]`)?.getBoundingClientRect();
  const rs = qa('.react-flow__node').map(n => n.getBoundingClientRect()).filter(r => r.width);
  let over = 0;
  for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) { const a = rs[i], b = rs[j]; if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) over++; }
  const back = qa('.react-flow__edge').map(e => e.dataset.id).filter(id => id.startsWith('n:'))
    .filter(id => { const [a, b] = id.slice(2).split('>'), ra = rect('s:' + a), rb = rect('s:' + b); return !ra || !rb || ra.left >= rb.left; });
  return { skills: qa('.mnode:not(.lane)').length, edges: qa('.react-flow__edge').length, over, back: back.length };
};

(async () => {
  let tok2 = '';
  const rows = async () => api('board_sync', { p_tok: tok2, p_since: 0 });
  const live = r => r && r.data;
  try {
    localStorage.clear(); sessionStorage.clear();
    P('starts on the password screen', await until(() => $('gateForm')));
    setv($('gPw'), 'wrong password 123'); $('gateForm').requestSubmit();
    P('wrong password message', await until(() => $('gErr').textContent === 'Wrong password.'), $('gErr').textContent);
    setv($('gPw'), 'correct horse battery staple'); $('gateForm').requestSubmit();
    P('unlocks with the right password', await until(() => $('ops')));
    P('session token kept, password not kept', /^[0-9a-f]{48}$/.test(localStorage.getItem('opsTok')) && !JSON.stringify({ ...localStorage, ...sessionStorage }).includes('horse'));
    P('asks who is using the device', await until(() => $('wdlg').open));
    document.querySelector('[data-who="p1"]').click();
    tok2 = await api('board_login', { p_pw: 'correct horse battery staple', p_remember: false });

    // empty board: no seeding, Short goals is the first tab, one button per person
    P('Short goals is the default tab', document.querySelector('[data-tab="goals"]').getAttribute('aria-selected') === 'true' && qa('[role=tab]')[0].dataset.tab === 'goals');
    P('empty board offers a goal per person, no starter board', await until(() => qa('#emptyBox [data-build]').length === 3) && !$('seedBtn'));

    // the map on an empty board: edges, no overlaps, edges left to right, zoom icons visible
    await tab('map');
    P('empty map draws skills and edges', await until(() => qa('.mnode:not(.lane)').length > 20 && qa('.react-flow__edge').length > 10), JSON.stringify(mapCheck()));
    let mc = mapCheck();
    P('empty map: no overlapping nodes, every edge left to right', mc.over === 0 && mc.back === 0, JSON.stringify(mc));
    const icon = document.querySelector('.react-flow__controls-button svg').getBoundingClientRect();
    P('zoom buttons show their icons', icon.width >= 8 && icon.height >= 8, icon.width + 'x' + icon.height);
    $('mapAll').click();
    P('whole library: all 63 skills, no overlaps, edges left to right', await until(() => { mc = mapCheck(); return mc.skills === 63 && mc.edges > 40; }) && mc.over === 0 && mc.back === 0, JSON.stringify(mc));
    $('mapAll').click();
    $('mapTree').click();
    P('topic tree: users and access in apps has 15 skills, no overlaps, edges left to right', await until(() => { mc = mapCheck(); return mc.skills === 15 && mc.edges >= 14 && $('mapTopic').value === 'users-apps'; }) && mc.over === 0 && mc.back === 0, JSON.stringify(mc));
    P('...with nothing proven, the skills without needs are ready', JSON.stringify(qa('#mapReady button').map(b => b.textContent)) === '["Lock down your own accounts","Build a safe home lab","How the web talks: HTTP","Authentication vs authorization"]',
      qa('#mapReady button').map(b => b.textContent).join('|'));
    P('...and a dot for each member on every skill', qa('.mnode.tree').every(n => n.querySelectorAll('.dots i').length === 3));
    $('mapRoute').click();
    await until(() => !$('mapTopic'));
    await tab('goals');

    // formulate a draft: Momon builds with blocks too, and "Type it myself" opens the typed form
    document.querySelector('[data-build="p1"]').click();
    P('Momon gets the goal builder with the next three skills', await until(() => $('builder') && $('builder').textContent.includes('Momon'))
      && JSON.stringify(qa('#builder [data-bskill]').map(x => x.dataset.bskill)) === '["w-tm","w-top10","w-proxy"]', qa('#builder [data-bskill]').map(x => x.dataset.bskill).join());
    $('gbTyped').click();
    P('formulator opens a draft for Momon', await until(() => $('draftForm') && $('draftForm').textContent.includes('Momon')));
    P('Start is disabled while the draft has no name', $('startGoal').disabled && document.querySelector('[data-check="named"]').classList.contains('need'));
    P('nothing is saved before there is a name', (await rows()).every(r => !r.path.startsWith('g/')));
    setv($('dTitle'), 'Threat model the login service');
    P('draft autosaves once named', await until(() => $('draftState').textContent === 'Draft saved' && synced()), $('draftState').textContent);
    let all = await rows();
    let dr = all.find(r => r.path.startsWith('g/') && r.data && r.data.t === 'Threat model the login service');
    P('server holds the draft (status 4, owner Momon)', dr && dr.data.s === 4 && dr.data.o === 1, dr && JSON.stringify(dr.data));
    const gid = dr ? dr.path.slice(2) : '';
    P('Start stays disabled until done-when is written', $('startGoal').disabled && document.querySelector('[data-check="provable"]').classList.contains('need'));

    setv($('dDoneWhen'), 'A data-flow diagram with five STRIDE threats, shown at the demo');
    btn('draftForm', 'Show the whole library').click();
    await until(() => document.querySelector('#draftForm [data-pick="w-tm"]'));
    document.querySelector('#draftForm [data-pick="w-tm"]').click();
    setv($('dMl'), 'threats'); setv($('dMb'), '0'); setv($('dMt'), '5');
    document.querySelector('[data-box="7"]').click();
    setv(document.querySelector('[data-step="0"]'), 'Draw the data flow');
    $('addStep').click(); await until(() => document.querySelector('[data-step="1"]'));
    setv(document.querySelector('[data-step="1"]'), 'List STRIDE threats');
    P('all checks pass and Start names the steps', await until(() => !$('startGoal').disabled && $('startGoal').textContent === 'Start goal with 2 steps'
      && qa('#dChecks li').every(li => li.classList.contains('ok'))), $('startGoal').textContent + ' / ' + qa('#dChecks li:not(.ok)').map(l => l.dataset.check));
    await until(() => $('draftState').textContent === 'Draft saved' && synced());
    await sleep(300);
    all = await rows();
    dr = all.find(r => r.path === 'g/' + gid);
    P('draft stored with measure, steps, skill and due date', dr && dr.data.ml === 'threats' && dr.data.mb === 0 && dr.data.mt === 5
      && JSON.stringify(dr.data.st) === '["Draw the data flow","List STRIDE threats"]' && JSON.stringify(dr.data.k) === '["w-tm"]' && dr.data.u === plus(7), dr && JSON.stringify(dr.data));

    // the draft survives leaving the tab
    await tab('board'); await tab('goals');
    P('saved draft is listed after leaving the tab', await until(() => document.querySelector(`[data-draft="${gid}"]`)));
    document.querySelector(`[data-draft="${gid}"]`).click();
    P('reopened draft keeps its fields', await until(() => $('dTitle') && $('dTitle').value === 'Threat model the login service' && $('dMt').value === '5' && document.querySelector('[data-step="1"]').value === 'List STRIDE threats'));

    // start: one save makes the goal active and the steps become backlog cards
    $('startGoal').click();
    P('started goal shows under Now', await until(() => goalByTitle('Threat model the login service') && !$('draftForm') && synced()));
    P('no drafts left', !document.querySelector('[data-draft]'));
    all = await rows();
    const g1 = all.find(r => r.path === 'g/' + gid);
    const steps = all.filter(r => live(r) && r.path.startsWith('c/') && r.data.gl === gid);
    P('server: goal active with start date, steps dropped', g1 && !g1.data.s && g1.data.sd === TODAY && !('st' in g1.data), g1 && JSON.stringify(g1.data));
    P('server: two step cards in the backlog linked to the goal', steps.length === 2 && steps.every(r => r.data.o === 1 && !r.data.c), JSON.stringify(steps.map(r => r.data)));
    P('goal panel shows measure and time', goalByTitle('Threat model the login service').textContent.includes('threats: 0 → 0 → 5 (0%)') && goalByTitle('Threat model the login service').textContent.includes('7 days left'));

    // a step card goes through proof and verification on the board
    await tab('board');
    await until(() => cardByTitle('Draw the data flow'));
    P('step card shows its goal', cardByTitle('Draw the data flow').textContent.includes('Threat model'));
    cardByTitle('Draw the data flow').click(); await until(() => $('cardForm'));
    P('title field limited to 100', $('fTitle').maxLength === 100);
    setv($('fProof'), 'https://example.com/dfd'); setv($('fCol'), 'proof'); $('cardForm').requestSubmit();
    P('own card reaches Proof pending', await until(() => cardByTitle('Draw the data flow').closest('.col').dataset.c === 'proof'));
    P('proof shown as a safe link', !!cardByTitle('Draw the data flow').querySelector('.pf a[rel~="noopener"][target="_blank"]'));
    P('Verify button disabled for the owner', cardByTitle('Draw the data flow').querySelector('.ver').disabled);
    cardByTitle('Draw the data flow').click(); await until(() => $('cardForm'));
    setv($('fCol'), 'done'); $('cardForm').requestSubmit();
    await until(() => /teammate/.test($('fWarn').textContent), 3000);
    P('owner cannot mark own card Done', $('dlg').open && /teammate/.test($('fWarn').textContent), $('fWarn').textContent);
    cancel('dlg');
    setv($('me'), 'p2');
    await until(() => !cardByTitle('Draw the data flow').querySelector('.ver').disabled);
    cardByTitle('Draw the data flow').querySelector('.ver').click();
    P('teammate verifies: card Done with stamp', await until(() => /Verified · Arch/i.test(cardByTitle('Draw the data flow').textContent) && synced()));

    // check-in
    await tab('goals');
    document.querySelector('[data-f="p1"]').click();
    await until(() => goalByTitle('Threat model'));
    P('goal lists its steps, one done', goalByTitle('Threat model').querySelectorAll('.steps li.done').length === 1 && goalByTitle('Threat model').querySelectorAll('.steps li').length === 2);
    goalByTitle('Threat model').querySelector('[data-checkin]').click();
    await until(() => $('checkinForm'));
    setv($('ciValue'), '3');
    document.querySelector('input[name="ciHealth"][value="risk"]').click();
    $('checkinForm').requestSubmit();
    P('check-in updates the panel', await until(() => goalByTitle('Threat model').textContent.includes('threats: 0 → 3 → 5 (60%)') && goalByTitle('Threat model').textContent.includes('At risk') && synced()));
    all = await rows();
    const g2 = all.find(r => r.path === 'g/' + gid);
    P('server stored current value, health and check-in date', g2 && g2.data.mc === 3 && g2.data.hl === 1 && g2.data.ck === TODAY, g2 && JSON.stringify(g2.data));

    // submit proof; the owner cannot verify, a teammate can
    goalByTitle('Threat model').querySelector('[data-submit]').click();
    await until(() => $('goalForm'));
    P('submit opens the goal with a proof hint', /proof/i.test($('gWarn').textContent) && $('gStatus').value === 'proof', $('gWarn').textContent);
    setv($('gProof'), 'https://example.com/threat-model'); $('goalForm').requestSubmit();
    P('goal moves to proof pending', await until(() => /proof pending/i.test(goalByTitle('Threat model').textContent) && synced()));
    setv($('me'), 'p1');
    P('owner cannot verify own goal', await until(() => goalByTitle('Threat model').querySelector('[data-verify]').disabled));
    setv($('me'), 'p2');
    await until(() => !goalByTitle('Threat model').querySelector('[data-verify]').disabled);
    goalByTitle('Threat model').querySelector('[data-verify]').click();
    P('verified goal leaves Now', await until(() => !goalByTitle('Threat model') && synced()));
    const fin = document.querySelector(`[data-finished="${gid}"]`);
    P('record lists it, verified by Arch, in time', !!fin && fin.textContent.includes('verified by Arch') && fin.textContent.includes('in time'), fin && fin.textContent);
    P('record counts 1 done, 1/1 on time', /^1done1\/1on time/.test(qa('#sgRecord .stats div').map(d => d.textContent).join('')), qa('#sgRecord .stats div').map(d => d.textContent).join('|'));
    all = await rows();
    const g3 = all.find(r => r.path === 'g/' + gid);
    P('server stored the verified goal, health dropped', g3.data.s === 2 && g3.data.v === 2 && g3.data.d === TODAY && !('hl' in g3.data), JSON.stringify(g3.data));

    // discard a draft: it is deleted on the server
    $('newDraft').click(); await until(() => $('gbTyped')); $('gbTyped').click(); await until(() => $('dTitle'));
    setv($('dTitle'), 'Scrap this idea');
    await until(() => $('draftState').textContent === 'Draft saved' && synced());
    all = await rows();
    const scrap = all.find(r => live(r) && r.path.startsWith('g/') && r.data.t === 'Scrap this idea');
    P('second draft saved', !!scrap);
    $('discardDraft').click(); await sleep(200); $('discardDraft').click();
    P('discard removes the draft', await until(() => !$('draftForm') && !document.querySelector('[data-draft]') && synced()));
    all = await rows();
    P('server deleted it', scrap && !live(all.find(r => r.path === scrap.path)));

    // skills and the map react to the done goal; drafts and skills follow the person
    await tab('skills');
    P('skill library marks threat modeling proven for Momon', await until(() => document.querySelector('[data-skill="w-tm"]').classList.contains('owned')));
    P('route suggests next steps', qa('#trail li.rec').length === 3, qa('#trail li.rec').length);
    await tab('map');
    P('map draws the skill graph', await until(() => qa('.react-flow__node').length > 20), qa('.react-flow__node').length);
    P('map shows proven, suggested and goal nodes', !!document.querySelector('.mnode.owned') && !!document.querySelector('.mnode.rec') && !!document.querySelector('.mnode.goal'));
    P('map draws edges', await until(() => qa('.react-flow__edge').length > 10, 20000), qa('.react-flow__edge').length);
    // topic tree with progress: Momon proves authentication vs authorization (seeded from another device)
    await api('board_save', { p_tok: tok2, p_items: [['g/tz1', { t: 'AuthN vs AuthZ note', o: 1, s: 2, p: 'shown', v: 2, d: TODAY, k: ['i-authz'] }]] });
    $('mapTree').click();
    const tnode = id => document.querySelector(`.react-flow__node[data-id="s:${id}"] .mnode`);
    P('topic tree: a skill Momon proved shows as proven, with the first dot (Momon) filled', await until(() => tnode('i-authz')?.classList.contains('owned'), 60000)
      && tnode('i-authz').querySelector('.dots i').classList.contains('owned') && !tnode('i-authz').querySelectorAll('.dots i')[1].classList.contains('owned'));
    P('...what builds only on it is ready, what also needs HTTP is not', tnode('i-rbac').classList.contains('next') && tnode('i-oauth').classList.contains('fog')
      && $('mapReady').textContent.includes('Roles and permissions: RBAC and ABAC'));
    tnode('i-oauth').click();
    P('clicking a tree skill opens its drawer', await until(() => $('skillDrawer') && $('skillDrawer').textContent.includes('OAuth 2.0: delegated access')));
    document.querySelector('#skillDrawer .close').click();
    await api('board_save', { p_tok: tok2, p_items: [['g/tz1', null]] });
    await until(() => tnode('i-authz') && !tnode('i-authz').classList.contains('owned'), 60000);
    $('mapRoute').click();

    // skill drawer: "draft a goal" opens the formulator with the skill picked (a skill off Momon's
    // route has no blocks, so it opens the typed form)
    await tab('skills');
    document.querySelector('[data-skill="s-ssh"]').click();
    P('skill drawer opens', await until(() => $('skillDrawer')));
    const links = qa('#skillDrawer a');
    P('drawer resources are safe https links', links.length >= 2 && links.every(a => a.href.startsWith('https://') && a.rel.includes('noopener') && a.target === '_blank'));
    $('makeGoal').click();
    P('drawer opens a draft with the skill picked', await until(() => $('draftForm') && document.querySelector('#draftForm [data-pick="s-ssh"][aria-pressed="true"]') && $('dTitle').value === ''));
    btn('draftForm', 'Close').click();
    P('an unnamed draft closes without saving', await until(() => !$('draftForm')) && (await rows()).filter(r => live(r) && r.path.startsWith('g/')).length === 1);
    await tab('skills');
    document.querySelector('[data-skill="w-top10"]').click(); await until(() => $('skillDrawer'));
    $('makeGoal').click();
    P('a route skill opens the builder with the skill picked', await until(() => $('builder') && document.querySelector('#builder [data-level="lead"]')
      && document.querySelector('#builder [data-row="skill"] .gb-sum')?.textContent === 'OWASP Top 10'));
    await until(() => $('draftState') && $('draftState').textContent === 'Draft saved' && synced());
    $('discardDraft').click(); await sleep(200); $('discardDraft').click();
    await until(() => !$('builder') && synced());

    // member card: a new goal for Baksas opens the goal builder (spec/short-goals/motivation.md)
    document.querySelector('[data-mbuild="p3"]').click();
    P('member card opens the goal builder for Baksas', await until(() => $('builder') && $('builder').textContent.includes('Baksas') && document.querySelector('[data-sgp="p3"]').getAttribute('aria-pressed') === 'true'));
    const lv = () => document.querySelector('#builder [data-level]')?.dataset.level;
    const blk = id => document.querySelector(`#builder [data-block="${id}"]`);
    const savedB = async () => { await sleep(250); await until(() => $('draftState') && $('draftState').textContent === 'Draft saved' && synced()); await sleep(300); };
    const baksasGoals = async () => (await rows()).filter(r => live(r) && r.path.startsWith('g/') && r.data.o === 3);
    P('builder offers the next three route skills', JSON.stringify(qa('#builder [data-bskill]').map(x => x.dataset.bskill)) === '["s-ssh","s-firewall","s-patch"]' && lv() === 'skill',
      qa('#builder [data-bskill]').map(x => x.dataset.bskill).join());
    P('Start disabled and nothing saved before the first pick', $('gbStart').disabled && !(await baksasGoals()).length);
    $('gbAllSkills').click();
    P('"Show the whole route" lists all 18 route skills, Windows last', await until(() => qa('#builder [data-bskill]').length === 18) && qa('#builder [data-bskill]').at(-1).dataset.bskill === 's-windows');
    document.querySelector('[data-bskill="s-firewall"]').click();
    P('picking a skill opens "leads to"', await until(() => lv() === 'lead'), lv());
    await savedB();
    let bd = (await baksasGoals())[0];
    P('server: a draft for Baksas with the skill as first pick', bd && bd.data.s === 4 && JSON.stringify(bd.data.bl) === '["s-firewall"]' && JSON.stringify(bd.data.k) === '["s-firewall"]' && bd.data.t === 'Host firewall', bd && JSON.stringify(bd.data));
    const bid = bd ? bd.path.slice(2) : '';
    P('leads to: a bots block and an audit block naming both frameworks', !!blk('fw-bots') && !!blk('fw-audit') && blk('fw-audit').textContent.includes('ISO 27001 A.8.20 · SOC 2 CC6.6'));
    blk('fw-bots').click();
    await until(() => lv() === 'proof' && blk('fw-ports'));
    blk('fw-ports').click();
    P('a proof with numbers stays open with its slots', await until(() => $('gbA') && lv() === 'proof') && $('gbA').value === '6' && $('gbB').value === '2');
    document.querySelector('[data-dec="gbB"]').click();
    P('− lowers the after number and the line follows', await until(() => $('gbB').value === '1' && $('gbLine').textContent.includes('went from 6 to 1')), $('gbLine').textContent);
    $('gbNext').click();
    P('size offers the suggested box first', await until(() => lv() === 'size') && JSON.stringify(qa('#builder [data-bsize]').map(x => x.dataset.bsize)) === '["5","7"]');
    document.querySelector('[data-bsize="5"]').click();
    P('with the core picked, Start is enabled and the optional step is open', await until(() => !$('gbStart').disabled && lv() === 'step'));
    blk('fw-nmap').click();
    P('the map shows every pick and the whole sentence', await until(() => $('gbLine').textContent === 'Scanning bots see only the ports I meant to open on my lab server: open ports seen from outside went from 6 to 1. Written up in 5 days.'
      && qa('#builder .mm-node.set').length === 6), $('gbLine').textContent);
    P('the map draws a line to each node', qa('#builder .mm-lines line').length === 6, qa('#builder .mm-lines line').length);
    await savedB();
    bd = (await rows()).find(r => r.path === 'g/' + bid);
    P('server: picks, title, done-when, measure, due and step', bd && JSON.stringify(bd.data.bl) === '["s-firewall","fw-bots","fw-ports","fw-nmap"]' && bd.data.t === 'Firewall: open ports seen from outside 6 → 1'
      && bd.data.w.endsWith('Plus a half-page write-up.') && bd.data.ml === 'open ports from outside' && bd.data.mb === 6 && bd.data.mt === 1 && bd.data.u === plus(5)
      && JSON.stringify(bd.data.st) === '["Scan the lab server with Nmap from another machine and save the list"]', bd && JSON.stringify(bd.data));
    await tab('board'); await tab('goals');
    P('the built draft is listed after leaving the tab', await until(() => document.querySelector(`[data-draft="${bid}"]`)));
    document.querySelector(`[data-draft="${bid}"]`).click();
    P('it reopens in the builder with the same picks', await until(() => $('builder') && lv() === 'step' && blk('fw-nmap')?.getAttribute('aria-pressed') === 'true' && $('gbLine').textContent.includes('6 to 1')), lv());
    document.querySelector('[data-reopen="lead"]').click();
    await until(() => lv() === 'lead');
    blk('fw-audit').click();
    P('changing "leads to" keeps the proof and the step', await until(() => lv() === 'step' && $('gbLine').textContent.startsWith('I can show an auditor network security evidence') && $('gbLine').textContent.includes('6 to 1')), $('gbLine').textContent);
    document.querySelector('[data-reopen="skill"]').click();
    await until(() => lv() === 'skill');
    document.querySelector('[data-bskill="s-ssh"]').click();
    P('a new skill clears leads, proof and step but keeps the size', await until(() => lv() === 'lead' && document.querySelector('[data-row="proof"]').classList.contains('locked') && document.querySelector('[data-row="size"]').classList.contains('done')), lv());
    await savedB();
    bd = (await rows()).find(r => r.path === 'g/' + bid);
    P('server: only the new skill picked; measure, done-when and step gone', bd && JSON.stringify(bd.data.bl) === '["s-ssh"]' && bd.data.t === 'Harden SSH' && !('ml' in bd.data) && !('st' in bd.data) && !('w' in bd.data) && bd.data.u === plus(5), bd && JSON.stringify(bd.data));
    blk('ssh-bots').click(); await until(() => lv() === 'proof');
    blk('ssh-red').click(); await until(() => $('gbNext'));
    $('gbNext').click();
    P('size kept: straight to the optional step', await until(() => lv() === 'step' && !$('gbStart').disabled));
    blk('ssh-scan').click();
    P('Start names the step', await until(() => $('gbStart').textContent === 'Start goal with 1 step'), $('gbStart').textContent);
    $('gbStart').click();
    P('the started goal shows under Now with the built title', await until(() => goalByTitle('SSH: ssh-audit red findings 6 → 0') && !$('builder') && synced()));
    all = await rows();
    const gs = all.find(r => r.path === 'g/' + bid), sc = all.filter(r => live(r) && r.path.startsWith('c/') && r.data.gl === bid);
    P('server: active goal keeps its picks, starts today, due in 5 days', gs && !gs.data.s && gs.data.sd === TODAY && gs.data.u === plus(5) && JSON.stringify(gs.data.bl) === '["s-ssh","ssh-bots","ssh-red","ssh-scan"]'
      && gs.data.mb === 6 && gs.data.mt === 0 && !('st' in gs.data), gs && JSON.stringify(gs.data));
    P('...and the first step became a backlog card for Baksas', sc.length === 1 && sc[0].data.o === 3 && sc[0].data.k === 's-ssh' && sc[0].data.t === 'Run ssh-audit on the lab server and save the report', JSON.stringify(sc.map(r => r.data)));
    $('newDraft').click();
    P('with SSH under way, the builder suggests the next skills', await until(() => $('builder') && JSON.stringify(qa('#builder [data-bskill]').map(x => x.dataset.bskill)) === '["s-firewall","s-patch","s-sudo"]'),
      qa('#builder [data-bskill]').map(x => x.dataset.bskill).join());
    btn('builder', 'Close').click();
    await until(() => !$('builder'));

    // Arch builds with blocks too, in a style of their own: one skill offered, "Now I can …",
    // shown to a teammate; a done goal asks "Did you enjoy it?" (spec/short-goals/motivation.md §11)
    document.querySelector('[data-sgp="p2"]').click();
    await until(() => document.querySelector('[data-sgp="p2"]').getAttribute('aria-pressed') === 'true'); await sleep(100);
    $('newDraft').click();
    P('Arch gets the builder with only the next skill offered', await until(() => $('builder') && $('builder').textContent.includes('Arch'))
      && JSON.stringify(qa('#builder [data-bskill]').map(x => x.dataset.bskill)) === '["b-map"]', qa('#builder [data-bskill]').map(x => x.dataset.bskill).join());
    $('gbAllSkills').click();
    await until(() => qa('#builder [data-bskill]').length === 13);
    const ar = qa('#builder [data-bskill]').map(x => x.dataset.bskill);
    P("Arch's whole route: 13 skills, the CTF right after the shell", ar.length === 13 && ar.indexOf('b-ctf') === ar.indexOf('b-shell') + 1, ar.join());
    document.querySelector('[data-bskill="b-phishing"]').click();
    P('leads to: two "explain it to a friend" blocks', await until(() => lv() === 'lead' && blk('ph-link') && blk('ph-urgent'))
      && blk('ph-link').textContent.includes('Explain it to a friend') && !blk('ph-link').querySelector('.ctl'));
    blk('ph-link').click();
    await until(() => lv() === 'proof' && blk('ph-quiz'));
    P('proofs come with a show to a teammate', blk('ph-quiz').textContent.includes('Shown to a teammate in 5 minutes.') && !!blk('ph-spam'));
    blk('ph-quiz').click();
    P('the quiz proof opens with 5 → 8', await until(() => $('gbA') && $('gbA').value === '5' && $('gbB').value === '8'));
    $('gbNext').click();
    P('Arch sizes: 3 or 5 days', await until(() => lv() === 'size') && JSON.stringify(qa('#builder [data-bsize]').map(x => x.dataset.bsize)) === '["3","5"]');
    document.querySelector('[data-bsize="3"]').click();
    P('the centre reads "Now I can …"', await until(() => $('gbLine').textContent === 'Now I can explain the three things to check before clicking a link: my phishing quiz score went from 5 to 8 out of 8. Done in 3 days.'), $('gbLine').textContent);
    await savedB();
    let ad = (await rows()).find(r => live(r) && r.path.startsWith('g/') && r.data.o === 2 && r.data.s === 4);
    P('server: Arch\'s picks, a done-when with the show, due in 3 days', ad && JSON.stringify(ad.data.bl) === '["b-phishing","ph-link","ph-quiz"]' && ad.data.w.endsWith('Shown to a teammate in 5 minutes.')
      && ad.data.mb === 5 && ad.data.mt === 8 && ad.data.u === plus(3), ad && JSON.stringify(ad.data));
    const aid = ad ? ad.path.slice(2) : '';
    $('gbStart').click();
    P('Arch\'s goal starts', await until(() => goalByTitle('Phishing quiz: score 5 → 8 of 8') && !$('builder') && synced()));
    goalByTitle('Phishing quiz').querySelector('[data-submit]').click();
    await until(() => $('goalForm'));
    setv($('gProof'), 'Shown to Momon on a call, quiz result on screen'); $('goalForm').requestSubmit();
    await until(() => /proof pending/i.test(goalByTitle('Phishing quiz').textContent) && synced());
    setv($('me'), 'p1');
    await until(() => !goalByTitle('Phishing quiz').querySelector('[data-verify]').disabled);
    goalByTitle('Phishing quiz').querySelector('[data-verify]').click();
    P('verified by Momon, it moves to the record', await until(() => !goalByTitle('Phishing quiz') && document.querySelector(`[data-finished="${aid}"]`) && synced()));
    const finA = () => document.querySelector(`[data-finished="${aid}"]`);
    P('on Momon\'s device there is no question and no answer yet', !finA().querySelector('[data-funask]') && !finA().querySelector('[data-funtag]'));
    setv($('me'), 'p2');
    P('on Arch\'s device the record asks "Did you enjoy it?"', await until(() => finA().querySelector('[data-funask]')) && qa('[data-fun]', finA()).map(x => x.textContent).join('|') === 'Liked it|Not sure|Not for me',
      qa('[data-fun]', finA()).map(x => x.textContent).join('|'));
    finA().querySelector('[data-fun="liked"]').click();
    P('the answer is saved on the done goal', await until(() => finA().querySelector('[data-fun="liked"][aria-pressed="true"]') && synced()) && (await rows()).find(r => r.path === 'g/' + aid)?.data.fn === 1);
    setv($('me'), 'p1');
    P('others see the answer', await until(() => finA().querySelector('[data-funtag]')?.textContent === 'Liked it'));
    $('newDraft').click();
    P('the builder reminds Arch what they liked', await until(() => $('gbLiked') && $('gbLiked').textContent === 'You liked: Spot a phishing message'), $('gbLiked') && $('gbLiked').textContent);
    btn('builder', 'Close').click();
    await until(() => !$('builder'));
    setv($('me'), 'p2');
    await until(() => finA().querySelector('[data-funask]'));
    finA().querySelector('[data-fun="not"]').click();
    P('pressing another answer changes it', await until(() => finA().querySelector('[data-fun="not"][aria-pressed="true"]') && synced()) && (await rows()).find(r => r.path === 'g/' + aid)?.data.fn === 3);
    document.querySelector('[data-sgp="p3"]').click();
    await until(() => document.querySelector('[data-sgp="p3"]').getAttribute('aria-pressed') === 'true');

    // Momon builds with blocks in a style of their own (spec/short-goals/motivation.md §12): code
    // proofs end in a pull request, lab proofs in a write-up; "Type it myself" hands the draft over.
    setv($('me'), 'p1');
    document.querySelector('[data-sgp="p1"]').click();
    await until(() => document.querySelector('[data-sgp="p1"]').getAttribute('aria-pressed') === 'true'); await sleep(100);
    $('newDraft').click();
    P('with threat modeling proven, Momon is offered the next three', await until(() => $('builder') && JSON.stringify(qa('#builder [data-bskill]').map(x => x.dataset.bskill)) === '["w-top10","w-proxy","d-secrets"]'),
      qa('#builder [data-bskill]').map(x => x.dataset.bskill).join());
    document.querySelector('[data-bskill="d-secrets"]').click();
    P('leads to: "Safer at work" and "AppSec portfolio"', await until(() => lv() === 'lead' && blk('sec-gate') && blk('sec-demo'))
      && blk('sec-gate').textContent.includes('Safer at work') && blk('sec-demo').textContent.includes('AppSec portfolio'));
    blk('sec-gate').click();
    await until(() => lv() === 'proof' && blk('sec-history'));
    P('a code proof ends in a pull request', blk('sec-history').textContent.includes('Merged in a pull request.') && !blk('sec-history').textContent.includes('+ '));
    blk('sec-history').click();
    await until(() => $('gbNext')); $('gbNext').click();
    P('Momon sizes: 7 or 10 days', await until(() => lv() === 'size') && JSON.stringify(qa('#builder [data-bsize]').map(x => x.dataset.bsize)) === '["7","10"]');
    document.querySelector('[data-bsize="7"]').click();
    P('the interview line ends "Shipped in 7 days."', await until(() => $('gbLine').textContent === "Leaked keys can't reach main in my repos: gitleaks findings in the history went from 3 to 0. Shipped in 7 days."), $('gbLine').textContent);
    document.querySelector('[data-reopen="skill"]').click(); await until(() => lv() === 'skill');
    document.querySelector('[data-bskill="w-proxy"]').click();
    await until(() => lv() === 'lead' && blk('proxy-replay')); blk('proxy-replay').click();
    await until(() => lv() === 'proof' && blk('proxy-juice')); blk('proxy-juice').click();
    await until(() => $('gbNext')); $('gbNext').click();
    P('a lab proof: the line ends "Written up in 7 days."', await until(() => $('gbLine').textContent.endsWith('went from 0 to 3. Written up in 7 days.')), $('gbLine').textContent);
    await savedB();
    const md = (await rows()).find(r => live(r) && r.path.startsWith('g/') && r.data.o === 1 && r.data.s === 4);
    P("server: the lab proof's done-when ends with the write-up", md && md.data.w.endsWith('Plus a half-page write-up.') && JSON.stringify(md.data.bl) === '["w-proxy","proxy-replay","proxy-juice"]' && md.data.u === plus(7),
      md && JSON.stringify(md.data));
    const mid = md ? md.path.slice(2) : '';
    $('gbTyped').click();
    P('"Type it myself" opens the typed form with the picks as text', await until(() => $('draftForm') && $('dTitle').value === 'Juice Shop challenges solved through the proxy 0 → 3' && $('dMt').value === '3'),
      $('dTitle') && $('dTitle').value);
    setv($('dDoneWhen'), 'Three Juice Shop challenges solved through Burp, with notes');
    await savedB();
    const mt = (await rows()).find(r => r.path === 'g/' + mid);
    P('editing it saves without the picks and without a conflict', $('draftState').textContent === 'Draft saved' && mt && !('bl' in mt.data) && mt.data.w === 'Three Juice Shop challenges solved through Burp, with notes',
      $('draftState').textContent + ' ' + (mt && JSON.stringify(mt.data)));
    P("no \"Did you enjoy it?\" on Momon's done goals", !!document.querySelector(`[data-finished="${gid}"]`) && !document.querySelector(`[data-finished="${gid}"] [data-funask]`));
    $('discardDraft').click(); await sleep(200); $('discardDraft').click();
    await until(() => !$('draftForm') && synced());
    setv($('me'), 'p2');
    document.querySelector('[data-sgp="p3"]').click();
    await until(() => document.querySelector('[data-sgp="p3"]').getAttribute('aria-pressed') === 'true');

    // a probe ends in a decision; "make it a goal" opens a draft linked to the probe
    await api('board_save', { p_tok: tok2, p_items: [['q/pr1', { t: 'Is PNPT the right first cert?', o: 1, h: 2 }]] });
    await tab('probes');
    document.querySelector('[data-f="p1"]').click();
    await until(() => document.querySelector('[data-probe="pr1"] [data-close-probe]'), 60000);
    document.querySelector('[data-probe="pr1"] [data-close-probe]').click();
    await until(() => $('probeForm'));
    $('qSave').click();
    P('closing a probe needs a finding and a decision', await until(() => /what you found/.test($('qWarn').textContent), 3000), $('qWarn').textContent);
    setv($('qFinding'), 'PNPT fits a developer best: practical and web-heavy');
    document.querySelector('input[name="qOutcome"][value="goal"]').click();
    $('probeForm').requestSubmit();
    P('outcome "goal" opens a draft named after the probe', await until(() => $('draftForm') && $('dTitle').value === 'Is PNPT the right first cert?'));
    P('probe draft saves itself', await until(() => $('draftState').textContent === 'Draft saved' && synced()));
    all = await rows();
    const pg = all.find(r => live(r) && r.path.startsWith('g/') && r.data.f === 'pr1'), pq = all.find(r => r.path === 'q/pr1');
    P('server links the draft to its probe', pg && pg.data.s === 4 && pq.data.s === 1 && pq.data.r === 1 && pq.data.f.startsWith('PNPT'), JSON.stringify([pg && pg.data, pq && pq.data]));
    $('discardDraft').click(); await sleep(200); $('discardDraft').click();
    await until(() => !$('draftForm') && synced());
    document.querySelector('[data-f="all"]').click();

    // spec/sync: no lost updates
    const bannerHas = (...xs) => $('banner') && xs.every(x => $('banner').textContent.includes(x));
    // 11. a check-in from an older copy cannot undo a teammate's verification
    const cfg = { t: 'Conflict goal', o: 1, w: 'A thing to show', u: plus(5), sd: TODAY };
    await api('board_save', { p_tok: tok2, p_items: [['g/cf1', cfg]] });
    document.querySelector('[data-f="p1"]').click();
    await tab('goals');
    await until(() => goalByTitle('Conflict goal'), 60000);
    goalByTitle('Conflict goal').querySelector('[data-checkin]').click();
    await until(() => $('checkinForm'));
    await api('board_save', { p_tok: tok2, p_items: [['g/cf1', { ...cfg, s: 2, p: 'https://example.com/proof', v: 2, d: TODAY }]] });
    P('this page syncs the verification while the check-in is open', await until(() => !goalByTitle('Conflict goal') && document.querySelector('[data-finished="cf1"]'), 60000));
    document.querySelector('input[name="ciHealth"][value="blocked"]').click();
    $('checkinForm').requestSubmit();
    P('check-in from the older copy refused, banner names the goal', await until(() => bannerHas('Conflict goal', 'another device')), $('banner') && $('banner').textContent);
    let cf = (await rows()).find(r => r.path === 'g/cf1');
    P('server keeps the verification', cf.data.s === 2 && cf.data.v === 2 && !('hl' in cf.data), JSON.stringify(cf.data));
    P('page still shows the goal as done', await until(() => document.querySelector('[data-finished="cf1"]') && !goalByTitle('Conflict goal')));
    $('banner').click();

    // 13. a draft changed on another device while its form is open
    $('newDraft').click(); await until(() => $('gbTyped')); $('gbTyped').click(); await until(() => $('dTitle'));
    setv($('dTitle'), 'Shared draft');
    await until(() => $('draftState').textContent === 'Draft saved' && synced());
    const sd = (await rows()).find(r => live(r) && r.path.startsWith('g/') && r.data.t === 'Shared draft');
    await api('board_save', { p_tok: tok2, p_items: [[sd.path, { ...sd.data, t: 'Shared draft (other device)' }]] });
    setv($('dDoneWhen'), 'Typed here after the other change');
    P('draft form shows the conflict and offers a choice', await until(() => $('draftState').textContent === 'Changed on another device' && $('keepMine') && $('loadLatest')), $('draftState').textContent);
    P('the typed text stays in the form', $('dDoneWhen').value === 'Typed here after the other change' && $('dTitle').value === 'Shared draft');
    $('keepMine').click();
    P('Keep mine saves the form over the other version', await until(() => $('draftState').textContent === 'Draft saved' && synced()), $('draftState').textContent);
    let sdr = (await rows()).find(r => r.path === sd.path);
    P('server holds the form\'s text', sdr.data.t === 'Shared draft' && sdr.data.w === 'Typed here after the other change', JSON.stringify(sdr.data));
    await api('board_save', { p_tok: tok2, p_items: [[sd.path, { ...sdr.data, t: 'Renamed elsewhere' }]] });
    setv($('dTitle'), 'Shared draft v2');
    P('a second change elsewhere is caught too', await until(() => $('draftState').textContent === 'Changed on another device'), $('draftState').textContent);
    await until(() => document.querySelector(`[data-draft="${sd.path.slice(2)}"]`)?.textContent === 'Renamed elsewhere', 60000);
    $('loadLatest').click();
    P('Load latest shows the other version', await until(() => $('dTitle') && $('dTitle').value === 'Renamed elsewhere' && $('draftState').textContent === 'Draft saved'), $('dTitle') && $('dTitle').value);
    sdr = (await rows()).find(r => r.path === sd.path);
    P('nothing from the abandoned form was saved', sdr.data.t === 'Renamed elsewhere', JSON.stringify(sdr.data));
    $('banner')?.click();
    $('discardDraft').click(); await sleep(200); $('discardDraft').click();
    await until(() => !$('draftForm') && synced());
    document.querySelector('[data-f="all"]').click();

    // 14. a card deleted on another device while it is open here
    await api('board_save', { p_tok: tok2, p_items: [['c/cd1', { t: 'Gone card', o: 1 }]] });
    await tab('board');
    await until(() => cardByTitle('Gone card'), 60000);
    cardByTitle('Gone card').click(); await until(() => $('cardForm'));
    await api('board_save', { p_tok: tok2, p_items: [['c/cd1', null]] });
    setv($('fTitle'), 'Gone card, edited'); $('cardForm').requestSubmit();
    P('editing a card deleted elsewhere: refused as deleted', await until(() => bannerHas('Gone card', 'deleted on another device')), $('banner') && $('banner').textContent);
    P('the card stays deleted, here and on the server', await until(() => !cardByTitle('Gone card') && !cardByTitle('Gone card, edited'))
      && !live((await rows()).find(r => r.path === 'c/cd1')));
    $('banner').click();

    // another device: add, change and delete; this page picks it up through delta sync
    await tab('board');
    await api('board_save', { p_tok: tok2, p_items: [['c/remote1', { t: 'Added on another device', o: 3 }]] });
    P('item from another device arrives', await until(() => cardByTitle('Added on another device'), 60000));
    await api('board_save', { p_tok: tok2, p_items: [['c/remote1', { t: 'Changed on another device', o: 3 }]] });
    P('change from another device arrives', await until(() => cardByTitle('Changed on another device'), 60000));
    await api('board_save', { p_tok: tok2, p_items: [['c/remote1', null]] });
    P('deletion from another device arrives', await until(() => !cardByTitle('Changed on another device'), 60000));

    // learning stack: capability tick stored as a bit
    await api('board_save', { p_tok: tok2, p_items: [['t/x1', { n: 'Burp Suite', o: 1, k: 'w-proxy', c: ['I can intercept', 'I can replay'] }]] });
    await tab('learn');
    P('learning stack shows the technology', await until(() => qa('.tb').length === 1, 60000));
    // 12. two quick saves of the same item from this device do not conflict with each other
    qa('.tb .caps input')[0].click(); await sleep(30); qa('.tb .caps input')[1].click();
    await until(() => synced()); await sleep(600);
    const t = (await rows()).find(r => r.path === 't/x1').data;
    P('two quick ticks both stored (bits 1 + 2)', t.d === 3, JSON.stringify(t));
    P('...without a conflict', !$('banner'), $('banner') && $('banner').textContent);

    // cleaning and escaping
    await tab('board'); $('addCard').click(); await until(() => $('cardForm'));
    setv($('fTitle'), 'Line one' + String.fromCharCode(0x202e) + ' evil' + String.fromCharCode(7)); $('cardForm').requestSubmit();
    P('invisible and control characters stripped', await until(() => cardByTitle('Line one evil')));
    $('addCard').click(); await until(() => $('cardForm'));
    setv($('fTitle'), '<img src=x onerror=alert(1)>'); $('cardForm').requestSubmit();
    await until(() => cardByTitle('<img src=x onerror=alert(1)>'));
    P('HTML in a title stays text', !!cardByTitle('<img src=x onerror=alert(1)>') && !document.querySelector('.card img'));

    // retro and sprint rollover
    await tab('retro');
    const f = document.querySelector('form[data-rk="keep"]');
    setv(f.querySelector('input'), 'Pairing on Fridays'); f.requestSubmit();
    P('retro note added', await until(() => $('retro').textContent.includes('Pairing on Fridays') && synced()));
    $('nextSprint').click(); await sleep(200); $('nextSprint').click();
    await tab('board');
    P('next sprint archives Done cards', await until(() => $('sprintName').textContent.startsWith('Sprint 2') && !cardByTitle('Draw the data flow') && synced()));
    $('arch').click();
    P('past-sprint cards can be shown', await until(() => cardByTitle('Draw the data flow') && cardByTitle('Draw the data flow').classList.contains('arch')));
    $('arch').click();
    await tab('retro');
    P('retro history keeps sprint 1', $('retroSel').options.length === 2);

    // search
    await tab('board');
    setv($('q'), 'line one');
    P('search filters the board', await until(() => qa('.card').length === 1), qa('.card').length);
    setv($('q'), '');

    // languages: Russian everywhere, kept on the device, English back
    document.querySelector('[data-lang="ru"]').click();
    P('Russian switches the tabs', await until(() => document.querySelector('[data-tab="goals"]').textContent === 'Короткие цели'), document.querySelector('[data-tab="goals"]').textContent);
    P('language kept on the device and set on <html>', localStorage.getItem('opsLang') === 'ru' && document.documentElement.lang === 'ru');
    P('sync status in Russian', await until(() => $('sync').textContent === 'Синхронизировано'), $('sync').textContent);
    await tab('skills');
    P('skill library in Russian', document.querySelector('[data-skill="w-tm"]').textContent.includes('Моделирование угроз'), document.querySelector('[data-skill="w-tm"]').textContent);
    await tab('goals');
    P('short goals tab in Russian', /Короткие цели/.test($('shortGoals').textContent) && /Черновики/.test($('shortGoals').textContent));
    document.querySelector('[data-sgp="p3"]').click();
    await until(() => document.querySelector('[data-sgp="p3"]').getAttribute('aria-pressed') === 'true'); await sleep(100);
    $('newDraft').click();
    await until(() => document.querySelector('#builder [data-bskill="s-firewall"]'));
    document.querySelector('#builder [data-bskill="s-firewall"]').click();
    P('goal builder, blocks and line in Russian', await until(() => $('builder').textContent.includes('Собираем цель для Baksas') && document.querySelector('#builder [data-block="fw-bots"]')?.textContent.includes('Боты отскакивают')
      && $('gbLine').textContent.startsWith('Межсетевой экран хоста')), $('builder') && $('builder').textContent.slice(0, 160));
    P('no raw keys on screen', !/\b(sg|gb|tab|app|rec|common|status|col|state)\.[a-z]+[A-Z.]?/.test(document.body.innerText), (document.body.innerText.match(/\b(sg|gb|tab|app|rec|common|status|col|state)\.[a-zA-Z.]+/) || [''])[0]);
    await until(() => $('draftState') && $('draftState').textContent === 'Черновик сохранён' && synced(), 10000);
    $('discardDraft').click(); await sleep(200); $('discardDraft').click();
    await until(() => !$('builder') && synced());
    document.querySelector('[data-lang="en"]').click();
    P('English comes back', await until(() => document.querySelector('[data-tab="goals"]').textContent === 'Short goals') && localStorage.getItem('opsLang') === 'en');

    // idle traffic
    await sleep(45000);
    out.push('INFO traffic: ' + JSON.stringify(await (await fetch('/stats')).json()));

    // three places at a time (spec/sign-in): this page and tok2 hold two
    const PW = 'correct horse battery staple';
    const raw = async (fn, b) => { const r = await fetch('/rest/v1/rpc/' + fn, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: 'x' }, body: JSON.stringify(b) }); return { ok: r.ok, text: await r.text() }; };
    const alive = async tk => (await raw('board_sync', { p_tok: tk, p_since: 0 })).ok;
    const tok3 = await api('board_login', { p_pw: PW, p_remember: false });
    const fourth = await raw('board_login', { p_pw: PW, p_remember: false });
    P('a fourth sign-in is refused while three are signed in', /^[0-9a-f]{48}$/.test(tok3) && !fourth.ok && fourth.text.includes('all places taken'), fourth.text);
    $('othersBtn').click();
    P('sign out other devices asks once more', await until(() => $('othersBtn').textContent === 'Sign out all other devices?', 5000), $('othersBtn').textContent);
    $('othersBtn').click();
    P('...then signs the two others out and says how many', await until(() => bannerHas('Other devices signed out: 2.')), $('banner') && $('banner').textContent);
    P('...this page stays signed in and syncing', !$('gateForm') && await until(synced, 10000) && /^[0-9a-f]{48}$/.test(localStorage.getItem('opsTok')));
    P('...the other devices are signed out', !(await alive(tok2)) && !(await alive(tok3)));
    const tok4 = await api('board_login', { p_pw: PW, p_remember: false });

    // sign out
    $('lockBtn').click();
    P('sign out returns to the password screen and forgets the token', await until(() => $('gateForm') && !localStorage.getItem('opsTok')));
    P('other device session still valid', await alive(tok4));

    // the sign-in screen when all places are taken elsewhere
    const tok5 = await api('board_login', { p_pw: PW, p_remember: false }), tok6 = await api('board_login', { p_pw: PW, p_remember: false });
    setv($('gPw'), PW); $('gateForm').requestSubmit();
    P('sign-in screen says all places are taken', await until(() => $('gErr').textContent.startsWith('All places are taken: at most 3 devices')) && /^[0-9a-f]{48}$/.test(tok6), $('gErr').textContent);
    await api('board_logout', { p_tok: tok5 });
    $('gateForm').requestSubmit();
    P('after one device signs out, the same password signs in', await until(() => $('ops') && synced()));
  } catch (e) { out.push('ERROR ' + e.stack); }
  out.push('END'); show();
})();
