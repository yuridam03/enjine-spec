/**
 * 共通設定ローダー
 * 実行時のカレントディレクトリ（process.cwd()）から .sheets-config.json を読み込む
 * これにより、各プロジェクトのルートに設定ファイルを置いて使える
 */

const fs = require('fs');
const path = require('path');

const CWD = process.cwd();
const CONFIG_PATH = path.join(CWD, '.sheets-config.json');
const EXAMPLE_PATH = path.join(CWD, '.sheets-config.example.json');

const EXAMPLE_CONFIG = {
  spreadsheetId: 'YOUR_SPREADSHEET_ID',
  keyFilePath: '/path/to/service-account-key.json',
  apps: {
    TEST: { bundleId: 'com.example.app.test', api: 'Staging API' },
    STG: { bundleId: 'com.example.app', api: 'Staging API' },
    PROD: { bundleId: 'com.example.app', api: 'Production API' }
  },
  workerName: '担当者名',
  sheets: {
    daily: '日報',
    milestone: 'マイルストーン',
    build: 'ビルド管理',
    work: '作業ログ',
    schedule: '実工程表',
    estimate: '見積もり',
    report: '開発レポート',
    fixRequest: '修正依頼',
    qa: '質問・確定事項',
    knowledge: 'ログ・ナレッジ'
  }
};

function loadConfig() {
  if (!fs.existsSync(CONFIG_PATH)) {
    // サンプルファイルを生成
    if (!fs.existsSync(EXAMPLE_PATH)) {
      fs.writeFileSync(EXAMPLE_PATH, JSON.stringify(EXAMPLE_CONFIG, null, 2) + '\n');
    }
    console.error('⚠️  設定ファイルが見つかりません。サンプルを生成しました：');
    console.error(`   ${EXAMPLE_PATH}`);
    console.error('');
    console.error('1. .sheets-config.example.json を参考に .sheets-config.json を作成してください：');
    console.error('   - spreadsheetId: Google SheetsのスプレッドシートID');
    console.error('   - keyFilePath: サービスアカウントキーのパス');
    console.error('   - apps: アプリ種別の定義');
    console.error('   - workerName: 担当者名');
    console.error('');
    console.error('2. .sheets-config.json を .gitignore に追加してください');
    process.exit(1);
  }

  const raw = fs.readFileSync(CONFIG_PATH, 'utf8');
  const config = JSON.parse(raw);

  // 必須フィールドチェック
  if (!config.spreadsheetId || config.spreadsheetId === 'YOUR_SPREADSHEET_ID') {
    console.error('エラー: .sheets-config.json の spreadsheetId を設定してください');
    process.exit(1);
  }
  if (!config.keyFilePath || config.keyFilePath === '/path/to/service-account-key.json') {
    console.error('エラー: .sheets-config.json の keyFilePath を設定してください');
    process.exit(1);
  }

  // デフォルト値
  config.apps = config.apps || {};
  config.workerName = config.workerName || '担当者';
  config.sheets = config.sheets || {};
  config.sheets.daily = config.sheets.daily || '日報';
  config.sheets.milestone = config.sheets.milestone || 'マイルストーン';
  config.sheets.build = config.sheets.build || 'ビルド管理';
  config.sheets.work = config.sheets.work || '作業ログ';
  config.sheets.schedule = config.sheets.schedule || '実工程表';
  config.sheets.estimate = config.sheets.estimate || '見積もり';
  config.sheets.report = config.sheets.report || '開発レポート';
  config.sheets.fixRequest = config.sheets.fixRequest || '修正依頼';
  config.sheets.qa = config.sheets.qa || '質問・確定事項';
  config.sheets.knowledge = config.sheets.knowledge || 'ログ・ナレッジ';

  return config;
}

module.exports = { loadConfig };
