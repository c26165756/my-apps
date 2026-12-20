import 'dotenv/config';
import {
  ActionRowBuilder,
  Client,
  EmbedBuilder,
  Events,
  GatewayIntentBits,
  MessageFlags,
  REST,
  Routes,
  StringSelectMenuBuilder
} from 'discord.js';
import sodium from 'libsodium-wrappers';

import { MUSIC_COMMANDS } from './commands.js';
import { GuildMusicPlayer, LOOP_LABELS } from './player.js';
import {
  cleanupStaleTempFiles,
  formatDuration,
  resolveQuery,
  searchYouTubeCandidates,
  sourceBadge
} from './resolver.js';
import { listGreetingVoices } from './voices.js';

const players = new Map();
const searchCache = new Map(); // token -> { tracks, expiresAt, userId }

function getPlayer(guildId) {
  let p = players.get(guildId);
  if (!p) {
    p = new GuildMusicPlayer(guildId);
    players.set(guildId, p);
  }
  return p;
}

function getMemberVoiceChannel(interaction) {
  return interaction.member?.voice?.channel || null;
}

function cleanupSearchCache() {
  const now = Date.now();
  for (const [k, v] of searchCache.entries()) {
    if (v.expiresAt <= now) searchCache.delete(k);
  }
}

async function registerCommands(client) {
  const token = process.env.DISCORD_BOT_TOKEN;
  const appId = client.application.id;
  const guildId = String(process.env.DISCORD_GUILD_ID || '').trim();
  const rest = new REST({ version: '10' }).setToken(token);

  if (guildId) {
    await rest.put(Routes.applicationGuildCommands(appId, guildId), { body: MUSIC_COMMANDS });
    console.log(`✅ 已註冊 ${MUSIC_COMMANDS.length} 個中文指令至指定伺服器 (${guildId})，立即生效！`);
  } else {
    await rest.put(Routes.applicationCommands(appId), { body: MUSIC_COMMANDS });
    console.log(`✅ 已全域註冊 ${MUSIC_COMMANDS.length} 個中文指令（任何拉進小愛的伺服器都能直接用 /點歌）！`);
  }
}

