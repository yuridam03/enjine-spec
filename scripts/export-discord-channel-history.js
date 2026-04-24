#!/usr/bin/env node
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');

function parseArgs(argv) {
  const args = {
    account: 'gin',
    limit: 2000,
    outDir: 'tmp/discord-channel-exports',
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--channel-id') args.channelId = argv[++i];
    else if (arg === '--account') args.account = argv[++i];
    else if (arg === '--limit') args.limit = Number(argv[++i]);
    else if (arg === '--out-dir') args.outDir = argv[++i];
    else if (arg === '--since') args.since = argv[++i];
    else if (arg === '--help' || arg === '-h') args.help = true;
    else throw new Error(`unknown arg: ${arg}`);
  }

  return args;
}

function usage() {
  return `usage: node scripts/export-discord-channel-history.js --channel-id <id> [--account gin] [--limit 2000] [--since 2026-04-01T00:00:00Z] [--out-dir tmp/discord-channel-exports]

Exports Discord channel messages via the token stored in ~/.openclaw/openclaw.json.
Output files:
  - channel.json
  - messages.json
  - messages.jsonl
  - export-summary.json`;
}

async function loadDiscordToken(account) {
  const configPath = path.join(os.homedir(), '.openclaw', 'openclaw.json');
  const raw = await fs.readFile(configPath, 'utf8');
  const config = JSON.parse(raw);
  const token = config?.channels?.discord?.accounts?.[account]?.token;
  if (!token) {
    throw new Error(`discord token not found for account=${account}`);
  }
  return token;
}

async function discordFetch(token, apiPath, searchParams = undefined) {
  const url = new URL(`https://discord.com/api/v10${apiPath}`);
  if (searchParams) {
    Object.entries(searchParams).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value));
      }
    });
  }

  const authHeaders = [
    { Authorization: `Bot ${token}` },
    { Authorization: token },
  ];

  let lastError;
  for (const headers of authHeaders) {
    const res = await fetch(url, { headers });
    if (res.ok) return res.json();
    if (res.status === 401 || res.status === 403) {
      lastError = new Error(`discord auth failed: ${res.status}`);
      continue;
    }
    const text = await res.text();
    throw new Error(`discord api error ${res.status}: ${text.slice(0, 400)}`);
  }

  throw lastError || new Error('discord auth failed');
}

function snowflakeToTimestampMs(id) {
  try {
    const discordEpoch = 1420070400000n;
    return Number((BigInt(id) >> 22n) + discordEpoch);
  } catch {
    return NaN;
  }
}

function normalizeMessage(message) {
  return {
    id: message.id,
    type: message.type,
    timestamp: message.timestamp,
    edited_timestamp: message.edited_timestamp,
    author: {
      id: message.author?.id,
      username: message.author?.username,
      global_name: message.author?.global_name,
      bot: Boolean(message.author?.bot),
    },
    content: message.content,
    attachments: (message.attachments || []).map((attachment) => ({
      id: attachment.id,
      filename: attachment.filename,
      content_type: attachment.content_type,
      size: attachment.size,
      url: attachment.url,
    })),
    embeds: (message.embeds || []).map((embed) => ({
      type: embed.type,
      title: embed.title,
      description: embed.description,
      url: embed.url,
    })),
    referenced_message_id: message.referenced_message?.id || null,
    jump_url: message.id ? `https://discord.com/channels/${message.guild_id || '@me'}/${message.channel_id}/${message.id}` : null,
    flags: message.flags,
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.channelId) {
    console.log(usage());
    process.exit(args.help ? 0 : 1);
  }

  if (!Number.isFinite(args.limit) || args.limit <= 0) {
    throw new Error('--limit must be a positive number');
  }

  const token = await loadDiscordToken(args.account);
  const sinceMs = args.since ? Date.parse(args.since) : null;
  if (args.since && Number.isNaN(sinceMs)) {
    throw new Error(`invalid --since value: ${args.since}`);
  }

  const channel = await discordFetch(token, `/channels/${args.channelId}`);
  const messages = [];
  let before;

  while (messages.length < args.limit) {
    const remaining = args.limit - messages.length;
    const pageSize = Math.min(100, remaining);
    const page = await discordFetch(token, `/channels/${args.channelId}/messages`, {
      limit: pageSize,
      before,
    });

    if (!Array.isArray(page) || page.length === 0) break;

    for (const message of page) {
      const ts = snowflakeToTimestampMs(message.id);
      if (sinceMs && Number.isFinite(ts) && ts < sinceMs) {
        before = undefined;
        break;
      }
      messages.push(normalizeMessage(message));
    }

    const last = page[page.length - 1];
    if (!last || !last.id) break;
    before = last.id;

    if (sinceMs && Number.isFinite(snowflakeToTimestampMs(last.id)) && snowflakeToTimestampMs(last.id) < sinceMs) {
      break;
    }
  }

  messages.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

  const outputDir = path.resolve(args.outDir, args.channelId);
  await fs.mkdir(outputDir, { recursive: true });

  const channelRecord = {
    id: channel.id,
    name: channel.name,
    type: channel.type,
    guild_id: channel.guild_id,
    topic: channel.topic,
    parent_id: channel.parent_id,
    fetched_at: new Date().toISOString(),
    account: args.account,
  };

  const summary = {
    channel_id: args.channelId,
    channel_name: channel.name,
    guild_id: channel.guild_id,
    fetched_at: new Date().toISOString(),
    account: args.account,
    since: args.since || null,
    limit: args.limit,
    message_count: messages.length,
    first_timestamp: messages[0]?.timestamp || null,
    last_timestamp: messages[messages.length - 1]?.timestamp || null,
    authors: [...new Set(messages.map((message) => message.author.id).filter(Boolean))].length,
  };

  await fs.writeFile(path.join(outputDir, 'channel.json'), `${JSON.stringify(channelRecord, null, 2)}\n`);
  await fs.writeFile(path.join(outputDir, 'messages.json'), `${JSON.stringify(messages, null, 2)}\n`);
  await fs.writeFile(path.join(outputDir, 'messages.jsonl'), `${messages.map((message) => JSON.stringify(message)).join('\n')}\n`);
  await fs.writeFile(path.join(outputDir, 'export-summary.json'), `${JSON.stringify(summary, null, 2)}\n`);

  console.log(JSON.stringify(summary, null, 2));
}

main().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
