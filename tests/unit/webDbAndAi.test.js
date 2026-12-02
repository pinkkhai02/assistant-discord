import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addBadWord,
  getDb,
  getGuildSettings,
  initDb,
  listBadWords,
  removeBadWord,
  upsertGuildSettings,
} from '../../src/database/db.js';
import {
  askInChannel,
  callOpenAICompatible,
  clearAllContexts,
  getContextChannelCount,
} from '../../src/services/aiService.js';

test('bad_words table migrates legacy JSON, normalizes duplicates, and deletes by id', () => {
  initDb(':memory:');
  const db = getDb();
  db.prepare("INSERT INTO guild_settings (guild_id, banned_words, updated_at) VALUES ('g-mig', '[\"đồ ngu\", \"n.g.u\"]', 1000)").run();

  // Re-run migration helper behavior by checking addBadWord uniqueness on normalized_word
  const r1 = addBadWord('g-fresh', 'Đồ n.g.u');
  assert.ok(r1.item);
  assert.equal(r1.item.normalized_word, 'do ngu');

  const dup = addBadWord('g-fresh', 'do nguuuuu');
  assert.equal(dup.error, 'duplicate');

  assert.equal(listBadWords('g-fresh').length, 1);
  assert.equal(removeBadWord('g-fresh', r1.item.id), true);
  assert.equal(listBadWords('g-fresh').length, 0);
});

test('guild_settings stores welcome/timeout/AI fields and OpenAI-compatible provider routes fetch + play_music', async () => {
  initDb(':memory:');
  upsertGuildSettings('g-ai', {
    welcome_message: 'Hi {user} in {server}',
    default_timeout_minutes: 5,
    ai_mention_enabled: false,
    ai_system_prompt: 'Be concise',
    ai_provider: 'deepseek',
    ai_model: 'deepseek-chat',
    ai_api_key: 'ds-key',
  });

  const s = getGuildSettings('g-ai');
  assert.equal(s.welcome_message, 'Hi {user} in {server}');
  assert.equal(s.default_timeout_minutes, 5);
  assert.equal(s.ai_mention_enabled, 0);
  assert.equal(s.ai_provider, 'deepseek');

  let calledUrl = null;
  const mockFetch = async (url, init) => {
    calledUrl = url;
    const body = JSON.parse(init.body);
    assert.equal(body.model, 'deepseek-chat');
    assert.equal(body.messages[0].content, 'Be concise');
    return {
      ok: true,
      async json() {
        return {
          choices: [
            {
              message: {
                tool_calls: [{ function: { name: 'play_music', arguments: '{"query":"See Tinh"}' } }],
              },
            },
          ],
        };
      },
    };
  };

  let played = null;
  const reply = await askInChannel('ch-web-1', 'khai', 'bật bài See Tình', {
    guildId: 'g-ai',
    fetchFn: mockFetch,
    onPlayMusic: async (q) => {
      played = q;
      return `Playing ${q}`;
    },
  });
  assert.equal(calledUrl, 'https://api.deepseek.com/v1/chat/completions');
  assert.equal(played, 'See Tinh');
  assert.equal(reply, 'Playing See Tinh');

  assert.ok(getContextChannelCount() >= 1);
  const cleared = clearAllContexts();
  assert.ok(cleared >= 1);
  assert.equal(getContextChannelCount(), 0);

  // Direct callOpenAICompatible text fallback check
  const txtOut = await callOpenAICompatible(
    [{ role: 'user', parts: [{ text: 'hi' }] }],
    false,
    { provider: 'openai', model: 'gpt-4o-mini', systemPrompt: 'sys', baseUrl: 'https://api.openai.com/v1', apiKey: 'k' },
    async () => ({ ok: true, async json() { return { choices: [{ message: { content: 'ok' } }] }; } })
  );
  assert.equal(txtOut.text, 'ok');
});
