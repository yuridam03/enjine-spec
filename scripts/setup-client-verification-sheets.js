#!/usr/bin/env node
const fs = require('node:fs/promises');
const path = require('node:path');
const { google } = require('googleapis');
const { loadConfig } = require('./sheets-config');

const CHECKLIST_TITLE = '検証チェックリスト';
const TEMPLATE_TITLE = '確認テンプレ';
const DISCORD_EXPORT_DIR = path.resolve('tmp/discord-channel-exports/1489214706588844135');
const CLIENT_AUTHOR_IDS = new Set(['1420215860672598026', '1394566350743146608']);
const CLIENT_ISSUE_MAX_LENGTH = 200;
const CLIENT_ISSUE_RAW_THRESHOLD = 0.2;

const CHECKLIST_HEADER = [
  'No',
  '優先度',
  '領域',
  '検証項目',
  '操作手順（どこから開く・何を押すか）',
  '期待結果',
  '結果(OK/NG)',
  '備考',
  '先方指摘内容',
];

const TEMPLATE_HEADER = [
  '領域',
  '今回の判定',
  '確認済み範囲',
  '未確認範囲',
  '次回確認',
  '不具合・違和感',
  '先方共有文面',
];

const SEEDED_ROWS = [
  ['【P0-H】求人フォーム・公開求人'],
  [
    'P0-H1',
    '最高',
    '求人',
    '会社情報の対応業種を求人フォームへ自動参照し、空なら「未登録」と表示',
    '1. 会社情報で対応業種あり/なしの企業をそれぞれ用意\n2. /job-postings/new を開く\n3. 対応業種表示を確認',
    '対応業種ありは自動表示、空の企業は「未登録」と表示される',
    '未着手',
    '未着手',
    '',
    '',
    '',
    '会社情報連携と空状態の両方を確認',
    '取引先要望 2026-04-08',
  ],
  [
    'P0-H2',
    '最高',
    '求人',
    '求人画像が必須で、公開一覧/詳細にも表示される',
    '1. /job-postings/new で画像なし保存を試す\n2. 画像ありで保存\n3. 公開一覧と詳細を確認',
    '画像なしは保存不可、画像ありは保存成功し、公開一覧/詳細に同じ画像が表示される',
    '未着手',
    '未着手',
    '',
    '',
    '',
    '必須バリデーションと公開面表示を分けて確認',
    '取引先要望 2026-04-08',
  ],
  [
    'P0-H3',
    '高',
    '求人',
    '求人タイトルが AI 生成対象になり、一覧にも表示される',
    '1. /job-postings/new でタイトル AI を実行\n2. 保存後に公開一覧を確認',
    'AI がタイトル案を生成し、保存後の一覧/詳細で同じタイトルが表示される',
    '未着手',
    '未着手',
    '',
    '',
    '',
    '既存 title 表示 regression も含める',
    '取引先要望 2026-04-08',
  ],
  [
    'P0-H4',
    '高',
    '求人',
    '公開求人は未登録ユーザーでも閲覧でき、CTA は登録導線に遷移する',
    '1. ログアウト状態で公開求人一覧/詳細を開く\n2. 下部 CTA「無料で登録する」を押す',
    '未登録でも閲覧でき、CTA は円陣登録導線へ遷移する',
    '未着手',
    '未着手',
    '',
    '',
    '',
    '一覧・詳細・CTA 遷移先を確認',
    '取引先要望 2026-04-08',
  ],
  [
    'P0-H5',
    '中',
    '求人',
    '募集職種欄の補助文と具体例が表示される',
    '1. /job-postings/new を開く\n2. 募集職種欄周辺の説明文を確認',
    '「1求人につき1職種」補助文と具体例が表示される',
    '未着手',
    '未着手',
    '',
    '',
    '',
    '文言の改行崩れも確認',
    '取引先要望 2026-04-08',
  ],
  [
    'P0-H6',
    '高',
    '求人',
    '勤務時間が固定時間制/シフト制で切り替わり、固定時間制は実働時間が自動計算される',
    '1. /job-postings/new を開く\n2. 固定時間制を選び、開始/終了/休憩を入力\n3. シフト制へ切替',
    '固定時間制では実働時間が表示のみで自動計算、シフト制では実働/休憩を手入力できる',
    '未着手',
    '未着手',
    '',
    '',
    '',
    '切替後の値保持も確認',
    '取引先要望 2026-04-08',
  ],
  [
    'P0-H7',
    '中',
    '求人',
    '仕事内容プレースホルダーが指定テンプレート文面になっている',
    '1. /job-postings/new を開く\n2. 仕事内容テキストエリアの placeholder を確認',
    '指定された長文テンプレートが表示される',
    '未着手',
    '未着手',
    '',
    '',
    '',
    'PC/SP 両方で折り返し確認',
    '取引先要望 2026-04-08',
  ],
  [
    'P0-H8',
    '高',
    '求人',
    '求人フォームはリロードしても下書きが復元される',
    '1. /job-postings/new で複数項目を入力\n2. ブラウザをリロード\n3. 復元状態を確認',
    '入力途中の値が自動保存され、リロード後に復元される',
    '未着手',
    '未着手',
    '',
    '',
    '',
    'localStorage 復元と破棄条件を確認',
    '取引先要望 2026-04-08',
  ],
  [
    'P0-H9',
    '高',
    '求人',
    '求人詳細は LP/TikTok の有無でタブが出し分けられる',
    '1. LP/TikTok なし/ありの求人をそれぞれ用意\n2. 公開求人詳細を開く',
    '基本は「求人情報」タブのみ、LP があれば「もっと詳しく」、TikTok があれば「動画を見る」が追加表示される',
    '未着手',
    '未着手',
    '',
    '',
    '',
    'タブが空表示にならないこと',
    '取引先要望 2026-04-08',
  ],
  ['【P0-I】発注書・帳票・通知'], 
  [
    'P0-I1',
    '最高',
    '発注書',
    '発注書イベントが案件チャットへシステムメッセージ投稿され、詳細リンクで遷移できる',
    '1. 発注書を送信/承認/差し戻し/取消する\n2. 対応する案件チャットを開く\n3. システムメッセージ内リンクを押す',
    '各イベントごとにチャットへ履歴が残り、リンクから該当発注書詳細へ遷移できる',
    '未着手',
    '未着手',
    '',
    '',
    '',
    '4イベント全てを確認',
    '取引先要望 2026-04-08',
  ],
  [
    'P0-I2',
    '最高',
    '発注書',
    '受信した発注書の通知リンクから 404 にならず詳細へ遷移できる',
    '1. 受信側アカウントに発注書通知を発生させる\n2. 通知を開く',
    '存在する発注書詳細ページへ遷移し、404 にならない',
    '未着手',
    '未着手',
    '',
    '',
    '',
    '受信側 UI と通知 helper の両方確認',
    '取引先報告 2026-04-08',
  ],
  [
    'P0-I3',
    '高',
    '発注書',
    '会社情報のインボイス番号が発注書作成初期値へ反映され、帳票にも保持される',
    '1. 会社情報にインボイス番号を設定\n2. 発注書作成を開く\n3. 保存後に詳細/PDF を確認',
    '初期値に会社情報のインボイス番号が入り、保存後も詳細/PDF に同じ値が出る',
    '未着手',
    '未着手',
    '',
    '',
    '',
    'snapshot 保存かを編集後も確認',
    '取引先要望 2026-04-08',
  ],
  [
    'P0-I4',
    '高',
    '発注書',
    '支払情報が作成/編集/詳細/PDF で一貫して表示される',
    '1. 発注書で支払情報を入力して保存\n2. 詳細と PDF を確認\n3. 編集して再保存',
    'フォーム・詳細・PDF の全てで同じ支払情報が表示される',
    '未着手',
    '未着手',
    '',
    '',
    '',
    '改行崩れも確認',
    '取引先要望 2026-04-08',
  ],
  [
    'P0-I5',
    '中',
    '発注書',
    'ナビゲーションや見出し文言が「発注書管理」に統一されている',
    '1. グローバルメニューと管理画面導線を開く\n2. 「受発注」文言の残存有無を確認',
    'ユーザーが触る導線上の文言が「発注書管理」に統一されている',
    '未着手',
    '未着手',
    '',
    '',
    '',
    'route 名ではなく表示文言を確認',
    '取引先要望 2026-04-08',
  ],
  ['【P1-J】案件投稿・AI文面'],
  [
    'P1-J1',
    '高',
    '案件',
    '案件投稿フォームに募集形態・支払いスケジュール・施工区分・建物種別・タイトルが追加されている',
    '1. /projects/new を開く\n2. 新規追加項目の表示を確認',
    '指定された新規項目が全て表示され、入力可能',
    '未着手',
    '未着手',
    '',
    '',
    '',
    '項目順も確認',
    '取引先要望 2026-04-08',
  ],
  [
    'P1-J2',
    '高',
    '案件',
    '必要な職種が「業種・工事種別」に変わり、会社情報の対応業種候補と一致する',
    '1. 会社情報に対応業種を設定\n2. /projects/new の候補を確認',
    '項目名が変わり、候補が会社情報の大カテゴリと一致する',
    '未着手',
    '未着手',
    '',
    '',
    '',
    '空状態と複数候補も確認',
    '取引先要望 2026-04-08',
  ],
  [
    'P1-J3',
    '中',
    '案件',
    '所在地が「現場住所」へ変わり、タイトル/作業内容の placeholder も指定文面になっている',
    '1. /projects/new を開く\n2. ラベルと placeholder を確認',
    'ラベルが「現場住所」になり、タイトル/作業内容が指定 placeholder へ更新されている',
    '未着手',
    '未着手',
    '',
    '',
    '',
    '文言の誤字も確認',
    '取引先要望 2026-04-08',
  ],
  [
    'P1-J4',
    '高',
    '案件',
    '案件タイトル/作業内容の AI 生成が業種・工事種別と現場住所を参照している',
    '1. /projects/new で業種・現場住所を入力\n2. AI 生成を実行',
    '入力した条件を踏まえたタイトル/作業内容案が生成される',
    '未着手',
    '未着手',
    '',
    '',
    '',
    '片方だけ入力時も確認',
    '取引先要望 2026-04-08',
  ],
  [
    'P1-J5',
    '高',
    '案件',
    '案件フォームはリロードしても下書きが復元される',
    '1. /projects/new で複数項目を入力\n2. リロード\n3. 復元確認',
    '入力途中の値が自動保存され、リロード後に復元される',
    '未着手',
    '未着手',
    '',
    '',
    '',
    '求人フォームとの挙動差も確認',
    '取引先要望 2026-04-08',
  ],
  ['【P1-K】チャットUX・参加者制御'],
  [
    'P1-K1',
    '高',
    'チャット',
    '画像添付プレビューで broken image の赤枠が出ない',
    '1. チャットに画像 URL/添付画像を含むメッセージを表示\n2. プレビュー描画を確認',
    '画像プレビューが正常表示され、赤枠付き broken image が出ない',
    '未着手',
    '未着手',
    '',
    '',
    '',
    '既存メッセージと新規送信の両方確認',
    '取引先報告 2026-04-06',
  ],
  [
    'P1-K2',
    '高',
    'チャット',
    '本文中の http(s) URL がクリック可能リンクになる',
    '1. URL を含むメッセージを送信\n2. 本文内リンクを押す',
    'URL がリンク表示され、別タブ等で開ける',
    '未着手',
    '未着手',
    '',
    '',
    '',
    '複数 URL と句読点付きも確認',
    '取引先報告 2026-04-06',
  ],
  [
    'P1-K3',
    '高',
    'チャット',
    'メッセージ入力欄と添付/送信ボタンが画面内に収まり、モバイルでも切れない',
    '1. スマホ幅でチャットルームを開く\n2. 入力欄とボタン位置を確認',
    '入力欄・添付ボタン・送信ボタンが画面内に収まり操作できる',
    '未着手',
    '未着手',
    '',
    '',
    '',
    'キーボード表示時も確認',
    '取引先報告 2026-04-06',
  ],
  [
    'P1-K4',
    '高',
    'チャット',
    'マッチング直後のチャットルームは各社代表者のみ参加で開始される',
    '1. 案件投稿→応募→承認を実行\n2. 生成直後の chat room participant を確認',
    '各社代表者のみが初期参加者で、他メンバーは後追加になる',
    '未着手',
    '未着手',
    '',
    '',
    '',
    '代表者判定ルールも確認',
    '取引先要望 2026-04-08',
  ],
  [
    'P1-K5',
    '高',
    'チャット',
    'チャット参加者一覧から自社メンバーのみ除外でき、他社メンバー除外は拒否される',
    '1. チャットの参加者一覧を開く\n2. 自社メンバー除外を実行\n3. 他社メンバー除外を試す',
    '参加者一覧から自社メンバー除外は成功し、他社メンバー除外は UI/API とも拒否される',
    '未着手',
    '未着手',
    '',
    '',
    '',
    'UI と API の判定差分がないこと',
    '取引先依頼 2026-04-06',
  ],
  ['【P1-L】会社情報・管理画面運用'],
  [
    'P1-L1',
    '高',
    '会社情報',
    '資本金入力が「万円」単位で表示され、保存後も円換算で破綻しない',
    '1. 会社情報編集で 100 を入力して保存\n2. 再表示と DB 反映値を確認',
    'UI は万円単位で扱え、再表示時も 100 のまま。保存値は円換算で破綻しない',
    '未着手',
    '未着手',
    '',
    '',
    '',
    'placeholder 100 も確認',
    '取引先要望 2026-04-08',
  ],
  [
    'P1-L2',
    '高',
    '管理画面',
    '管理画面から求人を代理作成して即時公開でき、監査ログが残る',
    '1. 管理画面で求人代理作成\n2. 即時公開\n3. 公開面と監査ログを確認',
    '求人が審査待ちを経ず公開され、運営代理作成の記録が残る',
    '未着手',
    '未着手',
    '',
    '',
    '',
    '代理作成 company 紐付けも確認',
    '取引先要望 2026-04-08',
  ],
  [
    'P1-L3',
    '高',
    '管理画面',
    '管理画面から案件を代理作成して即時公開でき、監査ログが残る',
    '1. 管理画面で案件代理作成\n2. 即時公開\n3. 公開面と監査ログを確認',
    '案件が審査待ちを経ず公開され、運営代理作成の記録が残る',
    '未着手',
    '未着手',
    '',
    '',
    '',
    '公開後の相手側表示も確認',
    '取引先要望 2026-04-08',
  ],
  [
    'P1-L4',
    '中',
    '管理画面',
    '管理画面の求人代理作成でおすすめポイントを入力でき、求人一覧にも表示される',
    '1. 管理画面でおすすめポイント付き求人を代理作成\n2. 公開求人一覧を確認',
    'おすすめポイントが保存され、一覧にも表示される',
    '未着手',
    '未着手',
    '',
    '',
    '',
    '一般求人作成には出ないことも確認',
    '取引先要望 2026-04-08',
  ],
  [
    'P1-L5',
    '中',
    '管理画面',
    '注目求人は管理画面でのみ設定でき、公開求人の注目求人枠にだけ表示される',
    '1. 注目求人フラグ付きで代理作成\n2. 公開面の注目求人枠と通常一覧を確認',
    '注目求人枠には表示されるが、通常一覧には重複表示されない',
    '未着手',
    '未着手',
    '',
    '',
    '',
    '一般ユーザーから設定不可も確認',
    '取引先要望 2026-04-08',
  ],
  [
    'P1-L6',
    '高',
    '管理画面',
    '求人詳細ビルダーで LP/TikTok を複数追加でき、公開詳細へ反映される',
    '1. 管理画面で LP/TikTok を複数追加して保存\n2. 公開求人詳細を確認',
    '追加した詳細項目が複数保持され、公開詳細の該当タブへ反映される',
    '未着手',
    '未着手',
    '',
    '',
    '',
    '追加順と削除挙動も確認',
    '取引先要望 2026-04-08',
  ],
  [
    'P1-L7',
    '中',
    '管理画面',
    '同じ会社の複数登録を防ぐため、会社統合を管理画面から安全に実行でき、関連データの整合が崩れない',
    '1. 管理画面で source/canonical company を選んで統合\n2. 重複会社の解消と関連一覧・主要画面を確認',
    '主要参照先が canonical company に寄り、重複会社を整理しても関連データの表示/参照が破綻しない',
    '未着手',
    '未着手',
    '',
    '',
    '',
    '高リスクのため staging で確認',
    '取引先要望 2026-04-08',
  ],
  [
    'P1-L8',
    '中',
    '管理画面',
    '運営権限で企業ステータスを verified（認証済み）へ直接更新できる',
    '1. 管理画面で対象企業詳細を開く\n2. ステータスを verified に更新\n3. 企業側表示を確認',
    '運営権限で直接 verified に更新でき、企業側でも認証済み状態が反映される',
    '未着手',
    '未着手',
    '',
    '',
    '',
    '緊急対応の手動オペレーション確認',
    '取引先依頼 2026-04-06',
  ],
  ['【P0-M】認証・本人確認・登録導線'],
  [
    'P0-M1',
    '最高',
    '認証',
    'LINEでログイン押下時に400エラーにならずログイン完了できる',
    '1. ログアウト状態で登録/ログイン導線から LINE ログインを押す\n2. LINE 認証を完了する',
    '400 エラー画面を出さずにログインが完了し、トップへ戻る',
    '',
    '取引先報告 2026-04-03',
  ],
  [
    'P0-M2',
    '高',
    '認証',
    'Googleでログイン押下時にエラー画面にならない',
    '1. ログアウト状態で Google ログインを押す\n2. OAuth を完了する',
    'エラー画面を出さずにログインまたは適切な未実装案内へ遷移する',
    '',
    '取引先報告 2026-04-03',
  ],
  [
    'P0-M3',
    '高',
    '会社情報',
    '郵便番号から住所を自動入力できる',
    '1. 会社情報登録/編集画面で郵便番号を入力\n2. 自動補完結果を確認',
    '住所欄が自動補完され、必要なら手修正できる',
    '',
    '取引先要望 2026-04-03',
  ],
  [
    'P0-M4',
    '高',
    'SMS認証',
    '既存電話番号で再ログインしても「この番号は既に登録されています」で詰まらない',
    '1. 既存登録済み番号で LINE 再ログイン\n2. SMS 認証を進める',
    '既存ユーザーとして正しく認証が継続し、登録済みエラーで停止しない',
    '',
    '取引先報告 2026-04-06',
  ],
  [
    'P0-M5',
    '高',
    '本人確認',
    '本人確認は「書類提出→本人確認」の順で進み、未提出のまま審査中にならない',
    '1. 会社情報の本人確認セクションを開く\n2. 提出なしの状態から開始\n3. 書類提出後に本人確認へ進む',
    '書類提出導線と Stripe Identity 導線が順に表示され、未提出のまま審査中にはならない',
    '',
    '取引先報告 2026-04-06',
  ],
  [
    'P0-M6',
    '高',
    '本人確認',
    '「本人確認を再試行」から Stripe のホスト画面へ遷移できる',
    '1. 本人確認セクションの「再試行」を押す\n2. 遷移先を確認',
    '企業画面へ戻されず、Stripe Identity のホスト画面へ遷移する',
    '',
    '取引先報告 2026-04-06',
  ],
  ['【P1-N】会社情報・メンバー管理'],
  [
    'P1-N1',
    '高',
    '会社情報',
    '応募会社情報に「対応業種」「得意分野」「強み・こだわり」が表示される',
    '1. 案件応募一覧から応募企業詳細を開く\n2. 表示項目を確認',
    '応募企業の対応業種・得意分野・強み/こだわりが確認できる',
    '',
    '取引先要望 2026-04-03',
  ],
  [
    'P1-N2',
    '高',
    '会社情報',
    '会社情報に HP/SNS/資本金/設立年/従業員数/対応可能エリア を登録・表示できる',
    '1. 会社情報編集で各項目を入力して保存\n2. 再表示を確認',
    '各項目が保存され、会社情報画面に表示される',
    '',
    '取引先要望 2026-04-03',
  ],
  [
    'P1-N3',
    '中',
    '会社情報',
    '会社情報の写真項目名が「施工実績」に変わっている',
    '1. 会社情報画面を開く\n2. 写真項目ラベルを確認',
    '写真項目名が「施工実績」表記になっている',
    '',
    '取引先要望 2026-04-03',
  ],
  [
    'P1-N4',
    '高',
    '会社情報',
    '対応可能エリア・対応業種がアコーディオン選択UIで操作できる',
    '1. 会社情報編集画面を開く\n2. エリア/業種入力欄を操作する',
    'アコーディオン展開から候補選択でき、チェックボックス一覧のままではない',
    '',
    '取引先要望 2026-04-06',
  ],
  [
    'P1-N5',
    '高',
    'メンバー管理',
    '会社情報からメンバー管理ページへのリンクが押せる',
    '1. 会社情報画面を開く\n2. メンバー管理への導線を押す',
    'リンクが押下でき、メンバー管理ページへ遷移する',
    '',
    '取引先報告 2026-04-03',
  ],
  [
    'P1-N6',
    '中',
    '紹介コード',
    '会社情報ページに紹介コード/招待コードの表示箇所があり、招待用途として正しく機能する',
    '1. 会社情報ページで紹介コード/招待コードの表示箇所を確認\n2. 招待/紹介フローで利用する',
    'コードの表示場所が分かり、自社用/他社用の用途が混同されず期待した紐付けになる',
    '',
    '取引先確認 2026-04-03',
  ],
  ['【P1-O】案件・応募・再審査フロー'],
  [
    'P1-O1',
    '高',
    '案件',
    '自社案件は画像/ファイルを任意項目として追加できる',
    '1. 案件投稿画面を開く\n2. 画像/ファイルを添付して保存\n3. 未添付でも保存確認',
    '添付あり/なしの両方で投稿でき、必須扱いにはならない',
    '',
    '取引先要望 2026-04-03',
  ],
  [
    'P1-O2',
    '高',
    '応募管理',
    '応募管理一覧はハードリロード後もフィルタ「すべて」で応募が表示され、通知経由でも空にならない',
    '1. 自社案件へ応募を発生\n2. 応募管理を開いてハードリロード\n3. フィルタ「すべて」と通知遷移の両方を確認',
    '応募一覧に該当応募が表示され、「応募がありません」にならない',
    '',
    '取引先報告 2026-04-06',
  ],
  [
    'P1-O3',
    '高',
    '案件・求人',
    '公開中の自社案件・自社求人を修正すると審査中へ戻せる',
    '1. 公開中の案件/求人を編集して保存\n2. 管理画面の審査中一覧を確認',
    '修正後は under_review 相当になり、管理画面の審査対象へ戻る',
    '',
    '取引先要望 2026-04-06',
  ],
  [
    'P1-O4',
    '高',
    '企業再審査',
    '公的情報の修正時だけ企業が再審査中になり、案件投稿・応募が停止する',
    '1. 商号/所在地/代表者/許可番号を修正して保存\n2. ステータスと利用制限を確認',
    '企業が再審査中になり、運営承認まで投稿/応募が停止する',
    '',
    '取引先要望 2026-04-06',
  ],
  [
    'P1-O5',
    '中',
    '企業再審査',
    '資本金/従業員数/設立年/業種/インボイス番号の修正では再審査に入らない',
    '1. 対象外項目だけを修正して保存\n2. ステータス変化を確認',
    '企業ステータスは維持され、再審査中にならない',
    '',
    '取引先要望 2026-04-06',
  ],
  [
    'P1-O6',
    '中',
    '企業再審査',
    '再審査中は既存応募者と成立済みマッチングが一時停止される',
    '1. 再審査中の企業で既存応募/マッチングを確認\n2. 利用制限を確認',
    '既存案件・応募・マッチングが停止扱いになり、通常利用できない',
    '',
    '取引先要望 2026-04-06',
  ],
  [
    'P1-O7',
    '中',
    '検索',
    '「会社を探す」「案件を探す」で業種検索が動き、案件検索では認証済みフィルターも機能する',
    '1. 会社検索と案件検索を開く\n2. 業種検索を実行\n3. 案件検索では認証済みフィルターも確認',
    '会社検索・案件検索の両方で業種検索が機能し、案件検索では認証済みフィルターも使える',
    '',
    '取引先要望 2026-04-06',
  ],
  ['【P1-P】発注書作成・表示'], 
  [
    'P1-P1',
    '最高',
    '発注書',
    'アプリの発注書詳細で、受注側企業の管理者は送信済み発注書を承認できる',
    '1. アプリの発注書詳細を受注側管理者で開く\n2. 承認ボタンを押す',
    '受注側 admin で承認ボタンが有効で、押下後に承認完了できる',
    '',
    '取引先報告 2026-04-03',
  ],
  [
    'P1-P2',
    '高',
    '発注書',
    '新規発注書作成時にマッチング項目を選択できる',
    '1. 新規発注書作成画面を開く\n2. マッチング項目を操作する',
    '候補選択ができ、保存へ進める',
    '',
    '取引先報告 2026-04-03',
  ],
  [
    'P1-P3',
    '高',
    '発注書',
    'マッチングを選ぶと案件/応募情報が発注書へ引き継がれる',
    '1. 新規発注書でマッチングを選択\n2. 自動入力項目を確認',
    '関連する発注書情報が prefill される',
    '',
    '取引先要望 2026-04-06',
  ],
  [
    'P1-P4',
    '中',
    '発注書',
    '受注タブでは受信側のステータス文言が「受信済み」など適切な表記になる',
    '1. 受信側で受注タブを開く\n2. ステータス表記を確認',
    '送信側目線の「送信済み」ではなく、受信側に分かる表記になる',
    '',
    '取引先要望 2026-04-07',
  ],
  [
    'P1-P5',
    '中',
    '発注書PDF',
    '発注書PDFが縦書きではなく横書きで表示される',
    '1. 発注書を PDF 出力\n2. レイアウトを確認',
    'PDF が横書きで読みやすく表示される',
    '',
    '取引先要望 2026-04-06',
  ],
  ['【P2-Q】障害・運用確認'],
  [
    'P2-Q1',
    '最高',
    '障害',
    'トップ画面と管理画面が 504 なく開け、「円陣が見れない」状態にならない',
    '1. PC で /admin を開く\n2. スマホ相当幅で / を開く',
    '504 Gateway Time-out を出さずに表示される',
    '',
    '取引先報告 2026-04-06〜2026-04-07',
  ],
  [
    'P2-Q2',
    '中',
    '障害',
    '発注書送信直後を含めても test環境がハングしない',
    '1. 発注書送信など重い操作を実行\n2. / と /admin の応答を確認',
    '直後に無応答や 504 へ落ちない',
    '',
    '504 再発観測との関連確認',
  ],
  ['【P1-R】求人フォーム追加要望'],
  [
    'P1-R1',
    '高',
    '求人',
    '求人作成時に給与形態（時給/日給/月給など）を選択できる',
    '1. /job-postings/new を開く\n2. 給与形態入力欄を操作する',
    '給与形態を選択式で入力できる',
    '',
    '取引先要望 2026-04-03',
  ],
  [
    'P1-R2',
    '高',
    '求人',
    '仕事内容のAI文章生成が募集職種・会社名・雇用形態を参照している',
    '1. 求人フォームで募集職種/会社名/雇用形態を入力\n2. AI生成を実行',
    '入力条件を踏まえた仕事内容案が生成される',
    '',
    '取引先要望 2026-04-06',
  ],
];

