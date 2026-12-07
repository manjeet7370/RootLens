import { Queue } from 'bullmq';
import { createBullConnection } from './redis.js';

export const AI_QUEUE = 'ai-analysis';
export const DLQ = 'failed-jobs';

export const aiQueue = new Queue(AI_QUEUE, {
  connection: createBullConnection(),
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'rootlens' }, // 5s -> 25s -> 2min (strategy defined in worker.js)
    removeOnComplete: 1000,
    removeOnFail: false,
  },
});
export const deadLetterQueue = new Queue(DLQ, { connection: createBullConnection() });

export const enqueueAnalysis = (groupId, projectId, { fresh = false } = {}) =>
  aiQueue.add('analyze', { groupId, projectId }, { jobId: fresh ? `group-${groupId}-${Date.now()}` : `group-${groupId}` });
