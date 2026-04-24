#!/usr/bin/env node
/**
 * マイルストーンシート再構築
 *
 * Notion の leaf task 一覧を元に、外部共有しやすい粒度で
 * マイルストーンシートの 2 行目以降を再構築する。
 */

const { google } = require('googleapis');
const { execFileSync } = require('child_process');
const { loadConfig } = require('./sheets-config');

function printHelp(exitCode = 0, stream = process.stdout) {
  stream.write([
    'usage: scripts/rebuild-milestone-sheet.js [options]',
    '',
    'Rebuild the マイルストーン sheet contents from row 2 onward.',
    '',
    'options:',
    '  --dry-run   print rebuilt rows without writing',
    '  --json      print rows as JSON',
    '  --help      show this help',
    '',
    'notes:',
    '  - row 1 (header) is preserved',
    '  - row 2+ are replaced',
    '  - internal Task labels are stripped from 機能名',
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

function runTaskList(projectRoot) {
  const out = execFileSync(
    'scripts/acp/acpctl',
    ['notion-query', 'task-list'],
    { cwd: projectRoot, encoding: 'utf8' }
  );
  return out
    .trim()
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => (line.match(/ \| /g) || []).length >= 4)
    .map((line) => {
      const parts = line.split(' | ');
      return {
        status: parts[0] || '',
        phase: parts[1] || '',
        category: parts[2] || '',
        title: parts[3] || '',
      };
    });
}

function normalizeTitle(title) {
  return title.replace(/^\d+(?:-\d+)?\.\s*/, '').trim();
}

function taskOrder(title) {
  const match = title.match(/^(\d+)(?:-(\d+))?(?:-(\d+))?\./);
  if (!match) return [999, 999, 999];
  return [
    Number(match[1] || 999),
    Number(match[2] || 0),
    Number(match[3] || 0),
  ];
}

function phaseOrder(phase) {
  const match = phase.match(/Phase\s+(\d+)/i);
  return match ? Number(match[1]) : 999;
}

function inferTargetDate(taskId, gitLog) {
  if (!taskId) return '';

  const patterns = [
    new RegExp(`task${taskId.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}`, 'i'),
    new RegExp(`Task\\s*${taskId.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}`, 'i'),
  ];

  const found = gitLog.find((entry) => patterns.some((pattern) => pattern.test(entry.subject)));
  return found ? found.date : '';
}

function runGitLog(projectRoot) {
  const out = execFileSync(
    'git',
    ['-C', projectRoot, 'log', '--date=format:%Y-%m-%d', "--pretty=format:%ad\t%s", '--reverse', '--no-merges'],
    { encoding: 'utf8' }
  ).trim();

  if (!out) return [];

  return out.split('\n').map((line) => {
    const [date, subject] = line.split('\t');
    return { date, subject };
  });
}

function buildRows(tasks, gitLog, workerName) {
  const filtered = tasks.filter((task) => task.status !== 'アーカイブ（サブタスクに分割）');
  const sorted = filtered.sort((a, b) => {
    const phaseDiff = phaseOrder(a.phase) - phaseOrder(b.phase);
    if (phaseDiff !== 0) return phaseDiff;

    const orderA = taskOrder(a.title);
    const orderB = taskOrder(b.title);
    for (let i = 0; i < orderA.length; i++) {
      const diff = orderA[i] - orderB[i];
      if (diff !== 0) return diff;
    }
    return a.title.localeCompare(b.title, 'ja');
  });

  return sorted.map((task, index) => {
    const idMatch = task.title.match(/^(\d+(?:-\d+)?)(?:\.)/);
    const taskId = idMatch ? idMatch[1] : '';
    const targetDate = task.status === '実装済' ? inferTargetDate(taskId, gitLog) : '';
    const note = task.status === '実装済' ? '完了' : '準備中';

    return [
      String(index + 1),
      normalizeTitle(task.title),
      task.category || task.phase || '',
      workerName,
      targetDate,
      note,
    ];
  });
}

async function applyRows(config, rows, dryRun) {
  if (dryRun) return;

  const auth = new google.auth.GoogleAuth({
    keyFile: config.keyFilePath,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
  const sheets = google.sheets({ version: 'v4', auth });
  const range = `${config.sheets.milestone}!A2:F`;

  await sheets.spreadsheets.values.clear({
    spreadsheetId: config.spreadsheetId,
    range,
  });

  await sheets.spreadsheets.values.update({
    spreadsheetId: config.spreadsheetId,
    range: `${config.sheets.milestone}!A2:F${rows.length + 1}`,
    valueInputOption: 'USER_ENTERED',
    resource: { values: rows },
  });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) printHelp(0);

  const projectRoot = process.cwd();
  const config = loadConfig();
  const tasks = runTaskList(projectRoot);
  const gitLog = runGitLog(projectRoot);
  const rows = buildRows(tasks, gitLog, config.workerName || '担当者');

  if (args.json) {
    console.log(JSON.stringify(rows, null, 2));
  } else {
    rows.slice(0, 20).forEach((row) => {
      console.log(`${row[0]} | ${row[1]} | ${row[2]} | ${row[3]} | ${row[4]} | ${row[5]}`);
    });
    if (rows.length > 20) {
      console.log(`... ${rows.length - 20} more rows`);
    }
  }

  await applyRows(config, rows, args.dryRun);

  if (args.dryRun) {
    console.log('\nDRY RUN: マイルストーンシートには書き込んでいません');
  } else {
    console.log(`\nマイルストーンシートを再構築しました: ${config.sheets.milestone} (${rows.length} rows)`);
  }
}

main().catch((err) => {
  console.error('エラー:', err.message);
  process.exit(1);
});
