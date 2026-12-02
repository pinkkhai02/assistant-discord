import test from 'node:test';
import assert from 'node:assert/strict';
import { askInChannel, getChannelContext, summarizeMessages } from '../../src/services/aiService.js';

test('aiService keeps max 15 FIFO messages per channel and isolates channels', async () => {
  const chA = 'test-ch-a';
  const chB = 'test-ch-b';

  for (let i = 1; i <= 10; i++) {
    await askInChannel(chA, 'alice', `msg-${i}`, async () => `reply-${i}`);
  }

  // 10 asks = 20 turns pushed -> capped at last 15 turns
  const ctxA = getChannelContext(chA);
  assert.equal(ctxA.length, 15);
  assert.equal(ctxA[0].parts[0].text, 'reply-3');
  assert.equal(ctxA[14].parts[0].text, 'reply-10');

  await askInChannel(chB, 'bob', 'hello-b', async () => 'hi-b');
  assert.equal(getChannelContext(chB).length, 2);
  assert.equal(getChannelContext(chA).length, 15);
});

test('aiService invokes onPlayMusic when Gemini returns play_music functionCall', async () => {
  let playedQuery = null;
  const reply = await askInChannel('test-ch-music', 'khai', 'mở bài Lạc Trôi', {
    onPlayMusic: async (q) => {
      playedQuery = q;
      return `Playing ${q}`;
    },
    generateFn: async (_contents, tools) => {
      assert.equal(tools[0].functionDeclarations[0].name, 'play_music');
      return { functionCall: { name: 'play_music', args: { query: 'Lạc Trôi' } } };
    },
  });

  assert.equal(playedQuery, 'Lạc Trôi');
  assert.equal(reply, 'Playing Lạc Trôi');

  const summary = await summarizeMessages(
    [{ author: { username: 'khai' }, content: 'hello' }],
    async () => ({ text: '- Chào hỏi' })
  );
  assert.equal(summary, '- Chào hỏi');
});
