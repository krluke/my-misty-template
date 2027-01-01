# Compositor — Launcher Screen

`compositor.png` の初期画面を、HTML / CSS / JavaScript で再現したものです。

## Misty Template (`compositor/`)

このリポジトリの `compositor/` は Misty Compositor 用の WebDesk Template です。
ルート直下の HTML/CSS/JS はブラウザ確認用のデザインプロトタイプとして残しています。

### 必要バージョン

- Misty Compositor: `feat/compositor-template-extensions` 以降の拡張
  (`clip` / `interactive` / `park` / `from` / `resize:"defer"` / cubic-bezier / close hook)
- misty-webdesk: `54ae2a1` 以降の host
  (`transparent` / `input:"none"` / 軽量 `template.state` / `surface.setKeyboard` 等)

### 起動

```sh
MISTY_TEMPLATE_DIR=$PWD misty-compositor --template compositor
# 別ターミナル等 (Nix devShell など) で
webdesk-host
```

### 構成

| ファイル | 内容 |
| --- | --- |
| `compositor/config.js` | Template エントリ。状態・入力・実ウィンドウ配置の初期化 |
| `compositor/lib/constants.js` | アプリ定義・イベントキーコード・時間定数 |
| `compositor/lib/state.js` | 9 ワークスペース・ランチャー・フォーカス状態 |
| `compositor/lib/geometry.js` | 高さ1080・画面比率追従デザイン座標から出力座標への変換 |
| `compositor/lib/layout.js` | `__misty_on_layout`（MetaView / Focus 配置） |
| `compositor/lib/transitions.js` | `__misty_on_transition`（スライド・ズーム・close） |
| `compositor/lib/input.js` | `__misty_on_input`（キーボード操作） |
| `compositor/lib/windows.js` | アプリ起動・ウィンドウ割当・ワークスペース切替 |
| `compositor/ui/webdesk/webdesk.json` | WebDesk manifest（フルスクリーンの `desk` サーフェス） |
| `compositor/ui/webdesk/index.html` / `style.css` / `app.js` | Template state を描画する WebDesk UI |
| `compositor/ui/webdesk/sdk.js` | misty-webdesk SDK のコピー |

### アプリ起動とタブ1のお気に入り設定

タブ1（お気に入り）は、ユーザー設定ファイル **`~/.config/misty/compositor/launcher.json`** でカスタマイズできます。ファイルが無い場合や不正な場合は、`compositor/lib/constants.js` の `COMP_DEFAULT_LAUNCHER_FAVORITES`（TERMINAL / FIREFOX / YAZI）にフォールバックします。サンプルは `compositor/launcher.example.json` です。

```json
{
  "favorites": [
    { "id": "alacritty", "label": "ALACRITTY", "appId": "Alacritty", "match": "Alacritty" },
    { "id": "firefox", "label": "FIREFOX", "appId": "firefox", "match": "firefox" },
    { "id": "yazi", "label": "YAZI", "launch": ["alacritty", "-e", "yazi"], "match": "yazi" }
  ]
}
```

- `label`: タブ1に表示する名前（大文字表示）
- `appId`: デスクトップアプリID（`Misty.apps.launch()` で起動）
- `launch`: 任意のコマンド文字列、または引数配列（`Misty.spawn()` で起動）。`appId` とどちらか一方を指定
- `match`: 起動したウィンドウをこの項目として扱うための正規表現（省略時は `appId` / `label` から自動生成）
- `id`: 内部識別子（省略時は自動生成）
- 最大3件。4件目以降は無視されます。
- `webdesk.json` の `launcher_config` provider が1秒ごとに読み込み、変更を保存するとテンプレート再起動なしでタブ1が更新されます。
- `Super+Enter` / `Super+F` / `Super+E` はタブ1の1〜3行目に対応します。
- タブ2は従来どおりインストール済みアプリ一覧を自動表示します（`Enter` で起動）。

1 ワークスペース最大 2 アプリです。上限を超える追加入力は無視されます。

### 操作

