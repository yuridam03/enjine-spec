#!/usr/bin/env node
/**
 * ビルド番号管理スクリプト
 *
 * 使用方法:
 *   node scripts/build-log.js --app TEST --platform ios --version 1.1.14 --build 77
 *   node scripts/build-log.js -a STG -p ios -v 1.1.14 -b 78 --status "TestFlight配信中"
 *
 * オプション:
 *   -a, --app       アプリ種別（.sheets-config.json の apps で定義）
 *   -p, --platform  プラットフォーム（ios/android）
 *   -v, --version   バージョン番号
 *   -b, --build     ビルド番号
 *   --bundle        Bundle ID（オプション、自動判定）
 *   --api           API接続先（オプション、自動判定）
 *   --status        ステータス（オプション、デフォルト: ビルド成功）
 *   --note          備考（オプション）
 *   --init          シート初期化（ヘッダー作成）
 *
 * 設定: プロジェクトルートの .sheets-config.json を参照
 */

const { google } = require('googleapis');
const { loadConfig } = require('./sheets-config');

function printHelp(exitCode = 0, stream = process.stdout) {
  stream.write([
    'usage:',
    '  scripts/acp/acpctl build-log --init',
    '  scripts/acp/acpctl build-log -a TEST -p ios -v 1.1.14 -b 77 [options]',
    '',
    'Record a build-log row in the configured Google Spreadsheet.',
    '',
    'required (except --init):',
    '  -a, --app       アプリ種別',
    '  -p, --platform  プラットフォーム（ios/android）',
    '  -v, --version   バージョン番号',
    '  -b, --build     ビルド番号',
    '',
    'optional:',
    '  --bundle        Bundle IDを上書き',
    '  --api           API接続先を上書き',
    '  --status        ステータス（デフォルト: ビルド成功）',
    '  --note          備考',
    '  --init          シート初期化',
    '  --dry-run       書き込み内容だけ表示して終了',
    '  --help          このヘルプを表示',
    '',
    'examples:',
    '  scripts/acp/acpctl build-log --init',
    '  scripts/acp/acpctl build-log -a TEST -p ios -v 1.0.0 -b 1 --dry-run',
  ].join('\n') + '\n');
  process.exit(exitCode);
}

function parseArgs(args) {
  const result = {};
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '-a' || arg === '--app') {
      result.app = args[++i]?.toUpperCase();
    } else if (arg === '-p' || arg === '--platform') {
      result.platform = args[++i]?.toLowerCase();
    } else if (arg === '-v' || arg === '--version') {
      result.version = args[++i];
    } else if (arg === '-b' || arg === '--build') {
      result.build = args[++i];
    } else if (arg === '--bundle') {
      result.bundle = args[++i];
    } else if (arg === '--api') {
      result.api = args[++i];
    } else if (arg === '--status') {
      result.status = args[++i];
    } else if (arg === '--note') {
      result.note = args[++i];
    } else if (arg === '--init') {
      result.init = true;
    } else if (arg === '--dry-run') {
      result.dryRun = true;
    } else if (arg === '--help') {
      result.help = true;
    }
  }
  return result;
}

async function getAuth() {
  const config = loadConfig();
  return new google.auth.GoogleAuth({
    keyFile: config.keyFilePath,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
}

async function initSheet() {
  const config = loadConfig();
  const SPREADSHEET_ID = config.spreadsheetId;
  const SHEET_NAME = config.sheets.build;
  const auth = await getAuth();
  const sheets = google.sheets({ version: 'v4', auth });

  const spreadsheet = await sheets.spreadsheets.get({
    spreadsheetId: SPREADSHEET_ID
  });

  const sheetExists = spreadsheet.data.sheets.some(
    s => s.properties.title === SHEET_NAME
  );

  if (!sheetExists) {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId: SPREADSHEET_ID,
      resource: {
        requests: [{
          addSheet: {
            properties: { title: SHEET_NAME }
          }
        }]
      }
    });
    console.log(`✅ シート「${SHEET_NAME}」を作成しました`);
  }

  const headers = [
    ['日時', 'アプリ種別', 'Platform', 'Version', 'Build', 'Bundle ID', 'API接続先', 'ステータス', '備考']
  ];

  await sheets.spreadsheets.values.update({
    spreadsheetId: SPREADSHEET_ID,
    range: `${SHEET_NAME}!A1:I1`,
    valueInputOption: 'USER_ENTERED',
    resource: { values: headers }
  });

  console.log('✅ ヘッダーを設定しました');
}

async function logBuild(params) {
  const config = loadConfig();
  const SPREADSHEET_ID = config.spreadsheetId;
  const SHEET_NAME = config.sheets.build;
  const APP_CONFIG = config.apps;
  const auth = await getAuth();
  const sheets = google.sheets({ version: 'v4', auth });

  const now = new Date();
  const jstOffset = 9 * 60 * 60 * 1000;
  const jstDate = new Date(now.getTime() + jstOffset);
  const dateStr = jstDate.toISOString().replace('T', ' ').substring(0, 16);

  const appConfig = APP_CONFIG[params.app] || {};

  const row = [
    dateStr,
    params.app || '',
    params.platform || '',
    params.version || '',
    params.build || '',
    params.bundle || appConfig.bundleId || '',
    params.api || appConfig.api || '',
    params.status || 'ビルド成功',
    params.note || ''
  ];

  if (params.dryRun) {
    console.log('DRY RUN: ビルドログは書き込みません');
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

  console.log('✅ ビルドログ記録完了');
  console.log(`   アプリ: ${params.app}`);
  console.log(`   Platform: ${params.platform}`);
  console.log(`   Version: ${params.version} (Build ${params.build})`);
  console.log(`   Bundle ID: ${params.bundle || appConfig.bundleId || ''}`);
  console.log(`   ステータス: ${params.status || 'ビルド成功'}`);
}

// CLI実行
const args = process.argv.slice(2);
const params = parseArgs(args);
if (args.length === 0 || params.help) {
  printHelp(0);
}

if (params.init) {
  initSheet().catch(err => {
    console.error('エラー:', err.message);
    process.exit(1);
  });
} else {
  if (!params.app || !params.platform || !params.version || !params.build) {
    console.error('エラー: --app, --platform, --version, --build は必須です');
    printHelp(1, process.stderr);
  }
  logBuild(params).catch(err => {
    console.error('エラー:', err.message);
    process.exit(1);
  });
}
