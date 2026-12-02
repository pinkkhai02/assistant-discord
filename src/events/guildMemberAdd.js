import { Events } from 'discord.js';
import { getGuildSettings } from '../database/db.js';

export const name = Events.GuildMemberAdd;
const DEFAULT_WELCOME = 'Chào mừng {user} đã gia nhập **{server}**!';

export async function execute(member) {
  const settings = getGuildSettings(member.guild.id);

  if (settings.default_role_id) {
    await member.roles.add(settings.default_role_id).catch((err) => {
      console.error(`Failed to assign default role in guild ${member.guild.id}:`, err.message);
    });
  }

  if (settings.welcome_channel_id) {
    const channel = await member.guild.channels.fetch(settings.welcome_channel_id).catch(() => null);
    if (channel?.isTextBased()) {
      const template = settings.welcome_message?.trim() || DEFAULT_WELCOME;
      const text = template.replace(/\{user\}/gi, `${member}`).replace(/\{server\}/gi, member.guild.name);
      await channel.send(text).catch(() => {});
    }
  }
}
