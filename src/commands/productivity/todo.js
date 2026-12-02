import { SlashCommandBuilder } from 'discord.js';
import { addTodo, deleteTodo, listTodos, markTodoDone } from '../../database/db.js';
import { splitDiscordMessage } from '../../services/aiService.js';

export const data = new SlashCommandBuilder()
  .setName('todo')
  .setDescription('Quản lý danh sách công việc cá nhân')
  .addSubcommand((sub) =>
    sub
      .setName('add')
      .setDescription('Thêm công việc mới')
      .addStringOption((opt) =>
        opt.setName('task').setDescription('Nội dung công việc (tối đa 300 ký tự)').setMaxLength(300).setRequired(true)
      )
  )
  .addSubcommand((sub) => sub.setName('list').setDescription('Xem danh sách công việc của bạn'))
  .addSubcommand((sub) =>
    sub
      .setName('done')
      .setDescription('Đánh dấu công việc đã hoàn thành')
      .addIntegerOption((opt) => opt.setName('id').setDescription('ID công việc').setMinValue(1).setRequired(true))
  )
  .addSubcommand((sub) =>
    sub
      .setName('delete')
      .setDescription('Xóa công việc khỏi danh sách')
      .addIntegerOption((opt) => opt.setName('id').setDescription('ID công việc').setMinValue(1).setRequired(true))
  );

export async function execute(interaction) {
  await interaction.deferReply({ ephemeral: true });
  const sub = interaction.options.getSubcommand();
  const userId = interaction.user.id;

  if (sub === 'add') {
    const task = interaction.options.getString('task', true).trim();
    const created = addTodo(userId, task);
    await interaction.editReply(`Đã thêm việc **#${created.id}**: ${created.task}`);
    return;
  }

  if (sub === 'list') {
    const items = listTodos(userId);
    if (!items.length) {
      await interaction.editReply('Danh sách công việc của bạn đang trống.');
      return;
    }
    const lines = items.map((t) => `\`#${t.id}\` ${t.is_done ? '✅ ~~' + t.task + '~~' : '⬜ ' + t.task}`);
    const [first, ...rest] = splitDiscordMessage(`**Công việc của bạn:**\n${lines.join('\n')}`);
    await interaction.editReply(first);
    for (const chunk of rest) {
      await interaction.followUp({ content: chunk, ephemeral: true });
    }
    return;
  }

  const id = interaction.options.getInteger('id', true);
  if (sub === 'done') {
    const ok = markTodoDone(userId, id);
    await interaction.editReply(ok ? `Đã hoàn thành việc **#${id}**.` : `Không tìm thấy việc **#${id}** của bạn.`);
    return;
  }

  const ok = deleteTodo(userId, id);
  await interaction.editReply(ok ? `Đã xóa việc **#${id}**.` : `Không tìm thấy việc **#${id}** của bạn.`);
}
