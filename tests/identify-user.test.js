'use strict';
// 番号が重複するコメントから、正しいユーザーを特定できること

const test = require('node:test');
const assert = require('node:assert/strict');
const { USERS_KEY, comment, thread, threadsResponse, withPage } = require('./helper');

const T1 = '2025-08-17T18:28:09.000Z';
const T2 = '2025-09-01T00:00:00.000Z';
const mainAndEasy = threadsResponse(
    thread('1', 'main', comment(288, 'main-user', T1)),
    thread('1', 'easy', comment(288, 'easy-user', T2))
);

async function assertBlocked(api, panel, expected, fetches = 1) {
    await withPage({ api, panel }, async ({ request, clickBlock, stored, alerts }) => {
        for (let i = 0; i < fetches; i++) {
            await request();
        }
        await clickBlock();
        assert.deepEqual(JSON.parse(await stored(USERS_KEY) ?? '[]'), expected);
        assert.match(alerts[0], expected.length ? /ブロックしました/ : /特定できませんでした/);
    });
}

test('番号が重複する通常コメントは本人をブロックする', () =>
    assertBlocked(mainAndEasy, { no: 288, fork: 'main', time: T1 }, ['main-user']));

test('番号が重複するかんたんコメントは本人をブロックする', () =>
    assertBlocked(mainAndEasy, { no: 288, fork: 'easy', time: T2 }, ['easy-user']));

test('同じ種類のスレッドが2つあれば書込日時で区別する', () =>
    assertBlocked(threadsResponse(
        thread('1', 'main', comment(5, 'A', T1)),
        thread('2', 'main', comment(5, 'B', T2))
    ), { no: 5, fork: 'main', time: T1 }, ['A']));

test('1人に絞れなければブロックせず通知する', () =>
    assertBlocked(threadsResponse(
        thread('1', 'main', comment(5, 'A', T1)),
        thread('2', 'main', comment(5, 'B', T1))
    ), { no: 5, fork: 'main', time: T1 }, []));

test('種類も日時も読めず番号が重複していればブロックしない', () =>
    assertBlocked(mainAndEasy, { no: 288 }, []));

test('種類も日時も読めなくても番号が一意ならブロックできる', () =>
    assertBlocked(threadsResponse(thread('1', 'main', comment(7, 'A', T1))), { no: 7 }, ['A']));

test('コメントを再取得しても特定できる', () =>
    assertBlocked(mainAndEasy, { no: 288, fork: 'main', time: T1 }, ['main-user'], 2));
