import Redis from 'ioredis';
import { config } from './config.js';
export const redis = new Redis(config.redisUrl);
// BullMQ needs its own connections with maxRetriesPerRequest = null
export const createBullConnection = () => new Redis(config.redisUrl, { maxRetriesPerRequest: null });
