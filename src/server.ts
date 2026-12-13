import http from 'node:http';
import { getLunarDayInfo } from './lunar/engine.ts';
import type { ReminderDefinition } from './lunar/engine.ts';
import {
  extractWebhookActions,
  loadWhatsAppConfigFromEnv,
  MetaWhatsAppCloudClient,
  verifyMetaWebhookSignature,
} from './whatsapp/cloudApi.ts';
import {
  handleInboundWhatsAppAction,
  InMemoryReminderStore,
  runReminderSlot,
} from './scheduler/cronRunner.ts';

function readRawBody(req: http.IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function sendJson(res: http.ServerResponse, status: number, payload: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload, null, 2));
}

export function createAppServer() {
  const waConfig = loadWhatsAppConfigFromEnv();
  const waClient = new MetaWhatsAppCloudClient(waConfig);
  const store = new InMemoryReminderStore([
    {
      id: 'rem_ceit',
      userId: 'demo-user',
      title: 'Sembahyang Ce It (Tgl 1 Imlek)',
      category: 'sembahyang',
      calendarType: 'lunar',
      recurrence: 'monthly',
      lunarDay: 1,
      leapMonthPolicy: 'both',
      leadDays: 1,
      slots: ['07:00', '13:00', '17:00'],
      recipientPhones: ['6281234567890'],
      note: 'Siapkan buah segar, teh, dan dupa.',
      active: true,
    },
    {
      id: 'rem_capgo',
      userId: 'demo-user',
      title: 'Sembahyang Cap Go (Tgl 15 Imlek)',
      category: 'sembahyang',
      calendarType: 'lunar',
      recurrence: 'monthly',
      lunarDay: 15,
      leapMonthPolicy: 'both',
      leadDays: 1,
      slots: ['07:00', '13:00', '17:00'],
      recipientPhones: ['6281234567890'],
      note: 'Purnama bulan Imlek — sembahyang & vegetarian.',
      active: true,
    },
  ]);

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);

      // Health Check
      if (req.method === 'GET' && url.pathname === '/api/health') {
        return sendJson(res, 200, { ok: true, dryRun: waConfig.dryRun });
      }

      // Calendar Info for any Gregorian date (?date=YYYY-MM-DD)
      if (req.method === 'GET' && url.pathname === '/api/calendar') {
        const date = url.searchParams.get('date') ?? new Date().toISOString().slice(0, 10);
        return sendJson(res, 200, getLunarDayInfo(date));
      }

      // List / Create Reminders
      if (req.method === 'GET' && url.pathname === '/api/reminders') {
        return sendJson(res, 200, { reminders: store.listReminders() });
      }

      if (req.method === 'POST' && url.pathname === '/api/reminders') {
        const raw = await readRawBody(req);
        const body = JSON.parse(raw.toString('utf8')) as Partial<ReminderDefinition>;
        if (!body.title || !body.calendarType || !body.recurrence) {
          return sendJson(res, 400, { error: 'title, calendarType, dan recurrence wajib diisi' });
        }
        const created = store.addReminder({
          id: `rem_${Date.now()}`,
          userId: body.userId ?? 'demo-user',
          title: body.title,
          category: body.category ?? 'pribadi',
          calendarType: body.calendarType,
          recurrence: body.recurrence,
          lunarMonth: body.lunarMonth,
          lunarDay: body.lunarDay,
          leapMonthPolicy: body.leapMonthPolicy ?? 'normal_only',
          gregorianDate: body.gregorianDate,
          leadDays: body.leadDays ?? 0,
          slots: body.slots?.length ? body.slots : ['07:00', '13:00', '17:00'],
          recipientPhones: body.recipientPhones?.length ? body.recipientPhones : ['6281234567890'],
          note: body.note ?? '',
          active: true,
        });
        return sendJson(res, 201, created);
      }

      // Trigger Cron Slot (protected by x-cron-secret in production)
      if (req.method === 'POST' && url.pathname === '/api/cron/run') {
        const secret = process.env.CRON_SECRET;
        if (secret && req.headers['x-cron-secret'] !== secret) {
          return sendJson(res, 401, { error: 'Unauthorized cron trigger' });
        }
        const raw = await readRawBody(req);
        const body = JSON.parse(raw.toString('utf8')) as { date: string; slot: string };
        const summary = await runReminderSlot({
          store,
          waClient,
          occurrenceDate: body.date,
          slotTime: body.slot,
          singleTemplateName: waConfig.singleTemplateName,
          digestTemplateName: waConfig.digestTemplateName,
        });
        return sendJson(res, 200, summary);
      }

      // Meta WhatsApp Webhook Verification (GET)
      if (req.method === 'GET' && url.pathname === '/api/webhooks/whatsapp') {
        const mode = url.searchParams.get('hub.mode');
        const token = url.searchParams.get('hub.verify_token');
        const challenge = url.searchParams.get('hub.challenge');
        if (mode === 'subscribe' && token === waConfig.verifyToken && challenge) {
          res.writeHead(200, { 'Content-Type': 'text/plain' });
          return res.end(challenge);
        }
        return sendJson(res, 403, { error: 'Webhook verification failed' });
      }

      // Meta WhatsApp Webhook Receiver (POST) — handles "Stop Notif Hari Ini" button taps
      if (req.method === 'POST' && url.pathname === '/api/webhooks/whatsapp') {
        const raw = await readRawBody(req);
        const sig = req.headers['x-hub-signature-256'] as string | undefined;
        if (!verifyMetaWebhookSignature(raw, sig, waConfig.appSecret)) {
          return sendJson(res, 401, { error: 'Invalid X-Hub-Signature-256' });
        }
        const payload = JSON.parse(raw.toString('utf8'));
        const actions = extractWebhookActions(payload);
        const todayWib = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());

        const processed = [];
        for (const action of actions) {
          const outcome = await handleInboundWhatsAppAction({
            store,
            waClient,
            fromPhone: action.fromPhone,
            kind: action.kind,
            payloadOrText: action.payloadOrText,
            fallbackDateIso: todayWib,
          });
          processed.push({ ...action, ...outcome });
        }
        return sendJson(res, 200, { received: true, processed });
      }

      return sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Internal server error';
      return sendJson(res, 500, { error: message });
    }
  });

  return { server, store, waClient };
}

// Start HTTP server if run directly
if (process.argv[1]?.endsWith('server.ts')) {
  const port = Number(process.env.PORT ?? 3000);
  const { server } = createAppServer();
  server.listen(port, () => {
    console.log(`ImlekKu API server listening on port ${port}`);
  });
}
