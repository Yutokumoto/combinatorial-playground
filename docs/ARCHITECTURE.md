# 技術設計

[改訂3の変更と受入条件](REVISION_3.md) を優先する。試作では出題用 Worker と終了後専用 Worker を分離する。現問と先行2問を上限とし、出題前の判定・解法情報は Worker 内に留める。分類と正規化の責務は src/puzzle/classification.ts が持つ。

## A1 技術方針
TypeScript、React、Vite、SVG、Web Worker、IndexedDB、LocalStorage、Vitest、Playwright。GitHub Pages静的公開。専用サーバー不要。依存バージョンは実装時に互換性を確認し固定、lockfileをコミット。GitHub Pagesのサブパスと直接アクセスを考慮しhash routing等を採用。クラウド開発で `npm ci`, `npm run dev`, `npm run build`, `npm test`, `npm run test:e2e` を用意する。

## A2 推奨構造（暫定）
```
src/core/           game types, poset, operations
src/games/poset/    rules, generator, adapter
src/games/chomp/    builder, renderer
src/games/divisor/  factorization, builder, renderers
src/analysis/       reference, solver, enumeration, worker
src/controller/     turn, history, CPU, sessions
src/storage/        schemas, migration, IndexedDB, share
src/ui/             routes, components, themes, i18n
src/guide/          tutorials, puzzles
 tests/             unit, property, integration, e2e
```
依存方向はUI→Controller→Game API→core、解析はcoreを参照。coreはDOM/React/保存に依存しない。保存・表示形式に数学ルールを埋め込まない。

## A3 データモデル
GameDefinition: gameType, node IDs, strict relations, poison IDs, game metadata (divisor N, coordinates etc), generator seed/version. Position: remaining IDs or bitset; terminal result (winner/reason) はセッション側で保持。Presentation: labels, coordinates, selected view。Session: initial/current state, players, turn, moves, undo/redo, outcome, options。解析キーには定義・ルール・残存状態を含める。座標やラベルは解析キーに含めない。同型統合はしない。
Game APIは合法手、遷移、終局、serialize/deserialize、state keyを提供。SG適用条件を明示し、将来の非不偏・非通常形を無条件にSG解析しない。

## A4 半順序内部処理
BigIntビット集合（32ビット超に対応）。推移閉包・被覆関係・上集合マスク・毒元下集合。頂点追加削除時に再構築。解析はメモ化再帰、P/N専用探索、直和分解、XOR、必要に応じて鎖/反鎖の既知式。巨大入力に安全上限。参照実装は小規模向け集合操作による独立検証器。キャッシュは有界、完全結果のみ確定値として再利用。編集時は同一数学定義と証明できるもの以外を無効化。

## A5 Worker
SG/P-N/全着手/列挙/木/CPU/高負荷生成をWorkerへ。requestId、position revision、budget、result statusを持つ。メインスレッドは描画・入力・進行管理。古い結果は破棄。同期再帰中にメッセージが処理できない場合は協調的分割またはWorker terminateで確実に停止。停止後再生成。メモリ/深さ/ノード数の安全上限、時間予算、計算中・完了・部分・未判定・中止・エラーの状態を区別。進捗は実測探索数など。通常対戦では必要なCPU/指定生成以外の解析を起動しない。

## A6 保存
版付きJSON: schemaVersion, gameType, name, nodes (ID/label/座標), relations, poison, remaining, metadata, optional session。BigIntは10進文字列またはID配列でJSON化。外部入力はスキーマ、ID重複、関係循環、毒元存在、残存集合の妥当性、棋譜の合法性、サイズを検証。任意コード評価禁止。未知版は安全に拒否し、旧版は移行関数を用意。IndexedDBにお気に入り/セッション/履歴。設定はLocalStorage。失敗時は通知しJSONバックアップを案内。
URLフラグメントに版付き圧縮/符号化データ。デコード前後のサイズ制限。共有データに個人情報を既定で含めない。QR容量超過時はJSON。CSVは部分結果/判定状態/局面IDを記録し、表計算の式注入対策。PNGはSVGを画像化（テーマ、盤面、毒表示を反映、解析はユーザー選択時のみ）。

## A7 暫定値と未決事項
UIの数値上限・Workerのメモリ制限・生成分布・CPU確率・共有URL最大長・ライブラリ版は端末検証後に決定する。無制限計算も物理的な安全上限を持つ。初回はクラウド環境でテストし、実機スマホはユーザー確認を要する。公開権限やGitHub接続は未確認。

## A8 Puzzle層
`src/puzzle/` に生成器・検証器・難易度評価・問題プール・競技セッション・採点・記録を分離。`src/games/nim/` はPosetコアまたは同等の厳密なXOR実装を利用。UIは既存盤面描画を流用し、仮想盤面は問題本体とは別の状態にする。正解検証はWorker、出題前に完了。セッションタイマーは単調時計を使用し、描画間隔に依存しない。出題待ちを公平に処理する。問題ID、生成器版、難易度モデル版、採点版、ルール版を保存。シード付き生成に加えて共有用の検証可能な問題セットを保存し、異なる端末で再現。IndexedDBに競技履歴、設定別PB、復習、試遊データを追加。外部からの問題・解答データは再検証し、採点値を盲信しない。静的サイトのためクライアント改変への不正防止・公開ランキングは保証しない。
