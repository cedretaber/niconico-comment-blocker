# ニコニコ動画 コメントユーザーブロック

ニコニコ動画で任意のユーザーのコメントをブロックできるTampermonkeyスクリプトです。

## 特徴

- **ユーザー単位でブロック**: 特定のユーザーのすべてのコメントを非表示
- **制限なし**: ニコニコ標準のNG機能（100件制限）を超えて無制限にブロック可能
- **簡単操作**: コメント詳細パネルにワンクリックでブロックできるボタンを追加
- **永続化**: ブロックリストはlocalStorageに保存され、ブラウザを閉じても維持
- **管理機能**: コンソールコマンドでブロックリストの表示・解除が可能

## インストール

### 1. Tampermonkeyをインストール

お使いのブラウザに対応したTampermonkeyをインストールしてください：
- [Chrome版](https://chrome.google.com/webstore/detail/tampermonkey/dhdgffkkebhmkfjojejmpbldmpobfkfo)
- [Firefox版](https://addons.mozilla.org/en-US/firefox/addon/tampermonkey/)
- [Edge版](https://microsoftedge.microsoft.com/addons/detail/tampermonkey/iikmkjmpaadaobahmlepeloendndfphd)

### 2. スクリプトをインストール

詳細なインストール手順と使い方は [tampermonkey/README.md](./tampermonkey/README.md) を参照してください。

## 使い方

基本的な使い方：

1. ニコニコ動画のページを開く
2. ブロックしたいユーザーのコメントをクリック
3. **「このユーザーをブロック」ボタン**（赤色）をクリック
4. 複数ユーザーをブロックしたい場合は繰り返す
5. ページをリロード（F5）

詳細は [tampermonkey/README.md](./tampermonkey/README.md) を参照してください。

## 技術的な仕組み

このスクリプトは以下の技術を使用しています：

1. **Fetch APIインターセプト**: ニコニコ動画のコメントAPIをフックし、ブロックユーザーのコメントをレスポンスから除外
2. **コメント番号とuserIdの対応付け**: APIレスポンスから`no`（コメント番号）と`userId`の対応表を作成し、番号が重複する場合はコメントの種類と書込日時で特定
3. **MutationObserver**: Reactベースのコメント詳細パネルを監視し、動的にブロックボタンを追加
4. **localStorage**: ブロックリストを永続化

## 既知の制限事項

- **リロード必須**: ブロック追加後、ページをリロードするまで反映されません
- **SPA遷移未対応**: 動画間の移動時の動作は未確認です
- **仕様変更の影響**: ニコニコ動画の仕様変更により動作しなくなる可能性があります

## ライセンス

MIT License

## 注意事項

- このスクリプトは個人使用を想定しています
- ニコニコ動画の利用規約を遵守してご使用ください
- ニコニコ動画の仕様変更により、予告なく動作しなくなる可能性があります
