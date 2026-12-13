import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { getLunarDayInfo, resolveRemindersForDate } from '../src/lunar/engine.ts';
import type { ReminderDefinition } from '../src/lunar/engine.ts';
import {
  extractWebhookActions,
  MetaWhatsAppCloudClient,
  verifyMetaWebhookSignature,
} from '../src/whatsapp/cloudApi.ts';
import {
  handleInboundWhatsAppAction,
  InMemoryReminderStore,
  runReminderSlot,
} from '../src/scheduler/cronRunner.ts';

test('Lunar engine accurately identifies Ce It, Cap Go, Imlek, and Leap Month', () => {
  const imlek2026 = getLunarDayInfo('2026-02-17');
  assert.equal(imlek2026.lunarMonth, 1);
  assert.equal(imlek2026.lunarDay, 1);
  assert.equal(imlek2026.isCeIt, true);
  assert.equal(imlek2026.yearShio, 'Kuda');

  const capGoDec2026 = getLunarDayInfo('2026-12-23');
  assert.equal(capGoDec2026.lunarMonth, 11);
  assert.equal(capGoDec2026.lunarDay, 15);
  assert.equal(capGoDec2026.isCapGo, true);

  // 2025 had a Leap 6th Month (Run 6 / 闰六月) starting 2025-07-25
  const leap2025 = getLunarDayInfo('2025-07-25');
  assert.equal(leap2025.lunarMonth, 6);
  assert.equal(leap2025.lunarDay, 1);
  assert.equal(leap2025.isLeap, true);
});

test('Multi-slot 07:00 -> STOP_TODAY webhook -> skips 13:00 and 17:00, resumes next month', async () => {
  const phone = '6281234567890';
  const reminders: ReminderDefinition[] = [
    {
      id: 'rem_capgo',
      userId: 'u1',
      title: 'Sembahyang Cap Go',
      category: 'sembahyang',
      calendarType: 'lunar',
      recurrence: 'monthly',
      lunarDay: 15,
      leapMonthPolicy: 'both',
      leadDays: 1,
      slots: ['07:00', '13:00', '17:00'],
      recipientPhones: [phone],
      note: 'Siapkan buah & dupa',
      active: true,
    },
    {
      id: 'rem_extra',
      userId: 'u1',
      title: 'Vegetarian Cap Go',
      category: 'sembahyang',
      calendarType: 'lunar',
      recurrence: 'monthly',
      lunarDay: 15,
      leapMonthPolicy: 'both',
      leadDays: 0,
      slots: ['07:00', '13:00', '17:00'],
      recipientPhones: [phone],
      active: true,
    },
  ];

  const store = new InMemoryReminderStore(reminders);
  const waClient = new MetaWhatsAppCloudClient({
    dryRun: true,
    apiVersion: 'v21.0',
    phoneNumberId: '123',
    accessToken: 'test',
    verifyToken: 'verify',
    appSecret: 'my_secret',
    singleTemplateName: 'imlek_reminder_slot_v1',
    digestTemplateName: 'imlek_reminder_digest_v1',
  });

  // 1. Check H-1 lead day (2026-12-22 is H-1 before Cap Go 2026-12-23)
  const hMinus1 = resolveRemindersForDate(reminders, '2026-12-22');
  assert.equal(hMinus1.length, 1);
  assert.equal(hMinus1[0].badge, 'H-1 Persiapan');

  // 2. Run 07:00 slot on Cap Go (2026-12-23): Smart Digest combines 2 reminders into 1 Utility message!
  const morning = await runReminderSlot({
    store,
    waClient,
    occurrenceDate: '2026-12-23',
    slotTime: '07:00',
  });
  assert.equal(morning.sentCount, 1);
  assert.equal(morning.estimatedCostIdr, 357);

  // Extract the exact STOP button payload sent in the template
  const sentBody = morning.deliveries[0].requestBody as any;
  const stopPayload = sentBody.template.components[1].parameters[0].payload as string;
  assert.match(stopPayload, /^STOP_TODAY\|2026-12-23\|/);

  // 3. Simulate Meta Webhook POST with HMAC signature when user clicks "Stop Notif Hari Ini"
  const metaWebhookPayload = JSON.stringify({
    entry: [
      {
        changes: [
          {
            value: {
              messages: [
                {
                  id: 'wamid.inbound.1',
                  from: phone,
                  type: 'button',
                  button: { text: '✅ Stop Notif Hari Ini', payload: stopPayload },
                },
              ],
            },
          },
        ],
      },
    ],
  });

  const validSig = `sha256=${crypto.createHmac('sha256', 'my_secret').update(metaWebhookPayload).digest('hex')}`;
  assert.equal(verifyMetaWebhookSignature(metaWebhookPayload, validSig, 'my_secret'), true);
  assert.equal(verifyMetaWebhookSignature(metaWebhookPayload, 'sha256=invalid', 'my_secret'), false);

  const actions = extractWebhookActions(JSON.parse(metaWebhookPayload));
  assert.equal(actions.length, 1);

  const handled = await handleInboundWhatsAppAction({
    store,
    waClient,
    fromPhone: actions[0].fromPhone,
    kind: actions[0].kind,
    payloadOrText: actions[0].payloadOrText,
    fallbackDateIso: '2026-12-23',
  });
  assert.equal(handled.stoppedIds.length, 2);
  assert.equal(handled.replySent, true);

  // 4. Run 13:00 and 17:00 slots on the same day -> MUST BE SKIPPED!
  const afternoon = await runReminderSlot({
    store,
    waClient,
    occurrenceDate: '2026-12-23',
    slotTime: '13:00',
  });
  assert.equal(afternoon.sentCount, 0);
  assert.equal(afternoon.skippedStoppedCount, 2);

  const evening = await runReminderSlot({
    store,
    waClient,
    occurrenceDate: '2026-12-23',
    slotTime: '17:00',
  });
  assert.equal(evening.sentCount, 0);
  assert.equal(evening.skippedStoppedCount, 2);

  // 5. Next month's Cap Go (2027-01-22, Bulan 12 Tgl 15) MUST FIRE normally again!
  const nextMonthInfo = getLunarDayInfo('2027-01-22');
  assert.equal(nextMonthInfo.isCapGo, true);
  const nextMonthMorning = await runReminderSlot({
    store,
    waClient,
    occurrenceDate: '2027-01-22',
    slotTime: '07:00',
  });
  assert.equal(nextMonthMorning.sentCount, 1);
});
