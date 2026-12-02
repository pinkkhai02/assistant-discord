import { ChannelType, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { addBadWord, getGuildSettings, listBadWords, removeBadWordByText, upsertGuildSettings } from '../../database/db.js';

export const data = new SlashCommandBuilder()
  .setName('config')
  .setDescription('Cấu hình chào mừng, role mặc định và bộ lọc từ cấm')
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
  .addSubcommand((sub) =>
    sub
      .setName('welcome')
      .setDescription('Chọn kênh gửi tin nhắn chào mừng')
      .addChannelOption((opt) =>
        opt.setName('channel').setDescription('Kênh văn bản chào mừng').addChannelTypes(ChannelType.GuildText).setRequired(true)
      )
  )
  .addSubcommand((sub) =>
    sub
      .setName('role')
      .setDescription('Chọn role mặc định cấp cho thành viên mới')
      .addRoleOption((opt) => opt.setName('role').setDescription('Role mặc định').setRequired(true))
  )
  .addSubcommand((sub) =>
    sub
      .setName('badword-add')
      .setDescription('Thêm từ cấm vào bộ lọc')
      .addStringOption((opt) => opt.setName('word').setDescription('Từ hoặc cụm từ cần chặn').setRequired(true))
  )
  .addSubcommand((sub) =>
    sub
      .setName('badword-remove')
      .setDescription('Xóa từ khỏi danh sách từ cấm')
      .addStringOption((opt) => opt.setName('word').setDescription('Từ cần gỡ').setRequired(true))
  )
  .addSubcommand((sub) => sub.setName('view').setDescription('Xem cấu hình máy chủ hiện tại'));

export async function execute(interaction) {
  await interaction.deferReply({ ephemeral: true });
  const sub = interaction.options.getSubcommand();
  const guildId = interaction.guildId;

  if (sub === 'welcome') {
    const channel = interaction.options.getChannel('channel', true);
    upsertGuildSettings(guildId, { welcome_channel_id: channel.id });
    await interaction.editReply(`Đã đặt kênh chào mừng: ${channel}.`);
    return;
  }

  if (sub === 'role') {
    const role = interaction.options.getRole('role', true);
    upsertGuildSettings(guildId, { default_role_id: role.id });
    await interaction.editReply(`Đã đặt role mặc định: **${role.name}**.`);
    return;
  }

  if (sub === 'badword-add') {
    const word = interaction.options.getString('word', true).trim();
    const res = addBadWord(guildId, word);
    if (res.error === 'invalid') {
      await interaction.editReply('Từ cấm không được để trống.');
      return;
    }
    const total = listBadWords(guildId).length;
    await interaction.editReply(
      res.error === 'duplicate'
        ? `Từ cấm \`${word}\` đã tồn tại sau khi chuẩn hóa.`
        : `Đã thêm từ cấm \`${res.item.word}\` (tổng ${total} từ).`
    );
    return;
  }

  if (sub === 'badword-remove') {
    const word = interaction.options.getString('word', true).trim();
    const removed = removeBadWordByText(guildId, word);
    const total = listBadWords(guildId).length;
    await interaction.editReply(
      removed ? `Đã gỡ từ \`${word}\` (còn ${total} từ).` : `Không tìm thấy từ \`${word}\` trong danh sách.`
    );
    return;
  }

  const settings = getGuildSettings(guildId);
  const words = listBadWords(guildId).map((w) => w.word);
  await interaction.editReply(
    [
      `**Kênh chào mừng**: ${settings.welcome_channel_id ? `<#${settings.welcome_channel_id}>` : 'Chưa đặt'}`,
      `**Role mặc định**: ${settings.default_role_id ? `<@&${settings.default_role_id}>` : 'Chưa đặt'}`,
      `**Từ cấm (${words.length})**: ${words.length ? words.slice(0, 30).join(', ') + (words.length > 30 ? ' ...' : '') : 'Trống'}`,
    ].join('\n')
  );
}
