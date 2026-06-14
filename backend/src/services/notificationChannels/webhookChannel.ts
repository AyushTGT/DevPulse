export interface WebhookSendResult {
  success: boolean;
  statusCode?: number;
  error?: string;
}

export async function sendWebhookNotification(
  url: string,
  payload: Record<string, unknown>,
  headers: Record<string, string> = {},
): Promise<WebhookSendResult> {
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      return { success: false, statusCode: response.status, error: `HTTP ${response.status}` };
    }
    return { success: true, statusCode: response.status };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}
