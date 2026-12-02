import { SlashCommandBuilder } from 'discord.js';
import { getSameVoiceError, playTrack } from '../../services/musicService.js';

export const data = new SlashCommandBuilder()
  .setName('play')
  .setDescription('Phát nhạc theo tên bài hát hoặc URL vào Voice Channel')
  .addStringOption((opt) =>
    opt.setName('query').setDescription('Tên bài hát hoặc đường dẫn').setRequired(true)
  );

export async function execute(interaction) {
  await interaction.deferReply();
  const voiceErr = getSameVoiceError(interaction);
  if (voiceErr) {
    await interaction.editReply(voiceErr);
    return;
  }

  const query = interaction.options.getString('query', true);
  const track = await playTrack(interaction.member.voice.channel, interaction.channel, query);
  await interaction.editReply(`🎵 Đã thêm/phát: **${track.title}** (${track.duration})`);
}
