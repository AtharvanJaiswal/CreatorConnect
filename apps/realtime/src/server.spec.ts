import { describe, it, expect, afterEach } from 'vitest';
import { createRealtimeServer } from './server.js';

describe('Realtime Service Server & Health Model', () => {
  let instance: Awaited<ReturnType<typeof createRealtimeServer>> | null = null;

  afterEach(async () => {
    if (instance) {
      await instance.close();
      instance = null;
    }
  });

  it('initializes in local in-memory fallback mode and reports health', async () => {
    instance = await createRealtimeServer();
    const response = await instance.app.inject({
      method: 'GET',
      url: '/health',
    });

    expect(response.statusCode).toBe(200);
    const data = JSON.parse(response.payload);
    expect(data.status).toBe('ok');
    expect(data.connections).toBe(0);
    expect(data.uptime).toBeGreaterThanOrEqual(0);
    expect(data.realtime).toEqual({ status: 'ready' });
    expect(data.redisAdapter).toEqual({
      status: 'disconnected',
      mode: 'in-memory-fallback',
      clusterOperationsAvailable: false,
    });
  });

  it('connects to real Redis and reports operational cluster readiness in /health', async () => {
    instance = await createRealtimeServer({
      redisUrl: process.env.REDIS_URL || 'redis://:redis_local_password@localhost:6379/0',
    });

    const response = await instance.app.inject({
      method: 'GET',
      url: '/health',
    });

    expect(response.statusCode).toBe(200);
    const data = JSON.parse(response.payload);
    expect(data.status).toBe('ok');
    expect(data.realtime.status).toBe('ready');
    expect(data.redisAdapter.status).toBe('ready');
    expect(data.redisAdapter.mode).toBe('redis-adapter');
    expect(data.redisAdapter.clusterOperationsAvailable).toBe(true);
  });

  it('reports degraded health state when Redis connection fails', async () => {
    // Attempting connection to an invalid/unreachable Redis port
    instance = await createRealtimeServer({
      redisUrl: 'redis://127.0.0.1:59999/0',
    });

    const response = await instance.app.inject({
      method: 'GET',
      url: '/health',
    });

    expect(response.statusCode).toBe(200);
    const data = JSON.parse(response.payload);
    expect(data.status).toBe('degraded');
    expect(data.realtime.status).toBe('ready');
    expect(data.redisAdapter.mode).toBe('in-memory-fallback');
    expect(data.redisAdapter.clusterOperationsAvailable).toBe(false);
  });

  it('enforces non-empty non-wildcard CORS_ORIGIN in production and staging mode', async () => {
    const origNodeEnv = process.env.NODE_ENV;
    const origAppEnv = process.env.APP_ENV;
    const origCors = process.env.CORS_ORIGIN;
    try {
      process.env.NODE_ENV = 'production';
      delete process.env.APP_ENV;
      delete process.env.CORS_ORIGIN;

      await expect(createRealtimeServer()).rejects.toThrow(
        /Realtime boot guard failure: CORS_ORIGIN environment variable is required/,
      );

      await expect(createRealtimeServer({ corsOrigin: '*' })).rejects.toThrow(
        /Wildcard CORS_ORIGIN \("\*"\) is prohibited/,
      );

      process.env.NODE_ENV = 'development';
      process.env.APP_ENV = 'staging';
      await expect(createRealtimeServer({ corsOrigin: ' , ' })).rejects.toThrow(
        /CORS_ORIGIN must contain at least one valid origin/,
      );

      instance = await createRealtimeServer({
        corsOrigin:
          'https://admin.staging.creatorconnect.in, https://api.staging.creatorconnect.in',
      });
      const res = await instance.app.inject({ method: 'GET', url: '/health' });
      expect(res.statusCode).toBe(200);
    } finally {
      process.env.NODE_ENV = origNodeEnv;
      if (origAppEnv !== undefined) process.env.APP_ENV = origAppEnv;
      else delete process.env.APP_ENV;
      if (origCors !== undefined) process.env.CORS_ORIGIN = origCors;
      else delete process.env.CORS_ORIGIN;
    }
  });
});
