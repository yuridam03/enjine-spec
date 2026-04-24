#!/usr/bin/env node
/**
 * 日報下書き生成
 *
 * 前回の日報時刻以降の git commit と、現在の Notion 未完了タスクを元に
 * 日報（やったこと / 次やること / 備考）の下書きを生成する。
 */

const { google } = require('googleapis');
const { execFileSync } = require('child_process');
const { loadConfig } = require('./sheets-config');

function printHelp(exitCode = 0, stream = process.stdout) {
  stream.write([
    'usage: scripts/acp/acpctl daily-report-draft --time HH:MM [options]',
    '',
    'Generate a richer daily-report draft from git commits and current Notion task state.',
    '',
    'required:',
    '  --time HH:MM        報告時刻（例: 12:00 / 20:00）',
    '',
    'optional:',
    '  --date YYYY-MM-DD   対象日（デフォルト: JST今日）',
    '  --since ISO         前回報告時刻を手動指定',
    '  --limit-commits N   コミット表示件数（デフォルト: 8）',
    '  --max-next N        次タスク候補の表示件数（デフォルト: 3）',
    '  --json              JSONで出力',
    '  --append            下書きをそのまま日報シートへ追記',
    '  --dry-run           append時でも書き込まず内容だけ表示',
    '  --help              このヘルプを表示',
    '',
    'examples:',
    '  scripts/acp/acpctl daily-report-draft --time 12:00',
    '  scripts/acp/acpctl daily-report-draft --date 2026-03-24 --time 20:00 --json',
    '  scripts/acp/acpctl daily-report-draft --time 20:00 --append --dry-run',
  ].join('\n') + '\n');
  process.exit(exitCode);
}

function parseArgs(args) {
  const result = { limitCommits: 8, maxNext: 3 };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    switch (arg) {
      case '--date':
        result.date = args[++i];
        break;
      case '--time':
        result.time = args[++i];
        break;
      case '--since':
        result.since = args[++i];
        break;
      case '--limit-commits':
        result.limitCommits = Number(args[++i]);
        break;
      case '--max-next':
        result.maxNext = Number(args[++i]);
        break;
      case '--json':
        result.json = true;
        break;
      case '--append':
        result.append = true;
        break;
      case '--dry-run':
        result.dryRun = true;
        break;
      case '--help':
        result.help = true;
        break;
      default:
        if (arg.startsWith('-')) throw new Error(`unknown option: ${arg}`);
    }
  }
  return result;
}

function jstNow() {
  const now = new Date();
  return new Date(now.getTime() + 9 * 60 * 60 * 1000);
}

function formatDateJst(d) {
  return d.toISOString().slice(0, 10);
}

function parseJstDateTime(date, time) {
  return new Date(`${date}T${time}:00+09:00`);
}

async function getDailyRows(config) {
  const auth = new google.auth.GoogleAuth({
    keyFile: config.keyFilePath,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
  const sheets = google.sheets({ version: 'v4', auth });
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: config.spreadsheetId,
    range: `${config.sheets.daily}!A:E`,
  });
  return res.data.values || [];
}

function inferPreviousReport(rows, targetDateTime) {
  let best = null;
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const date = row[0];
    const time = row[1];
    if (!date || !time || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{1,2}:\d{2}$/.test(time)) {
      continue;
    }
    const candidate = parseJstDateTime(date, time.padStart(5, '0'));
    if (Number.isNaN(candidate.getTime()) || candidate >= targetDateTime) continue;
    if (!best || candidate > best.dateTime) {
      best = { dateTime: candidate, row };
    }
  }
  return best;
}

function runGitLog(projectRoot, sinceIso, untilIso) {
  const out = execFileSync(
    'git',
    [
      '-C',
      projectRoot,
      'log',
      `--since=${sinceIso}`,
      `--until=${untilIso}`,
      "--pretty=format:%h\t%s",
      '--reverse',
    ],
    { encoding: 'utf8' }
  ).trim();
  if (!out) return [];
  return out.split('\n').map((line) => {
    const [hash, subject] = line.split('\t');
    return { hash, subject };
  });
}

function parseNotionTaskList(output) {
  return output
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
        planPath: parts[4] || '',
      };
    });
}

function fetchNextTasks(projectRoot, maxNext) {
  const out = execFileSync(
    'scripts/acp/acpctl',
    ['notion-query', 'task-list', '--status', 'Plan作成済（codexレビュー済）'],
    { encoding: 'utf8', cwd: projectRoot }
  );
  return parseNotionTaskList(out).slice(0, maxNext);
}

