import { SlashCommandBuilder } from 'discord.js';
import { getQueueInfo } from '../../services/musicService.js';

export const data = new SlashCommandBuilder()
  .setName('queue')
  .setDescription('Xem bài đang phát và danh sách chờ');

export async function execute(interaction) {
  await interaction.deferReply();
  const info = getQueueInfo(interaction.guildId);
  if (!info) {
    await interaction.editReply('Hàng chờ nhạc đang trống.');
    return;
  }

  const lines = info.upcoming.slice(0, 10).map((t, i) => `${i + 1}. **${t.title}** (${t.duration})`);
  const more = info.upcoming.length > 10 ? `\n...và ${info.upcoming.length - 10} bài khác.` : '';
  await interaction.editReply(
    `🎶 **Đang phát:** ${info.current.title} (${info.current.duration})\n\n**Tiếp theo:**\n${lines.length ? lines.join('\n') : '(Trống)'}${more}`
  );
}