function padRow(row, size) {
  return [...row.slice(0, size), ...Array(Math.max(0, size - row.length)).fill('')];
}

function rowHasValue(row) {
  return row.some((cell) => String(cell || '').trim() !== '');
}

function normalizeChecklistRow(row) {
  const values = [...row];
  const no = String(values[0] || '').trim();
  if (!no) return padRow([], CHECKLIST_HEADER.length);
  if (no.startsWith('【')) return [no, '', '', '', '', '', '', '', ''];

  const priority = values[1] || '';
  const area = values[2] || '';
  const item = values[3] || '';
  const steps = values[4] || '';
  const expected = values[5] || '';
  const result = ['OK', 'NG'].includes(String(values[6] || '').trim()) ? values[6] : '';
  const directClientIssue = String(values[8] || '').trim();

  const noteParts = [];
  const directNote = String(values[7] || '').trim();
  const trailing = values.slice(9).map((value) => String(value || '').trim()).filter(Boolean);

  if (directNote && !['未着手', '最低限確認済み', '網羅確認済み', '要再確認'].includes(directNote)) {
    noteParts.push(directNote);
  }
  noteParts.push(...trailing);

  const uniqueNotes = [...new Set(noteParts.filter(Boolean))];
  return [no, priority, area, item, steps, expected, result, uniqueNotes.join(' / '), directClientIssue];
}