function simplifyCommitSubject(subject) {
  if (/route notion reads through acpctl/i.test(subject)) return 'Notion読取をacpctlへ統一';
  if (/spreadsheet/i.test(subject) || /sheets/i.test(subject)) return 'スプレッドシート連携整備';
  if (/heartbeat/i.test(subject)) return 'heartbeat整備';
  const taskMatch = subject.match(/task(\d+(?:-\d+)?)/i);
  if (taskMatch) return `Task${taskMatch[1]} 対応`;
  return subject
    .replace(/^(feat|fix|chore|docs|refactor|test)\([^)]*\):\s*/i, '')
    .replace(/^(feat|fix|chore|docs|refactor|test):\s*/i, '')
    .trim();
}

function uniq(items) {
  return [...new Set(items.filter(Boolean))];
}

function buildDoneSummary(commits) {
  if (commits.length === 0) return '目立った commit なし';
  const fragments = uniq(commits.map((c) => simplifyCommitSubject(c.subject)));
  return fragments.slice(0, 3).join('、');
}

function buildNextSummary(nextTasks) {
  if (nextTasks.length === 0) return '未完了タスクの整理';
  return nextTasks.map((t) => t.title).join('、');
}

function formatJstIso(isoString) {
  const d = new Date(isoString);
  const shifted = new Date(d.getTime() + 9 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 16).replace('T', ' ') + ' JST';
}

function buildNote(commits, sinceIso, untilIso, nextTasks) {
  const commitText =
    commits.length === 0
      ? 'commitなし'
      : `commit ${commits.length}件 (${commits.slice(0, 3).map((c) => c.hash).join(', ')})`;
  const nextText =
    nextTasks.length === 0
      ? '次候補なし'
      : `次候補: ${nextTasks.map((t) => t.title).join(' / ')}`;
  return `${formatJstIso(sinceIso)} -> ${formatJstIso(untilIso)} / ${commitText} / ${nextText}`;
}

async function appendDaily(config, row, dryRun) {
  if (dryRun) {
    console.log('DRY RUN: 日報へは書き込みません');
    console.log(JSON.stringify({ spreadsheetId: config.spreadsheetId, sheet: config.sheets.daily, row }, null, 2));
    return;
  }
  const auth = new google.auth.GoogleAuth({
    keyFile: config.keyFilePath,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
  const sheets = google.sheets({ version: 'v4', auth });
  await sheets.spreadsheets.values.append({
    spreadsheetId: config.spreadsheetId,
    range: `${config.sheets.daily}!A:E`,
    valueInputOption: 'USER_ENTERED',
    insertDataOption: 'INSERT_ROWS',
    resource: { values: [row] },
  });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.time) printHelp(args.help ? 0 : 1, args.help ? process.stdout : process.stderr);

  const config = loadConfig();
  const projectRoot = process.cwd();
  const date = args.date || formatDateJst(jstNow());
  const targetDateTime = parseJstDateTime(date, args.time);
  const untilDateTime = jstNow() < targetDateTime ? jstNow() : targetDateTime;
  const rows = await getDailyRows(config);
  const prev = args.since ? null : inferPreviousReport(rows, targetDateTime);
  const sinceIso = args.since || (prev ? prev.dateTime.toISOString() : `${date}T00:00:00+09:00`);
  const untilIso = untilDateTime.toISOString();
  const commits = runGitLog(projectRoot, sinceIso, untilIso).slice(-args.limitCommits);
  const nextTasks = fetchNextTasks(projectRoot, args.maxNext);

  const draft = {
    date,
    time: args.time,
    done: buildDoneSummary(commits),
    next: buildNextSummary(nextTasks),
    note: buildNote(commits, sinceIso, untilIso, nextTasks),
    commits,
    nextTasks,
  };

  if (args.append) {
    await appendDaily(config, [draft.date, draft.time, draft.done, draft.next, draft.note], args.dryRun);
  }

  if (args.json) {
    console.log(JSON.stringify(draft, null, 2));
    return;
  }

  console.log(`date: ${draft.date}`);
  console.log(`time: ${draft.time}`);
  console.log(`done: ${draft.done}`);
  console.log(`next: ${draft.next}`);
  console.log(`note: ${draft.note}`);
  if (draft.commits.length) {
    console.log('commits:');
    draft.commits.forEach((c) => console.log(`- ${c.hash} ${c.subject}`));
  }
  if (draft.nextTasks.length) {
    console.log('next_tasks:');
    draft.nextTasks.forEach((t) => console.log(`- ${t.title}`));
  }
}

main().catch((err) => {
  console.error('エラー:', err.message);
  process.exit(1);
});
