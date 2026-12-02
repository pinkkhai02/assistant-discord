import { SlashCommandBuilder } from 'discord.js';
import { createReminder } from '../../database/db.js';
import { parseReminderTime } from '../../services/cronService.js';

export const data = new SlashCommandBuilder()
  .setName('remind')
  .setDescription('Đặt lịch nhắc nhở (lưu bền vững vào SQLite)')
  .addStringOption((opt) =>
    opt.setName('time').setDescription('Ví dụ: 10m, 2h, 1d, 14:30, 25/12 09:00 (UTC+7)').setRequired(true)
  )
  .addStringOption((opt) =>
    opt.setName('message').setDescription('Nội dung cần nhắc (tối đa 500 ký tự)').setMaxLength(500).setRequired(true)
  );

export async function execute(interaction) {
  await interaction.deferReply();
  const timeInput = interaction.options.getString('time', true);
  const message = interaction.options.getString('message', true).trim();

  const remindAt = parseReminderTime(timeInput);
  if (!remindAt) {
    await interaction.editReply(
      'Thời gian không hợp lệ hoặc nằm ở quá khứ. Dùng dạng: `10m`, `2h`, `1d`, `14:30`, `25/12 09:00`, hoặc `2026-12-25 09:00` (UTC+7).'
    );
    return;
  }

  createReminder(interaction.user.id, interaction.channelId, message, remindAt);
  const unix = Math.floor(remindAt / 1000);
  await interaction.editReply(`Đã lưu nhắc nhở vào <t:${unix}:F> (<t:${unix}:R>): **${message}**`);
}
