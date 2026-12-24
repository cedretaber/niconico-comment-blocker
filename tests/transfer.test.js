'use strict';
// 別のPCとの共有（書き出しと読み込み）

const test = require('node:test');
const assert = require('node:assert/strict');
const {
    USERS_KEY, DETAILS_KEY, comment, thread, threadsResponse, userIds, withPage
} = require('./helper');

const exportUsers = page => page.evaluate(() => window.exportBlockedUsers());
const importUsers = (page, data) => page.evaluate(data => window.importBlockedUsers(data), data);

test('書き出した内容を別のブラウザで読み込むと、同じ人がブロックされる', async () => {
    const store = { [USERS_KEY]: '["nvc:A","nvc:B"]', [DETAILS_KEY]: '{"nvc:A":{"body":"a"}}' };
    let exported;
    await withPage({ store }, async ({ page }) => { exported = await exportUsers(page); });

    const api = threadsResponse(thread('10', 'main', comment(1, 'nvc:A'), comment(2, 'nvc:B'), comment(3, 'nvc:C')));
    // コンソールにそのまま貼るとオブジェクト、引用符で囲むと文字列になる
    for (const data of [JSON.parse(exported), exported]) {
        await withPage({ api }, async ({ page, request, stored }) => {
            assert.equal(await importUsers(page, data), true);
            assert.equal(await stored(USERS_KEY), store[USERS_KEY]);
            assert.equal(await stored(DETAILS_KEY), store[DETAILS_KEY]);
            assert.deepEqual(userIds(await request()), ['nvc:C']);
        });
    }
});

test('読み込みは上書きせずに統合し、詳細は元からあるものを残す', () =>
    withPage({
        store: { [USERS_KEY]: '["A","B"]', [DETAILS_KEY]: '{"A":{"body":"元"}}' }
    }, async ({ page, stored }) => {
        const data = { users: ['C', 'A', 'C'], details: { A: { body: '別' }, C: { body: 'c' }, X: { body: 'x' } } };
        assert.equal(await importUsers(page, data), true);
        assert.equal(await stored(USERS_KEY), '["A","B","C"]');
        // ブロックリストにない人（X）の詳細は取り込まない
        assert.deepEqual(JSON.parse(await stored(DETAILS_KEY)), { A: { body: '元' }, C: { body: 'c' } });
    }));

test('不正なデータは取り込まず、保存データを変えない', () =>
    withPage({ store: { [USERS_KEY]: '["A"]', [DETAILS_KEY]: '{"A":{"body":"a"}}' } },
        async ({ page, stored }) => {
            for (const data of [
                undefined, null, '{"users":["B"', {}, { users: 'B' }, { users: ['B', 1] }, { users: ['B', ''] },
                { users: ['B'], details: [] }, { users: ['B'], details: { B: 'b' } }
            ]) {
                assert.equal(await importUsers(page, data), false, JSON.stringify(data));
                assert.equal(await stored(USERS_KEY), '["A"]');
                assert.equal(await stored(DETAILS_KEY), '{"A":{"body":"a"}}');
            }
        }));

test('ブロックリストが壊れている場合は、書き出しも読み込みもしない', () =>
    withPage({ store: { [USERS_KEY]: '["A"' } }, async ({ page, stored }) => {
        // 例外にして、copy()で空の内容がコピーされないようにする
        await assert.rejects(exportUsers(page), /ブロックリストを書き出せません/);
        assert.equal(await importUsers(page, { users: ['B'] }), false);
        assert.equal(await stored(USERS_KEY), '["A"');
    }));

test('詳細が壊れていても、ブロックリストは書き出しと読み込みができる', () =>
    withPage({ store: { [USERS_KEY]: '["A"]', [DETAILS_KEY]: '{壊' } }, async ({ page, stored }) => {
        assert.deepEqual(JSON.parse(await exportUsers(page)), { users: ['A'], details: {} });
        assert.equal(await importUsers(page, { users: ['B'], details: { B: { body: 'b' } } }), true);
        assert.equal(await stored(USERS_KEY), '["A","B"]');
        assert.equal(await stored(DETAILS_KEY), '{壊');
    }));
