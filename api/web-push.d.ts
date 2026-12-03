declare module 'web-push' {
  export interface PushSubscriptionData {
    endpoint: string
    keys: {
      p256dh: string
      auth: string
    }
  }

  export interface SendResult {
    statusCode: number
    body: string
    headers: Record<string, string>
  }

  export interface WebPushError extends Error {
    statusCode?: number
    body?: string
  }

  export function setVapidDetails(subject: string, publicKey: string, privateKey: string): void
  export function sendNotification(
    subscription: PushSubscriptionData,
    payload?: string | Buffer | null,
    options?: { TTL?: number; urgency?: 'very-low' | 'low' | 'normal' | 'high' },
  ): Promise<SendResult>
}