- `↑/↓` / `J/K`: ランチャー選択
- `Enter`: 選択アプリをアクティブワークスペースへ追加
- `Super+Enter/F/E/D`: アプリを追加
- `Super+Q`: 最後に追加したアプリを削除
- `Super+↑/↓` / `Super+K/J`: ワークスペース移動
- `Super+1..9`: 番号指定でワークスペース移動
- `Super+O`: MetaView ⇔ Focus
- Focus 内初期フォーカス: 最後に追加したアプリ
- Focus 内フォーカス移動: `Super+Left/Right` または `Super+H/L`
- Focus 内の通常キーはアプリへそのまま渡されます
- `Ctrl+Alt+Esc` / `Super+Esc`: Compositor の終了ショートカット

### ステータス表示

- Battery: Template が `Misty.stats.battery()` を 5 秒ごとに取得して WebDesk UI に配信
- Sound: WebDesk manifest の command provider `sound_volume` (`wpctl get-volume`) を UI が読み取り
- 取得できない場合はデモ値 (Sound 30% / Battery 90%) を表示します

### 検証

```sh
MISTY_TEMPLATE_DIR=$PWD misty-compositor --check-template compositor
webdesk-host --check-manifest compositor/ui/webdesk/webdesk.json
node --check compositor/config.js compositor/lib/*.js compositor/ui/webdesk/app.js
```

## プレビュー

`index.html` をブラウザで直接開くか、ローカルサーバーを立てて確認してください。

```bash
cd Compositor
python3 -m http.server 8081
# http://localhost:8081/
```

`8080` は別のサーバー（nginx）が使用している環境があるため、空いているポート（例：`8081`）を指定します。

親ディレクトリ（`Design/`）で `npm run dev` を起動している場合は、次のURLで確認できます。

```text
http://localhost:5173/Compositor/
```

## 操作

- 初期状態では **TERMINAL** が選択されており、タイトルが右へ 40px ずれて表示されます（`--selection-shift`）。
- <kbd>↓</kbd> / <kbd>↑</kbd> キー、または Vim キーバインドの <kbd>J</kbd> / <kbd>K</kbd> で選択を移動します（`TERMINAL → FIREFOX → YAZI → OTHERS`、端では反対端へループ）。
- 選択されたアプリのタイトルだけが右へスライドし、直前のタイトルは元の位置へ戻ります。
- **初期ワークスペース**：ページ読み込み時点で、アプリ未追加の空白ワークスペースが **1〜9 の9つ** 存在します。初期アクティブはワークスペース **1**（メイン表示）で、下段にワークスペース **2** が見えています。
  - 番号は追加順に **1〜9** で、各ワークスペースの右端（右上）に白文字で表示されます。番号はワークスペースと一緒に移動します。
  - ワークスペースはこの9つで固定です。新規ワークスペース作成機能は使用しないため削除済みで、`Alt+Shift+Enter / F / E / D` などは未割り当てです（ワークスペース自体を削除するキーもありません）。
- **アクティブなワークスペースへのアプリ追加**：
  - 通常ショートカット（<kbd>Alt</kbd>+<kbd>Enter</kbd> / <kbd>F</kbd> / <kbd>E</kbd> / <kbd>D</kbd>）を押すと、メイン位置で選択中のワークスペース内にそのアプリが追加されます。追加したアプリのランチャー行も選択状態になります。
  - ランチャーで選択中のアプリ行のまま <kbd>Enter</kbd> を押しても、同じようにアクティブなワークスペースへそのアプリが追加されます。
  - 1つ目は領域全体、2つ目は左半分（1つ目は右半分へ縮小）に入ります。1つのワークスペースに追加できるのは最大2つで、3つ目以降の追加は無視されます。
  - 新しく追加されるタイルは、左から右へスライドインします（現在 380ms）。
  - フォーカス中（`Alt+O`）でも同じショートカットでアプリを追加でき、全画面のプレースホルダー画面も同じようにスライド・分割更新されます。
- **<kbd>Alt</kbd>+<kbd>↑</kbd> / <kbd>↓</kbd>**（Shift 不要）、または Vim キーバインドの **<kbd>Alt</kbd>+<kbd>K</kbd> / <kbd>Alt</kbd>+<kbd>J</kbd>**：アクティブなワークスペースを上下に切り替えます（<kbd>K</kbd> = 上、<kbd>J</kbd> = 下）。端では止まります（ループしません）。
  - 左右矢印キーを使う既存操作がないため、Vim の <kbd>H</kbd> / <kbd>L</kbd> は現在未割り当てです。
  - アクティブなワークスペースは常にメインスロットに表示されます。
  - すぐ上に前のワークスペース、すぐ下に次のワークスペースがある場合は、上端（一部クリップ）・メイン・下段の3枚が同時に見えます（`compositor3.png` 相当）。
