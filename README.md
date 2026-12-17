# Combinatorial Playground

Ver.1.0 開発仕様書セット 改訂3

旧版を置き換える正本。PlayとPuzzleを二本柱とし、Nim・初心者向け用語・早期試遊を追加。

組合せゲームを誰でも楽しめる、アカウント不要のブラウザゲームサイト。最初は有限半順序ゲームを中心とする。遊び・普及を優先し、解析は任意で開く。

## 文書案内
- [Revision 3](docs/REVISION_3.md) 第1回試遊と優先する変更点・段階別受入条件
- [VISION](docs/VISION.md): 目的と優先順位
- [SPECIFICATION](docs/SPECIFICATION.md): 機能仕様
- [MATHEMATICAL_RULES](docs/MATHEMATICAL_RULES.md): 数学的定義
- [UI_UX](docs/UI_UX.md): 画面と操作
- [ARCHITECTURE](docs/ARCHITECTURE.md): 実装設計
- [TESTING](docs/TESTING.md): 検証基準
- [ROADMAP](docs/ROADMAP.md): 段階的開発
- [PUZZLE_COMPETITION](docs/PUZZLE_COMPETITION.md): パズル・競技仕様
- [PLAYTEST](docs/PLAYTEST.md): 試作版と調整計画
- [AGENTS](AGENTS.md): 開発エージェントへの指示

V0.1 と V0.P は完了済み。以下の初回指示は改訂2の履歴として保持。初回指示は `CODEX_FIRST_TASK.md`、早期試作指示は `CODEX_PUZZLE_PROTOTYPE.md` を参照。

「必須」はVer.1の合意事項、「暫定」は実装時に検証・調整可能な設計値。「将来」はVer.1の対象外。文書間に矛盾があれば数学的定義はMATHEMATICAL_RULES、機能範囲はSPECIFICATION、画面はUI_UXを優先し、矛盾を報告する。

## V0.P.2 Competition 試作版

[改訂3追補](docs/COMPETITION.md) に第2回試遊後の問題形式、採点、手動探索、Challenge の固定問題一覧と検証方法をまとめています。

[試遊・CI・自動公開・復旧の手順](docs/PROTOTYPE_RUNBOOK.md) を参照。ゲームバランスは試遊用の暫定設定です。
