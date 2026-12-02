import test from 'node:test';
import assert from 'node:assert/strict';
import { addTodo, createReminder, deleteTodo, getDueReminders, initDb, listTodos, markTodoDone } from '../../src/database/db.js';
import { parseReminderTime, processDueReminders } from '../../src/services/cronService.js';

test('cronService parses reminder times and dispatches due reminders once', async () => {
  initDb(':memory:');
  const now = Date.UTC(2026, 11, 1, 4, 0, 0); // 11:00 UTC+7

  assert.equal(parseReminderTime('15m', now), now + 15 * 60_000);
  assert.equal(parseReminderTime('12:30', now), now + 90 * 60_000);
  assert.equal(parseReminderTime('2026-02-30 09:00', now), null);
  assert.equal(parseReminderTime('05/01 09:00', now), Date.UTC(2027, 0, 5, 2, 0, 0));
  assert.equal(parseReminderTime('invalid', now), null);

  createReminder('u1', 'c1', 'Họp team', now - 1000, now - 5000);
  createReminder('u1', 'c1', 'Tương lai', now + 60_000, now);

  const failingClient = {
    channels: { async fetch() { return null; } },
    users: { async fetch() { return null; } },
  };
  assert.equal(await processDueReminders(failingClient, now), 0);
  assert.equal(getDueReminders(now).length, 1);

  const sentMessages = [];
  const mockClient = {
    channels: {
      async fetch() {
        return {
          isTextBased: () => true,
          async send(msg) { sentMessages.push(msg); },
        };
      },
    },
    users: { async fetch() { return null; } },
  };

  const count = await processDueReminders(mockClient, now);
  assert.equal(count, 1);
  assert.equal(sentMessages.length, 1);
  assert.match(sentMessages[0], /<@u1>.*Họp team/);
  assert.equal(getDueReminders(now).length, 0);
});

test('todos isolate items strictly per userId', () => {
  initDb(':memory:');
  const t1 = addTodo('userA', 'Task A');
  addTodo('userB', 'Task B');

  assert.equal(listTodos('userA').length, 1);
  assert.equal(markTodoDone('userB', t1.id), false);
  assert.equal(deleteTodo('userB', t1.id), false);
  assert.equal(markTodoDone('userA', t1.id), true);
  assert.equal(listTodos('userA')[0].is_done, 1);
});
