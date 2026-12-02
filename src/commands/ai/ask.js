import { SlashCommandBuilder } from 'discord.js';
import { askInChannel, splitDiscordMessage } from '../../services/aiService.js';

export const data = new SlashCommandBuilder()
  .setName('ask')
  .setDescription('Hỏi đáp với Gemini AI (giữ ngữ cảnh 15 tin nhắn gần nhất trong kênh)')
  .addStringOption((opt) =>
    opt.setName('prompt').setDescription('Câu hỏi hoặc yêu cầu của bạn').setRequired(true)
  );

export async function execute(interaction) {
  await interaction.deferReply();
  const prompt = interaction.options.getString('prompt', true);
  const reply = await askInChannel(interaction.channelId, interaction.user.username, prompt, {
    guildId: interaction.guildId,
  });
  const [first, ...rest] = splitDiscordMessage(reply);
  await interaction.editReply(first);
  for (const chunk of rest) {
    await interaction.followUp(chunk);
  }
}
