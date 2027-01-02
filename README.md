# Compositor — Misty WebDesk Template

Misty Compositor 用の WebDesk テンプレートです。9つのワークスペースを並べる **MetaView** と、実ウィンドウを全画面で操作する **Focus** ビューを提供します。

## 必要環境

- Misty Compositor: `feat/compositor-template-extensions` 以降
  (`clip` / `interactive` / `park` / `from` / `resize:"defer"` / cubic-bezier / close hook)
- misty-webdesk: `54ae2a1` 以降の host
  (`template.state` / providers / `surface.*` など)

## 起動・確認

```sh
MISTY_TEMPLATE_DIR=$PWD misty-compositor --template compositor
webdesk-host
```

```sh
MISTY_TEMPLATE_DIR=$PWD misty-compositor --check-template compositor
webdesk-host --check-manifest compositor/ui/webdesk/webdesk.json
node --check compositor/config.js compositor/lib/*.js compositor/ui/webdesk/app.js
```

## 構成

| ファイル | 内容 |
| --- | --- |
| `compositor/config.js` | Template エントリ。状態・入力・ウィンドウ配置の初期化 |
| `compositor/template.json` | Template 名・Ly ログイン画面での表示名（`displayName`）・説明 |
| `compositor/lib/constants.js` | デフォルトお気に入り・キーコード・時間定数 |
| `compositor/lib/state.js` | ワークスペース・ランチャー・Focus 状態、お気に入り設定の正規化 |
| `compositor/lib/geometry.js` | 高さ1080・画面比率追従デザイン座標から出力座標への変換 |
| `compositor/lib/layout.js` | `__misty_on_layout`（MetaView / Focus 配置） |
| `compositor/lib/transitions.js` | `__misty_on_transition`（スライド・ズーム・close） |
| `compositor/lib/input.js` | `__misty_on_input`（キーボード操作） |
| `compositor/lib/windows.js` | アプリ起動・ウィンドウ割当・ワークスペース切替 |
| `compositor/ui/webdesk/webdesk.json` | WebDesk manifest（フルスクリーン `desk` サーフェス、providers） |
| `compositor/ui/webdesk/index.html` / `style.css` / `app.js` | Template state を描画する WebDesk UI |
| `compositor/ui/webdesk/sdk.js` | misty-webdesk SDK のコピー |
| `compositor/ui/webdesk/assets/` | フォント（Archivo / Archivo Black）、装飾画像 |
| `compositor/launcher.example.json` | お気に入り設定のサンプル |

## ランチャー

画面左側にランチャーがあります。左下の縦罫線横の2つの丸がタブ表示で、左が **タブ1（お気に入り）**、右が **タブ2（インストール済みアプリ一覧）** です。選択中のタイトルは右へ 40px スライドします。

### タブ1（お気に入り）のカスタマイズ

`~/.config/misty/compositor/launcher.json` を編集すると、HTML/CSS/JS を触らずにタブ1を変更できます。保存後約1秒で自動反映され、テンプレートの再起動は不要です。

```json
{
  "favorites": [
    { "id": "alacritty", "label": "ALACRITTY", "appId": "Alacritty", "match": "Alacritty" },
    { "id": "firefox", "label": "FIREFOX", "appId": "firefox", "match": "firefox" },
    { "id": "yazi", "label": "YAZI", "launch": ["alacritty", "-e", "yazi"], "match": "yazi" }
  ]
}
```

- `label`: 表示名（大文字表示）
- `appId`: デスクトップアプリID（`Misty.apps.launch()` で起動）
- `launch`: コマンド文字列または引数配列（`Misty.spawn()` で起動）。`appId` とどちらか一方を指定
- `match`: 起動したウィンドウをこの項目として扱う正規表現（省略時は `appId` / `label` から生成）
- `id`: 内部識別子（省略時は自動生成）
- 最大3件。4件目以降は無視されます。
- ファイルが無い場合は `TERMINAL / FIREFOX / YAZI` にフォールバックします。
- 不正なJSONの場合は直前の有効な設定を維持します。

タブ2はインストール済みアプリを名前順で自動表示します。アプリの追加先はアクティブなワークスペースで、1ワークスペース最大2アプリです。

