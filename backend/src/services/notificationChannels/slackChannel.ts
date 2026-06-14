export interface SlackSendResult {
  success: boolean;
  error?: string;
}

export async function sendSlackNotification(
  webhookUrl: string,
  message: { text: string; blocks?: unknown[] },
): Promise<SlackSendResult> {
  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(message),
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      return { success: false, error: `Slack responded with ${response.status}` };
    }
    return { success: true };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export function buildSlackPRMessage(data: {
  prTitle: string;
  prNumber: number;
  repoFullName: string;
  authorLogin: string;
  ruleName: string;
  eventType: string;
}): { text: string; blocks: unknown[] } {
  const emoji = {
    pr_stale: '⏰',
    pr_merged: '✅',
    pr_approved: '👍',
    pr_review_requested: '👀',
    deployment_failed: '🚨',
    review_overdue: '⚠️',
  }[data.eventType] ?? '📢';

  return {
    text: `${emoji} ${data.ruleName}: PR #${data.prNumber} in ${data.repoFullName}`,
    blocks: [
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `${emoji} *${data.ruleName}*\n*<https://github.com/${data.repoFullName}/pull/${data.prNumber}|#${data.prNumber}: ${data.prTitle}>*\nRepository: \`${data.repoFullName}\` · Author: @${data.authorLogin}`,
        },
      },
    ],
  };
}
