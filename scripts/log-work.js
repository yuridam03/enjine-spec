#!/usr/bin/env node
/**
 * 作業ログ記録スクリプト
 *
 * 使用方法:
 *   node scripts/log-work.js --type "バグ修正" --target "ログイン機能" --summary "セッション切れのエラー修正" --hours 1.5
 *   node scripts/log-work.js -t "技術的負債" -g "API" -s "N+1クエリ解消" -h 2 --issue "#123"
 *
 * オプション:
 *   -t, --type      種別（新機能/改善/バグ修正/技術的負債/緊急対応/調査/環境構築/ドキュメント）
 *   -g, --target    機能/対象
 *   -s, --summary   概要
 *   -h, --hours     工数（時間）
 *   --issue         関連Issue/PR（オプション）
 *   --build         ビルド番号（オプション）
 *   --worker        担当者名（オプション、設定ファイルの値を上書き）
 *   --note          備考（オプション）
 *
 * 設定: プロジェクトルートの .sheets-config.json を参照
 */

const { google } = require('googleapis');
const { loadConfig } = require('./sheets-config');

function printHelp(exitCode = 0, stream = process.stdout) {
  stream.write([
    'usage: scripts/acp/acpctl work-log -t "種別" -g "対象" -s "概要" -h 工数 [options]',
    '',
    'Record a work-log row in the configured Google Spreadsheet.',
    '',
    'required:',
    '  -t, --type      種別',
    '  -s, --summary   概要',
    '',
    'optional:',
    '  -g, --target    機能/対象',
    '  -h, --hours     工数（時間）',
    '  --issue         関連Issue/PR',
    '  --build         関連ビルド番号',
    '  --worker        担当者名を上書き',
    '  --note          備考',
    '  --dry-run       書き込み内容だけ表示して終了',
    '  --help          このヘルプを表示',
    '',
    'examples:',
    '  scripts/acp/acpctl work-log -t "調査" -g "認証" -s "LINE設定確認" -h 0.5',
    '  scripts/acp/acpctl work-log -t "バグ修正" -g "API" -s "N+1解消" --issue "#123" --dry-run',
  ].join('\n') + '\n');
  process.exit(exitCode);
}

function parseArgs(args) {
  const result = {};
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '-t' || arg === '--type') {
      result.type = args[++i];
    } else if (arg === '-g' || arg === '--target') {
      result.target = args[++i];
    } else if (arg === '-s' || arg === '--summary') {
      result.summary = args[++i];
    } else if (arg === '-h' || arg === '--hours') {
      result.hours = args[++i];
    } else if (arg === '--issue') {
      result.issue = args[++i];
    } else if (arg === '--build') {
      result.build = args[++i];
    } else if (arg === '--worker') {
      result.worker = args[++i];
    } else if (arg === '--note') {
      result.note = args[++i];
    } else if (arg === '--dry-run') {
      result.dryRun = true;
    } else if (arg === '--help') {
      result.help = true;
    }
  }
  return result;
}

async function logWork(params) {
  const config = loadConfig();
  const SPREADSHEET_ID = config.spreadsheetId;
  const KEYFILE_PATH = config.keyFilePath;
  const SHEET_NAME = config.sheets.work;
  const auth = new google.auth.GoogleAuth({
    keyFile: KEYFILE_PATH,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });

  const sheets = google.sheets({ version: 'v4', auth });

  const now = new Date();
  const jstOffset = 9 * 60 * 60 * 1000;
  const jstDate = new Date(now.getTime() + jstOffset);
  const dateStr = jstDate.toISOString().replace('T', ' ').substring(0, 16);

  const workerName = params.worker || config.workerName;

  const row = [
    dateStr,
    params.type || '',
    params.target || '',
    params.summary || '',
    params.issue || '',
    params.build || '',
    workerName,
    params.hours || '',
    params.note || ''
  ];

  if (params.dryRun) {
    console.log('DRY RUN: 作業ログは書き込みません');
    console.log(JSON.stringify({
      spreadsheetId: SPREADSHEET_ID,
      sheet: SHEET_NAME,
      row
    }, null, 2));
    return;
  }

  await sheets.spreadsheets.values.append({
    spreadsheetId: SPREADSHEET_ID,
    range: `${SHEET_NAME}!A:I`,
    valueInputOption: 'USER_ENTERED',
    insertDataOption: 'INSERT_ROWS',
    resource: { values: [row] }
  });

  console.log('✅ 作業ログ記録完了');
  console.log(`   種別: ${params.type}`);
  console.log(`   対象: ${params.target || '-'}`);
  console.log(`   概要: ${params.summary}`);
  console.log(`   担当: ${workerName}`);
  if (params.hours) console.log(`   工数: ${params.hours}h`);
}

// CLI実行
const args = process.argv.slice(2);
const params = parseArgs(args);
if (args.length === 0 || params.help) {
  printHelp(0);
}

if (!params.type || !params.summary) {
  console.error('エラー: --type と --summary は必須です');
  printHelp(1, process.stderr);
}

logWork(params).catch(err => {
  console.error('エラー:', err.message);
  process.exit(1);
});
