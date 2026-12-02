import { SlashCommandBuilder } from 'discord.js';
import { getSameVoiceError, skipTrack } from '../../services/musicService.js';

export const data = new SlashCommandBuilder()
  .setName('skip')
  .setDescription('Bỏ qua bài hát đang phát');

export async function execute(interaction) {
  await interaction.deferReply();
  const voiceErr = getSameVoiceError(interaction);
  if (voiceErr) {
    await interaction.editReply(voiceErr);
    return;
  }

  const skipped = skipTrack(interaction.guildId);
  await interaction.editReply(skipped ? `⏭️ Đã bỏ qua: **${skipped.title}**` : 'Hiện không có bài hát nào đang phát.');
}