async function handleSlashCommand(interaction) {
  const { commandName, guildId } = interaction;
  if (!guildId) {
    await interaction.reply({ content: '請在伺服器的頻道裡使用小愛點歌機喔！', flags: MessageFlags.Ephemeral });
    return;
  }

  const player = getPlayer(guildId);

  if (commandName === '點歌') {
    const vc = getMemberVoiceChannel(interaction);
    if (!vc) {
      await interaction.reply({ content: '🎧 請先加入一個語音頻道，小愛才知道要飛去哪裡播歌喔！', flags: MessageFlags.Ephemeral });
      return;
    }

    const query = interaction.options.getString('歌曲', true);
    await interaction.deferReply();

    try {
      const requestedBy = interaction.member?.displayName || interaction.user.username;
      const result = await resolveQuery(query, requestedBy);

      if (!result.tracks || result.tracks.length === 0) {
        await interaction.editReply('❌ 找不到可以播放的歌曲，換個關鍵字或網址試試看！');
        return;
      }

      const wasIdle = !player.current && !player.isPlayingGreeting;
      await player.enqueueTracks(result.tracks, vc, interaction.channel);

      if (result.tracks.length > 1) {
        await interaction.editReply(
          `🎶 已加入歌單 **「${result.playlistTitle || '播放清單'}」**，共 **${result.tracks.length} 首**歌曲！${wasIdle ? '小愛馬上開始播放 ✨' : ''}`
        );
      } else {
        const t = result.tracks[0];
        await interaction.editReply(
          `${wasIdle ? '🎵 小愛進房開播啦！' : '➕ 已加入待播清單：'} **${t.title}**（${sourceBadge(t.source)}｜${formatDuration(t.duration)}）`
        );
      }
    } catch (err) {
      await interaction.editReply(`⚠️ 點歌失敗：${err.message}`);
    }
    return;
  }

  if (commandName === '搜尋') {
    const vc = getMemberVoiceChannel(interaction);
    if (!vc) {
      await interaction.reply({ content: '🎧 請先加入一個語音頻道再搜尋點歌喔！', flags: MessageFlags.Ephemeral });
      return;
    }

    const keyword = interaction.options.getString('關鍵字', true);
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    try {
      cleanupSearchCache();
      const requestedBy = interaction.member?.displayName || interaction.user.username;
      const tracks = await searchYouTubeCandidates(keyword, 5, requestedBy);
      if (tracks.length === 0) {
        await interaction.editReply(`找不到「${keyword}」的相關影片，換個關鍵字試試看！`);
        return;
      }

      const searchId = `${interaction.id}`;
      searchCache.set(searchId, {
        tracks,
        userId: interaction.user.id,
        expiresAt: Date.now() + 2 * 60 * 1000
      });

      const menu = new StringSelectMenuBuilder()
        .setCustomId(`search:${searchId}`)
        .setPlaceholder('👇 挑選你想播放的版本...')
        .addOptions(
          tracks.map((t, idx) => ({
            label: `${idx + 1}. ${t.title}`.slice(0, 100),
            description: `${formatDuration(t.duration)} ｜ ${t.author || 'YouTube'}`.slice(0, 100),
            value: String(idx)
          }))
        );

      const embed = new EmbedBuilder()
        .setColor(0xff7eb6)
        .setTitle(`🔍 搜尋結果：「${keyword}」`)
        .setDescription(
          tracks
            .map((t, i) => `**${i + 1}.** [${t.title.slice(0, 62)}](${t.url}) \`[${formatDuration(t.duration)}]\``)
            .join('\n')
        )
        .setFooter({ text: '請在 2 分鐘內從下方選單挑選一首加入播放！' });

      await interaction.editReply({
        embeds: [embed],
        components: [new ActionRowBuilder().addComponents(menu)]
      });
    } catch (err) {
      await interaction.editReply(`⚠️ 搜尋失敗：${err.message}`);
    }
    return;
  }

  if (commandName === '歌單') {
    const page = interaction.options.getInteger('頁數') || 1;
    await interaction.reply({ embeds: [player.buildQueueEmbed(page)] });
    return;
  }

  if (commandName === '跳過') {
    if (!player.skip()) {
      await interaction.reply({ content: '目前沒有正在播放的歌曲喔！', flags: MessageFlags.Ephemeral });
      return;
    }
    await interaction.reply('⏭️ 已跳過目前歌曲！');
    return;
  }

  if (commandName === '暫停') {
    if (!player.current) {
      await interaction.reply({ content: '目前沒有正在播放的歌曲喔！', flags: MessageFlags.Ephemeral });
      return;
    }
    const paused = player.togglePause();
    await player.updateControlMessage();
    await interaction.reply(paused ? '⏸️ 已暫停播放' : '▶️ 繼續播放！');
    return;
  }

  if (commandName === '循環') {
    const mode = interaction.options.getString('模式', true);
    player.setLoopMode(mode);
    await player.updateControlMessage();
    await interaction.reply(`🔁 循環模式已切換為：**${LOOP_LABELS[mode]}**`);
    return;
  }

  if (commandName === '自動接歌') {
    const stateOpt = interaction.options.getString('狀態');
    const next = stateOpt ? stateOpt === 'on' : !player.autoplay;
    player.setAutoplay(next);
    await player.updateControlMessage();
    await interaction.reply(
      next
        ? '🤖 **已開啟「自動接歌電台」**！歌單播完時小愛會自動接續 YouTube 相關推薦歌喔 🎶'
        : '⛔ **已關閉「自動接歌電台」**，歌單播完就會停下來。'
    );
    return;
  }

  if (commandName === '音量') {
    const val = interaction.options.getInteger('數值', true);
    const applied = player.setVolume(val);
    await player.updateControlMessage();
    await interaction.reply(`🔊 播放音量已調整為 **${applied}%**（已記住本伺服器設定）`);
    return;
  }

  if (commandName === '移除') {
    const num = interaction.options.getInteger('編號', true);
    const removed = player.removeAt(num);
    if (!removed) {
      await interaction.reply({ content: `找不到編號 #${num} 的待播歌曲喔，請先用 \`/歌單\` 確認編號！`, flags: MessageFlags.Ephemeral });
      return;
    }
    await player.updateControlMessage();
    await interaction.reply(`🗑️ 已從待播清單移除：**${removed.title}**`);
    return;
  }

  if (commandName === '離開') {
    if (!player.connection && !player.current) {
      await interaction.reply({ content: '小愛現在不在語音頻道裡喔～', flags: MessageFlags.Ephemeral });
      return;
    }
    player.destroy();
    players.delete(guildId);
    await interaction.reply('👋 小愛已停止播放並離開語音頻道，下次想聽歌隨時再叫我！');
    return;
  }

  if (commandName === '進房語音') {
    const stateOpt = interaction.options.getString('狀態');
    const next = stateOpt ? stateOpt === 'on' : !player.greetingEnabled;
    player.setGreetingEnabled(next);
    await player.updateControlMessage();

    const voiceCount = listGreetingVoices().length;
    const hint = next && voiceCount === 0
      ? '\n*(⚠️ 目前找不到 `.ogg` 語音檔，請確認 `my-apps/xiaoai/` 存在，或放語音檔到 `xiaoai-music/voices/`)*'
      : '';

    await interaction.reply(
      next
        ? `🩷 **已開啟小愛進房打招呼語音**（目前偵測到 ${voiceCount} 段語音，下次進語音頻道時會隨機播一句打招呼！）${hint}`
        : '🔇 **已關閉進房語音彩蛋**，下次小愛會安靜進房直接開始播歌！'
    );
  }
}

