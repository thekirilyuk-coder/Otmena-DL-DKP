// Раскадровки вариантов перевода сделки в архив.
// Снимает шаги каждого варианта с index.html и собирает variant-N.png и variants-overview.png.
// Запуск из корня репозитория: node variants/build-boards.js  (нужен Playwright с Chromium)
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const OUT = process.argv[2] || __dirname;
const SHOTS = fs.mkdtempSync(path.join(os.tmpdir(), 'archive-shots-'));
fs.mkdirSync(OUT, { recursive: true });
const PAGE = pathToFileURL(path.join(__dirname, '..', 'index.html')).href;

const CLIP = {
  menu: { x: 300, y: 250, width: 800, height: 600 },
  popup: { x: 320, y: 115, width: 800, height: 600 },
  panel: { x: 640, y: 110, width: 800, height: 600 },
  result: { x: 0, y: 230, width: 1440, height: 600 }
};

const VARIANTS = [
  {
    n: 1, title: 'Поп-ап с причиной', desc: 'Сейчас в макете. Тип отказа выбирается в меню, причина — в поп-апе.',
    clicks: '4 клика · для лизингодателя 5 (лишний шаг «Смена статуса»)',
    pros: ['Привычный короткий поп-ап', 'Как в текущем макете'],
    cons: ['Нет комментария и «Другой причины»', 'У двух отказов разный путь'],
    steps: [
      { cap: '⋮ → «Отказ Клиента»', clip: 'menu', run: async p => { await p.click('#kebabBtn'); await p.hover('[data-refusal="Отказ Клиента"]'); } },
      { cap: 'Причина → «Перевести»', clip: 'popup', run: async p => { await p.click('[data-refusal="Отказ Клиента"]'); await p.click('text=Захотел другую машину'); await p.hover('[data-modal-archive]'); } },
      { cap: 'Стадия «Архив», событие в ленте', clip: 'result', run: async p => { await p.click('[data-modal-archive]'); } }
    ]
  },
  {
    n: 2, title: 'Форма в правой колонке', desc: 'Форма открывается вкладкой рядом с «Событиями», страница остается видна.',
    clicks: '4 клика · комментарий по желанию',
    pros: ['Документы и события видны при заполнении', 'Есть комментарий и «Другая причина»'],
    cons: ['Форма в узкой колонке', '«События» уходят на вторую вкладку'],
    steps: [
      { cap: '⋮ → «Отказ Клиента»', clip: 'menu', run: async p => { await p.click('#kebabBtn'); await p.hover('[data-refusal="Отказ Клиента"]'); } },
      { cap: 'Вкладка «Перевод в архив» справа', clip: 'panel', run: async p => {
        await p.click('[data-refusal="Отказ Клиента"]'); await p.waitForTimeout(300);
        await p.click('text=Поменялась стоимость авто'); await p.fill('[data-af-comment]', 'Клиент нашел предложение дешевле'); await p.hover('[data-af-submit]'); } },
      { cap: 'Вкладка закрылась, сделка в архиве', clip: 'result', run: async p => { await p.click('[data-af-submit]'); } }
    ]
  },
  {
    n: 3, title: 'Один поп-ап: кто и почему', desc: 'В меню один пункт. В окне сразу инициатор, причина и комментарий.',
    clicks: '4 клика для клиента, 5 для лизингодателя',
    pros: ['Все решения в одном окне', 'Инициатора можно поменять на ходу'],
    cons: ['Больше полей, чем нужно в типовом случае', 'Окно крупнее и тяжелее'],
    steps: [
      { cap: '⋮ → «Перевести в архив»', clip: 'menu', run: async p => { await p.click('#kebabBtn'); await p.hover('[data-archive-open]'); } },
      { cap: 'Кто отказался, причина, комментарий', clip: 'popup', run: async p => {
        await p.click('[data-archive-open]'); await p.click('[data-af-reason="Захотел другую машину"]'); await p.hover('[data-af-submit]'); } },
      { cap: 'Стадия «Архив», событие в ленте', clip: 'result', run: async p => { await p.click('[data-af-submit]'); } }
    ]
  },
  {
    n: 4, title: 'Быстро из меню + отмена', desc: 'Причина выбирается в подменю, сделка уходит в архив сразу.',
    clicks: '3 клика · без подтверждения',
    pros: ['Самый быстрый путь', 'Нет модальных окон'],
    cons: ['Легко ошибиться: защищает только 6-секундная отмена', 'Нет комментария'],
    steps: [
      { cap: '⋮ → «Отказ Клиента ›»', clip: 'menu', run: async p => { await p.click('#kebabBtn'); await p.hover('[data-sub="Отказ Клиента"]'); } },
      { cap: 'Причина в подменю', clip: 'menu', run: async p => { await p.click('[data-sub="Отказ Клиента"]'); await p.hover('[data-reason="Поменялась стоимость авто"]'); } },
      { cap: 'Сразу в архив, внизу «Отменить»', clip: 'result', run: async p => { await p.click('[data-reason="Поменялась стоимость авто"]'); } }
    ]
  }
];

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const img = f => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');