## 表示・レイアウト

- デザインは高さ1080px固定で、画面高さに合わせて拡大縮小します。幅は画面比率に追従し（最小1440px = 4:3）、16:9では1920×1080の配置になります。16:10 / 3:2 / 4:3 / ウルトラワイドでも上下左右に白い余白を出しません。
- 右側のワークスペース列は右端基準で、MetaView ではアクティブなワークスペースを中央に、前後を上下スロットに表示します（最大3枚）。
- MetaView のワークスペースには抽象的なラベルのみを表示し、実ウィンドウは画面外にクリップします。1アプリは全面、2アプリは左右分割（1つ目が右、2つ目が左）です。
- Focus ではアクティブなワークスペースを全画面へ拡大し、実ウィンドウを表示します。1アプリは全面、2アプリは左右分割で、選択中は白枠・非選択はグレー枠になります。右端にワークスペースインジケーター（9個のドット）を表示します。Focus のズーム・フェードは `requestAnimationFrame` 駆動です。
- MetaView のワークスペース移動は上下スライドで、高速な連続移動時は短い時間（280ms）で追従します。
- Focus 中に上下のワークスペースへ移動すると、旧ワークスペースが画面外へスライドし、新しいワークスペースが反対側から入るアニメーション（通常420ms / 連続移動時280ms）になります。
- MetaView 右下には Marisa のシルエット画像、Focus では同じ位置に Mini-Hakkero の画像を表示します。MetaView ではワークスペース上で白、白背景やワークスペースの隙間では黒く反転表示されます。
- 右上に Sound / Battery を表示します（ワークスペース1がアクティブな MetaView 時のみ）。Battery は `Misty.stats.battery()` を5秒ごと、Sound は manifest provider の `wpctl` を1秒ごとに取得します。取得できない場合はデモ値（Sound 30% / Battery 90%）を表示します。
- 左上にローカル時刻（`HH:MM` / 年 / 曜日 / `MM/DD`）を表示します。時計は分が変わるときのみ更新します。

## 操作

### MetaView

| キー | 動作 |
| --- | --- |
| `↑` / `↓`、`K` / `J` | ランチャー選択（長押しで連続移動、端で停止） |
| `←` / `→`、`H` / `L` | タブ1 ⇔ タブ2 |
| `Enter` | 選択中の項目をアクティブなワークスペースへ追加 |
| `Super+Enter` / `Super+F` / `Super+E` | お気に入り1〜3行目を追加 |
| `Super+Q` | 最後に追加したアプリを削除 |
| `Super+↑` / `Super+↓`、`Super+K` / `Super+J` | 前後のワークスペースへ移動（長押しで連続移動） |
| `Super+1..9` | 指定ワークスペースへ移動（テンキー対応） |
| `Super+O` | Focus へ入る |

### Focus

| キー | 動作 |
| --- | --- |
| `Super+O` | MetaView へ戻る |
| `Super+Left` / `Super+Right`、`Super+H` / `Super+L` | 分割されたアプリ間でフォーカス移動 |
| `Super+Enter` / `Super+F` / `Super+E` | お気に入り1〜3行目を追加 |
| `Super+Q` | フォーカス中のアプリを削除 |
| `Super+↑` / `Super+↓`、`Super+K` / `Super+J` | 前後のワークスペースへ移動（全画面のまま） |
| `Super+1..9` | 指定ワークスペースへ移動（全画面のまま） |
| その他のキー | フォーカス中のアプリへ渡す |

`Super+Esc` または `Ctrl+Alt+Esc` で Compositor を終了します。

## 調整ポイント

- デフォルトのお気に入り / アプリ定義: `compositor/lib/constants.js`
- 選択移動量・アニメーション時間・フォーカス倍率: `compositor/ui/webdesk/style.css`（`--selection-shift` / `--selection-duration` / `--focus-duration` など）
- テンプレート状態・お気に入り読み込み: `compositor/lib/state.js`
- ウィンドウ配置・マッチング・起動: `compositor/lib/windows.js` / `layout.js` / `geometry.js`
