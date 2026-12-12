const out=[];const $=id=>document.getElementById(id);const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(f,ms=40000)=>{const t=Date.now();while(Date.now()-t<ms){try{if(f())return true}catch(e){}await sleep(150)}return false};
const api=async(fn,b)=>{const r=await fetch('/rest/v1/rpc/'+fn,{method:'POST',headers:{'Content-Type':'application/json',apikey:'x'},body:JSON.stringify(b)});const t=await r.text();return t?JSON.parse(t):null};
const card=id=>document.querySelector(`.card[data-id="${id}"]`);
const P=(name,cond,extra)=>out.push((cond?'PASS ':'FAIL ')+name+(extra!==undefined?'  -> '+extra:''));
(async()=>{try{
  localStorage.clear();sessionStorage.clear();
  P('starts on the password screen',document.body.classList.contains('locked'));
  $('gPw').value='wrong password 123';$('gateForm').requestSubmit();
  P('wrong password message',await until(()=>$('gErr').textContent==='Wrong password.'),$('gErr').textContent);
  $('gPw').value='correct horse battery staple';$('gRem').checked=true;$('gateForm').requestSubmit();
  P('unlocks with the right password',await until(()=>!document.body.classList.contains('locked')));
  P('session token kept, password not kept',/^[0-9a-f]{48}$/.test(localStorage.getItem('opsTok'))&&!JSON.stringify({...localStorage,...sessionStorage}).includes('horse'));
  P('asks who is using the device',$('wdlg').open);document.querySelector('[data-who="p1"]').click();
  P('offers starter content on an empty board',await until(()=>!$('seedBox').hidden));
  $('seedBtn').click();
  P('starter content loads (13 cards, 5 technologies)',await until(()=>document.querySelectorAll('.card').length===13&&$('sync').textContent==='Synced'),document.querySelectorAll('.card').length+' cards, '+$('sync').textContent);
  // move my own card to proof pending with a proof, then try to self-verify through the dialog
  card('y1').click();$('fProof').value='https://example.com/proof';$('fCol').value='proof';$('cardForm').requestSubmit();
  await until(()=>card('y1')&&card('y1').closest('.col').dataset.c==='proof');
  P('own card reaches Proof pending',card('y1').closest('.col').dataset.c==='proof');
  P('proof shown as a safe link',!!card('y1').querySelector('.pf a[rel~="noopener"][target="_blank"]'));
  P('Verify button disabled for the owner',card('y1').querySelector('.ver').disabled);
  card('y1').click();$('fCol').value='done';$('cardForm').requestSubmit();
  P('owner cannot mark own card Done',$('dlg').open&&/teammate has to verify/.test($('fWarn').textContent),$('fWarn').textContent);$('dlg').close();
  // teammate verifies
  $('me').value='p2';$('me').dispatchEvent(new Event('change'));
  card('y1').querySelector('.ver').click();
  await until(()=>card('y1').closest('.col').dataset.c==='done'&&$('sync').textContent==='Synced');
  P('teammate verifies: card Done with stamp',/VERIFIED · Arch/.test(card('y1').textContent));
  // second device: sign in separately and look at the server copy
  const tok2=await api('board_login',{p_pw:'correct horse battery staple',p_remember:false});
  const all=await api('board_sync',{p_tok:tok2,p_since:0});
  const y1=all.find(r=>r.path==='c/y1').data;
  P('server stored the verification compactly',y1.c===3&&y1.v===2&&y1.o===1&&!('title' in y1),JSON.stringify(y1));
  P('server holds 22 records',all.length===22,all.length);
  // second device edits a card; this page should pick it up through delta sync
  await api('board_save',{p_tok:tok2,p_items:[['c/y2',{...all.find(r=>r.path==='c/y2').data,t:'Changed on another device'}]]});
  P('change from another device arrives',await until(()=>card('y2')&&card('y2').textContent.includes('Changed on another device'),60000));
  await api('board_save',{p_tok:tok2,p_items:[['c/s1',null]]});
  P('deletion from another device arrives',await until(()=>!card('s1'),60000));
  // capability tick stored as a bit
  document.querySelector('[data-view]').hidden=true;$('q').value='';
  document.querySelector('[data-tab="learn"]').click();
  P('learning stack tab shows 5 blocks',document.querySelectorAll('.tb').length===5);
  document.querySelector('.caps input[data-cap="ygl"][data-i="1"]').click();
  await until(()=>$('sync').textContent==='Synced');await sleep(300);
  const t=(await api('board_sync',{p_tok:tok2,p_since:0})).find(r=>r.path==='t/ygl').data;
  P('second capability stored as bit value 2',t.d===2,JSON.stringify(t.d));
  // limits and cleaning in the UI
  P('title field limited to 100',$('fTitle').maxLength===100);
  card('y3').click();$('fTitle').value='Line one\u202e evil\u0007';$('cardForm').requestSubmit();
  await until(()=>card('y3').querySelector('.t').textContent==='Line one evil');
  P('invisible and control characters stripped',card('y3').querySelector('.t').textContent==='Line one evil',JSON.stringify(card('y3').querySelector('.t').textContent));
  card('y4').click();$('fTitle').value='<img src=x onerror=alert(1)>';$('cardForm').requestSubmit();
  await until(()=>card('y4').querySelector('.t').textContent.startsWith('<img'));
  P('HTML in a title stays text',!card('y4').querySelector('img'));
  // retro + sprint rollover
  document.querySelector('[data-tab="retro"]').click();
  const f=document.querySelector('form[data-rk="keep"]');f.querySelector('input').value='Pairing on Fridays';f.requestSubmit();
  P('retro note added',await until(()=>$('rl-keep').textContent.includes('Pairing on Fridays')));
  $('nextSprint').click();$('nextSprint').click();
  P('next sprint archives Done cards',await until(()=>$('sprintName').textContent.startsWith('Sprint 2')&&!card('y1')&&$('sync').textContent==='Synced'));
  $('arch').click();P('past-sprint cards can be shown',!!card('y1')&&card('y1').classList.contains('arch'));
  P('retro history keeps sprint 1',$('retroSel').options.length===2);
  // search
  $('q').value='lynis';$('q').dispatchEvent(new Event('input'));
  P('search filters the board',document.querySelectorAll('.card').length===2,document.querySelectorAll('.card').length);
  $('q').value='';$('q').dispatchEvent(new Event('input'));
  // idle traffic
  await sleep(45000);
  const st=await (await fetch('/stats')).json();
  out.push('INFO traffic: '+JSON.stringify(st));
  // sign out
  $('lockBtn').click();await sleep(500);
  P('sign out returns to the password screen and forgets the token',document.body.classList.contains('locked')&&!localStorage.getItem('opsTok'));
  const after=await fetch('/rest/v1/rpc/board_sync',{method:'POST',headers:{'Content-Type':'application/json',apikey:'x'},body:JSON.stringify({p_tok:JSON.parse(JSON.stringify(tok2)),p_since:0})});
  P('other device session still valid',after.ok);
}catch(e){out.push('ERROR '+e.stack)}
const d=document.createElement('pre');d.id='RESULT';d.textContent=out.join('\n');document.body.appendChild(d);document.body.classList.remove('locked');
})();
