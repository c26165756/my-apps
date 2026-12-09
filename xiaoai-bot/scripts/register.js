/**
 * 一鍵向 Discord 註冊小愛的所有 Slash Commands
 *
 * 使用方式：
 *   DISCORD_APP_ID=xxx DISCORD_BOT_TOKEN=xxx DISCORD_GUILD_ID=xxx npm run register
 * （若有填入 DISCORD_GUILD_ID 會立刻在該伺服器生效；沒填則全域註冊，約需幾分鐘同步）
 */

import { COMMANDS, registerDiscordCommands } from '../src/commands-manifest.js';

export { COMMANDS };

async function main() {
  const appId = process.env.DISCORD_APP_ID;
  const botToken = process.env.DISCORD_BOT_TOKEN;
  const guildId = process.env.DISCORD_GUILD_ID || '';

  if (!appId || !botToken) {
    console.error('❌ 請先設定環境變數 DISCORD_APP_ID 與 DISCORD_BOT_TOKEN！');
    console.error('範例：DISCORD_APP_ID=123456 DISCORD_BOT_TOKEN=xxxx DISCORD_GUILD_ID=987654 npm run register');
    process.exit(1);
  }

  console.log(`📡 正在向 Discord 註冊 ${COMMANDS.length} 個指令（${guildId ? `伺服器 ${guildId}，立即生效` : '全域註冊'}）...`);

  try {
    const data = await registerDiscordCommands({ appId, botToken, guildId });
    console.log('✅ 註冊成功！已啟用以下指令：');
    for (const cmd of data) {
      console.log(`   /${cmd.name} — ${cmd.description}`);
    }
  } catch (err) {
    console.error('❌', err.message);
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
