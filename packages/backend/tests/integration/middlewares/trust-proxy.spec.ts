import express from 'express';
import request from 'supertest';
import Config from '@config/index';

function clientIpApp() {
  const app = express();
  app.set('trust proxy', Config.TRUST_PROXY);
  app.get('/', (req, res) => {
    res.json({ ip: req.ip });
  });
  return app;
}

describe('trust proxy configuration', () => {
  it('Should ignore X-Forwarded-For when no proxy is trusted', async () => {
    expect(Config.TRUST_PROXY).toBe(false);
    expect(global.app.get('trust proxy')).toBe(false);

    const response = await request(clientIpApp())
      .get('/')
      .set('X-Forwarded-For', '203.0.113.7');

    expect(response.body.ip).not.toBe('203.0.113.7');
  });
});
