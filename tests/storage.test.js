'use strict';
// ブロックリストと詳細情報の保存

const test = require('node:test');
const assert = require('node:assert/strict');
const {
    USERS_KEY, DETAILS_KEY, comment, thread, threadsResponse, userIds, withPage
} = require('./helper');

const api = threadsResponse(thread('10', 'main', comment(1, 'nvc:A'), comment(2, 'nvc:B'), comment(3, 'nvc:C')));

// 再読み込みされなければ失敗する
const clearAndWaitForReload = page => Promise.all([
    page.waitForEvent('load', { timeout: 5000 }),
    page.evaluate(() => { window.clearBlockedUsers(); })
]);

test('ブロックの原因になったコメントの詳細を保存する', () =>
    withPage({ api, panel: { no: 1 } }, async ({ request, clickBlock, stored }) => {
        await request();
        const clickedAt = Date.now();
        await clickBlock();
        assert.equal(await stored(USERS_KEY), '["nvc:A"]');
        const { blockedAt, ...detail } = JSON.parse(await stored(DETAILS_KEY))['nvc:A'];
        assert.deepEqual(detail, {
            body: '本文1', postedAt: '2025-01-01T09:00:00+09:00',
            videoId: 'sm1', threadId: '10', fork: 'main', no: 1
        });
        assert.ok(Math.abs(Date.parse(blockedAt) - clickedAt) < 10000);
    }));

test('IDだけの旧データを引き継ぎ、詳細は後から補完しない', () =>
    withPage({ store: { [USERS_KEY]: '["nvc:A","nvc:B"]' }, api, panel: { no: 3 } },
        async ({ page, request, clickBlock, stored, errors }) => {
            assert.deepEqual(userIds(await request()), ['nvc:C']);
            assert.equal(await stored(DETAILS_KEY), null);

            // 詳細がないままでも解除できる
            await page.evaluate(() => { window.confirm = () => false; window.unblockUser('nvc:A'); });
            assert.equal(await stored(USERS_KEY), '["nvc:B"]');

            // 新しくブロックした人の分だけ詳細が付く
            await clickBlock();
            assert.equal(await stored(USERS_KEY), '["nvc:B","nvc:C"]');
            assert.deepEqual(Object.keys(JSON.parse(await stored(DETAILS_KEY))), ['nvc:C']);
            assert.deepEqual(errors, []);
        }));

for (const broken of ['["A","B"', '{"A":1}']) {
    test(`壊れたブロックリスト ${broken} を上書きしない`, () =>
        withPage({ store: { [USERS_KEY]: broken }, api }, async ({ request, clickBlock, stored, alerts }) => {
            assert.deepEqual(userIds(await request()), ['nvc:A', 'nvc:B', 'nvc:C']);
            await clickBlock();
            assert.equal(await stored(USERS_KEY), broken);
            assert.match(alerts[0], /失敗/);
        }));
}

test('壊れたブロックリストはclearBlockedUsersで消せる', () =>
    withPage({ store: { [USERS_KEY]: '["A","B"' } }, async ({ page, stored }) => {
        await clearAndWaitForReload(page);
        assert.equal(await stored(USERS_KEY), null);
    }));

test('詳細が壊れていてもブロックと除外は動く', () =>
    withPage({ store: { [DETAILS_KEY]: '{壊' }, api }, async ({ request, clickBlock, stored }) => {
        await request();
        await clickBlock();
        assert.equal(await stored(USERS_KEY), '["nvc:A"]');
        assert.deepEqual(userIds(await request()), ['nvc:B', 'nvc:C']);
        assert.equal(await stored(DETAILS_KEY), '{壊');
    }));

test('解除すると、その人の詳細だけが消える', () =>
    withPage({
        store: { [USERS_KEY]: '["nvc:A","nvc:B"]', [DETAILS_KEY]: '{"nvc:A":{"body":"a"},"nvc:B":{"body":"b"}}' }
    }, async ({ page, stored }) => {
        await page.evaluate(() => { window.confirm = () => false; window.unblockUser('nvc:A'); });
        assert.equal(await stored(DETAILS_KEY), '{"nvc:B":{"body":"b"}}');
    }));

test('全解除すると詳細も消える', () =>
    withPage({
        store: { [USERS_KEY]: '["nvc:A"]', [DETAILS_KEY]: '{"nvc:A":{"body":"a"}}' }
    }, async ({ page, stored }) => {
        await clearAndWaitForReload(page);
        assert.equal(await stored(DETAILS_KEY), null);
    }));
