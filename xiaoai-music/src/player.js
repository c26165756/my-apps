import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder
} from 'discord.js';
import {
  AudioPlayerStatus,
  createAudioPlayer,
  createAudioResource,
  entersState,
  joinVoiceChannel,
  NoSubscriberBehavior,
  StreamType,
  VoiceConnectionStatus
} from '@discordjs/voice';
import ffmpegStatic from 'ffmpeg-static';

import {
  findAutoplayNextTrack,
  formatDuration,
  preparePlayableTrack,
  resolveYtDlpPath,
  sourceBadge
} from './resolver.js';
import { getGuildSettings, updateGuildSettings } from './settings.js';
import { pickRandomGreetingVoice } from './voices.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const XIAOAI_AVATAR = 'https://c26165756.github.io/my-apps/xiaoai/xiaoai_cheer.png';
const IDLE_LEAVE_MS = 5 * 60 * 1000;
const EMPTY_ROOM_LEAVE_MS = 30 * 1000;

export function resolveFfmpegPath() {
  const localBin = path.resolve(__dirname, '..', 'bin', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
  if (fs.existsSync(localBin)) return localBin;
  if (ffmpegStatic && fs.existsSync(ffmpegStatic)) return ffmpegStatic;
  return 'ffmpeg';
}

const FFMPEG_BIN = resolveFfmpegPath();

export const LOOP_LABELS = {
  off: '關閉',
  track: '單曲循環',
  queue: '歌單循環'
};

export class GuildMusicPlayer {
  constructor(guildId) {
    this.guildId = guildId;
    const saved = getGuildSettings(guildId);

    this.volume = saved.volume;
    this.autoplay = saved.autoplay;
    this.greetingEnabled = saved.greetingEnabled;
    this.loopMode = 'off'; // 'off' | 'track' | 'queue'

    this.queue = [];
    this.current = null;
    this.lastPlayed = null;
    this.playedHistory = new Set();

    this.connection = null;
    this.voiceChannelId = null;
    this.textChannel = null;
    this.controlMessage = null;

    this.activeProcs = [];
    this.currentResource = null;
    this.idleTimer = null;
    this.emptyTimer = null;
    this.isPlayingGreeting = false;
    this.isDestroyed = false;

    this.audioPlayer = createAudioPlayer({
      behaviors: { noSubscriber: NoSubscriberBehavior.Pause }
    });

    this.audioPlayer.on(AudioPlayerStatus.Idle, () => {
      this.killActiveProcs();
      if (this.isPlayingGreeting) {
        this.isPlayingGreeting = false;
        this.playNext().catch((err) => this.handlePlaybackError(err));
        return;
      }
      this.onTrackEnded().catch((err) => this.handlePlaybackError(err));
    });

    this.audioPlayer.on('error', (err) => {
      console.error(`[player:${this.guildId}] AudioPlayer error:`, err.message);
      this.killActiveProcs();
      if (this.isPlayingGreeting) {
        this.isPlayingGreeting = false;
        this.playNext().catch((e) => this.handlePlaybackError(e));
        return;
      }
      this.handlePlaybackError(err);
    });
  }

  killActiveProcs() {
    for (const proc of this.activeProcs) {
      try {
        if (!proc.killed) proc.kill('SIGKILL');
      } catch {}
    }
    this.activeProcs = [];
  }

  clearTimers() {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    if (this.emptyTimer) {
      clearTimeout(this.emptyTimer);
      this.emptyTimer = null;
    }
  }

  /**
   * 加入語音頻道；回傳 true 代表「這次是新進房」（可觸發小愛進房語音）
   */
  async ensureConnected(voiceChannel, textChannel) {
    this.textChannel = textChannel;
    this.clearTimers();

    if (
      this.connection &&
      this.connection.state.status !== VoiceConnectionStatus.Destroyed &&
      this.voiceChannelId === voiceChannel.id
    ) {
      return false;
    }

    if (this.connection && this.connection.state.status !== VoiceConnectionStatus.Destroyed) {
      try { this.connection.destroy(); } catch {}
    }

    this.isDestroyed = false;
    this.voiceChannelId = voiceChannel.id;

    const conn = joinVoiceChannel({
      channelId: voiceChannel.id,
      guildId: voiceChannel.guild.id,
      adapterCreator: voiceChannel.guild.voiceAdapterCreator,
      selfDeaf: true
    });

    conn.on(VoiceConnectionStatus.Disconnected, async () => {
      try {
        await Promise.race([
          entersState(conn, VoiceConnectionStatus.Signalling, 5000),
          entersState(conn, VoiceConnectionStatus.Connecting, 5000)
        ]);
      } catch {
        this.destroy('已從語音頻道斷線，小愛先退場休息囉～');
      }
    });

    await entersState(conn, VoiceConnectionStatus.Ready, 20000);
    conn.subscribe(this.audioPlayer);
    this.connection = conn;
    return true;
  }

  async enqueueTracks(tracks, voiceChannel, textChannel) {
    const freshlyJoined = await this.ensureConnected(voiceChannel, textChannel);
    this.queue.push(...tracks);

    const idle =
      !this.current &&
      !this.isPlayingGreeting &&
      this.audioPlayer.state.status === AudioPlayerStatus.Idle;

    if (idle) {
      if (freshlyJoined && this.greetingEnabled) {
        const playedGreeting = this.startGreetingVoice();
        if (playedGreeting) return;
      }
      await this.playNext();
    } else {
      await this.updateControlMessage();
    }
  }

  startGreetingVoice() {
    const voicePath = pickRandomGreetingVoice();
    if (!voicePath) return false;

    try {
      this.killActiveProcs();
      const ffmpeg = spawn(FFMPEG_BIN, [
        '-hide_banner',
        '-loglevel', 'error',
        '-i', voicePath,
        '-f', 's16le',
        '-ar', '48000',
        '-ac', '2',
        'pipe:1'
      ], { windowsHide: true });

      ffmpeg.on('error', () => {});
      this.activeProcs = [ffmpeg];
      this.isPlayingGreeting = true;

      const resource = createAudioResource(ffmpeg.stdout, {
        inputType: StreamType.Raw,
        inlineVolume: true
      });
      resource.volume?.setVolume(Math.min(1.5, Math.max(0.2, this.volume / 100)));
      this.currentResource = resource;
      this.audioPlayer.play(resource);
      return true;
    } catch (err) {
      console.warn('[voices] 播放進房語音失敗，直接播歌:', err.message);
      this.isPlayingGreeting = false;
      return false;
    }
  }

  async onTrackEnded() {
    const finished = this.current;
    this.current = null;
    this.currentResource = null;

    if (finished) {
      this.lastPlayed = finished;
      if (this.loopMode === 'track') {
        this.queue.unshift(finished);
      } else if (this.loopMode === 'queue') {
        this.queue.push(finished);
      }
    }

    await this.playNext();
  }

  async playNext() {
    if (this.isDestroyed) return;
    this.clearTimers();

    if (this.queue.length === 0) {
      if (this.autoplay && this.loopMode === 'off' && this.lastPlayed) {
        try {
          const autoTrack = await findAutoplayNextTrack(this.lastPlayed, this.playedHistory);
          if (autoTrack) {
            this.queue.push(autoTrack);
          }
        } catch (err) {
          console.warn(`[player:${this.guildId}] 自動接歌抓取失敗:`, err.message);
        }
      }

      if (this.queue.length === 0) {
        this.current = null;
        await this.updateControlMessage('🎶 歌單全部播完囉！5 分鐘內沒有新點歌的話，小愛會自動離開語音頻道。');
        this.scheduleIdleLeave();
        return;
      }
    }

    const rawTrack = this.queue.shift();
    let track;
    try {
      track = await preparePlayableTrack(rawTrack);
    } catch (err) {
      await this.sendNotice(`⚠️ 跳過無法播放的曲目「${rawTrack.title}」：${err.message}`);
      return this.playNext();
    }

    this.current = track;
    this.lastPlayed = track;
    if (track.youtubeId) this.playedHistory.add(track.youtubeId);
    if (track.id) this.playedHistory.add(track.id);
    if (this.playedHistory.size > 30) {
      const firstKey = this.playedHistory.values().next().value;
      this.playedHistory.delete(firstKey);
    }

    this.startAudioStream(track);
    await this.sendFreshControlMessage();
  }

  startAudioStream(track) {
    this.killActiveProcs();
    const ytDlpBin = resolveYtDlpPath();

    // 使用 yt-dlp 抽音訊串流 → pipe 進 FFmpeg 轉 PCM（原生搞定 YouTube 與 B站 Referer 防盜鏈！）
    const ytdlp = spawn(ytDlpBin, [
      '--no-warnings',
      '--no-playlist',
      '-f', 'bestaudio/best',
      '-o', '-',
      track.playableUrl || track.url
    ], { windowsHide: true });

    const ffmpeg = spawn(FFMPEG_BIN, [
      '-hide_banner',
      '-loglevel', 'error',
      '-i', 'pipe:0',
      '-f', 's16le',
      '-ar', '48000',
      '-ac', '2',
      'pipe:1'
    ], { windowsHide: true });

    ytdlp.stdout.pipe(ffmpeg.stdin);

    ffmpeg.stdin.on('error', () => {});
    ytdlp.stdout.on('error', () => {});
    ytdlp.on('error', (err) => console.error(`[yt-dlp:${this.guildId}]`, err.message));
    ffmpeg.on('error', (err) => console.error(`[ffmpeg:${this.guildId}]`, err.message));

    this.activeProcs = [ytdlp, ffmpeg];

    const resource = createAudioResource(ffmpeg.stdout, {
      inputType: StreamType.Raw,
      inlineVolume: true
    });
    resource.volume?.setVolume(this.volume / 100);
    this.currentResource = resource;
    this.audioPlayer.play(resource);
  }

  async handlePlaybackError(err) {
    await this.sendNotice(`⚠️ 播放遇到一點小狀況：${err?.message || err}，小愛自動切到下一首～`);
    this.current = null;
    await this.playNext();
  }

  togglePause() {
    if (this.audioPlayer.state.status === AudioPlayerStatus.Paused) {
      this.audioPlayer.unpause();
      return false;
    }
    if (this.audioPlayer.state.status === AudioPlayerStatus.Playing) {
      this.audioPlayer.pause();
      return true;
    }
    return false;
  }

  skip() {
    if (!this.current && !this.isPlayingGreeting) return false;
    if (this.loopMode === 'track') {
      // 手動跳過時不要卡在單曲循環
      this.current = null;
    }
    this.killActiveProcs();
    this.audioPlayer.stop(true);
    return true;
  }

  setVolume(val) {
    const clamped = Math.max(0, Math.min(150, Math.round(Number(val) || 0)));
    this.volume = clamped;
    if (this.currentResource?.volume) {
      this.currentResource.volume.setVolume(clamped / 100);
    }
    updateGuildSettings(this.guildId, { volume: clamped });
    return clamped;
  }

  setLoopMode(mode) {
    this.loopMode = ['off', 'track', 'queue'].includes(mode) ? mode : 'off';
    return this.loopMode;
  }

  cycleLoopMode() {
    const order = ['off', 'track', 'queue'];
    const next = order[(order.indexOf(this.loopMode) + 1) % order.length];
    return this.setLoopMode(next);
  }

  setAutoplay(enabled) {
    this.autoplay = Boolean(enabled);
    updateGuildSettings(this.guildId, { autoplay: this.autoplay });
    return this.autoplay;
  }

  setGreetingEnabled(enabled) {
    this.greetingEnabled = Boolean(enabled);
    updateGuildSettings(this.guildId, { greetingEnabled: this.greetingEnabled });
    return this.greetingEnabled;
  }

  shuffleQueue() {
    for (let i = this.queue.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [this.queue[i], this.queue[j]] = [this.queue[j], this.queue[i]];
    }
    return this.queue.length;
  }

  removeAt(oneBasedIndex) {
    const idx = oneBasedIndex - 1;
    if (idx < 0 || idx >= this.queue.length) return null;
    const [removed] = this.queue.splice(idx, 1);
    return removed;
  }

  scheduleIdleLeave() {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => {
      if (!this.current && this.queue.length === 0) {
        this.destroy('💤 已經閒置 5 分鐘囉，小愛先離開語音頻道省電，想聽歌隨時再 `/點歌` 叫我！');
      }
    }, IDLE_LEAVE_MS);
  }

  handleVoiceEmptyState(isEmpty) {
    if (isEmpty) {
      if (this.emptyTimer) return;
      this.emptyTimer = setTimeout(() => {
        this.destroy('👋 語音頻道裡已經沒人囉，小愛先下班休息啦！');
      }, EMPTY_ROOM_LEAVE_MS);
    } else if (this.emptyTimer) {
      clearTimeout(this.emptyTimer);
      this.emptyTimer = null;
    }
  }

  destroy(farewellText = null) {
    if (this.isDestroyed) return;
    this.isDestroyed = true;
    this.clearTimers();
    this.queue = [];
    this.current = null;
    this.isPlayingGreeting = false;
    this.killActiveProcs();
    try { this.audioPlayer.stop(true); } catch {}
    if (this.connection) {
      try { this.connection.destroy(); } catch {}
      this.connection = null;
    }
    this.voiceChannelId = null;

    if (farewellText) {
      this.sendNotice(farewellText).catch(() => {});
    }
  }

  buildPlayerPayload(statusOverride = null) {
    const isPaused = this.audioPlayer.state.status === AudioPlayerStatus.Paused;
    const embed = new EmbedBuilder()
      .setColor(this.current ? (isPaused ? 0xf5c518 : 0xff7eb6) : 0x7ce8ff)
      .setFooter({
        text: `音量 ${this.volume}% ｜ 循環：${LOOP_LABELS[this.loopMode]} ｜ 自動接歌：${this.autoplay ? '開' : '關'} ｜ 進房語音：${this.greetingEnabled ? '開' : '關'}`,
        iconURL: XIAOAI_AVATAR
      });

    if (this.current) {
      const nextTrack = this.queue[0];
      embed
        .setTitle(isPaused ? '⏸️ 已暫停播放' : '🎵 小愛正在為你播放')
        .setDescription(`**[${this.current.title}](${this.current.url})**`)
        .addFields(
          { name: '音源', value: sourceBadge(this.current.source), inline: true },
          { name: '時長', value: formatDuration(this.current.duration), inline: true },
          { name: '點歌人', value: this.current.requestedBy || '神秘聽眾', inline: true },
          {
            name: `📋 待播歌單（剩餘 ${this.queue.length} 首）`,
            value: nextTrack
              ? `下一首：${nextTrack.title.slice(0, 70)}`
              : (this.autoplay ? '🤖 播完將由小愛自動接歌推薦下一首！' : '目前沒有下一首，歡迎繼續 `/點歌` ✨'),
            inline: false
          }
        );
      if (this.current.thumbnail) embed.setThumbnail(this.current.thumbnail);
    } else {
      embed
        .setTitle('🎧 小愛點歌機待命中')
        .setDescription(statusOverride || '目前沒有播放中的歌曲，輸入 `/點歌` 開始聽歌吧！');
    }

    const row1 = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('music:pause')
        .setLabel(isPaused ? '繼續' : '暫停')
        .setEmoji(isPaused ? '▶️' : '⏸️')
        .setStyle(isPaused ? ButtonStyle.Success : ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId('music:skip')
        .setLabel('跳過')
        .setEmoji('⏭️')
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId('music:loop')
        .setLabel(`循環:${LOOP_LABELS[this.loopMode]}`)
        .setEmoji('🔁')
        .setStyle(this.loopMode === 'off' ? ButtonStyle.Secondary : ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId('music:autoplay')
        .setLabel(`自動接歌:${this.autoplay ? '開' : '關'}`)
        .setEmoji('🤖')
        .setStyle(this.autoplay ? ButtonStyle.Success : ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId('music:stop')
        .setLabel('停止離開')
        .setEmoji('⏹️')
        .setStyle(ButtonStyle.Danger)
    );

    const row2 = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('music:shuffle')
        .setLabel('洗牌')
        .setEmoji('🔀')
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId('music:queue')
        .setLabel('看歌單')
        .setEmoji('📋')
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId('music:vol_down')
        .setLabel('音量 -15%')
        .setEmoji('🔉')
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId('music:vol_up')
        .setLabel('音量 +15%')
        .setEmoji('🔊')
        .setStyle(ButtonStyle.Secondary)
    );

    return { embeds: [embed], components: [row1, row2] };
  }

  buildQueueEmbed(page = 1) {
    const perPage = 10;
    const totalPages = Math.max(1, Math.ceil(this.queue.length / perPage));
    const safePage = Math.min(Math.max(1, page), totalPages);
    const start = (safePage - 1) * perPage;
    const slice = this.queue.slice(start, start + perPage);

    const lines = slice.map((t, idx) => {
      return `\`${start + idx + 1}.\` [${t.title.slice(0, 58)}](${t.url}) \`[${formatDuration(t.duration)}]\` — ${t.requestedBy}`;
    });

    const embed = new EmbedBuilder()
      .setColor(0x7ce8ff)
      .setTitle(`📋 目前待播歌單（第 ${safePage}/${totalPages} 頁｜共 ${this.queue.length} 首）`)
      .setDescription(
        [
          this.current
            ? `**正在播放**：[${this.current.title}](${this.current.url}) \`[${formatDuration(this.current.duration)}]\`\n`
            : '**正在播放**：無\n',
          lines.length > 0 ? lines.join('\n') : '待播清單目前是空的～'
        ].join('\n')
      )
      .setFooter({
        text: `循環：${LOOP_LABELS[this.loopMode]} ｜ 自動接歌：${this.autoplay ? '開' : '關'} ｜ 可用 /移除 編號 刪除歌曲`,
        iconURL: XIAOAI_AVATAR
      });

    return embed;
  }

  async sendFreshControlMessage() {
    if (!this.textChannel) return;
    if (this.controlMessage) {
      try { await this.controlMessage.delete(); } catch {}
      this.controlMessage = null;
    }
    try {
      this.controlMessage = await this.textChannel.send(this.buildPlayerPayload());
    } catch (err) {
      console.warn(`[player:${this.guildId}] 發送播放器卡片失敗:`, err.message);
    }
  }

  async updateControlMessage(statusOverride = null) {
    if (!this.controlMessage) return;
    try {
      await this.controlMessage.edit(this.buildPlayerPayload(statusOverride));
    } catch {}
  }

  async sendNotice(text) {
    if (!this.textChannel) return;
    try {
      await this.textChannel.send(text);
    } catch {}
  }
}
