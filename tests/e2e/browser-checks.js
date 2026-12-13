// Runs inside the built page (headless Chrome) and writes PASS/FAIL lines into <pre id="RESULT">.
// React owns the inputs, so values are set through the native setter plus an input/change event.
const out = [];
const $ = id => document.getElementById(id);
const qa = (s, root = document) => [...root.querySelectorAll(s)];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 40000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (f()) return true; } catch { /* not yet */ } await sleep(150); } return false; };
const P = (name, cond, extra) => out.push((cond ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  -> ' + extra : ''));
const api = async (fn, b) => { const r = await fetch('/rest/v1/rpc/' + fn, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: 'x' }, body: JSON.stringify(b) }); const t = await r.text(); return t ? JSON.parse(t) : null; };
function setv(el, v) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
}
const synced = () => $('sync') && $('sync').textContent === 'Synced';
const tab = async name => { const b = document.querySelector(`[data-tab="${name}"]`); b.click(); await until(() => b.getAttribute('aria-selected') === 'true', 5000); await sleep(100); };
const cardByTitle = t => qa('.card').find(c => c.querySelector('.t').textContent === t);
const goalByTitle = t => qa('[data-goal]').find(g => g.querySelector('h4').textContent.startsWith(t));
const cancel = id => qa('button', $(id)).find(b => b.textContent === 'Cancel').click();

