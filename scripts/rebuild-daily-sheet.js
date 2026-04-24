#!/usr/bin/env node
/**
 * 日報シート再構築
 *
 * 現在の enjine_app の開発履歴をベースに、日報シートの 2 行目以降を
 * わかりやすい内容へ再構築する。
 */

const { google } = require('googleapis');
const { execFileSync } = require('child_process');
const { loadConfig } = require('./sheets-config');

function printHelp(exitCode = 0, stream = process.stdout) {
  stream.write([
    'usage: scripts/rebuild-daily-sheet.js [options]',
    '',
    'Rebuild the 日報 sheet contents from row 2 onward.',
    '',
    'options:',
    '  --dry-run   print rebuilt rows without writing',
    '  --json      print rows as JSON',
    '  --help      show this help',
    '',
    'notes:',
    '  - row 1 (header) is preserved',
    '  - rows 2+ are fully replaced',
  ].join('\n') + '\n');
  process.exit(exitCode);
}

function parseArgs(args) {
  const result = {};
  for (const arg of args) {
    switch (arg) {
      case '--dry-run':
        result.dryRun = true;
        break;
      case '--json':
        result.json = true;
        break;
      case '--help':
        result.help = true;
        break;
      default:
        throw new Error(`unknown option: ${arg}`);
    }
  }
  return result;
}

function parseNextTaskTitle(output) {
  const line = output
    .trim()
    .split('\n')
    .map((value) => value.trim())
    .find(Boolean);
  if (!line) return '未完了タスクの整理';
  const parts = line.split(' | ');
  return parts[3] || '未完了タスクの整理';
}

function fetchCurrentNextTask(projectRoot) {
  try {
    const out = execFileSync(
      'scripts/acp/acpctl',
      ['notion-query', 'task-list', '--status', 'Plan作成済（codexレビュー済）'],
      { cwd: projectRoot, encoding: 'utf8' }
    );
    return parseNextTaskTitle(out);
  } catch {
    return '43. デプロイ・インフラ設定';
  }
}