function variantHtml(v) {
  const steps = v.steps.map((s, i) => `
    ${i ? '<div class="arrow">→</div>' : ''}
    <figure class="step ${s.clip === 'result' ? 'is-wide' : ''}">
      <img src="${img(s.file)}" alt="">
      <figcaption><b>${i + 1}</b>${esc(s.cap)}</figcaption>
    </figure>`).join('');
  return `<section class="v">
    <header class="v__head">
      <span class="v__n">${v.n}</span>
      <div><h2>${esc(v.title)}</h2><p>${esc(v.desc)}</p></div>
      <span class="v__clicks">${esc(v.clicks)}</span>
    </header>
    <div class="v__steps">${steps}</div>
    <div class="v__pc">
      <div><span class="tag tag--plus">Плюсы</span>${v.pros.map(esc).join(' · ')}</div>
      <div><span class="tag tag--minus">Минусы</span>${v.cons.map(esc).join(' · ')}</div>
    </div>
  </section>`;
}

const CSS = `
  * { box-sizing: border-box; }
  body { margin: 0; padding: 40px; background: #f2f3f5; color: #333; font-family: Inter, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; font-size: 15px; line-height: 22px; width: max-content; }
  h1 { margin: 0 0 6px; font-size: 30px; line-height: 38px; }
  .sub { margin: 0 0 28px; color: #5e6570; font-size: 16px; }
  .v { background: #fff; border-radius: 24px; padding: 28px 32px; box-shadow: 0 2px 12px rgba(0,0,0,.05); }
  .v + .v { margin-top: 28px; }
  .v__head { display: flex; align-items: center; gap: 16px; }
  .v__n { flex: none; width: 44px; height: 44px; border-radius: 12px; background: #ffdd2d; display: grid; place-items: center; font-size: 22px; font-weight: 700; }
  .v__head h2 { margin: 0; font-size: 22px; line-height: 28px; }
  .v__head p { margin: 2px 0 0; color: #5e6570; }
  .v__clicks { margin-left: auto; padding: 6px 12px; border-radius: 10px; background: #f2f3f5; font-size: 14px; white-space: nowrap; }
  .v__steps { display: flex; align-items: center; gap: 14px; margin-top: 22px; }
  .step { margin: 0; flex: none; }
  .step img { display: block; height: 330px; border-radius: 12px; border: 1px solid #e3e5e8; }
  .step figcaption { display: flex; align-items: center; gap: 8px; margin-top: 10px; font-size: 15px; }
  .step figcaption b { width: 24px; height: 24px; border-radius: 50%; background: #333; color: #fff; display: grid; place-items: center; font-size: 13px; }
  .arrow { flex: none; font-size: 28px; color: #8c9199; margin-bottom: 34px; }
  .v__pc { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-top: 20px; padding-top: 18px; border-top: 1px solid #e3e5e8; }
  .tag { display: inline-block; margin-right: 10px; padding: 0 8px; border-radius: 8px; font-size: 13px; font-weight: 600; }
  .tag--plus { background: #daf1dd; }
  .tag--minus { background: #fde0e0; }
`;

const page = (title, body) => `<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><style>${CSS}</style></head><body>${title}${body}</body></html>`;

(async () => {
  const browser = await chromium.launch();
  for (const v of VARIANTS) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 830 }, deviceScaleFactor: 2 });
    const p = await ctx.newPage();
    await p.goto(`${PAGE}#v${v.n}`);
    await p.addStyleTag({ content: '.variants { display: none !important; } .toast { display: none !important; } *, *::before, *::after { animation: none !important; transition: none !important; }' });
    await p.waitForTimeout(300);
    for (let i = 0; i < v.steps.length; i++) {
      const s = v.steps[i];
      await s.run(p);
      await p.waitForTimeout(350);
      s.file = path.join(SHOTS, `v${v.n}-${i + 1}.png`);
      await p.screenshot({ path: s.file, clip: CLIP[s.clip] });
    }
    await ctx.close();
  }

  const render = async (html, file) => {
    const ctx = await browser.newContext({ viewport: { width: 800, height: 600 }, deviceScaleFactor: 2 });
    const p = await ctx.newPage();
    await p.setContent(html, { waitUntil: 'load' });
    await p.screenshot({ path: file, fullPage: true });
    await ctx.close();
  };
  const head = '<h1>Перевод сделки в архив — варианты</h1><p class="sub">Сделка AAA00000899, стадия «Подготовка к передаче». Шаги слева направо.</p>';
  for (const v of VARIANTS) await render(page(head, variantHtml(v)), path.join(OUT, `variant-${v.n}.png`));
  await render(page(head, VARIANTS.map(variantHtml).join('')), path.join(OUT, 'variants-overview.png'));
  await browser.close();
  console.log('done');
})();
