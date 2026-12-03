import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { upsertGuildSettings } from '../../database/db.js';

export const data = new SlashCommandBuilder()
  .setName('automod')
  .setDescription('Bật hoặc tắt nhanh bộ lọc từ cấm (Auto-Mod)')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addStringOption((opt) =>
    opt
      .setName('state')
      .setDescription('Trạng thái bộ lọc từ cấm')
      .setRequired(true)
      .addChoices(
        { name: 'on (Bật lọc từ cấm)', value: 'on' },
        { name: 'off (Tắt lọc từ cấm)', value: 'off' }
      )
  );

export async function execute(interaction) {
  if (!interaction.inGuild()) {
    await interaction.reply({ content: 'Lệnh này chỉ dùng trong máy chủ.', ephemeral: true });
    return;
  }
  const enabled = interaction.options.getString('state', true) === 'on';
  upsertGuildSettings(interaction.guildId, { badwords_enabled: enabled ? 1 : 0 });
  await interaction.reply({
    content: enabled
      ? 'Đã **BẬT** bộ lọc từ cấm (Auto-Mod).'
      : 'Đã **TẮT** bộ lọc từ cấm (Auto-Mod).',
    ephemeral: true,
  });
}
