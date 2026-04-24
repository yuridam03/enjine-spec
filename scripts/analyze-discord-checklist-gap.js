#!/usr/bin/env node
const fs = require('node:fs/promises');
const path = require('node:path');
const { google } = require('googleapis');
const { loadConfig } = require('./sheets-config');

function parseArgs(argv) {
  const args = {
    exportDir: 'tmp/discord-channel-exports/1489214706588844135',
    clientIds: ['1420215860672598026', '1394566350743146608'],
    sheetTitle: '検証チェックリスト',
    threshold: 0.17,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--export-dir') args.exportDir = argv[++i];
    else if (arg === '--client-ids') args.clientIds = argv[++i].split(',');
    else if (arg === '--sheet-title') args.sheetTitle = argv[++i];
    else if (arg === '--threshold') args.threshold = Number(argv[++i]);
    else if (arg === '--help' || arg === '-h') args.help = true;
    else throw new Error(`unknown arg: ${arg}`);
  }

  return args;
}

function usage() {
  return `usage: node scripts/analyze-discord-checklist-gap.js [--export-dir tmp/discord-channel-exports/1489214706588844135] [--client-ids 1420...,1394...] [--threshold 0.17]

Reads exported Discord messages and compares client-side request-like messages against the 検証チェックリスト sheet.
Outputs:
  - gap-analysis.json
  - gap-analysis.md`;
}

function normalize(text) {
  return String(text || '')
    .replace(/発注記事/g, '発注書')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/<@!?\d+>/g, ' ')
    .replace(/[【】「」『』（）()［］\[\]<>]/g, ' ')
    .replace(/[.,!！?？:：/\\\n\r\t　\s]+/g, '')
    .toLowerCase();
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

function grams(text, size = 3) {
  const source = normalize(text);
  const set = new Set();
  for (let i = 0; i <= source.length - size; i += 1) {
    set.add(source.slice(i, i + size));
  }
  return set;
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
  if (!source) return false;
  if (source.length < 8) return false;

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

  if (patterns.some((pattern) => pattern.test(source))) return true;
  return false;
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

async function loadChecklistRows(sheetTitle) {
  const config = loadConfig();
  const auth = new google.auth.GoogleAuth({
    keyFile: config.keyFilePath,
    scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
  });
  const sheets = google.sheets({ version: 'v4', auth });
  const response = await sheets.spreadsheets.values.get({
    spreadsheetId: config.spreadsheetId,
    range: `${sheetTitle}!A1:N1000`,
  });

  const values = response.data.values || [];
  const rows = [];
  for (const row of values) {
    if (!String(row[0] || '').startsWith('P')) continue;
    rows.push({
      no: row[0] || '',
      priority: row[1] || '',
      area: row[2] || '',
      item: row[3] || '',
      steps: row[4] || '',
      expected: row[5] || '',
      note: row[7] || '',
      client_issue: row[8] || '',
      searchable: [row[2], row[3], row[4], row[5], row[7], row[8]].filter(Boolean).join(' / '),
    });
  }
  return rows;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(usage());
    return;
  }

  const messages = JSON.parse(await fs.readFile(path.join(args.exportDir, 'messages.json'), 'utf8'));
  const checklistRows = await loadChecklistRows(args.sheetTitle);

  const candidates = messages
    .filter((message) => args.clientIds.includes(message.author.id))
    .filter((message) => isActionableMessage(message.content))
    .filter((message) => !isOperationalMessage(message.content))
    .map((message) => {
      const scored = checklistRows
        .map((row) => ({
          no: row.no,
          area: row.area,
          item: row.item,
          score: overlapScore(message.content, row.searchable),
        }))
        .sort((a, b) => b.score - a.score);

      const best = scored[0] || null;
      return {
        timestamp: message.timestamp,
        author_id: message.author.id,
        author_name: message.author.global_name || message.author.username || '',
        message_id: message.id,
        content: message.content,
        best_match: best,
        matched: Boolean(best && best.score >= args.threshold),
      };
    });

  const unmatched = candidates.filter((candidate) => !candidate.matched);
  const output = {
    export_dir: path.resolve(args.exportDir),
    checklist_row_count: checklistRows.length,
    actionable_client_message_count: candidates.length,
    unmatched_count: unmatched.length,
    threshold: args.threshold,
    unmatched,
  };

  const mdLines = [
    '# Discord Checklist Gap Analysis',
    '',
    `- actionable_client_message_count: ${candidates.length}`,
    `- unmatched_count: ${unmatched.length}`,
    `- threshold: ${args.threshold}`,
    '',
    '| Timestamp | Author | Message | Best Match | Score |',
    '| --- | --- | --- | --- | --- |',
  ];

  for (const candidate of unmatched) {
    const text = String(candidate.content || '').replace(/\n+/g, ' ').replace(/\|/g, '\\|').slice(0, 220);
    const best = candidate.best_match ? `${candidate.best_match.no} ${candidate.best_match.item}` : '-';
    const score = candidate.best_match ? candidate.best_match.score.toFixed(3) : '0.000';
    mdLines.push(`| ${candidate.timestamp} | ${candidate.author_name} | ${text} | ${best.replace(/\|/g, '\\|')} | ${score} |`);
  }

  await fs.writeFile(path.join(args.exportDir, 'gap-analysis.json'), `${JSON.stringify(output, null, 2)}\n`);
  await fs.writeFile(path.join(args.exportDir, 'gap-analysis.md'), `${mdLines.join('\n')}\n`);

  console.log(JSON.stringify({
    export_dir: path.resolve(args.exportDir),
    actionable_client_message_count: candidates.length,
    unmatched_count: unmatched.length,
    threshold: args.threshold,
  }, null, 2));
}

main().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