function buildChecklistRows(existingValues) {
  let headerSeen = false;
  const rows = [];

  for (const sourceRow of existingValues) {
    const row = [...sourceRow];
    const no = String(row[0] || '').trim();

    if (no === 'No' && String(row[1] || '').trim() === '優先度') {
      headerSeen = true;
      continue;
    }

    if (!headerSeen) continue;

    if (!rowHasValue(row)) {
      if (rows.length && rowHasValue(rows[rows.length - 1])) {
        rows.push(Array(CHECKLIST_HEADER.length).fill(''));
      }
      continue;
    }

    if (String(no).startsWith('【')) {
      rows.push([no, '', '', '', '', '', '', '', '']);
      continue;
    }

    rows.push(normalizeChecklistRow(row));
  }

  while (rows.length && !rowHasValue(rows[rows.length - 1])) {
    rows.pop();
  }

  return rows;
}

function appendSeedRows(rows) {
  const nextRows = [...rows];
  const rowIndexByNo = new Map(
    nextRows
      .map((row, index) => [String(row[0] || '').trim(), index])
      .filter(([key]) => key),
  );

  for (const seed of SEEDED_ROWS) {
    const row = normalizeChecklistRow(seed);
    const key = String(row[0] || '').trim();
    if (!key) continue;
    if (String(key).startsWith('【')) {
      if (!rowIndexByNo.has(key)) {
        nextRows.push(row);
        rowIndexByNo.set(key, nextRows.length - 1);
      }
      continue;
    }

    if (rowIndexByNo.has(key)) {
      const index = rowIndexByNo.get(key);
      const existing = normalizeChecklistRow(nextRows[index]);
      nextRows[index] = [
        row[0],
        row[1],
        row[2],
        row[3],
        row[4],
        row[5],
        existing[6] || row[6],
        existing[7] || row[7],
        existing[8] || row[8],
      ];
      continue;
    }

    nextRows.push(row);
    rowIndexByNo.set(key, nextRows.length - 1);
  }

  return nextRows;
}

