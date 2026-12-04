import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import { env } from '../config/env.js';

let connection = null;
let publishQueue = null;

export function redisConnection() {
  if (!env.REDIS_URL) return null;
  connection ||= new IORedis(env.REDIS_URL, { maxRetriesPerRequest: null });
  return connection;
}

/** The BullMQ queue for exact-time publishing, or null when REDIS_URL is unset. */
export function getPublishQueue() {
  if (!env.REDIS_URL) return null;
  publishQueue ||= new Queue('publish', { connection: redisConnection() });
  return publishQueue;
}
