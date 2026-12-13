import { getLunarDayInfo, resolveRemindersForDate } from '../lunar/engine.ts';
import type { MatchedReminder, ReminderDefinition } from '../lunar/engine.ts';
import type { MetaWhatsAppCloudClient, SendMessageResult } from '../whatsapp/cloudApi.ts';

export interface DailyStatusRecord {
  reminderId: string;
  recipientPhone: string;
  occurrenceDate: string;
  stoppedToday: boolean;
  stoppedAt?: string;
  sentSlots: string[];
}

export interface ReminderStore {
  listReminders(): ReminderDefinition[];
  addReminder(rem: ReminderDefinition): ReminderDefinition;
  getDailyStatus(reminderId: string, recipientPhone: string, occurrenceDate: string): DailyStatusRecord;
  markSlotSent(reminderId: string, recipientPhone: string, occurrenceDate: string, slotTime: string): void;
  markStoppedToday(reminderId: string, recipientPhone: string, occurrenceDate: string): void;
  stopAllForPhoneOnDate(recipientPhone: string, occurrenceDate: string): number;
}

/**
 * In-memory repository implementation for rapid local prototyping & tests.
 * Swap with PostgreSQL implementation backed by `db/schema.sql` in production.
 */
export class InMemoryReminderStore implements ReminderStore {
  private readonly reminders: ReminderDefinition[];
  private readonly dailyMap = new Map<string, DailyStatusRecord>();

  constructor(initialReminders: ReminderDefinition[] = []) {
    this.reminders = [...initialReminders];
  }

  private key(reminderId: string, recipientPhone: string, occurrenceDate: string): string {
    return `${occurrenceDate}::${recipientPhone}::${reminderId}`;
  }

  listReminders(): ReminderDefinition[] {
    return this.reminders;
  }

  addReminder(rem: ReminderDefinition): ReminderDefinition {
    this.reminders.push(rem);
    return rem;
  }

  getDailyStatus(reminderId: string, recipientPhone: string, occurrenceDate: string): DailyStatusRecord {
    const k = this.key(reminderId, recipientPhone, occurrenceDate);
    let rec = this.dailyMap.get(k);
    if (!rec) {
      rec = {
        reminderId,
        recipientPhone,
        occurrenceDate,
        stoppedToday: false,
        sentSlots: [],
      };
      this.dailyMap.set(k, rec);
    }
    return rec;
  }

  markSlotSent(reminderId: string, recipientPhone: string, occurrenceDate: string, slotTime: string): void {
    const rec = this.getDailyStatus(reminderId, recipientPhone, occurrenceDate);
    if (!rec.sentSlots.includes(slotTime)) {
      rec.sentSlots.push(slotTime);
    }
  }

  markStoppedToday(reminderId: string, recipientPhone: string, occurrenceDate: string): void {
    const rec = this.getDailyStatus(reminderId, recipientPhone, occurrenceDate);
    rec.stoppedToday = true;
    rec.stoppedAt = new Date().toISOString();
  }

  stopAllForPhoneOnDate(recipientPhone: string, occurrenceDate: string): number {
    const matches = resolveRemindersForDate(this.reminders, occurrenceDate);
    let count = 0;
    for (const m of matches) {
      if (m.reminder.recipientPhones.includes(recipientPhone)) {
        this.markStoppedToday(m.reminder.id, recipientPhone, occurrenceDate);
        count++;
      }
    }
    return count;
  }
}

export interface CronSlotSummary {
  occurrenceDate: string;
  slotTime: string;
  sentCount: number;
  skippedStoppedCount: number;
  skippedDuplicateCount: number;
  estimatedCostIdr: number;
  deliveries: SendMessageResult[];
}

/**
 * Runs a reminder slot (e.g. "07:00", "13:00", "17:00") for a given date.
 * Automatically groups multiple reminders per recipient into a single Smart Digest Utility message
 * to minimize Meta WhatsApp Cloud API charges, and skips any reminder where `stoppedToday === true`.
 */
