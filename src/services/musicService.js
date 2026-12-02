import { DefaultExtractors } from '@discord-player/extractor';
import { Player } from 'discord-player';
import { YoutubeExtractor } from 'discord-player-youtubei';
import ffmpegStatic from 'ffmpeg-static';

const THREE_MINUTES_MS = 180_000;
let player;

export async function initPlayer(client) {
  if (player) return player;

  player = new Player(client, { ffmpegPath: ffmpegStatic || undefined });
  await player.extractors.register(YoutubeExtractor, {
    downloads: { trialOrder: ['adaptive'] },
  });
  await player.extractors.loadMulti(DefaultExtractors);

  player.events.on('playerStart', (queue, track) => {
    const net = queue.dispatcher?.voiceConnection?.state?.networking?.state;
    const dave = net?.dave;
    console.log(`[Music ${new Date().toLocaleTimeString()}] Start: ${track.title} | mode=${net?.connectionData?.encryptionMode} daveV=${dave?.protocolVersion} daveReady=${dave?.session?.ready}`);
    setTimeout(() => {
      const s = queue.dispatcher?.voiceConnection?.state?.networking?.state;
      console.log(`[Music +3s] packets=${s?.connectionData?.packetsPlayed} speaking=${s?.connectionData?.speaking} daveReady=${s?.dave?.session?.ready} canEncrypt=${s?.dave?.session?.canEncrypt} daveStatus=${s?.dave?.session?.status}`);
    }, 3000).unref();
  });
  player.events.on('playerFinish', (queue, track) => {
    const net = queue.dispatcher?.voiceConnection?.state?.networking?.state;
    console.log(`[Music ${new Date().toLocaleTimeString()}] Finish: ${track.title} | packets=${net?.connectionData?.packetsPlayed} daveReady=${net?.dave?.session?.ready}`);
  });
  player.events.on('playerSkip', (_queue, track, reason) => {
    console.warn(`[Music] Skip: ${track.title} (${reason})`);
  });
  player.events.on('connection', (queue) => {
    queue.dispatcher?.voiceConnection?.on('stateChange', (_o, n) => {
      console.log(`[Music ${new Date().toLocaleTimeString()}] VoiceConnection: ${n.status}`);
    });
    queue.dispatcher?.audioPlayer?.on('stateChange', (_o, n) => {
      console.log(`[Music ${new Date().toLocaleTimeString()}] AudioPlayer: ${n.status}`);
    });
  });
  player.events.on('debug', (_queue, msg) => {
    if (/dave|mls|transition|ffmpeg|error|fail|stream/i.test(msg)) {
      console.log(`[MusicDbg] ${msg}`);
    }
  });
  player.events.on('error', (queue, error) => {
    console.error(`Music queue error [${queue.guild.id}]:`, error.message);
  });
  player.events.on('playerError', (queue, error) => {
    console.error(`Music player error [${queue.guild.id}]:`, error.message);
  });

  return player;
}

export function getSameVoiceError(interaction) {
  const memberChannel = interaction.member?.voice?.channel;
  if (!memberChannel) return 'Bạn cần vào một Voice Channel trước.';
  const queue = player?.queues.get(interaction.guildId);
  if (queue?.channel && queue.channel.id !== memberChannel.id) {
    return `Bot đang phát ở kênh <#${queue.channel.id}>. Vui lòng vào cùng kênh thoại.`;
  }
  return null;
}

export function normalizePlayQuery(query) {
  try {
    const url = new URL(query.trim());
    const host = url.hostname.toLowerCase();
    const isYoutube = host === 'youtu.be' || host === 'youtube.com' || host.endsWith('.youtube.com');
    const list = url.searchParams.get('list');
    // YouTube Mix/Radio playlists (RD...) return 0 tracks in discord-player-youtubei
    if (isYoutube && (list?.startsWith('RD') || url.searchParams.has('start_radio'))) {
      url.searchParams.delete('list');
      url.searchParams.delete('start_radio');
      url.searchParams.delete('index');
      return url.toString();
    }
  } catch {
    // Plain text search query
  }
  return query;
}

export async function playTrack(voiceChannel, textChannel, query) {
  if (!player) throw new Error('Music player chưa được khởi tạo.');
  const { track } = await player.play(voiceChannel, normalizePlayQuery(query), {
    nodeOptions: {
      metadata: textChannel,
      leaveOnEmpty: true,
      leaveOnEmptyCooldown: THREE_MINUTES_MS,
      leaveOnEnd: true,
      leaveOnEndCooldown: THREE_MINUTES_MS,
      selfDeaf: true,
    },
  });
  return track;
}

export function skipTrack(guildId) {
  const queue = player?.queues.get(guildId);
  if (!queue?.currentTrack) return null;
  const skipped = queue.currentTrack;
  queue.node.skip();
  return skipped;
}

export function getQueueInfo(guildId) {
  const queue = player?.queues.get(guildId);
  if (!queue?.currentTrack) return null;
  return {
    current: queue.currentTrack,
    upcoming: queue.tracks.toArray(),
  };
}

export function stopPlayback(guildId) {
  const queue = player?.queues.get(guildId);
  if (!queue) return false;
  queue.delete();
  return true;
}