async function handleSelectMenu(interaction) {
  if (!interaction.customId.startsWith('search:')) return;
  const searchId = interaction.customId.slice('search:'.length);
  const entry = searchCache.get(searchId);

  if (!entry) {
    await interaction.update({ content: '⏰ 這個搜尋選單已逾時，請重新輸入 `/搜尋`！', embeds: [], components: [] });
    return;
  }

  const vc = getMemberVoiceChannel(interaction);
  if (!vc) {
    await interaction.reply({ content: '🎧 請先加入一個語音頻道再選擇歌曲喔！', flags: MessageFlags.Ephemeral });
    return;
  }

  const idx = Number(interaction.values[0]);
  const chosen = entry.tracks[idx];
  searchCache.delete(searchId);

  if (!chosen) {
    await interaction.update({ content: '找不到選擇的曲目，請重試。', embeds: [], components: [] });
    return;
  }

  await interaction.deferUpdate();
  const player = getPlayer(interaction.guildId);
  await player.enqueueTracks([chosen], vc, interaction.channel);

  await interaction.editReply({
    content: `✅ 已挑選並加入：**${chosen.title}** \`[${formatDuration(chosen.duration)}]\``,
    embeds: [],
    components: []
  });
}

async function handleButton(interaction) {
  if (!interaction.customId.startsWith('music:')) return;
  const action = interaction.customId.slice('music:'.length);
  const player = getPlayer(interaction.guildId);

  if (action === 'queue') {
    await interaction.reply({ embeds: [player.buildQueueEmbed(1)], flags: MessageFlags.Ephemeral });
    return;
  }

  if (action === 'stop') {
    player.destroy();
    players.delete(interaction.guildId);
    await interaction.update({
      content: '👋 小愛已停止播放並離開語音頻道！',
      embeds: [],
      components: []
    });
    return;
  }

  if (action === 'pause') {
    player.togglePause();
    await interaction.update(player.buildPlayerPayload());
    return;
  }

  if (action === 'skip') {
    player.skip();
    await interaction.reply({ content: '⏭️ 已跳到下一首！', flags: MessageFlags.Ephemeral });
    return;
  }

  if (action === 'loop') {
    player.cycleLoopMode();
    await interaction.update(player.buildPlayerPayload());
    return;
  }

  if (action === 'autoplay') {
    player.setAutoplay(!player.autoplay);
    await interaction.update(player.buildPlayerPayload());
    return;
  }

  if (action === 'shuffle') {
    const count = player.shuffleQueue();
    await interaction.update(player.buildPlayerPayload());
    await interaction.followUp({
      content: count > 1 ? `🔀 已幫你把待播的 ${count} 首歌隨機洗牌囉！` : '待播歌單目前少於 2 首，還不用洗牌～',
      flags: MessageFlags.Ephemeral
    });
    return;
  }

  if (action === 'vol_down' || action === 'vol_up') {
    const delta = action === 'vol_up' ? 15 : -15;
    player.setVolume(player.volume + delta);
    await interaction.update(player.buildPlayerPayload());
  }
}

