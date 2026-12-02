import 'dotenv/config';
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Client, Collection, GatewayIntentBits } from 'discord.js';
import { initDb } from './database/db.js';
import { initPlayer } from './services/musicService.js';
import { startWebServer } from './web/server.js';

const { DISCORD_TOKEN } = process.env;
if (!DISCORD_TOKEN) {
  throw new Error('Missing DISCORD_TOKEN in .env');
}

const __dirname = dirname(fileURLToPath(import.meta.url));

initDb();

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildVoiceStates,
  ],
});

client.commands = new Collection();

for (const entry of readdirSync(join(__dirname, 'commands'), { withFileTypes: true, recursive: true })) {
  if (!entry.isFile() || !entry.name.endsWith('.js')) continue;
  const cmd = await import(pathToFileURL(join(entry.parentPath, entry.name)).href);
  if (cmd.data && cmd.execute) client.commands.set(cmd.data.name, cmd);
}

for (const entry of readdirSync(join(__dirname, 'events'), { withFileTypes: true })) {
  if (!entry.isFile() || !entry.name.endsWith('.js')) continue;
  const event = await import(pathToFileURL(join(__dirname, 'events', entry.name)).href);
  if (!event.name || !event.execute) continue;
  if (event.once) {
    client.once(event.name, (...args) => event.execute(...args));
  } else {
    client.on(event.name, (...args) => event.execute(...args));
  }
}

await initPlayer(client);
startWebServer(client);
await client.login(DISCORD_TOKEN);