(async () => {
  let tok2 = '';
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

    // starter board
    P('offers a starter board when empty', await until(() => $('seedBtn')));
    $('seedBtn').click();
    P('starter board loads and syncs', await until(() => !$('seedBox') && synced()));
    await tab('goals');
    P('9 starter goals and 6 probes shown', await until(() => qa('[data-goal]').length === 9 && qa('[data-probe]').length === 6), qa('[data-goal]').length + ' goals, ' + qa('[data-probe]').length + ' probes');
    tok2 = await api('board_login', { p_pw: 'correct horse battery staple', p_remember: false });
    let all = await api('board_sync', { p_tok: tok2, p_since: 0 });
    P('server holds 19 records (sprint, 3 members, 9 goals, 6 probes)', all.length === 19, all.length);
    const tm = all.find(r => r.path.startsWith('g/') && r.data.t.startsWith('Threat model'));
    P('goal stored compactly with library skill ids', tm && tm.data.o === 1 && JSON.stringify(tm.data.k) === '["w-tm"]' && !('title' in tm.data), tm && JSON.stringify(tm.data));
    const p3 = all.find(r => r.path === 'p/3');
    P('roles seeded right (Baksas is the sysadmin)', p3 && p3.data.r === 'System administrator' && p3.data.tr === 'blue', p3 && JSON.stringify(p3.data));

    // a card that works toward a goal
    await tab('board'); $('addCard').click();
    await until(() => $('cardForm'));
    setv($('fTitle'), 'Draw the data flow');
    const opt = qa('#fGoal option').find(o => o.textContent.startsWith('Threat model'));
    setv($('fGoal'), opt ? opt.value : ''); setv($('fSkill'), 'w-tm');
    P('title field limited to 100', $('fTitle').maxLength === 100);
    $('cardForm').requestSubmit();
    P('card created', await until(() => cardByTitle('Draw the data flow') && synced()));
    all = await api('board_sync', { p_tok: tok2, p_since: 0 });
    const c1 = all.find(r => r.path.startsWith('c/') && r.data.t === 'Draw the data flow');
    P('card stored with goal link and skill', c1 && c1.data.gl === tm.path.slice(2) && c1.data.k === 'w-tm' && c1.data.o === 1, c1 && JSON.stringify(c1.data));
    P('card shows its goal', cardByTitle('Draw the data flow').textContent.includes('Threat model'));

    // proof and verification on the board
    cardByTitle('Draw the data flow').click(); await until(() => $('cardForm'));
    setv($('fProof'), 'https://example.com/dfd'); setv($('fCol'), 'proof'); $('cardForm').requestSubmit();
    P('own card reaches Proof pending', await until(() => cardByTitle('Draw the data flow').closest('.col').dataset.c === 'proof'));
    P('proof shown as a safe link', !!cardByTitle('Draw the data flow').querySelector('.pf a[rel~="noopener"][target="_blank"]'));
    P('Verify button disabled for the owner', cardByTitle('Draw the data flow').querySelector('.ver').disabled);
    cardByTitle('Draw the data flow').click(); await until(() => $('cardForm'));
    setv($('fCol'), 'done'); $('cardForm').requestSubmit();
    await until(() => /teammate/.test($('fWarn').textContent), 3000);
    P('owner cannot mark own card Done', $('dlg').open && /teammate has to verify/.test($('fWarn').textContent), $('fWarn').textContent);
    cancel('dlg');
    setv($('me'), 'p2');
    await until(() => !cardByTitle('Draw the data flow').querySelector('.ver').disabled);
    cardByTitle('Draw the data flow').querySelector('.ver').click();
    P('teammate verifies: card Done with stamp', await until(() => /VERIFIED · Arch/.test(cardByTitle('Draw the data flow').textContent) && synced()));

    // goal: progress, proof, verification
    await tab('goals');
    await until(() => goalByTitle('Threat model'));
    P('goal shows its step progress', goalByTitle('Threat model').textContent.includes('1 of 1 steps done'));
    goalByTitle('Threat model').querySelector('[data-submit]').click();
    await until(() => $('goalForm'));
    setv($('gProof'), 'https://example.com/threat-model'); $('goalForm').requestSubmit();
    P('goal moves to proof pending', await until(() => goalByTitle('Threat model').textContent.includes('PROOF PENDING') && synced()));
    goalByTitle('Threat model').querySelector('[data-verify]').click();
    P('verified goal leaves the active list', await until(() => !goalByTitle('Threat model') && synced()));
    qa('[data-person="p1"] .linkish').find(b => b.textContent.startsWith('Show finished')).click();
    P('finished list shows it verified by Arch', await until(() => goalByTitle('Threat model') && goalByTitle('Threat model').textContent.includes('DONE · Arch')));
    all = await api('board_sync', { p_tok: tok2, p_since: 0 });
    const tm2 = all.find(r => r.path === tm.path);
    P('server stored the verified goal', tm2.data.s === 2 && tm2.data.v === 2 && /^\d{4}-\d{2}-\d{2}$/.test(tm2.data.d), JSON.stringify(tm2.data));

    // skills and the map react to the done goal
    document.querySelector('[data-f="p1"]').click();
    await tab('skills');
    P('skill library marks threat modeling proven for Momon', await until(() => document.querySelector('[data-skill="w-tm"]').classList.contains('owned')));
    P('route trail starts with a proven step', qa('#trail li')[0].classList.contains('owned'));
    P('route suggests next steps', qa('#trail li.rec').length === 3, qa('#trail li.rec').length);
    await tab('map');
    P('map draws the skill graph', await until(() => qa('.react-flow__node').length > 20), qa('.react-flow__node').length);
    P('map shows proven, suggested, goal and probe nodes', !!document.querySelector('.mnode.owned') && !!document.querySelector('.mnode.rec') && !!document.querySelector('.mnode.goal') && !!document.querySelector('.mnode.probe'));
    P('map draws edges', qa('.react-flow__edge').length > 10, qa('.react-flow__edge').length);

    // skill drawer
    await tab('skills');
    document.querySelector('[data-skill="w-proxy"]').click();
    P('skill drawer opens', await until(() => $('skillDrawer')));
    const links = qa('#skillDrawer a');
    P('drawer resources are safe https links', links.length >= 2 && links.every(a => a.href.startsWith('https://') && a.rel.includes('noopener') && a.target === '_blank'));
    $('makeGoal').click();
    P('"Make it a goal" prefills a goal', await until(() => $('goalForm') && $('gTitle').value === 'Intercepting proxy: Burp or ZAP'), $('gTitle') && $('gTitle').value);
    cancel('gdlg');

    // a probe ends in a decision; "make it a goal" links the new goal to the probe
    await tab('goals');
    await until(() => document.querySelector('[data-person="p1"] [data-close-probe]'));
    const probeEl = document.querySelector('[data-person="p1"] [data-probe]');
    const probeId = probeEl.dataset.probe;
    probeEl.querySelector('[data-close-probe]').click();
    await until(() => $('probeForm'));
    $('qSave').click();
    P('closing a probe needs a finding and a decision', await until(() => /what you found/.test($('qWarn').textContent), 3000), $('qWarn').textContent);
    setv($('qFinding'), 'PNPT fits a developer best: practical and web-heavy');
    document.querySelector('input[name="qOutcome"][value="goal"]').click();
    $('probeForm').requestSubmit();
    P('outcome "goal" opens a new goal', await until(() => $('goalForm') && /From the probe/.test($('gNotes').value)));
    setv($('gTitle'), 'Book the PNPT exam'); $('goalForm').requestSubmit();
    await until(() => goalByTitle('Book the PNPT exam') && synced());
    all = await api('board_sync', { p_tok: tok2, p_since: 0 });
    const pg = all.find(r => r.path.startsWith('g/') && r.data.t === 'Book the PNPT exam'), pq = all.find(r => r.path === 'q/' + probeId);
    P('server links the goal to its probe', pg && pg.data.f === probeId && pq.data.s === 1 && pq.data.r === 1 && pq.data.f.startsWith('PNPT'), JSON.stringify([pg && pg.data, pq && pq.data]));
    document.querySelector('[data-f="all"]').click();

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
    qa('.tb .caps input')[1].click();
    await until(() => synced()); await sleep(400);
    const t = (await api('board_sync', { p_tok: tok2, p_since: 0 })).find(r => r.path === 't/x1').data;
    P('second capability stored as bit value 2', t.d === 2, JSON.stringify(t));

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

    // idle traffic
    await sleep(45000);
    out.push('INFO traffic: ' + JSON.stringify(await (await fetch('/stats')).json()));

    // sign out
    $('lockBtn').click();
    P('sign out returns to the password screen and forgets the token', await until(() => $('gateForm') && !localStorage.getItem('opsTok')));
    const after = await fetch('/rest/v1/rpc/board_sync', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: 'x' }, body: JSON.stringify({ p_tok: tok2, p_since: 0 }) });
    P('other device session still valid', after.ok);
  } catch (e) { out.push('ERROR ' + e.stack); }
  const d = document.createElement('pre'); d.id = 'RESULT'; d.textContent = out.join('\n'); document.body.appendChild(d);
})();
