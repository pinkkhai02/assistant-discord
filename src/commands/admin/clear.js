import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';

export const data = new SlashCommandBuilder()
  .setName('clear')
  .setDescription('Xóa nhanh tin nhắn gần nhất trong kênh')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
  .addIntegerOption((opt) =>
    opt
      .setName('amount')
      .setDescription('Số lượng tin nhắn cần xóa (1-100)')
      .setMinValue(1)
      .setMaxValue(100)
      .setRequired(true)
  );

export async function execute(interaction) {
  await interaction.deferReply({ ephemeral: true });
  const amount = interaction.options.getInteger('amount', true);
  const deleted = await interaction.channel.bulkDelete(amount, true);
  const note = deleted.size < amount ? ' (Discord không hỗ trợ xóa hàng loạt tin nhắn cũ hơn 14 ngày).' : '';
  await interaction.editReply(`Đã xóa **${deleted.size}** tin nhắn.${note}`);
}