function extractSections(checklistRows) {
  const sections = [];
  const seen = new Set();

  for (const row of checklistRows) {
    const first = String(row[0] || '').trim();
    if (!first.startsWith('【')) continue;
    const name = first.replace(/^【[^】]+】/, '').trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    sections.push(name);
  }

  return sections;
}

function buildChecklistSheetValues(checklistRows) {
  return [
    ['取引先先回り検証チェックリスト'],
    ['作成: 2026-04-06 / 更新: 2026-04-08 / 担当: ジン'],
    ['前提: ログイン済（test環境のテストアカウント）。Basic認証 testuser/enjoyworks'],
    [],
    CHECKLIST_HEADER,
    [],
    ...checklistRows.map((row) => {
      const normalized = normalizeChecklistRow(row);
      if (!String(normalized[7] || '').includes('取引先')) {
        normalized[8] = '';
      }
      return normalized;
    }),
  ];
}

function normalizeForMatching(text) {
  return String(text || '')
    .replace(/発注記事/g, '発注書')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/<@!?\d+>/g, ' ')
    .replace(/[【】「」『』（）()［］\[\]<>]/g, ' ')
    .replace(/[.,!！?？:：/\\\n\r\t　\s]+/g, '')
    .toLowerCase();
}

function grams(text, size = 3) {
  const source = normalizeForMatching(text);
  const set = new Set();
  for (let i = 0; i <= source.length - size; i += 1) {
    set.add(source.slice(i, i + size));
  }
  return set;
}

