#!/usr/bin/env node
/**
 * 汎用スプレッドシート記録スクリプト
 *
 * 直接入力型のシートに append する。
 * 開発レポートは集計シートのため対象外。
 */

const { google } = require('googleapis');
const { loadConfig } = require('./sheets-config');

function printHelp(exitCode = 0, stream = process.stdout) {
  stream.write([
    'usage:',
    '  scripts/acp/acpctl daily-report [options]',
    '  scripts/acp/acpctl milestone [options]',
    '  scripts/acp/acpctl schedule-task [options]',
    '  scripts/acp/acpctl estimate [options]',
    '  scripts/acp/acpctl fix-request [options]',
    '  scripts/acp/acpctl qa-entry [options]',
    '  scripts/acp/acpctl knowledge-log [options]',
    '',
    'All commands support --dry-run and --help.',
    '',
    'examples:',
    '  scripts/acp/acpctl daily-report --time 20:00 --done "Task44完了" --next "Task45着手"',
    '  scripts/acp/acpctl milestone --rank 1 --name "Task45完了" --type "フロント" --owner "上野山" --target-date 2026-03-24',
    '  scripts/acp/acpctl schedule-task --task "Task45-1" --priority 1 --start 2026-03-24 --end 2026-03-24 --status 完了',
    '  scripts/acp/acpctl estimate --name "通知改善" --summary "通知文面調整" --days 1 --unit-price 50000',
    '  scripts/acp/acpctl fix-request --kind バグ --priority 高 --content "認証不具合" --status 未着手',
    '  scripts/acp/acpctl qa-entry --kind 質問 --question "本番公開日" --status 未回答',
    '  scripts/acp/acpctl knowledge-log --category 運用 --event "OpenClaw heartbeat軽量化" --lesson "lightContext有効"',
  ].join('\n') + '\n');
  process.exit(exitCode);
}

function parseArgs(args) {
  const result = {};
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    switch (arg) {
      case '--date':
        result.date = args[++i];
        break;
      case '--time':
        result.time = args[++i];
        break;
      case '--done':
        result.done = args[++i];
        break;
      case '--next':
        result.next = args[++i];
        break;
      case '--note':
        result.note = args[++i];
        break;
      case '--rank':
        result.rank = args[++i];
        break;
      case '--name':
        result.name = args[++i];
        break;
      case '--type':
      case '--kind':
        result.kind = args[++i];
        break;
      case '--owner':
        result.owner = args[++i];
        break;
      case '--target-date':
        result.targetDate = args[++i];
        break;
      case '--task':
        result.task = args[++i];
        break;
      case '--priority':
        result.priority = args[++i];
        break;
      case '--start':
        result.start = args[++i];
        break;
      case '--end':
        result.end = args[++i];
        break;
      case '--status':
        result.status = args[++i];
        break;
      case '--days':
        result.days = args[++i];
        break;
      case '--summary':
        result.summary = args[++i];
        break;
      case '--unit-price':
        result.unitPrice = args[++i];
        break;
      case '--amount':
        result.amount = args[++i];
        break;
      case '--content':
        result.content = args[++i];
        break;
      case '--resolved-date':
        result.resolvedDate = args[++i];
        break;
      case '--question':
        result.question = args[++i];
        break;
      case '--answer':
        result.answer = args[++i];
        break;
      case '--feature':
        result.feature = args[++i];
        break;
      case '--event':
        result.event = args[++i];
        break;
      case '--cause':
        result.cause = args[++i];
        break;
      case '--action':
        result.action = args[++i];
        break;
      case '--lesson':
        result.lesson = args[++i];
        break;
      case '--dry-run':
        result.dryRun = true;
        break;
      case '--help':
        result.help = true;
        break;
      default:
        if (arg.startsWith('-')) {
          throw new Error(`unknown option: ${arg}`);
        }
    }
  }
  return result;
}

function jstNow() {
  const now = new Date();
  const offsetMs = 9 * 60 * 60 * 1000;
  return new Date(now.getTime() + offsetMs);
}

function formatDateJst(d) {
  return d.toISOString().slice(0, 10);
}

function computeDays(start, end) {
  const startDate = new Date(`${start}T00:00:00+09:00`);
  const endDate = new Date(`${end}T00:00:00+09:00`);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) return '';
  const diff = Math.floor((endDate - startDate) / (24 * 60 * 60 * 1000));
  return String(diff + 1);
}

function computeAmount(days, unitPrice) {
  const d = Number(days);
  const p = Number(unitPrice);
  if (Number.isNaN(d) || Number.isNaN(p)) return '';
  return String(d * p);
}

