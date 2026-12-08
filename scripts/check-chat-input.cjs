// 커밋 전 자동 점검: 로그인한 채팅 화면(휴대폰 크기)에서 아래 입력창이 보이는지, 스크립트 오류가 없는지.
// 실행: node scripts/check-chat-input.cjs   (git pre-commit 훅이 자동 실행)
const path = require('path');
let pw;
try { pw = require('playwright-core'); } catch (e) { pw = require('C:/dev/look/node_modules/playwright-core'); }
const { chromium, devices } = pw;
const file = require('url').pathToFileURL(path.resolve(__dirname, '..', 'index.html')).href;

(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  let fail = [];
  const kst = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  const longText = '오늘은 차분하게 흐름을 지켜보는 날이에요. '.repeat(40);
  const cardRow = { date: kst, keyword: '균형', summary: '서두르지 않으면 길이 보여요', content: longText, caution: '충동적인 지출', recommendation: '산책과 정리' };
  // 오늘의 운세 카드(긴 글)가 있는 상태 + 없는 상태, 작은 폰 포함
  for (const [dev, withCard] of [['iPhone SE', true], ['Galaxy S9+', true], ['iPhone 13', true], ['Galaxy S9+', false]]) {
    const c = await b.newContext({ ...devices[dev] });
    await c.addInitScript(() => { try { localStorage.setItem('memox_push_asked', '1'); localStorage.setItem('pwa_banner_shown', '1'); } catch (e) {} });
    const p = await c.newPage();
    const errs = [];
    p.on('pageerror', e => errs.push(e.message));
    await p.route(/daily-fortune\?action=cache-get/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ row: withCard ? cardRow : null }) }));
    await p.route(/fortuna-silk(?!.*cache-get)|supabase\.co|workers\.dev/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: '[]' }));
    await p.goto(file, { waitUntil: 'load' });
    await p.waitForTimeout(1500);
    await p.evaluate(() => {
      currentUser = { id: '00000000-0000-0000-0000-000000000001' };
      applyProfile({ id: currentUser.id, name: '점검', birth_date: '1983-03-20', birth_time: '23:30', gender: 'M', saju_data: {}, astro_data: {} });
    });
    await p.waitForTimeout(4000);
    const check = () => p.evaluate(() => {
      const q = document.getElementById('qpanel'), i = document.getElementById('chatInput'), s = document.getElementById('sendBtn');
      if (!q || !i || !s) return 'qpanel/chatInput/sendBtn 없음';
      const r = q.getBoundingClientRect();
      if (getComputedStyle(q).display === 'none' || r.height < 20) return '입력창이 숨겨짐';
      if (r.bottom > innerHeight + 4 || r.top < 0) return '입력창이 화면 밖 (bottom ' + Math.round(r.bottom) + ' / 화면 ' + innerHeight + ')';
      // 다른 것이 입력창·전송 단추 위를 덮고 있지 않은지 (예: 오늘의 운세 카드가 넘쳐서 덮음)
      for (const el of [i, s]) {
        const b = el.getBoundingClientRect();
        const top = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
        if (!top || !(top === el || el.contains(top) || top.contains(el))) {
          if (top && top.closest && top.closest('.partner-overlay,.modal-overlay,[role=dialog]')) continue; // 잠깐 뜨는 안내창은 제외
          return (el.id) + ' 위를 다른 것이 덮음: ' + (top ? (top.id || top.className || top.tagName) : 'null');
        }
      }
      return '';
    });
    let msg = await check();
    if (msg) fail.push(dev + (withCard ? ' 운세카드' : '') + ': ' + msg);
    // 높이가 잘못 박힌 상황을 일부러 만들고 지킴이가 복구하는지
    await p.evaluate(() => { const w = document.getElementById('screenChat'); w.style.height = (innerHeight + 300) + 'px'; w.style.maxHeight = w.style.height; });
    await p.waitForTimeout(2000);
    msg = await check();
    if (msg) fail.push(dev + ' (높이 틀어짐 복구): ' + msg);
    if (errs.length) fail.push(dev + ' 스크립트 오류: ' + errs.join(' | ').slice(0, 300));
    await c.close();
  }
  await b.close();
  if (fail.length) { console.error('[입력창 점검 실패]\n' + fail.join('\n')); process.exit(1); }
  console.log('[입력창 점검 통과] 휴대폰 3종(운세카드 긴 글 포함)에서 입력창 보임·안 덮임, 오류 없음, 높이 틀어짐 복구됨');
})().catch(e => { console.error('[입력창 점검 실행 오류]', e.message); process.exit(1); });