- **<kbd>Alt</kbd>+<kbd>1</kbd> 〜 <kbd>Alt</kbd>+<kbd>9</kbd>**：番号を指定してワークスペースへ直接移動します（テンキーも可）。MetaView ではアクティブなワークスペースが切り替わり、フォーカス中はその番号のワークスペースを全画面のまま表示します。
- **<kbd>Alt</kbd>+<kbd>O</kbd>**：アクティブなワークスペースを大画面の詳細ビュー（フォーカス）へ切り替えます。もう一度押すと MetaView へ戻ります。
  - フォーカス中も MetaView 側の状態は保持され、次の操作が利用できます。
    - `Alt+O`：MetaView へ戻る
    - `Alt+Enter / F / E / D`：アクティブなワークスペースへアプリを追加（最大2つ、3つ目は無視）
    - `Alt+Q`：最後に追加したアプリを削除
    - `Alt+J / K` または `Alt+↑ / ↓`：上下のワークスペースへ移動（全画面のまま、切り替え先は最初から詳細表示で表示。MetaView の大きな文字・番号は表示されない）
    - `Alt+1〜9`：指定番号のワークスペースへ直接移動（全画面のまま）
  - 上記以外のキー（ランチャー選択の `↑ / ↓ / J / K` など）はフォーカス中は無視されます。
  - 実際のアプリケーション画面はまだ未実装のため、現在はアプリごとのプレースホルダー画面（ダークパネル＋小文字のアプリ名）を表示します。1アプリなら全面、2アプリなら左に2つ目・右に1つ目を配置します。空のワークスペースでは黒い画面になります。フルスクリーン時の画面領域は左右 28px・上下 16px の余白、2アプリ間は 12px の隙間で表示します。
  - MetaView 上のアクティブなワークスペース自身が全画面へ拡大し、`Alt+O` で元の位置へ縮小して戻ります（現在 380ms）。時計・ランチャー・他のワークスペースはフェードアウト／フェードインします。
  - 拡大と同時に、MetaView の小文字ラベルと番号が徐々に消え、ダークグレーのアプリ画面プレースホルダーとアプリ名が徐々に現れます。戻るときは逆に、灰色の画面が徐々に薄くなって消え、MetaView のラベルと番号が徐々に現れます。黒いワークスペース背景は同じ要素のまま連続して切り替わります。
  - ただし **MetaView の番号は、フォーカス開始と同時に即座に非表示** になります（フォーカス中に一瞬見えることがないようにするため）。戻るときはラベルと一緒に徐々に現れます。
  - フォーカス中は、画面右端に **ワークスペースインジケーター** を表示します（`compositor-focus.png` 準拠）。細い白い縦線と、9つのワークスペースに対応する9個の丸を縦に並べ、現在のワークスペースは白い塗りつぶし、それ以外は白い輪郭で表示します。インジケーターはフォーカス開始時にフェードインし、戻るときにフェードアウトします。
- **<kbd>Alt</kbd>+<kbd>Q</kbd>**：アクティブなワークスペース内のアプリケーションを1つ削除します（Shift は不要、後から追加したものから順に削除）。
  - 2つ入っている場合は、最後に追加した2つ目が削除され、残った1つ目が全面表示に戻ります。
  - 1つ入っている場合は、そのアプリが削除されて空のワークスペースに戻ります。
  - アプリが入っていないワークスペースでは何も起きません。ワークスペース自体は削除されず、番号も維持されます。
  - ランチャーの選択状態は変わりません。
  - フォーカス中（`Alt+O`）でも利用でき、全画面のプレースホルダー画面も同じ順番で更新されます（2つ目が消えると1つ目が全面へ拡大）。

## システムステータス（右上）

