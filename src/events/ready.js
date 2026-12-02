import { Events } from 'discord.js';
import { startCronJobs } from '../services/cronService.js';

export const name = Events.ClientReady;
export const once = true;

export function execute(client) {
  console.log(`Bot ready as ${client.user.tag}`);
  startCronJobs(client);
}
