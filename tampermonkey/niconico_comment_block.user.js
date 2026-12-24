// ==UserScript==
// @name         ニコニコ動画 コメントユーザーブロック
// @namespace    http://tampermonkey.net/
// @version      0.3.0
// @description  ニコニコ動画で任意のユーザーのコメントをブロックできる機能
// @author       You
// @match        https://www.nicovideo.jp/watch/*
// @grant        none
// @run-at       document-start
// ==/UserScript==

(function() {
    'use strict';

    const STORAGE_KEY = 'niconico_blocked_users';
    // ブロックしたユーザーの詳細（userId → ブロックの原因になったコメントの本文など）。一覧UIなどで使うための補助データで、
    // 壊れてもブロック自体に影響しないよう、IDリストとは別のキーに保存する
    const DETAILS_KEY = 'niconico_blocked_user_details';

    // =====================================
    // セクション1: ストレージ管理（localStorage版）
    // =====================================

    // 保存データを読み込む（壊れている場合は例外を投げる）
    function loadBlockedUsers() {
        const data = localStorage.getItem(STORAGE_KEY);
        const blockedUsers = data ? JSON.parse(data) : [];
        if (!Array.isArray(blockedUsers)) {
            throw new Error('保存データの形式が不正です');
        }
        return blockedUsers;
    }

    function getBlockedUsers() {
        try {
            return loadBlockedUsers();
        } catch (error) {
            console.error('[Niconico Block] Failed to get blocked users:', error);
            return [];
        }
    }

    function addBlockedUser(userId) {
        try {
            // 壊れたデータを空リスト扱いで上書きしないよう、getBlockedUsersは使わない
            const blockedUsers = loadBlockedUsers();
            if (blockedUsers.includes(userId)) {
                return true;
            }
            blockedUsers.push(userId);
            localStorage.setItem(STORAGE_KEY, JSON.stringify(blockedUsers));
            return true;
        } catch (error) {
            console.error('[Niconico Block] Failed to add blocked user:', error);
            return false;
        }
    }

    function removeBlockedUser(userId) {
        try {
            const blockedUsers = loadBlockedUsers();
            const filtered = blockedUsers.filter(id => id !== userId);
            localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
            return true;
        } catch (error) {
            console.error('[Niconico Block] Failed to remove blocked user:', error);
            return false;
        }
    }

    function isPlainObject(value) {
        return value !== null && typeof value === 'object' && !Array.isArray(value);
    }

    // 詳細データを読み込む（壊れている場合は例外を投げる）
    function loadBlockedUserDetails() {
        const data = localStorage.getItem(DETAILS_KEY);
        const details = data ? JSON.parse(data) : {};
        if (!isPlainObject(details)) {
            throw new Error('詳細データの形式が不正です');
        }
        return details;
    }

    // 詳細データを読み込み、updateで変更して保存する。updateがfalseを返した場合は保存しない
    function updateBlockedUserDetails(update) {
        try {
            const details = loadBlockedUserDetails();
            if (update(details) !== false) {
                localStorage.setItem(DETAILS_KEY, JSON.stringify(details));
            }
        } catch (error) {
            console.error('[Niconico Block] Failed to update blocked user details:', error);
        }
    }

    // ブロックの原因になったコメントから詳細を作る
    function createUserDetail(comment) {
        return {
            body: comment.body,
            postedAt: comment.postedAt,
            videoId: location.pathname.match(/^\/watch\/([^/]+)/)?.[1] ?? null,
            threadId: comment.threadId,
            fork: comment.fork,
            no: comment.no,
            blockedAt: new Date().toISOString()
        };
    }

    // =====================================
    // セクション2: Fetch APIインターセプト
    // =====================================

    // コメント番号 → コメント候補の配列
    // 番号はスレッド（通常・かんたん・投稿者コメントなど）ごとに振られて重複するため、全候補を保持する
    window.__niconico_comment_map__ = new Map();

    function addCommentCandidate(thread, comment) {
        const map = window.__niconico_comment_map__;
        // 同じスレッドを再取得した場合は、重複させず置き換える
        const others = (map.get(comment.no) || []).filter(
            c => c.threadId !== thread.id || c.fork !== thread.fork
        );
        map.set(comment.no, [...others, {
            threadId: thread.id,
            fork: thread.fork,
            no: comment.no,
            userId: comment.userId,
            body: comment.body,
            postedAt: comment.postedAt
        }]);
    }

    // 別の動画に移動した場合（取得済みのスレッドを1つも含まない応答）は、前の動画の候補を消す
    function clearCandidatesOfOtherVideo(threads) {
        const map = window.__niconico_comment_map__;
        const ids = new Set(threads.map(thread => thread.id));
        const isSameVideo = [...map.values()].some(candidates => candidates.some(c => ids.has(c.threadId)));
        if (!isSameVideo) {
            map.clear();
        }
    }

    // コメント取得API（/v1/threads）か判定する。/v1/threads/{id}/comments（投稿）や /nicorus（ニコる）は対象外
    function isCommentListRequest(input) {
        try {
            const url = new URL(input instanceof Request ? input.url : input, location.href);
            return url.hostname.endsWith('nvcomment.nicovideo.jp') && url.pathname === '/v1/threads';
        } catch {
            return false;
        }
    }

    // オリジナルのfetchを保存
    const originalFetch = window.fetch;

    // fetchをラップ
    window.fetch = async function(...args) {
        // オリジナルのfetchを実行
        const response = await originalFetch.apply(this, args);

        // コメント取得APIをインターセプト
        if (isCommentListRequest(args[0])) {
            try {
                // レスポンスをクローンして処理
                const clonedResponse = response.clone();
                const data = await clonedResponse.json();

                const threads = data.data?.threads;
                if (!Array.isArray(threads)) {
                    // エラー応答など、コメントを含まない場合はそのまま返す
                    return response;
                }

                // コメント番号→userIdマップを作成
                clearCandidatesOfOtherVideo(threads);
                threads.forEach(thread => {
                    thread.comments?.forEach(comment => {
                        if (comment.no && comment.userId) {
                            addCommentCandidate(thread, comment);
                        }
                    });
                });
                console.log('[Niconico Block] Comment map created, size:', window.__niconico_comment_map__.size);

                // ブロックリストを取得（localStorageから直接）
                const blockedUsers = getBlockedUsers();

                // ブロックリストがある場合、コメントをフィルタリング
                if (blockedUsers.length > 0) {
                    const filteredData = JSON.parse(JSON.stringify(data));

                    if (filteredData.data && filteredData.data.threads) {
                        filteredData.data.threads = filteredData.data.threads.map(thread => {
                            const filteredComments = thread.comments ? thread.comments.filter(
                                comment => !blockedUsers.includes(comment.userId)
                            ) : [];
                            return {
                                ...thread,
                                comments: filteredComments,
                                commentCount: filteredComments.length
                            };
                        });
                    }

                    console.log('[Niconico Block] Filtered',
                        data.data.threads.reduce((sum, t) => sum + (t.comments?.length || 0), 0) -
                        filteredData.data.threads.reduce((sum, t) => sum + (t.comments?.length || 0), 0),
                        'comments');

                    // フィルタリング済みレスポンスを返す
                    return new Response(JSON.stringify(filteredData), {
                        status: response.status,
                        statusText: response.statusText,
                        headers: response.headers
                    });
                }
            } catch (error) {
                // コメントAPI処理中のエラー（JSONパースエラーなど）
                console.error('[Niconico Block] Comment processing error:', error);
                // エラーが発生した場合は元のレスポンスをそのまま返す
            }
        }

        return response;
    };

    console.log('[Niconico Block] Fetch interceptor installed');

    // =====================================
    // セクション3: UI操作（ブロックボタン追加）
    // =====================================

    // コメント番号を取得する関数
    function getCommentNumber() {
        // 実際のDOM構造: <p>コメント番号：5542537</p>
        // コメント番号が同じ要素内にあるため、正規表現で抽出
        const allPs = Array.from(document.querySelectorAll('p'));
        const commentNumberP = allPs.find(p => p.textContent.includes('コメント番号：'));

        if (commentNumberP) {
            // "コメント番号：5542537" から数字部分を抽出
            const match = commentNumberP.textContent.match(/コメント番号：(\d+)/);
            if (match) {
                return parseInt(match[1], 10);
            }
        }

        return null;
    }

    // コメントの種類（main / easy / owner）を「コメントを通報」リンクから取得する関数
    function getCommentFork() {
        const link = document.querySelector('a[href*="/abuse_report/"][href*="commentNumber="]');
        return link ? new URL(link.href).searchParams.get('fork') : null;
    }

    // 書込日時をエポックミリ秒で取得する関数
    function getCommentPostedAt() {
        const timeElement = Array.from(document.querySelectorAll('p'))
            .find(p => p.textContent.includes('書込日時：'))
            ?.querySelector('time[datetime]');
        const postedAt = timeElement ? Date.parse(timeElement.dateTime) : NaN;
        return Number.isNaN(postedAt) ? null : postedAt;
    }

    // 表示中のコメントに一致する候補を、ユーザーごとに1件ずつ返す関数
    function findMatchingComments(commentNo) {
        const fork = getCommentFork();
        const postedAt = getCommentPostedAt();
        const matched = (window.__niconico_comment_map__.get(commentNo) || []).filter(c =>
            (fork === null || c.fork === fork) &&
            (postedAt === null || Date.parse(c.postedAt) === postedAt)
        );
        return [...new Map(matched.map(c => [c.userId, c])).values()];
    }

    // ボタンコンテナを探す関数（複数の戦略でフォールバック）
    function findButtonContainer() {
        // 方法1: 「再生時間に移動」ボタンから探す（最も堅牢）
        const moveButton = Array.from(document.querySelectorAll('button'))
            .find(btn => btn.textContent.includes('再生時間'));
        if (moveButton) {
            return moveButton.parentElement;
        }

        // 方法2: クラス名で探す
        const panel = document.querySelector('div[class*="bg-c_layer.surfaceHighEm"]');
        if (panel) {
            return panel.querySelector('div[class*="d_grid"][class*="grid-tc_"]');
        }

        return null;
    }

    // ブロックボタンを追加する関数
    function addBlockButton(container) {
        // 既に追加済みか確認
        if (container.querySelector('.niconico-block-button')) {
            return;
        }

        const blockButton = document.createElement('button');
        blockButton.className = 'Pressable cursor_pointer p_base fs_s bdr_s hover:bg-c_layer.surfaceMediumEm niconico-block-button';
        blockButton.textContent = 'このユーザーをブロック';
        blockButton.style.color = '#ff6b6b';

        blockButton.onclick = async (e) => {
            e.preventDefault();
            e.stopPropagation();

            try {
                // コメント番号を取得
                const commentNo = getCommentNumber();
                if (!commentNo) {
                    alert('コメント番号を取得できませんでした');
                    return;
                }

                // 表示中のコメントからuserIdを特定
                const comments = findMatchingComments(commentNo);
                if (comments.length === 0) {
                    alert('ユーザーIDを取得できませんでした');
                    return;
                }
                if (comments.length > 1) {
                    alert('同じ番号のコメントが複数あり、ユーザーを特定できませんでした。\n\n誤ブロックを防ぐため、ブロックしていません。');
                    return;
                }
                const comment = comments[0];
                const userId = comment.userId;

                // 重複チェック
                const blockedUsers = getBlockedUsers();
                if (blockedUsers.includes(userId)) {
                    alert(`ユーザー ${userId.substring(0, 8)}... は既にブロック済みです。\n\n※ リロードすると反映されます。`);
                    return;
                }

                // ブロックリストに追加
                const success = addBlockedUser(userId);
                if (success) {
                    updateBlockedUserDetails(details => {
                        details[userId] = createUserDetail(comment);
                    });
                    const currentCount = getBlockedUsers().length;
                    alert(`ユーザー ${userId.substring(0, 8)}... をブロックしました。\n\nブロック済みユーザー: ${currentCount}人\n\n※ ページをリロードすると反映されます。`);
                } else {
                    alert('ブロックに失敗しました。\n\n保存データが壊れているか、保存できない状態です。\n詳細は開発者ツールのConsoleを確認してください。');
                }
            } catch (error) {
                console.error('[Niconico Block] Block button error:', error);
                alert('エラーが発生しました');
            }
        };

        container.appendChild(blockButton);
        console.log('[Niconico Block] Block button added');
    }

    // MutationObserverでコメント詳細パネルを監視
    function observeCommentPanel() {
        const observer = new MutationObserver((mutations) => {
            const buttonContainer = findButtonContainer();
            if (buttonContainer) {
                addBlockButton(buttonContainer);
            }
        });

        // body全体を監視
        if (document.body) {
            observer.observe(document.body, {
                childList: true,
                subtree: true
            });
        }

        // 初回チェック
        setTimeout(() => {
            const buttonContainer = findButtonContainer();
            if (buttonContainer) {
                addBlockButton(buttonContainer);
            }
        }, 1000);
    }

    // =====================================
    // セクション4: 初期化
    // =====================================

    // DOMが準備できたらUI操作を開始
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            observeCommentPanel();
        });
    } else {
        observeCommentPanel();
    }

    console.log('[Niconico Block] Tampermonkey script loaded');

    // =====================================
    // セクション5: コンソールコマンド
    // =====================================

    // ブロック済みユーザー一覧を表示（古い順、最新が下）
    window.showBlockedUsers = function() {
        const blocked = getBlockedUsers();
        console.log('=== ブロック済みユーザー一覧 ===');
        console.log(`合計: ${blocked.length}人`);
        console.log('（古い順、最新が下に表示されます）');
        if (blocked.length > 0) {
            blocked.forEach((userId, index) => {
                console.log(`${index + 1}. ${userId}`);
            });
            console.log('');
            console.log(`最新: ${blocked[blocked.length - 1]}`);
        } else {
            console.log('（ブロック済みユーザーはいません）');
        }
        return blocked;
    };

    // 特定のユーザーをブロック解除
    window.unblockUser = function(userId) {
        if (!userId) {
            console.error('使い方: unblockUser("ユーザーID")');
            return false;
        }

        const blocked = getBlockedUsers();
        if (!blocked.includes(userId)) {
            console.warn(`ユーザー ${userId} はブロックされていません`);
            return false;
        }

        const success = removeBlockedUser(userId);
        if (success) {
            updateBlockedUserDetails(details => {
                if (!(userId in details)) {
                    return false;
                }
                delete details[userId];
            });
            console.log(`✓ ユーザー ${userId} のブロックを解除しました`);
            console.log('ページをリロードすると反映されます');
            const shouldReload = confirm('ページをリロードしますか？');
            if (shouldReload) {
                location.reload();
            }
        } else {
            console.error('ブロック解除に失敗しました');
        }
        return success;
    };

    // 全てのブロックをクリア
    window.clearBlockedUsers = function() {
        let message;
        try {
            const blocked = loadBlockedUsers();
            if (blocked.length === 0) {
                console.log('ブロック済みユーザーはいません');
                return true;
            }
            message = `${blocked.length}人のブロックを全て解除しますか？`;
        } catch (error) {
            message = '保存データが壊れています。削除して初期化しますか？';
        }

        const shouldClear = confirm(message);
        if (!shouldClear) {
            console.log('キャンセルしました');
            return false;
        }

        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem(DETAILS_KEY);
        console.log('✓ 全てのブロックを解除しました');
        location.reload();
        return true;
    };

    // ブロックリストをJSON文字列で返す。失敗時は、copy()で空の内容がコピーされないよう例外を投げる
    window.exportBlockedUsers = function() {
        let users;
        try {
            users = loadBlockedUsers();
        } catch (error) {
            throw new Error(`ブロックリストを書き出せません: ${error.message}`);
        }

        let details = {};
        try {
            details = loadBlockedUserDetails();
        } catch (error) {
            console.error('[Niconico Block] 詳細データが壊れているため、ユーザーIDだけを書き出します:', error);
        }
        return JSON.stringify({ users, details }, null, 2);
    };

    // 書き出したデータ（オブジェクトまたはJSON文字列）を、今のブロックリストに統合する
    window.importBlockedUsers = function(input) {
        try {
            const data = typeof input === 'string' ? JSON.parse(input) : input;
            const { users, details = {} } = data ?? {};
            if (!Array.isArray(users) || !users.every(id => typeof id === 'string' && id !== '') ||
                !isPlainObject(details) || !Object.values(details).every(isPlainObject)) {
                throw new Error('データの形式が不正です。exportBlockedUsers() で書き出した内容を渡してください');
            }

            const current = loadBlockedUsers();
            const merged = [...new Set([...current, ...users])];
            localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
            updateBlockedUserDetails(saved => {
                const added = users.filter(id => Object.hasOwn(details, id) && !Object.hasOwn(saved, id));
                added.forEach(id => { saved[id] = details[id]; });
                return added.length > 0;
            });

            console.log(`✓ ${merged.length - current.length}人を追加しました（合計: ${merged.length}人）`);
            console.log('ページをリロードすると反映されます');
            return true;
        } catch (error) {
            console.error('[Niconico Block] 読み込みに失敗しました。ブロックリストは変更していません:', error);
            return false;
        }
    };

    // ヘルプを表示
    window.showBlockCommands = function() {
        console.log('=== ニコニコ動画 コメントブロック コマンド一覧 ===');
        console.log('');
        console.log('showBlockedUsers()');
        console.log('  → ブロック済みユーザーの一覧を表示');
        console.log('');
        console.log('unblockUser("ユーザーID")');
        console.log('  → 特定のユーザーのブロックを解除');
        console.log('  例: unblockUser("7a4bc...d3f2")');
        console.log('');
        console.log('clearBlockedUsers()');
        console.log('  → 全てのブロックを解除（確認あり）');
        console.log('');
        console.log('copy(exportBlockedUsers())');
        console.log('  → ブロックリストをJSONでクリップボードにコピー');
        console.log('');
        console.log('importBlockedUsers(コピーしたJSON)');
        console.log('  → 書き出したブロックリストを今のリストに追加');
        console.log('');
        console.log('showBlockCommands()');
        console.log('  → このヘルプを表示');
    };

    // 初回起動時にヘルプを表示
    console.log('[Niconico Block] コマンド一覧を見るには showBlockCommands() を実行してください');
})();