- **MetaView でワークスペース1がアクティブなときだけ**、右上に `Sound` / `Battery` と黒い縦バーを表示します（`compositor-data.png` 準拠）。縦バーの幅は左端の縦線と同じ24pxで、右端はアクティブなワークスペース（黒い四角形）の右端に揃います。縦バーと文字の下端は、ワークスペース同士の統一ギャップと同じ **8px** 上に配置しています（`Sound` / `Battery` は Archivo Black、縦バーと一緒に上へ4px移動）。
- ステータスはワークスペース1に属しており、ワークスペース1→2ではワークスペース1と同じ時間・イージングで一緒に上へ移動し、2→1では上から同じように現れます。ワークスペース切り替え時のフェードは行いません。フォーカス中（`Alt+O`）のみフェードアウトして非表示になります。
- 文字は90°時計回りに回転した縦書きで、数値は「文字の中の塗り」で表現します。
  - 0%：文字の外寸はそのままに、内側へ黒いアウトライン＋白い塗り（中抜き）
  - 値が増えると、単語の上側から下側へ向かって黒く塗りつぶされる
  - 100%：中抜きなしの全面黒（Battery と同じ見た目。中抜き時と外寸は同じ）
- 現在のデモ値は **Sound 30% / Battery 90%** です。Sound は上側30%が黒・下側70%が中抜き、Battery は上側90%が黒・下側10%（末尾 y の下部）が中抜きになっています。
- 値は `app.js` の `STATUS_LEVELS`、塗りの範囲計算に使う文字インク範囲は `STATUS_INK` で変更できます。

## ワークスペース9の下の縦線

- MetaView でワークスペース9がアクティブなとき、ワークスペース9の下に、右上の縦バーと同じ要領（幅24px・右端をワークスペース右端に揃える）の黒い縦線を表示します。
- ワークスペース9の下端からは、ワークスペース同士の統一ギャップと同じ **8px** 空けています。画面下端までは左端の縦線と同じ24pxの余白を残す位置まで伸ばしています（CSS座標で上端 y=647px、下端 y=1056px、高さ409px）。左端の縦線の下端（y=1056px）と揃います。
- ワークスペース9に紐づいて同じ時間・イージングでスライドするため、8→9では下から現れ、9→8では下へ抜けます。フォーカス中（`Alt+O`）はフェードアウトして非表示になります。

## ワークスペースの間隔

- ワークスペース同士の縦方向のギャップは、表示中のスロット（上・中央・下）と画面外の待機スロットを含めてすべて **8px** に統一しています。
- 中央スロットは y=213〜639px、上スロットは y=-221〜205px（画面には 0〜205px がのぞく）、下スロットは y=647〜1073px、画面外の上下スロットは ±868px 移動した位置です。
- 右上の縦バー（ワークスペース1の上）と、ワークスペース9の下の縦線も、ワークスペースとのギャップを同じ **8px** に揃えています。

## 時計

左上の表示はブラウザのローカル時刻に合わせて自動更新されます（1秒ごとに確認し、値が変わったときだけ書き換え）。

| 表示 | 形式 | 例 |
| --- | --- | --- |
| 時刻 | 24時間制 `HH:MM` | `16:23` |
| 年（縦書き） | 西暦4桁 | `2026` |
| 曜日 | 英語のフルスペル大文字 | `MONDAY` |
| 日付 | ゼロ埋め `MM/DD` | `11/23` |

## 構成

| ファイル | 内容 |
| --- | --- |
| `index.html` | 画面のマークアップ（時計・縦罫線・ランチャー行） |
| `styles.css` | 高さ1080・画面比率追従のデザインキャンバス、タイポグラフィ、選択アニメーション |
| `app.js` | 画面比率に追従した拡大縮小、時計の自動更新、矢印キーによる選択移動、ワークスペースの切り替え、ワークスペース内へのアプリ追加・削除、`Alt+O` のフォーカス切り替え、システムステータスの塗り表示 |
| `assets/fonts/archivo-latin-var.woff2` | Web 配信用の Archivo 可変フォント（SIL OFL 1.1） |
| `assets/fonts/archivo-black-latin.woff2` | `Sound` / `Battery` 用の Archivo Black（静的フォント、SIL OFL 1.1） |
| `assets/fonts/OFL.txt` | フォントライセンス |
| `compositor*.xcf` / `*.png` | 制作元の GIMP データと参考画像 |
| `Archivo-*.ttf` | 制作元の Archivo フォント |

