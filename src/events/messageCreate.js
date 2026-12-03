import { Events } from 'discord.js';
import { getGuildSettings } from '../database/db.js';
import { askInChannel, splitDiscordMessage } from '../services/aiService.js';
import { awardMessageXp, findBannedWord, recordWarningAndGetTimeoutMs } from '../services/moderationService.js';
import { getSameVoiceError, playTrack } from '../services/musicService.js';

export const name = Events.MessageCreate;

export async function execute(message) {
  if (message.author.bot || !message.guild) return;

  const settings = getGuildSettings(message.guild.id);

  if (settings.badwords_enabled !== 0 && findBannedWord(message.guild.id, message.content)) {
    await message.delete().catch(() => {});
    const { warnCount, timeoutMs } = recordWarningAndGetTimeoutMs(message.guild.id, message.author.id);
    let notice;
    if (timeoutMs === 0) {
      notice = `${message.author}, tin nhắn chứa từ cấm đã bị xóa (Cảnh báo lần **${warnCount}/2** trước khi bị timeout).`;
    } else {
      const minutes = Math.round(timeoutMs / 60_000);
      try {
        await message.member?.timeout(timeoutMs, `Vi phạm từ cấm lần ${warnCount}`);
        notice = `${message.author}, bạn đã vi phạm từ cấm lần **${warnCount}** và bị timeout **${minutes} phút**.`;
      } catch (err) {
        console.error(`Failed to timeout ${message.author.id}:`, err.message);
        notice = `${message.author}, tin nhắn chứa từ cấm đã bị xóa (vi phạm lần **${warnCount}**, không thể timeout do giới hạn quyền).`;
      }
    }
    const warn = await message.channel.send(notice).catch(() => null);
    if (warn) setTimeout(() => warn.delete().catch(() => {}), 8000);
    return;
  }

  if (message.mentions.users.has(message.client.user.id)) {
    if (settings.ai_mention_enabled) {
      const prompt = message.content.replace(new RegExp(`<@!?${message.client.user.id}>`, 'g'), '').trim()
        || 'Xin chào, bạn cần mình hỗ trợ gì?';
      await message.channel.sendTyping().catch(() => {});
      try {
        const reply = await askInChannel(message.channelId, message.author.username, prompt, {
          guildId: message.guild.id,
          onPlayMusic: async (query) => {
            const voiceErr = getSameVoiceError({ member: message.member, guildId: message.guild.id });
            if (voiceErr) return voiceErr;
            const track = await playTrack(message.member.voice.channel, message.channel, query);
            return `🎵 Đã thêm/phát: **${track.title}** (${track.duration})`;
          },
        });
        const [first, ...rest] = splitDiscordMessage(reply);
        await message.reply(first);
        for (const chunk of rest) {
          await message.channel.send(chunk);
        }
      } catch (error) {
        console.error('AI mention error:', error);
        await message.reply('AI đang bận hoặc gặp lỗi kết nối, vui lòng thử lại sau.').catch(() => {});
      }
    }
  }

  awardMessageXp(message.author.id);
}