function buildSpec(command, params, config) {
  const today = formatDateJst(jstNow());
  const worker = config.workerName || '担当者';

  switch (command) {
    case 'daily-report':
      if (!params.time || !params.done || !params.next) {
        throw new Error('--time, --done, --next は必須です');
      }
      return {
        sheet: config.sheets.daily,
        row: [params.date || today, params.time, params.done, params.next, params.note || ''],
      };
    case 'milestone':
      if (!params.name || !params.kind || !params.owner || !params.targetDate) {
        throw new Error('--name, --type, --owner, --target-date は必須です');
      }
      return {
        sheet: config.sheets.milestone,
        row: [params.rank || '', params.name, params.kind, params.owner, params.targetDate, params.note || ''],
      };
    case 'schedule-task':
      if (!params.task || !params.start || !params.end || !params.status) {
        throw new Error('--task, --start, --end, --status は必須です');
      }
      return {
        sheet: config.sheets.schedule,
        row: [
          params.task,
          params.priority || '',
          params.start,
          params.end,
          params.status,
          params.days || computeDays(params.start, params.end),
        ],
      };
    case 'estimate':
      if (!params.name || !params.summary || !params.days || !params.unitPrice) {
        throw new Error('--name, --summary, --days, --unit-price は必須です');
      }
      return {
        sheet: config.sheets.estimate,
        row: [
          '',
          params.name,
          params.summary,
          params.days,
          params.unitPrice,
          params.amount || computeAmount(params.days, params.unitPrice),
          params.note || '',
        ],
      };
    case 'fix-request':
      if (!params.kind || !params.priority || !params.content || !params.status) {
        throw new Error('--kind, --priority, --content, --status は必須です');
      }
      return {
        sheet: config.sheets.fixRequest,
        row: [
          '',
          params.date || today,
          params.kind,
          params.priority,
          params.content,
          params.status,
          params.owner || worker,
          params.resolvedDate || '',
          params.note || '',
        ],
      };
    case 'qa-entry':
      if (!params.kind || !params.question || !params.status) {
        throw new Error('--kind, --question, --status は必須です');
      }
      return {
        sheet: config.sheets.qa,
        row: [
          '',
          params.date || today,
          params.kind,
          params.question,
          params.answer || '',
          params.status,
          params.feature || '',
          params.note || '',
        ],
      };
    case 'knowledge-log':
      if (!params.kind || !params.event || !params.action || !params.lesson) {
        throw new Error('--category/--type, --event, --action, --lesson は必須です');
      }
      return {
        sheet: config.sheets.knowledge,
        row: [
          params.date || today,
          params.kind,
          params.event,
          params.cause || '',
          params.action,
          params.lesson,
        ],
      };
    default:
      throw new Error(`unsupported command: ${command}`);
  }
}

async function appendRow(spec, config, dryRun) {
  if (dryRun) {
    console.log('DRY RUN: スプレッドシートへは書き込みません');
    console.log(JSON.stringify({
      spreadsheetId: config.spreadsheetId,
      sheet: spec.sheet,
      row: spec.row,
    }, null, 2));
    return;
  }

  const auth = new google.auth.GoogleAuth({
    keyFile: config.keyFilePath,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
  const sheets = google.sheets({ version: 'v4', auth });
  const width = String.fromCharCode(64 + spec.row.length);
  await sheets.spreadsheets.values.append({
    spreadsheetId: config.spreadsheetId,
    range: `${spec.sheet}!A:${width}`,
    valueInputOption: 'USER_ENTERED',
    insertDataOption: 'INSERT_ROWS',
    resource: { values: [spec.row] },
  });

  console.log('✅ スプレッドシート記録完了');
  console.log(`   シート: ${spec.sheet}`);
  console.log(`   内容: ${JSON.stringify(spec.row)}`);
}

async function main() {
  const command = process.argv[2];
  const args = process.argv.slice(3);
  if (!command || command === '--help') printHelp(0);

  let params;
  try {
    params = parseArgs(args);
  } catch (err) {
    console.error(`エラー: ${err.message}`);
    printHelp(1, process.stderr);
  }

  if (params.help) printHelp(0);

  const config = loadConfig();
  let spec;
  try {
    spec = buildSpec(command, params, config);
  } catch (err) {
    console.error(`エラー: ${err.message}`);
    printHelp(1, process.stderr);
  }

  await appendRow(spec, config, params.dryRun);
}

main().catch(err => {
  console.error('エラー:', err.message);
  process.exit(1);
});