function fragmentText(text) {
  const source = String(text || '').trim();
  if (!source) return [];

  const fragments = source
    .split(/\n+|。|！|!|？|\?|また、|あと、/g)
    .map((part) => part.trim())
    .filter((part) => part.length >= 8);

  return [source, ...fragments];
}

function overlapScore(aText, bText) {
  const sizes = [2, 3];
  let bestOverall = 0;

  for (const candidate of fragmentText(aText)) {
    for (const size of sizes) {
      const a = grams(candidate, size);
      const b = grams(bText, size);
      if (!a.size || !b.size) continue;

      let common = 0;
      for (const token of a) {
        if (b.has(token)) common += 1;
      }

      bestOverall = Math.max(bestOverall, common / Math.min(a.size, b.size));
    }
  }

  return bestOverall;
}

function isActionableMessage(text) {
  const source = String(text || '').trim();
  if (!source || source.length < 8) return false;

  const patterns = [
    /してほしい/,
    /したい/,
    /できない/,
    /できるよう/,
    /エラー/,
    /404/,
    /504/,
    /押せない/,
    /見れない/,
    /確認/,
    /追加/,
    /変更/,
    /修正/,
    /表示/,
    /入力/,
    /通知/,
    /動いてない/,
    /可能/,
    /欲しい/,
    /お願いします/,
    /不具合/,
  ];

  return patterns.some((pattern) => pattern.test(source));
}

