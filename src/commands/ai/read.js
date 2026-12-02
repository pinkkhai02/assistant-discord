import { SlashCommandBuilder } from 'discord.js';
import { splitDiscordMessage } from '../../services/aiService.js';
import { summarizeUrl } from '../../services/scraperService.js';

export const data = new SlashCommandBuilder()
  .setName('read')
  .setDescription('Đọc và tóm tắt 5 ý chính từ một đường dẫn web (URL)')
  .addStringOption((opt) =>
    opt.setName('url').setDescription('Đường dẫn bài viết cần đọc (http/https)').setRequired(true)
  );

export async function execute(interaction) {
  await interaction.deferReply();
  const url = interaction.options.getString('url', true);
  const res = await summarizeUrl(url, { guildId: interaction.guildId });

  if (!res.ok) {
    await interaction.editReply(res.error);
    return;
  }

  const header = res.title ? `**${res.title}**\n${res.url}\n\n` : `${res.url}\n\n`;
  const [first, ...rest] = splitDiscordMessage(`${header}${res.summary}`);
  await interaction.editReply(first);
  for (const chunk of rest) {
    await interaction.followUp(chunk);
  }
}