## 実装メモ

- `EMPTY` 行は削除し、`TERMINAL → FIREFOX → YAZI → OTHERS` の4行構成にしています。初期選択は `TERMINAL`、TERMINAL の画面表記は `Super+Enter`（アクティブなワークスペースへの追加は `Alt+Enter`）です。行位置は4行配置に詰めています。
- ページ読み込み時に `seedInitialWorkspaces()` でアプリ未追加の空白ワークスペースを9つ生成し、1〜9の番号を付けます。初期アクティブはワークスペース1（`activeWorkspaceIndex = 0`）です。
- 空白ワークスペースは `data-app="empty"`、レイアウトの `data-count="0"` で開始し、タイルを持ちません。後からアプリを追加すると通常のタイル配置になります。
- デザイン座標は高さ 1080px 固定で、幅は画面比率に追従します（最小 1440px = 4:3）。`--scale` は高さに合わせて拡大縮小し、縦方向の配置は 16:9 のまま、横方向は右端のワークスペース列を基準に左側のランチャー領域が伸縮します。16:9 では従来どおり 1920×1080 の配置になり、16:10 / 3:2 / 4:3 などの縦長比率でも上下に白い余白を出さず表示できます。4:3 より狭い比率では横幅に合わせた拡大縮小にフォールバックします。
- タイポグラフィは時計・ランチャー・ワークスペース番号などの本文が Archivo 可変フォントの weight 900 ベース、右上ステータスの `Sound` / `Battery` は **Archivo Black**（静的フォント、weight 400）です。GIMP の XCF メタデータでフォント（Archivo Black）と各サイズ（82 / 47 / 50 / 35 / 90 / 30px）を確認し、参考画像に合わせて位置とウェイトを微調整しています。
- 左上の時計・縦罫線・ランチャー・ワークスペースの位置は `compositor-data.png` をベースに調整しています（時刻・曜日・日付・縦書きの年の相対位置は参考画像どおりに保ちつつ、左群・右群ともに参考画像より14px左へ移動し、画面左右の端との余白をどちらも18pxに揃えています。縦罫線は x=28px・幅24px・高さ830px、ワークスペースは左 1145px・右端 1902px）。ワークスペース同士のギャップは参考画像の7px/11pxから **8px 均一** に変更しています。
- ランチャーのアプリ名は、**非選択時（通常時）の先頭（インクの左端）がすべて x=370px に揃う**ように各タイトルの `left` を個別に調整しています（グリフごとの左側余白を補正）。選択中のタイトルだけがそこから 40px 右へスライドします。
- 時計は `<p>` の初期値を置き換える方式で、ページ読み込み直後・フォーカス復帰時・タブ表示復帰時にも即時更新します。
- 選択の動きは `styles.css` の `--selection-shift`（移動量、現在 40px）、`--selection-duration`（時間）、`--selection-ease`（イージング）で調整できます。
- ワークスペースの動きは `--workspace-duration`（現在 420ms）と `--workspace-ease` で調整できます。スロット位置は `styles.css` の `.workspace[data-slot="…"]` に定義しています。
- ワークスペース内のアプリ領域は背景なし（透明）にし、左上にアプリ名を小文字の白文字（`terminal` / `firefox` / `yazi` / `others`）だけを表示しています（試験表示）。各ワークスペースには番号（`data-workspace` / `aria-label`）と、任意でアプリ領域（`data-app`）を記録しています。
  - 1アプリ時は 16:9 の領域1つ。2アプリ時は左右半分ずつ（1つ目が右、2つ目が左）に配置し、追加できるのは最大2つまでです。領域は透明ですが、レイアウトと追加アニメーションは維持しています。
  - 領域の色・文字色・余白・文字サイズは `styles.css` の `--tile-color`（現在 `transparent`）/ `--tile-name-color`（現在 `#ffffff`）/ `--tile-gap`（左右の余白、現在 20px）/ `--tile-split-gap`（タイル間、現在 6px）/ `--tile-name-size`（現在 56px）/ `--tile-name-inset-x` / `--tile-name-inset-y` で調整できます。
  - アプリ追加時のスライド時間は `--app-add-duration`（現在 380ms）と `--app-add-ease` で調整できます。
