import { SlashCommandBuilder } from 'discord.js';
import { splitDiscordMessage, summarizeMessages } from '../../services/aiService.js';

export const data = new SlashCommandBuilder()
  .setName('summarize')
  .setDescription('Tóm tắt 20-100 tin nhắn gần nhất trong kênh')
  .addIntegerOption((opt) =>
    opt
      .setName('count')
      .setDescription('Số lượng tin nhắn cần đọc (20-100, mặc định 50)')
      .setMinValue(20)
      .setMaxValue(100)
      .setRequired(false)
  );

export async function execute(interaction) {
  await interaction.deferReply();
  const count = interaction.options.getInteger('count') ?? 50;
  if (count < 20 || count > 100) {
    await interaction.editReply('Số lượng tin nhắn (`count`) phải nằm trong khoảng 20 đến 100.');
    return;
  }

  const fetched = await interaction.channel.messages.fetch({ limit: count });
  const ordered = [...fetched.values()].reverse();
  const summary = await summarizeMessages(ordered, { guildId: interaction.guildId });
  const [first, ...rest] = splitDiscordMessage(`**Tóm tắt ${ordered.length} tin nhắn gần nhất:**\n${summary}`);
  await interaction.editReply(first);
  for (const chunk of rest) {
    await interaction.followUp(chunk);
  }
}
