import { SlashCommandBuilder } from 'discord.js';
import { getSameVoiceError, stopPlayback } from '../../services/musicService.js';

export const data = new SlashCommandBuilder()
  .setName('stop')
  .setDescription('Dừng phát nhạc, xóa hàng chờ và rời kênh thoại');

export async function execute(interaction) {
  await interaction.deferReply();
  const voiceErr = getSameVoiceError(interaction);
  if (voiceErr) {
    await interaction.editReply(voiceErr);
    return;
  }

  const stopped = stopPlayback(interaction.guildId);
  await interaction.editReply(stopped ? '⏹️ Đã dừng nhạc và xóa hàng chờ.' : 'Bot hiện không phát nhạc.');
}
