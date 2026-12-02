import test from 'node:test';
import assert from 'node:assert/strict';
import { getSameVoiceError, normalizePlayQuery } from '../../src/services/musicService.js';

test('getSameVoiceError requires caller to be in a voice channel', () => {
  assert.equal(getSameVoiceError({ member: { voice: { channel: null } }, guildId: 'g1' }), 'Bạn cần vào một Voice Channel trước.');
  assert.equal(getSameVoiceError({ member: { voice: { channel: { id: 'vc1' } } }, guildId: 'g1' }), null);
});

test('normalizePlayQuery strips YouTube Mix/Radio params while keeping regular playlists and text', () => {
  assert.equal(
    normalizePlayQuery('https://www.youtube.com/watch?v=eDvy0NaiW2w&list=RDeDvy0NaiW2w&start_radio=1'),
    'https://www.youtube.com/watch?v=eDvy0NaiW2w'
  );
  assert.equal(
    normalizePlayQuery('https://www.youtube.com/watch?v=abc123&list=PLxyz999'),
    'https://www.youtube.com/watch?v=abc123&list=PLxyz999'
  );
  assert.equal(normalizePlayQuery('Cá Gỗ Geng 7dnight'), 'Cá Gỗ Geng 7dnight');
});
