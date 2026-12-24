# Tampermonkey版 ニコニコ動画コメントブロック

Tampermonkeyを使用してニコニコ動画のコメントをユーザー単位でブロックするスクリプトです。

## インストール方法

### 1. Tampermonkeyをインストール

Tampermonkey拡張機能をブラウザにインストールしてください：
- [Chrome版](https://chrome.google.com/webstore/detail/tampermonkey/dhdgffkkebhmkfjojejmpbldmpobfkfo)
- [Firefox版](https://addons.mozilla.org/en-US/firefox/addon/tampermonkey/)
- [Edge版](https://microsoftedge.microsoft.com/addons/detail/tampermonkey/iikmkjmpaadaobahmlepeloendndfphd)

### 2. スクリプトをインストール

1. Tampermonkeyのアイコンをクリック
2. 「新しいスクリプトを作成」を選択
3. [niconico_comment_block.user.js](./niconico_comment_block.user.js) の内容をコピー＆ペースト
4. Ctrl+S（またはCmd+S）で保存

または、GitHubなどに公開している場合は、`.user.js`ファイルに直接アクセスすると自動的にインストールダイアログが表示されます。

## 使い方

### ユーザーをブロックする

1. ニコニコ動画のページ（例: https://www.nicovideo.jp/watch/sm9）を開く
2. 動画プレイヤー右側のコメントリストから、ブロックしたいユーザーのコメントをクリック
3. コメント詳細パネルが表示される
4. **「このユーザーをブロック」ボタン**（赤色）をクリック
5. ブロック完了メッセージが表示される（現在のブロック数も表示）
6. 複数ユーザーをブロックしたい場合は、手順2-5を繰り返す
7. ページをリロード（F5）すると、ブロックしたユーザーのコメントが非表示になる

### 動作確認

ブロック後、以下の箇所でコメントが非表示になります：
- 動画上に流れる弾幕コメント
- 右側のコメントリスト

### ブロック管理コマンド

開発者ツールのConsoleで以下のコマンドが使用できます：

```javascript
// コマンド一覧を表示
showBlockCommands()

// ブロック済みユーザー一覧を表示（古い順、最新が下）
showBlockedUsers()
// 出力例:
// === ブロック済みユーザー一覧 ===
// 合計: 2人
// （古い順、最新が下に表示されます）
// 1. 7a4bc3d1e8f2a5b9c4d7e0f3a6b8c1d4
// 2. 8b5cd4e2f9a3b6c0d8e1f4a7b9c2d5e3
//
// 最新: 8b5cd4e2f9a3b6c0d8e1f4a7b9c2d5e3

// 特定のユーザーのブロックを解除
unblockUser("ユーザーID")
// 例: unblockUser("7a4bc3d1e8f2a5b9c4d7e0f3a6b8c1d4")
// ※ リロード確認ダイアログが表示されます

// 全てのブロックを解除（確認あり）
clearBlockedUsers()
// ※ 確認ダイアログが表示されます
```

### 別のPCとブロックリストを共有する

ブロックリストをJSONで書き出し、別のPCで読み込めます。JSONの受け渡しにはGistなどを使ってください。どちらも動画ページを開き、開発者ツールのConsoleで実行します。

1. 共有元のPCで書き出し、クリップボードにコピーされたJSONをGistなどに保存する

   ```javascript
   copy(exportBlockedUsers())
   ```

2. 共有先のPCで、保存したJSONをそのまま括弧の中に貼り付けて実行する

   ```javascript
   importBlockedUsers({ "users": [ ... ], "details": { ... } })
   ```

3. ページをリロードする

注意点：
- 読み込みは上書きではなく追加です。両方のPCを揃えるには、読み込んだPCで書き出し直し、元のPCでも読み込んでください
- ブロックの解除は共有されません。各PCで解除し、保存したJSONも書き出し直してください。解除前のJSONを読み込むと、再びブロックされます
- JSONには、ブロックの原因になったコメントの本文や動画IDも含まれます。Gistの「secret」はURLを知っていれば誰でも見られるため、見られたくない場合はプライベートリポジトリなどに保存してください
- Chromeで貼り付けが止められた場合は、Consoleに表示される案内に従って貼り付けを許可してください

## 機能

### ✅ 実装済み
- ユーザー単位でのコメントブロック
- コメント詳細パネルにブロックボタンを追加
- ブロック状態の永続化（localStorage）
- fetch APIインターセプトによるコメントフィルタリング
- ブロック済みユーザー一覧表示（コンソールコマンド）
- 個別ブロック解除機能（コンソールコマンド）
- 全ブロック解除機能（コンソールコマンド）
- ブロックリストの書き出し・読み込み（コンソールコマンド）

### ⚠️ 既知の制限事項
1. **リアルタイム反映されない**
   - ブロック追加/解除後、ページをリロード（F5）する必要があります
   - 複数ユーザーを連続ブロックした後、まとめてリロードできます

2. **既にブロック済みのユーザーを再度ブロックしようとした場合**
   - 警告メッセージが表示されます
   - これは意図した動作です（リロード前に同じユーザーを重複ブロックしようとした場合の防止策）

3. **動画ページ以外からの移動は未確認**
   - 動画ページ同士の移動には対応しています
   - トップページなどから移動してボタンが出ない場合は、リロードしてください

## トラブルシューティング

### ボタンが表示されない

**確認事項**：
1. Tampermonkeyが有効になっているか確認
2. スクリプトが有効化されているか確認（Tampermonkeyアイコンから）
3. コンソールでエラーが出ていないか確認

**対処法**：
- ページをリロード（F5）
- Tampermonkeyを無効化→有効化
- スクリプトを再インストール

---

### ブロックしてもコメントが消えない

**確認事項**：
1. ページをリロードしたか確認
2. コンソールで `showBlockedUsers()` を実行し、ユーザーIDが登録されているか確認
3. コンソールログで `[Niconico Block]` で始まるメッセージを確認

**対処法**：
- コメント取得APIが正しくインターセプトされているか確認
- コンソールに `Filtered X comments` というログが出ているか確認

---

### 「ブロックに失敗しました」エラー

**原因**：
- 保存データ（localStorage）が壊れている、または保存できない状態

**対処法**：
- コンソールで `clearBlockedUsers()` を実行すると、保存データを削除して初期化できます（ブロックリストは失われます）

---

### 「コメント番号を取得できませんでした」エラー

**原因**：
- コメント詳細パネルのDOM構造が変更された可能性

**対処法**：
1. 開発者ツールでコメント詳細パネルのDOM構造を確認
2. `getCommentNumber()` 関数のセレクタを修正

---

### 「ユーザーIDを取得できませんでした」エラー

**原因**：
- `window.__niconico_comment_map__` が正しく作成されていない
- コメントAPIがまだ呼ばれていない

**対処法**：
1. コンソールで `window.__niconico_comment_map__` を確認
2. コメント取得後に再度試す
3. ページをリロードして最初からやり直す

## 開発メモ

### 主要な実装

1. **Fetch APIインターセプト**
   - `window.fetch` をラップ
   - コメントAPI (`nvcomment.nicovideo.jp/v1/threads`) を検出
   - ブロックユーザーのコメントをレスポンスから除外

2. **コメント番号→userIdマップ**
   - `window.__niconico_comment_map__` に保存
   - UIでクリックされたコメント番号から逆引き可能
   - 番号は通常コメント・かんたんコメントなどの種類ごとに振られて重複するため、値は候補の配列
   - ブロック時に、パネルの通報リンク（`fork`）と書込日時で1人に特定する。特定できない場合はブロックしない

3. **MutationObserver**
   - コメント詳細パネルの表示を監視
   - パネルが表示されたらブロックボタンを追加

4. **保存データ（localStorage）**
   - `niconico_blocked_users`: ブロックしたユーザーIDの配列。ブロック判定に使うのはこれだけ
   - `niconico_blocked_user_details`: ブロックの原因になったコメントの情報（ユーザーIDごと）。今後の一覧UIなどのための補助データで、現在は画面に表示しない
     - `body`（コメント本文）、`postedAt`（投稿日時）、`videoId`、`threadId`、`fork`（コメントの種類）、`no`（コメント番号）、`blockedAt`（ブロック日時）
     - 0.1.x以前でブロックしたユーザーには詳細がない（原因のコメントが分からないため、後から補完しない）
     - ブロックを解除すると詳細も削除する

### テスト

動画ページを模したページを実際のブラウザ（Playwright）で開き、スクリプトの動作を確認します。Node.js 22以上が必要です。スクリプトを使うだけなら不要です。

```bash
npm install
npx playwright install --only-shell chromium
npm test
```

- 共有ライブラリの不足でブラウザが起動しない場合は `sudo npx playwright install-deps chromium` を実行してください
- ニコニコ動画にはアクセスしません。そのため、サイト側の仕様変更は検知できません

### スクリプトの構成

```javascript
// セクション1: ストレージ管理（localStorage）
getBlockedUsers()
addBlockedUser(userId)
removeBlockedUser(userId)

// セクション2: Fetch APIインターセプト
window.fetch = async function(...) { ... }

// セクション3: UI操作
getCommentNumber()
findButtonContainer()
addBlockButton(container)
observeCommentPanel()

// セクション4: 初期化
// DOMContentLoaded または即座実行
```
