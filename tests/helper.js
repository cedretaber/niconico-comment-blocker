'use strict';
// 動画ページを模したページにスクリプトを読み込ませ、実際のブラウザで動かすための共通処理。
// 通信はすべて差し替えるため、ニコニコ動画にはアクセスしない。

const fs = require('node:fs');
const path = require('node:path');
const { before, after } = require('node:test');
const { chromium } = require('playwright');

// 環境変数SCRIPTで、過去の版など別のファイルを対象にできる
const scriptPath = process.env.SCRIPT ||
    path.join(__dirname, '../tampermonkey/niconico_comment_block.user.js');
const script = fs.readFileSync(scriptPath, 'utf8');

const API = 'https://public.nvcomment.nicovideo.jp/v1/threads';
const USERS_KEY = 'niconico_blocked_users';
const DETAILS_KEY = 'niconico_blocked_user_details';
const CORS = { 'access-control-allow-origin': '*' };

let browser;
before(async () => { browser = await chromium.launch(); });
after(() => browser?.close());

function comment(no, userId, postedAt = '2025-01-01T09:00:00+09:00') {
    return { no, userId, body: `本文${no}`, postedAt };
}

function thread(id, fork, ...comments) {
    return { id, fork, commentCount: comments.length, comments };
}

// コメント詳細パネル。実際のページから、スクリプトが参照する部分だけを写したもの
function panelHtml({ no = 1, fork, time } = {}) {
    const timeHtml = time ? `<p>書込日時：<time datetime="${time}">日時</time></p>` : '';
    const reportHtml = fork
        ? `<a href="https://www.nicovideo.jp/abuse_report/sm1/comment?commentNumber=${no}&amp;commentBody=x&amp;fork=${fork}">コメントを通報</a>`
        : '';
    return `<div>${timeHtml}<p>コメント番号：${no}</p></div>
        <div><button>再生時間（00:00）に移動</button>${reportHtml}</div>`;
}

// store: 事前のlocalStorage / panel: 表示するパネル / api: コメント取得APIの応答
async function withPage({ store = {}, panel, api = { json: { data: { threads: [] } } } }, run) {
    const context = await browser.newContext();
    try {
        const page = await context.newPage();
        const alerts = [];
        const errors = [];
        page.on('dialog', dialog => {
            alerts.push(dialog.message());
            return dialog.accept();
        });
        page.on('pageerror', error => errors.push(String(error)));
        page.on('console', message => {
            if (message.type() === 'error' && message.text().includes('[Niconico Block]')) {
                errors.push(message.text());
            }
        });

        await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.pathname === '/v1/threads') {
                return route.fulfill({ ...api, headers: CORS });
            }
            if (url.pathname.startsWith('/v1/threads/')) {
                return route.fulfill({ json: { data: { nicoruId: '9' } }, headers: CORS });
            }
            return route.fulfill({
                contentType: 'text/html; charset=utf-8',
                body: `<body>${panelHtml(panel)}</body>`
            });
        });
        await page.addInitScript(initial => {
            // 再読み込みで元に戻さないよう、最初の1回だけ設定する
            if (!sessionStorage.initialized) {
                sessionStorage.initialized = '1';
                Object.assign(localStorage, initial);
            }
        }, store);
        await page.addInitScript({ content: script });
        await page.goto('https://www.nicovideo.jp/watch/sm1');

        await run({
            page,
            alerts,
            errors,
            setApi: next => { api = next; },
            // fetchの応答を { status, body } で返す。asで引数の型（string / URL / Request）を選ぶ
            request: (url = API, as = 'string') => page.evaluate(async ([url, as]) => {
                const input = { string: () => url, URL: () => new URL(url), Request: () => new Request(url) }[as]();
                const response = await fetch(input);
                return { status: response.status, body: await response.json() };
            }, [url, as]),
            clickBlock: async () => {
                // 実際のページと同じくDOMの変化をきっかけにボタンを付けさせる（1秒後の初回チェックを待たない）
                await page.evaluate(() => { document.body.append(document.createElement('i')); });
                await page.locator('.niconico-block-button').click();
            },
            stored: key => page.evaluate(key => localStorage.getItem(key), key),
            mapKeys: () => page.evaluate(() => [...window.__niconico_comment_map__.keys()])
        });
    } finally {
        await context.close();
    }
}

const threadsResponse = (...threads) => ({ json: { data: { threads } } });
const userIds = response => response.body.data.threads.flatMap(t => t.comments.map(c => c.userId));

module.exports = {
    API, USERS_KEY, DETAILS_KEY, comment, thread, threadsResponse, userIds, withPage
};