function isOperationalMessage(text) {
  const source = String(text || '').trim();
  if (!source) return false;

  const patterns = [
    /確認方法なんだけど/,
    /一番効率よく機能の確認をする方法/,
    /ここからの確認方法をだして/,
    /そのままスプシに貼れる形/,
    /報告する際も.*楽に報告できるようにしたい/,
    /今まで確認済みの内容を反映させたもの/,
    /どの形式でデータ送ればいい/,
    /メッセージを少し修正.*再確認/,
    /原因は分かりましたか/,
    /そのまま公開状態で作成できるようにする/,
    /作動すること確認いたしました/,
  ];

  return patterns.some((pattern) => pattern.test(source));
}

function sanitizeClientIssueText(text) {
  return String(text || '')
    .replace(/<@!?\d+>/g, '')
    .replace(/\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, CLIENT_ISSUE_MAX_LENGTH);
}

async function loadDiscordMessages() {
  try {
    const raw = await fs.readFile(path.join(DISCORD_EXPORT_DIR, 'messages.json'), 'utf8');
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function buildClientIssueMap(checklistRows, messages) {
  const rows = checklistRows
    .map((row) => normalizeChecklistRow(row))
    .filter((row) => {
      const no = String(row[0] || '').trim();
      return no && !no.startsWith('【') && String(row[7] || '').includes('取引先');
    })
    .map((row) => ({
      no: row[0],
      item: row[3],
      searchable: [row[2], row[3], row[4], row[5], row[7]].filter(Boolean).join(' / '),
    }));

  const candidates = messages
    .filter((message) => CLIENT_AUTHOR_IDS.has(message?.author?.id))
    .filter((message) => isActionableMessage(message?.content))
    .filter((message) => !isOperationalMessage(message?.content));

  const issueMap = new Map();

  for (const message of candidates) {
    let bestRow = null;
    let bestScore = 0;

    for (const row of rows) {
      const score = overlapScore(message.content, row.searchable);
      if (score > bestScore) {
        bestScore = score;
        bestRow = row;
      }
    }

    if (!bestRow || bestScore < CLIENT_ISSUE_RAW_THRESHOLD) continue;
    if (overlapScore(message.content, bestRow.item) < 0.17) continue;
    if (!issueMap.has(bestRow.no) || issueMap.get(bestRow.no).score < bestScore) {
      issueMap.set(bestRow.no, { score: bestScore, content: sanitizeClientIssueText(message.content) });
    }
  }

  return issueMap;
}

function attachClientIssueContent(checklistRows, messages) {
  const issueMap = buildClientIssueMap(checklistRows, messages);

  return checklistRows.map((row) => {
    const normalized = normalizeChecklistRow(row);
    const no = String(normalized[0] || '').trim();
    if (!no || no.startsWith('【')) return normalized;
    if (!String(normalized[7] || '').includes('取引先')) {
      normalized[8] = '';
      return normalized;
    }

    const matched = issueMap.get(no);
    normalized[8] = matched ? matched.content : String(normalized[3] || '').trim();
    return normalized;
  });
}

function buildSectionRowRequests(sheetId, values, columnCount) {
  return values
    .map((row, rowIndex) => ({ row, rowIndex }))
    .filter(({ row }) => String(row?.[0] || '').trim().startsWith('【'))
    .map(({ rowIndex }) => ({
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: rowIndex,
          endRowIndex: rowIndex + 1,
          startColumnIndex: 0,
          endColumnIndex: columnCount,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: { red: 0.93, green: 0.93, blue: 0.93 },
            textFormat: { bold: true, foregroundColor: { red: 0.2, green: 0.2, blue: 0.2 } },
            horizontalAlignment: 'LEFT',
            verticalAlignment: 'MIDDLE',
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment)',
      },
    }));
}

