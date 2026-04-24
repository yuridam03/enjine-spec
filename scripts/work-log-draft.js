#!/usr/bin/env node
/**
 * 作業ログ下書き生成 / 自動記録
 *
 * plan_execution 完了時に、run_id の開始/完了時刻と Notion タスク情報、
 * 直近 commit を元に work-log の内容を自動確定する。
 */

const { execFileSync } = require('child_process');

function printHelp(exitCode = 0, stream = process.stdout) {
  stream.write([
    'usage: scripts/acp/acpctl work-log-draft --page-id <PAGE_ID> --plan-path <PLAN_PATH> [options]',
    '',
    'Generate or append an auto-filled 作業ログ row for a completed plan_execution run.',
    '',
    'required:',
    '  --page-id <PAGE_ID>       Notion task page id',
    '  --plan-path <PLAN_PATH>   plan file path used for the run',
    '',
    'optional:',
    '  --workflow <WORKFLOW>     default: plan_execution',
    '  --append                  append to 作業ログ after generating',
    '  --dry-run                 print generated row without writing',
    '  --json                    print generated payload as JSON',
    '  --help                    show this help',
    '',
    'notes:',
    '  - hours are derived from run start/end and rounded up to 0.5h',
    '  - summary is derived from commits in the run window, with a title fallback',
    '  - type/target are inferred from the Notion task title/category/phase',
  ].join('\n') + '\n');
  process.exit(exitCode);
}

function parseArgs(args) {
  const result = { workflow: 'plan_execution' };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    switch (arg) {
      case '--page-id':
        result.pageId = args[++i];
        break;
      case '--plan-path':
        result.planPath = args[++i];
        break;
      case '--workflow':
        result.workflow = args[++i];
        break;
      case '--append':
        result.append = true;
        break;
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
        if (arg.startsWith('-')) throw new Error(`unknown option: ${arg}`);
    }
  }
  return result;
}

function runJson(command, args, cwd) {
  return JSON.parse(execFileSync(command, args, { cwd, encoding: 'utf8' }));
}

function runText(command, args, cwd) {
  return execFileSync(command, args, { cwd, encoding: 'utf8' }).trim();
}

function normalizeTitle(title) {
  return (title || '').replace(/^\d+(?:-\d+)?\.\s*/, '').trim();
}

function simplifyCommitSubject(subject) {
  return subject
    .replace(/^(feat|fix|chore|docs|refactor|test)(\([^)]*\))?:\s*/i, '')
    .replace(/^Add\s+/i, '')
    .replace(/^Implement\s+/i, '')
    .trim();
}

function unique(values) {
  return [...new Set(values.filter(Boolean))];
}

function inferType(page, commits) {
  const title = `${page.title || ''} ${page.category || ''} ${page.phase || ''}`;
  const subjects = commits.map((entry) => entry.subject).join(' ');

  if (/\bfix\b|不具合|バグ|修正/i.test(subjects)) return 'バグ修正';
  if (/セキュリティ|監視|ログ|最適化|レスポンス|E2E|テスト|運用|改善|本番化/i.test(title)) return '改善';
  if (/基盤|セットアップ|環境|CLI|スクリプト/i.test(title)) return '環境構築';
  if (/ドキュメント|README|ガイド/i.test(subjects)) return 'ドキュメント';
  return '新機能';
}

function buildSummary(page, commits) {
  if (commits.length === 0) {
    return `${normalizeTitle(page.title)} の実装・検証・反映`;
  }

  const fragments = unique(commits.map((entry) => simplifyCommitSubject(entry.subject)));
  const summary = fragments.slice(0, 2).join('、');

  if (!summary || summary.length > 72) {
    return `${normalizeTitle(page.title)} の実装・検証・反映`;
  }
  return summary;
}

function parseGitLog(projectRoot, sinceIso, untilIso) {
  const out = runText(
    'git',
    [
      '-C',
      projectRoot,
      'log',
      `--since=${sinceIso}`,
      `--until=${untilIso}`,
      "--pretty=format:%h\t%s",
      '--reverse',
      '--no-merges',
    ],
    projectRoot
  );

  if (!out) return [];
  return out.split('\n').map((line) => {
    const [hash, subject] = line.split('\t');
    return { hash, subject };
  });
}

function toHours(startedAt, completedAt) {
  const start = new Date(startedAt);
  const end = new Date(completedAt);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return '0.5';

  const diffHours = Math.max(0, (end.getTime() - start.getTime()) / (1000 * 60 * 60));
  const rounded = Math.ceil(diffHours * 2) / 2;
  const clamped = Math.min(Math.max(rounded, 0.5), 8);
  return clamped.toFixed(1).replace(/\.0$/, '');
}

function buildNote(planPath, runId, commits) {
  const commitText = commits.length === 0 ? 'commitなし' : `commits=${commits.map((entry) => entry.hash).join(',')}`;
  return `plan=${planPath} run_id=${runId} ${commitText}`;
}

function appendWorkLog(projectRoot, payload, dryRun) {
  const args = [
    'scripts/log-work.js',
    '-t',
    payload.type,
    '-g',
    payload.target,
    '-s',
    payload.summary,
    '-h',
    payload.hours,
    '--note',
    payload.note,
  ];
  if (dryRun) args.push('--dry-run');
  execFileSync('node', args, { cwd: projectRoot, stdio: 'inherit' });
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.pageId || !args.planPath) {
    printHelp(args.help ? 0 : 1, args.help ? process.stdout : process.stderr);
  }

  const projectRoot = process.cwd();
  const runState = runJson(
    'python3',
    ['scripts/acp/run_identity.py', 'current', '--plan-path', args.planPath, '--workflow', args.workflow],
    projectRoot
  );
  const run = runState.run || {};
  const page = runJson(
    'scripts/acp/acpctl',
    ['notion-query', 'page-summary', '--page-id', args.pageId],
    projectRoot
  );

  const startedAt = run.started_at || new Date().toISOString();
  const completedAt = run.completed_at || new Date().toISOString();
  const commits = parseGitLog(projectRoot, startedAt, completedAt);
  const payload = {
    type: inferType(page, commits),
    target: normalizeTitle(page.title) || args.planPath,
    summary: buildSummary(page, commits),
    hours: toHours(startedAt, completedAt),
    note: buildNote(args.planPath, run.run_id || 'unknown', commits),
    run_id: run.run_id || 'unknown',
    started_at: startedAt,
    completed_at: completedAt,
    commits,
    page,
  };

  if (args.json) {
    console.log(JSON.stringify(payload, null, 2));
  } else {
    console.log(`type: ${payload.type}`);
    console.log(`target: ${payload.target}`);
    console.log(`summary: ${payload.summary}`);
    console.log(`hours: ${payload.hours}`);
    console.log(`note: ${payload.note}`);
  }

  if (args.append) {
    appendWorkLog(projectRoot, payload, args.dryRun);
  }
}

try {
  main();
} catch (err) {
  console.error('エラー:', err.message);
  process.exit(1);
}