- `compositor3.png` の3枚表示は、3枚以上のワークスペースがある状態で `Alt+↑` により前後の隣接ワークスペースが同時に見える位置へ切り替えたときの表示に対応しています。
- フォーカスビューは、アクティブな `.workspace` 自身を画面比率に応じた `--focus-scale-x` / `--focus-scale-y` で全画面へ拡大し、その内部で `.workspace__layout` / `.workspace__number`（MetaView 表示）と `.focus-layer`（詳細プレースホルダー）をクロスフェードさせています。`.focus-layer` の中は `.app-screen`（背景色 `--focus-screen-color`）と `.app-screen__name` で、本物のアプリ画面を実装する際はこの中身を差し替える想定です。フォーカスのズーム・フェードは `requestAnimationFrame` で進捗を更新する JS 駆動にしてあり、CSS transition 終了時に WebKit の合成レイヤーが一瞬古い状態を表示する問題を避けています。
  - `.focus-layer` 内の `.app-screen` は絶対配置＋CSSトランジションで、フォーカス中のアプリ追加・削除にも対応しています。フォーカス中のワークスペース切り替えは Focus → Focus の移動として扱い、`.compositor.is-focus-switching` 中はトランジションを止めて `.workspace__layout` / `.workspace__number` を強制非表示、`.focus-layer` を即時表示にします。これにより MetaView の大きなアプリ文字が一瞬表示されることを防ぎ、最初から詳細表示の状態で切り替わります。
  - 時間・イージング・色・文字サイズは `--focus-duration` / `--focus-ease` / `--focus-screen-color` / `--focus-name-size` で調整できます（`--focus-name-size` は 757×426 のワークスペース内でのローカル px。全画面時は約 2.536 倍の 64px になります）。
- フォーカス中の番号は `.compositor.is-focus-mode .workspace.is-focused .workspace__number` で `opacity: 0; transition: none;` を適用し、フォーカス開始時に即時非表示にしています（戻るときは通常のフェードイン）。番号の代わりに `.workspace-indicator`（右端 x≈1906.5px、9個のドット：直径18px・間隔20px、上下の白線）を表示します。インジケーターのドットはワークスペース切り替えに合わせて塗りつぶし位置が移動します。
- ワークスペースの数は `app.js` の `MAX_WORKSPACES = 9` で固定です（初期9つを生成し、新規作成機能は実装していません）。番号は `.workspace__number`（白文字、右上）に表示し、`data-workspace` と `aria-label` も対応しています。
- システムステータスは `index.html` の `.system-status`、`styles.css` の `.system-meter--sound` / `.system-meter--battery` で構成しています。文字は同梱の **Archivo Black**（`assets/fonts/archivo-black-latin.woff2`、weight 400）で、SVG の `<text>` を `rotate(90)` で回転し、中抜きは「白塗りテキスト＋SVG マスクでグリフ形状にクリップした内側ストローク」で表現しているため、中抜き時と黒塗り時の文字の外寸が一致します。黒塗りレイヤーは上側からパーセントでクリップしています。スロット同期は `app.js` の `layoutWorkspaces` が `.system-status[data-slot]` を更新し、`styles.css` の `.system-status[data-slot="…"]` がワークスペースと同じ transform を適用します。フォーカス中は `.compositor.is-focus-mode .system-status` でフェードアウトします。ワークスペース9の下の縦線は `index.html` の `.end-line` で、`app.js` の `layoutWorkspaces` が `.end-line[data-slot]` をワークスペース9のスロットに合わせて更新し、`.system-status` と同じスロット transform・トランジションを適用します。
- Vite の開発サーバーが古い CSS をキャッシュしたまま配信することがあったため、`index.html` では `styles.css?v=39` / `app.js?v=39` とバージョンを付けて読み込んでいます。CSS や JS を更新して反映されない場合は、この番号を上げるか開発サーバーを再起動してください。
- `prefers-reduced-motion: reduce` の環境ではアニメーションを無効化します。
- 各ランチャー行には `data-app`（`terminal` / `firefox` / `yazi` / `others`）と `is-selected` クラスを付けてあり、次の画面・状態を追加しやすい構成です。
