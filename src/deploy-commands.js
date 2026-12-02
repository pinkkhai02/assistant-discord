import 'dotenv/config';
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { REST, Routes } from 'discord.js';

const { DISCORD_TOKEN, CLIENT_ID, GUILD_ID } = process.env;
if (!DISCORD_TOKEN || !CLIENT_ID || !GUILD_ID) {
  throw new Error('Missing DISCORD_TOKEN, CLIENT_ID, or GUILD_ID in .env');
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const commandsDir = join(__dirname, 'commands');

const commands = [];
for (const entry of readdirSync(commandsDir, { withFileTypes: true, recursive: true })) {
  if (!entry.isFile() || !entry.name.endsWith('.js')) continue;
  const mod = await import(pathToFileURL(join(entry.parentPath, entry.name)).href);
  if (mod.data && mod.execute) commands.push(mod.data.toJSON());
}

const rest = new REST().setToken(DISCORD_TOKEN);
// Remove stale global commands so they never shadow guild-scoped commands
await rest.put(Routes.applicationCommands(CLIENT_ID), { body: [] });
await rest.put(Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID), { body: commands });
console.log(`Cleared global commands and registered ${commands.length} guild commands to ${GUILD_ID}.`);