export async function runReminderSlot(params: {
  store: ReminderStore;
  waClient: MetaWhatsAppCloudClient;
  occurrenceDate: string;
  slotTime: string;
  singleTemplateName?: string;
  digestTemplateName?: string;
}): Promise<CronSlotSummary> {
  const {
    store,
    waClient,
    occurrenceDate,
    slotTime,
    singleTemplateName = 'imlek_reminder_slot_v1',
    digestTemplateName = 'imlek_reminder_digest_v1',
  } = params;

  const matched = resolveRemindersForDate(store.listReminders(), occurrenceDate);
  const lunarInfo = getLunarDayInfo(occurrenceDate);

  // Group eligible reminders by recipient phone (Smart Digest)
  const perPhone = new Map<string, MatchedReminder[]>();
  let skippedStoppedCount = 0;
  let skippedDuplicateCount = 0;

  for (const item of matched) {
    if (!item.reminder.slots.includes(slotTime)) continue;

    for (const phone of item.reminder.recipientPhones) {
      const status = store.getDailyStatus(item.reminder.id, phone, occurrenceDate);
      if (status.stoppedToday) {
        skippedStoppedCount++;
        continue;
      }
      if (status.sentSlots.includes(slotTime)) {
        skippedDuplicateCount++;
        continue;
      }

      const bucket = perPhone.get(phone) ?? [];
      bucket.push(item);
      perPhone.set(phone, bucket);
    }
  }

  const deliveries: SendMessageResult[] = [];
  let estimatedCostIdr = 0;

  for (const [phone, items] of perPhone.entries()) {
    const idsCsv = items.map((i) => i.reminder.id).join(',');
    const stopPayload = `STOP_TODAY|${occurrenceDate}|${idsCsv}`;
    const snoozePayload = `SNOOZE|${occurrenceDate}|${idsCsv}`;

    let result: SendMessageResult;
    if (items.length === 1) {
      const single = items[0];
      result = await waClient.sendUtilityReminderTemplate({
        toPhone: phone,
        templateName: singleTemplateName,
        bodyParams: [
          slotTime,
          `${single.reminder.title} (${single.badge})`,
          `${occurrenceDate} / Imlek ${lunarInfo.fullLunarId}`,
          single.reminder.note || 'Semoga hari Anda penuh berkah.',
        ],
        stopButtonPayload: stopPayload,
        snoozeButtonPayload: snoozePayload,
      });
    } else {
      const summaryLine = items.map((i, idx) => `${idx + 1}. ${i.reminder.title} (${i.badge})`).join(' | ');
      result = await waClient.sendUtilityReminderTemplate({
        toPhone: phone,
        templateName: digestTemplateName,
        bodyParams: [
          slotTime,
          `${occurrenceDate} / Imlek ${lunarInfo.fullLunarId}`,
          String(items.length),
          summaryLine,
        ],
        stopButtonPayload: stopPayload,
        snoozeButtonPayload: snoozePayload,
      });
    }

    for (const item of items) {
      store.markSlotSent(item.reminder.id, phone, occurrenceDate, slotTime);
    }

    deliveries.push(result);
    estimatedCostIdr += result.estimatedCostIdr;
  }

  return {
    occurrenceDate,
    slotTime,
    sentCount: deliveries.length,
    skippedStoppedCount,
    skippedDuplicateCount,
    estimatedCostIdr,
    deliveries,
  };
}

/**
 * Handles an incoming Quick Reply button payload (`STOP_TODAY|...` or `SNOOZE|...`)
 * or fallback text command (`STOP`) from Meta's webhook.
 */
export async function handleInboundWhatsAppAction(params: {
  store: ReminderStore;
  waClient: MetaWhatsAppCloudClient;
  fromPhone: string;
  kind: 'button_reply' | 'text';
  payloadOrText: string;
  fallbackDateIso: string;
}): Promise<{ stoppedIds: string[]; replySent: boolean }> {
  const { store, waClient, fromPhone, kind, payloadOrText, fallbackDateIso } = params;

  if (kind === 'button_reply' && payloadOrText.startsWith('STOP_TODAY|')) {
    const [, occDate, idsRaw] = payloadOrText.split('|');
    const ids = (idsRaw ?? '').split(',').filter(Boolean);
    for (const id of ids) {
      store.markStoppedToday(id, fromPhone, occDate);
    }
    await waClient.sendServiceTextReply(
      fromPhone,
      `✅ Sip! Notifikasi hari ini (${occDate}) telah dihentikan. Jadwal sisa hari ini tidak akan dikirim lagi.`,
    );
    return { stoppedIds: ids, replySent: true };
  }

  if (kind === 'button_reply' && payloadOrText.startsWith('SNOOZE|')) {
    await waClient.sendServiceTextReply(
      fromPhone,
      '👍 Baik, pengingat tetap aktif dan akan dikirim lagi di slot jadwal berikutnya hari ini.',
    );
    return { stoppedIds: [], replySent: true };
  }

  if (kind === 'text' && payloadOrText.toUpperCase().includes('STOP')) {
    const stoppedCount = store.stopAllForPhoneOnDate(fromPhone, fallbackDateIso);
    await waClient.sendServiceTextReply(
      fromPhone,
      stoppedCount > 0
        ? `✅ Perintah STOP diterima. ${stoppedCount} pengingat untuk tanggal ${fallbackDateIso} dihentikan hari ini.`
        : `ℹ️ Tidak ditemukan pengingat aktif hari ini (${fallbackDateIso}) untuk nomor Anda.`,
    );
    return { stoppedIds: [], replySent: true };
  }

  return { stoppedIds: [], replySent: false };
}