async function bootstrap() {
  const token = String(process.env.DISCORD_BOT_TOKEN || '').trim();
  if (!token || token.includes('請貼上')) {
    console.error('❌ 尚未設定 DISCORD_BOT_TOKEN！');
    console.error('👉 請打開 xiaoai-music/.env，將你的「小愛點歌機」Bot Token 貼到 DISCORD_BOT_TOKEN= 後面再啟動。');
    process.exit(2);
  }

  cleanupStaleTempFiles();

  // 等待 libsodium-wrappers WASM 初始化完成（Discord 語音加密必要）
  await sodium.ready;

  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildVoiceStates
    ]
  });

  client.once(Events.ClientReady, async (readyClient) => {
    console.log(`\n✨ 小愛點歌機已上線！登入身份：${readyClient.user.tag}`);
    console.log(`🩷 偵測到進房語音檔數量：${listGreetingVoices().length} 段`);
    console.log(`🌐 目前所在伺服器數：${readyClient.guilds.cache.size}`);

    if (process.env.AUTO_REGISTER_COMMANDS !== 'false') {
      try {
        await registerCommands(readyClient);
      } catch (err) {
        console.error('⚠️ 自動註冊中文指令失敗：', err.message);
      }
    }
    console.log('🎵 準備就緒！現在可以到 Discord 語音頻道輸入 /點歌 聽音樂囉～\n');
  });

  client.on(Events.InteractionCreate, async (interaction) => {
    try {
      if (interaction.isChatInputCommand()) {
        await handleSlashCommand(interaction);
      } else if (interaction.isStringSelectMenu()) {
        await handleSelectMenu(interaction);
      } else if (interaction.isButton()) {
        await handleButton(interaction);
      }
    } catch (err) {
      console.error('[interaction error]', err);
      const msg = `⚠️ 執行指令時發生錯誤：${err.message}`;
      if (interaction.deferred || interaction.replied) {
        await interaction.followUp({ content: msg, flags: MessageFlags.Ephemeral }).catch(() => {});
      } else {
        await interaction.reply({ content: msg, flags: MessageFlags.Ephemeral }).catch(() => {});
      }
    }
  });

  // 監聽語音頻道人數變化：如果所有真人都離開了，30 秒後自動退房
  client.on(Events.VoiceStateUpdate, (oldState, newState) => {
    const guildId = oldState.guild.id;
    const player = players.get(guildId);
    if (!player || !player.voiceChannelId) return;

    const channel = oldState.guild.channels.cache.get(player.voiceChannelId);
    if (!channel || !channel.members) return;

    const humanCount = channel.members.filter((m) => !m.user.bot).size;
    player.handleVoiceEmptyState(humanCount === 0);
  });

  const shutdown = () => {
    console.log('\n👋 正在關閉小愛點歌機並清理語音連線...');
    for (const p of players.values()) p.destroy();
    players.clear();
    client.destroy();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  await client.login(token);
}

bootstrap().catch((err) => {
  console.error('❌ 啟動失敗：', err);
  process.exit(1);
});