function buildTemplateSheetValues(sections) {
  const values = [
    ['先方共有用 確認テンプレ'],
    ['使い方: 検証チェックリストで確認した内容から、「確認済み範囲」「未確認範囲」だけを抜き出して使う。'],
    ['判定は「最低限確認済み」「網羅確認済み」「要再確認」で明示する。'],
    [],
    TEMPLATE_HEADER,
  ];

  sections.forEach((section, index) => {
    const rowNumber = index + 6;
    values.push([
      section,
      '未着手',
      '',
      '',
      '',
      '',
      `=IF(OR(A${rowNumber}="",B${rowNumber}=""),"",A${rowNumber}&"については、現時点で「"&B${rowNumber}&"」です。確認済み範囲: "&IF(C${rowNumber}="","なし",C${rowNumber})&"。未確認範囲: "&IF(D${rowNumber}="","なし",D${rowNumber})&"。次回確認: "&IF(E${rowNumber}="","未定",E${rowNumber})&IF(F${rowNumber}="","","。補足: "&F${rowNumber})&"。")`,
    ]);
  });

  return values;
}

async function ensureSheet(sheets, spreadsheetId, title, rowCount, columnCount) {
  const meta = await sheets.spreadsheets.get({ spreadsheetId });
  const existing = (meta.data.sheets || []).find((sheet) => sheet.properties && sheet.properties.title === title);
  if (existing) return existing.properties;

  const response = await sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: {
      requests: [
        {
          addSheet: {
            properties: {
              title,
              gridProperties: { rowCount, columnCount },
            },
          },
        },
      ],
    },
  });

  return response.data.replies[0].addSheet.properties;
}

async function rebuildChecklistSheet(sheets, spreadsheetId, properties, values) {
  const sheetId = properties.sheetId;
  const rowCount = Math.max(properties.gridProperties?.rowCount || 0, values.length + 20, 240);
  const columnCount = Math.max(properties.gridProperties?.columnCount || 0, CHECKLIST_HEADER.length, 9);
  const sectionRowRequests = buildSectionRowRequests(sheetId, values, CHECKLIST_HEADER.length);

  await sheets.spreadsheets.values.clear({
    spreadsheetId,
    range: `${CHECKLIST_TITLE}!A:Z`,
  });

  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `${CHECKLIST_TITLE}!A1`,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values },
  });

  await sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: {
      requests: [
        {
          updateSheetProperties: {
            properties: {
              sheetId,
              gridProperties: {
                rowCount,
                columnCount,
                frozenRowCount: 5,
              },
            },
            fields: 'gridProperties.rowCount,gridProperties.columnCount,gridProperties.frozenRowCount',
          },
        },
        {
          repeatCell: {
            range: { sheetId, startRowIndex: 0, endRowIndex: rowCount, startColumnIndex: 0, endColumnIndex: CHECKLIST_HEADER.length },
            cell: {
              userEnteredFormat: {
                backgroundColor: { red: 1, green: 1, blue: 1 },
                textFormat: { bold: false, fontSize: 10, foregroundColor: { red: 0, green: 0, blue: 0 } },
                horizontalAlignment: 'LEFT',
                verticalAlignment: 'TOP',
                wrapStrategy: 'WRAP',
              },
            },
            fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment,wrapStrategy)',
          },
        },
        {
          repeatCell: {
            range: { sheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: CHECKLIST_HEADER.length },
            cell: {
              userEnteredFormat: {
                backgroundColor: { red: 0.86, green: 0.93, blue: 1.0 },
                textFormat: { bold: true, fontSize: 14 },
                horizontalAlignment: 'LEFT',
              },
            },
            fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment)',
          },
        },
        {
          repeatCell: {
            range: { sheetId, startRowIndex: 1, endRowIndex: 3, startColumnIndex: 0, endColumnIndex: CHECKLIST_HEADER.length },
            cell: {
              userEnteredFormat: {
                backgroundColor: { red: 0.97, green: 0.98, blue: 1.0 },
                textFormat: { fontSize: 10 },
              },
            },
            fields: 'userEnteredFormat(backgroundColor,textFormat)',
          },
        },
        {
          repeatCell: {
            range: { sheetId, startRowIndex: 4, endRowIndex: 5, startColumnIndex: 0, endColumnIndex: CHECKLIST_HEADER.length },
            cell: {
              userEnteredFormat: {
                backgroundColor: { red: 0.90, green: 0.93, blue: 0.98 },
                textFormat: { bold: true },
                horizontalAlignment: 'CENTER',
                verticalAlignment: 'MIDDLE',
              },
            },
            fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment)',
          },
        },
        {
          setBasicFilter: {
            filter: {
              range: {
                sheetId,
                startRowIndex: 4,
                endRowIndex: rowCount,
                startColumnIndex: 0,
                endColumnIndex: CHECKLIST_HEADER.length,
              },
            },
          },
        },
        {
          setDataValidation: {
            range: { sheetId, startRowIndex: 5, endRowIndex: rowCount, startColumnIndex: 6, endColumnIndex: 7 },
            rule: {
              condition: {
                type: 'ONE_OF_LIST',
                values: [{ userEnteredValue: 'OK' }, { userEnteredValue: 'NG' }],
              },
              strict: true,
              showCustomUi: true,
            },
          },
        },
        { updateDimensionProperties: { range: { sheetId, dimension: 'COLUMNS', startIndex: 0, endIndex: 1 }, properties: { pixelSize: 90 }, fields: 'pixelSize' } },
        { updateDimensionProperties: { range: { sheetId, dimension: 'COLUMNS', startIndex: 1, endIndex: 2 }, properties: { pixelSize: 80 }, fields: 'pixelSize' } },
        { updateDimensionProperties: { range: { sheetId, dimension: 'COLUMNS', startIndex: 2, endIndex: 3 }, properties: { pixelSize: 110 }, fields: 'pixelSize' } },
        { updateDimensionProperties: { range: { sheetId, dimension: 'COLUMNS', startIndex: 3, endIndex: 4 }, properties: { pixelSize: 260 }, fields: 'pixelSize' } },
        { updateDimensionProperties: { range: { sheetId, dimension: 'COLUMNS', startIndex: 4, endIndex: 5 }, properties: { pixelSize: 330 }, fields: 'pixelSize' } },
        { updateDimensionProperties: { range: { sheetId, dimension: 'COLUMNS', startIndex: 5, endIndex: 6 }, properties: { pixelSize: 220 }, fields: 'pixelSize' } },
        { updateDimensionProperties: { range: { sheetId, dimension: 'COLUMNS', startIndex: 6, endIndex: 7 }, properties: { pixelSize: 110 }, fields: 'pixelSize' } },
        { updateDimensionProperties: { range: { sheetId, dimension: 'COLUMNS', startIndex: 7, endIndex: 8 }, properties: { pixelSize: 180 }, fields: 'pixelSize' } },
        { updateDimensionProperties: { range: { sheetId, dimension: 'COLUMNS', startIndex: 8, endIndex: 9 }, properties: { pixelSize: 340 }, fields: 'pixelSize' } },
        ...sectionRowRequests,
      ],
    },
  });
}

