import type { IncomingSms } from './assessment';

export interface SmsPendingQueue {
  listPending(): Promise<IncomingSms[]>;
  acknowledge(messageId: string): Promise<void>;
  retry(messageId: string): Promise<void>;
}

interface NativeSmsQueueModule extends SmsPendingQueue {
  enqueue(
    messageId: string,
    sender: string,
    body: string,
    receivedAt: number,
  ): Promise<void>;
}

async function getNativeSmsQueue(): Promise<NativeSmsQueueModule> {
  const { NativeModules } = await import('react-native');
  const queue: NativeSmsQueueModule | undefined = NativeModules.SmsQueue;
  if (!queue) {
    throw new Error('The native SMS pending queue is unavailable.');
  }
  return queue;
}

export const smsPendingQueue: SmsPendingQueue = {
  listPending: async () => (await getNativeSmsQueue()).listPending(),
  acknowledge: async (messageId) =>
    (await getNativeSmsQueue()).acknowledge(messageId),
  retry: async (messageId) => (await getNativeSmsQueue()).retry(messageId),
};
