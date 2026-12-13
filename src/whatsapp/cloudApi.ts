import crypto from 'node:crypto';

export interface WhatsAppConfig {
  dryRun: boolean;
  apiVersion: string;
  phoneNumberId: string;
  accessToken: string;
  verifyToken: string;
  appSecret: string;
  singleTemplateName: string;
  digestTemplateName: string;
}

export interface UtilityTemplateSendInput {
  toPhone: string;
  templateName: string;
  bodyParams: string[];
  stopButtonPayload: string;
  snoozeButtonPayload: string;
}

export interface SendMessageResult {
  metaMessageId: string;
  billingCategory: 'utility' | 'service';
  estimatedCostIdr: number;
  dryRun: boolean;
  requestBody: Record<string, unknown>;
}

export interface InboundWebhookAction {
  fromPhone: string;
  metaMessageId: string;
  kind: 'button_reply' | 'text';
  payloadOrText: string;
}

export const META_UTILITY_RATE_IDR = 357;

export function loadWhatsAppConfigFromEnv(): WhatsAppConfig {
  return {
    dryRun: (process.env.WA_DRY_RUN ?? 'true') !== 'false',
    apiVersion: process.env.WA_API_VERSION ?? 'v21.0',
    phoneNumberId: process.env.WA_PHONE_NUMBER_ID ?? '',
    accessToken: process.env.WA_ACCESS_TOKEN ?? '',
    verifyToken: process.env.WA_VERIFY_TOKEN ?? 'imlekku_webhook_verify_token',
    appSecret: process.env.WA_APP_SECRET ?? '',
    singleTemplateName: process.env.WA_TEMPLATE_REMINDER_SINGLE ?? 'imlek_reminder_slot_v1',
    digestTemplateName: process.env.WA_TEMPLATE_REMINDER_DIGEST ?? 'imlek_reminder_digest_v1',
  };
}

/**
 * Verifies Meta's `X-Hub-Signature-256` webhook header using timing-safe HMAC-SHA256.
 */
export function verifyMetaWebhookSignature(
  rawBody: Buffer | string,
  signatureHeader: string | undefined,
  appSecret: string,
): boolean {
  if (!appSecret) return true; // Allowed only in local dry-run without secret
  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) return false;

  const expected = `sha256=${crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex')}`;
  const sigBuf = Buffer.from(signatureHeader, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

/**
 * Parses incoming Meta WhatsApp Cloud API webhook payload into actionable button/text events.
 */
export function extractWebhookActions(webhookBody: unknown): InboundWebhookAction[] {
  const actions: InboundWebhookAction[] = [];
  const entries = (webhookBody as { entry?: Array<{ changes?: Array<{ value?: { messages?: Array<Record<string, any>> } }> }> })?.entry ?? [];

  for (const entry of entries) {
    for (const change of entry.changes ?? []) {
      const messages = change.value?.messages ?? [];
      for (const msg of messages) {
        const fromPhone = String(msg.from ?? '');
        const metaMessageId = String(msg.id ?? '');
        if (!fromPhone || !metaMessageId) continue;

        if (msg.type === 'button' && msg.button?.payload) {
          actions.push({
            fromPhone,
            metaMessageId,
            kind: 'button_reply',
            payloadOrText: String(msg.button.payload),
          });
        } else if (msg.type === 'interactive' && msg.interactive?.button_reply?.id) {
          actions.push({
            fromPhone,
            metaMessageId,
            kind: 'button_reply',
            payloadOrText: String(msg.interactive.button_reply.id),
          });
        } else if (msg.type === 'text' && msg.text?.body) {
          actions.push({
            fromPhone,
            metaMessageId,
            kind: 'text',
            payloadOrText: String(msg.text.body).trim(),
          });
        }
      }
    }
  }
  return actions;
}

export class MetaWhatsAppCloudClient {
  private readonly config: WhatsAppConfig;
  public readonly dryRunOutbox: SendMessageResult[] = [];

  constructor(config: WhatsAppConfig) {
    this.config = config;
  }

  /**
   * Sends an approved Meta Utility Template with two Quick Reply buttons:
   * index 0: "✅ Stop Notif Hari Ini" (payload: STOP_TODAY:<date>:<ids>)
   * index 1: "⏰ Ingatkan Nanti"       (payload: SNOOZE:<date>:<ids>)
   */
  async sendUtilityReminderTemplate(input: UtilityTemplateSendInput): Promise<SendMessageResult> {
    const requestBody = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: input.toPhone,
      type: 'template',
      template: {
        name: input.templateName,
        language: { code: 'id' },
        components: [
          {
            type: 'body',
            parameters: input.bodyParams.map((text) => ({ type: 'text', text })),
          },
          {
            type: 'button',
            sub_type: 'quick_reply',
            index: '0',
            parameters: [{ type: 'payload', payload: input.stopButtonPayload }],
          },
          {
            type: 'button',
            sub_type: 'quick_reply',
            index: '1',
            parameters: [{ type: 'payload', payload: input.snoozeButtonPayload }],
          },
        ],
      },
    };

    return this.dispatch(requestBody, 'utility', META_UTILITY_RATE_IDR);
  }

  /**
   * Sends a free-form service confirmation inside the 24-hour customer service window
   * (opened automatically when the user taps the Quick Reply button).
   */
  async sendServiceTextReply(toPhone: string, bodyText: string): Promise<SendMessageResult> {
    const requestBody = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: toPhone,
      type: 'text',
      text: { preview_url: false, body: bodyText },
    };

    return this.dispatch(requestBody, 'service', 0);
  }

  private async dispatch(
    requestBody: Record<string, unknown>,
    billingCategory: 'utility' | 'service',
    estimatedCostIdr: number,
  ): Promise<SendMessageResult> {
    if (this.config.dryRun) {
      const result: SendMessageResult = {
        metaMessageId: `wamid.dryrun.${crypto.randomUUID()}`,
        billingCategory,
        estimatedCostIdr,
        dryRun: true,
        requestBody,
      };
      this.dryRunOutbox.push(result);
      return result;
    }

    const endpoint = `https://graph.facebook.com/${this.config.apiVersion}/${this.config.phoneNumberId}/messages`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.config.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Meta WhatsApp Cloud API error (${response.status}): ${errorText}`);
    }

    const json = (await response.json()) as { messages?: Array<{ id: string }> };
    return {
      metaMessageId: json.messages?.[0]?.id ?? `wamid.unknown.${Date.now()}`,
      billingCategory,
      estimatedCostIdr,
      dryRun: false,
      requestBody,
    };
  }
}