async function rebuildTemplateSheet(sheets, spreadsheetId, properties, values) {
  const sheetId = properties.sheetId;
  const rowCount = Math.max(properties.gridProperties?.rowCount || 0, values.length + 20, 100);
  const columnCount = Math.max(properties.gridProperties?.columnCount || 0, TEMPLATE_HEADER.length, 7);

  await sheets.spreadsheets.values.clear({
    spreadsheetId,
    range: `${TEMPLATE_TITLE}!A:Z`,
  });

  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `${TEMPLATE_TITLE}!A1`,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values },
  });

  await sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: {
      requests: [
        {
          updateSheetProperties: {
            properties: {
              sheetId,
              gridProperties: {
                rowCount,
                columnCount,
                frozenRowCount: 5,
              },
            },
            fields: 'gridProperties.rowCount,gridProperties.columnCount,gridProperties.frozenRowCount',
          },
        },
        {
          repeatCell: {
            range: { sheetId, startRowIndex: 0, endRowIndex: rowCount, startColumnIndex: 0, endColumnIndex: TEMPLATE_HEADER.length },
            cell: {
              userEnteredFormat: {
                verticalAlignment: 'TOP',
                wrapStrategy: 'WRAP',
              },
            },
            fields: 'userEnteredFormat(verticalAlignment,wrapStrategy)',
          },
        },
        {
          repeatCell: {
            range: { sheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: TEMPLATE_HEADER.length },
            cell: {
              userEnteredFormat: {
                backgroundColor: { red: 0.86, green: 0.93, blue: 1.0 },
                textFormat: { bold: true, fontSize: 14 },
              },
            },
            fields: 'userEnteredFormat(backgroundColor,textFormat)',
          },
        },
        {
          repeatCell: {
            range: { sheetId, startRowIndex: 1, endRowIndex: 3, startColumnIndex: 0, endColumnIndex: TEMPLATE_HEADER.length },
            cell: {
              userEnteredFormat: {
                backgroundColor: { red: 0.97, green: 0.98, blue: 1.0 },
                textFormat: { fontSize: 10 },
              },
            },
            fields: 'userEnteredFormat(backgroundColor,textFormat)',
          },
        },
        {
          repeatCell: {
            range: { sheetId, startRowIndex: 4, endRowIndex: 5, startColumnIndex: 0, endColumnIndex: TEMPLATE_HEADER.length },
            cell: {
              userEnteredFormat: {
                backgroundColor: { red: 0.90, green: 0.93, blue: 0.98 },
                textFormat: { bold: true },
                horizontalAlignment: 'CENTER',
                verticalAlignment: 'MIDDLE',
              },
            },
            fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment)',
          },
        },
        {
          repeatCell: {
            range: { sheetId, startRowIndex: 5, endRowIndex: rowCount, startColumnIndex: 6, endColumnIndex: 7 },
            cell: {
              userEnteredFormat: {
                backgroundColor: { red: 0.99, green: 0.99, blue: 1.0 },
              },
            },
            fields: 'userEnteredFormat(backgroundColor)',
          },
        },
        {
          setBasicFilter: {
            filter: {
              range: {
                sheetId,
                startRowIndex: 4,
                endRowIndex: rowCount,
                startColumnIndex: 0,
                endColumnIndex: TEMPLATE_HEADER.length,
              },
            },
          },
        },
        {
          setDataValidation: {
            range: { sheetId, startRowIndex: 5, endRowIndex: rowCount, startColumnIndex: 1, endColumnIndex: 2 },
            rule: {
              condition: {
                type: 'ONE_OF_LIST',
                values: [
                  { userEnteredValue: '未着手' },
                  { userEnteredValue: '最低限確認済み' },
                  { userEnteredValue: '網羅確認済み' },
                  { userEnteredValue: '要再確認' },
                ],
              },
              strict: true,
              showCustomUi: true,
            },
          },
        },
        { updateDimensionProperties: { range: { sheetId, dimension: 'COLUMNS', startIndex: 0, endIndex: 1 }, properties: { pixelSize: 160 }, fields: 'pixelSize' } },
        { updateDimensionProperties: { range: { sheetId, dimension: 'COLUMNS', startIndex: 1, endIndex: 2 }, properties: { pixelSize: 140 }, fields: 'pixelSize' } },
        { updateDimensionProperties: { range: { sheetId, dimension: 'COLUMNS', startIndex: 2, endIndex: 6 }, properties: { pixelSize: 260 }, fields: 'pixelSize' } },
        { updateDimensionProperties: { range: { sheetId, dimension: 'COLUMNS', startIndex: 6, endIndex: 7 }, properties: { pixelSize: 420 }, fields: 'pixelSize' } },
      ],
    },
  });
}

async function main() {
  const config = loadConfig();
  const auth = new google.auth.GoogleAuth({
    keyFile: config.keyFilePath,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = config.spreadsheetId;

  const checklistRead = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${CHECKLIST_TITLE}!A1:N1000`,
  });

  const discordMessages = await loadDiscordMessages();
  const checklistRows = attachClientIssueContent(
    appendSeedRows(buildChecklistRows(checklistRead.data.values || [])),
    discordMessages,
  );
  const sections = extractSections(checklistRows);

  const checklistProperties = await ensureSheet(sheets, spreadsheetId, CHECKLIST_TITLE, 1000, 26);
  const templateProperties = await ensureSheet(sheets, spreadsheetId, TEMPLATE_TITLE, 200, 10);

  await rebuildChecklistSheet(sheets, spreadsheetId, checklistProperties, buildChecklistSheetValues(checklistRows));
  await rebuildTemplateSheet(sheets, spreadsheetId, templateProperties, buildTemplateSheetValues(sections));

  console.log(
    JSON.stringify(
      {
        checklistTitle: CHECKLIST_TITLE,
        templateTitle: TEMPLATE_TITLE,
        scenarioCount: checklistRows.filter((row) => String(row[0] || '').startsWith('P')).length,
        sectionCount: sections.length,
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