function buildRows(nextTaskTitle) {
  return [
    [
      '2026-03-11',
      '20:00',
      'enjine_app リポジトリ作成、engine サブモジュール追加、開発ベースを用意',
      'Next.js と Supabase の基盤構築',
      '主なcommit: ead2a57, 7355e4e / milestone: repo bootstrap',
    ],
    [
      '2026-03-12',
      '20:00',
      'Next.js 初期化、Supabase DB/Storage 設定、LINE OAuth ログイン実装まで完了',
      'SMS認証と会社・案件の基本機能実装',
      '主なcommit: 921a3ff, 1e3324a, 2a4c014, 96925e9, b9486cd',
    ],
    [
      '2026-03-13',
      '20:00',
      'Task5-24 を一気通しで実装し、MVP主要機能（認証・会社/案件・応募・メッセージ・通知・管理基盤）を構築',
      '管理機能拡張と公開面・審査系の実装',
      '主なcommit: 8bf7705..e9925ae / commit 26件',
    ],
    [
      '2026-03-14',
      '20:00',
      'Task25-39 を実装し、管理審査・本人確認/反社・レビュー・求人・XML feed・公開SEOまで Phase 2 を完了',
      'ブランドデザイン適用と見た目の統一',
      '主なcommit: 6464cb7..5693f23 / commit 26件',
    ],
    [
      '2026-03-16',
      '20:00',
      'Task45 系でブランドデザインシステムを Tailwind/CSS・共通UI・全画面へ適用',
      'OAuth拡張とバッジ機能群の実装',
      '主なcommit: e3466bc..9f5d007 / commit 14件',
    ],
    [
      '2026-03-17',
      '20:00',
      'Task46 と Task47-52 を実装し、Google/Apple OAuth と各種バッジ機能を追加。参考サイト/補助金調査も保存',
      '発注書・請求書・流入分析の業務機能へ進む',
      '主なcommit: 643c2ef..ced7a65 / commit 15件',
    ],
    [
      '2026-03-18',
      '20:00',
      '発注書機能を DB/API/PDF/UI まで実装し、レビュー指摘も反映',
      '請求書機能の実装着手',
      '主なcommit: c4adc72, 54910af, 0f8a020, f085e4e, 7b47621, bc0f03e',
    ],
    [
      '2026-03-19',
      '20:00',
      '請求書機能と流入分析基盤/管理API/UI を実装し、Task55 系を前進',
      'Phase 4 の本番化対応とセキュリティ・E2E へ移行',
      '主なcommit: c325a50..547af9f / commit 10件',
    ],
    [
      '2026-03-20',
      '20:00',
      'Phase 4 Plan を復旧し、Task40-41 前半（セキュリティ強化・E2E基盤/認証）を実装',
      'E2E拡充と残タスクの本番化対応を継続',
      '主なcommit: 54075f3, 7f51147, c05eda8, b633864, 57b05af, 4cdb2ee',
    ],
    [
      '2026-03-22',
      '20:00',
      'Task41-3〜41-5、Task42、Task44-1/44-2、Task45-1 を完了。運用CLI/レビュー導線も整備',
      'スプレッドシート連携と heartbeat/Notion 運用の整理',
      '主なcommit: fe10a25..ce51b68 / commit 11件',
    ],
    [
      '2026-03-23',
      '20:00',
      'SOUL/AGENTS 復元、heartbeat 軽量化、Notion 読み取りの acpctl 統一、スプレッドシート連携 docs/commands を整備',
      'スプレッドシートの運用定着と Task43 着手準備',
      '主なcommit: fd34ebb, 98b8f52, 6800484, 85d11a2, 8514715, 9e1639a, 7b23134',
    ],
    [
      '2026-03-24',
      '09:00',
      'スプレッドシート全タブを ACP から扱えるようにし、日報の再構築フローを整備',
      nextTaskTitle,
      `主なcommit: 4eb4253, 31f74e0 / Notion次候補: ${nextTaskTitle}`,
    ],
  ];
}

function buildHeaderRow() {
  return ['日付', '時間', 'やったこと', '次やること', '備考'];
}

async function applyRows(config, rows, dryRun) {
  if (dryRun) return;

  const auth = new google.auth.GoogleAuth({
    keyFile: config.keyFilePath,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
  const sheets = google.sheets({ version: 'v4', auth });
  const header = buildHeaderRow();
  const range = `${config.sheets.daily}!A2:E`;

  await sheets.spreadsheets.values.update({
    spreadsheetId: config.spreadsheetId,
    range: `${config.sheets.daily}!A1:E1`,
    valueInputOption: 'USER_ENTERED',
    resource: { values: [header] },
  });

  await sheets.spreadsheets.values.clear({
    spreadsheetId: config.spreadsheetId,
    range,
  });

  await sheets.spreadsheets.values.update({
    spreadsheetId: config.spreadsheetId,
    range: `${config.sheets.daily}!A2:E${rows.length + 1}`,
    valueInputOption: 'USER_ENTERED',
    resource: { values: rows },
  });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) printHelp(0);

  const projectRoot = process.cwd();
  const config = loadConfig();
  const nextTaskTitle = fetchCurrentNextTask(projectRoot);
  const rows = buildRows(nextTaskTitle);

  if (args.json) {
    console.log(JSON.stringify(rows, null, 2));
  } else {
    rows.forEach((row) => {
      console.log(`${row[0]} ${row[1]} | ${row[2]} | ${row[3]} | ${row[4]}`);
    });
  }

  await applyRows(config, rows, args.dryRun);

  if (args.dryRun) {
    console.log('\nDRY RUN: 日報シートには書き込んでいません');
  } else {
    console.log(`\n日報シートを再構築しました: ${config.sheets.daily} (${rows.length} rows)`);
  }
}

main().catch((err) => {
  console.error('エラー:', err.message);
  process.exit(1);
});
