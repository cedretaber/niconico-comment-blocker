'use strict';
// コメント取得APIの判定と、応答の加工

const test = require('node:test');
const assert = require('node:assert/strict');
const { API, USERS_KEY, comment, thread, threadsResponse, userIds, withPage } = require('./helper');

const store = { [USERS_KEY]: '["A"]' };
const api = threadsResponse(thread('1', 'main', comment(1, 'A'), comment(2, 'B')));

for (const as of ['string', 'URL', 'Request']) {
    test(`fetchの引数が${as}でもブロックした人を除外する`, () =>
        withPage({ store, api }, async ({ request }) => {
            assert.deepEqual(userIds(await request(`${API}?pc=1`, as)), ['B']);
        }));
}

test('ニコるAPIの応答は加工せず、エラーも出さない', () =>
    withPage({ store, api }, async ({ request, errors }) => {
        assert.deepEqual((await request(`${API}/1/nicorus`)).body, { data: { nicoruId: '9' } });
        assert.deepEqual(errors, []);
    }));

test('threadsのないエラー応答はそのまま返し、エラーも出さない', () => {
    const body = { meta: { status: 400 } };
    return withPage({ store, api: { status: 400, json: body } }, async ({ request, errors }) => {
        assert.deepEqual(await request(), { status: 400, body });
        assert.deepEqual(errors, []);
    });
});

test('別の動画のコメントを取得したら前の動画の情報を消す', () =>
    withPage({ api }, async ({ request, setApi, mapKeys }) => {
        await request();
        setApi(threadsResponse(thread('2', 'main', comment(3, 'C'))));
        await request();
        assert.deepEqual(await mapKeys(), [3]);
    }));

test('同じ動画の追加取得では情報を残す', () =>
    withPage({ api }, async ({ request, setApi, mapKeys }) => {
        await request();
        setApi(threadsResponse(thread('1', 'main', comment(3, 'C'))));
        await request();
        assert.deepEqual(await mapKeys(), [1, 2, 3]);
    }));

test('後から現れたパネルにもボタンを付ける', () =>
    withPage({}, async ({ page }) => {
        // 初回チェック（1秒後）より後に表示し、監視だけで見つけられることを確かめる
        await page.evaluate(() => {
            const html = document.body.innerHTML;
            document.body.innerHTML = '';
            setTimeout(() => { document.body.innerHTML = html.replace(/<button class="[^"]*niconico-block-button.*?<\/button>/, ''); }, 1500);
        });
        await page.locator('.niconico-block-button').waitFor({ timeout: 5000 });
    }));
