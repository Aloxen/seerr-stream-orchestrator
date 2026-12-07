import { getSettings } from '@server/lib/settings';
import logger from '@server/logger';
import axios from 'axios';
import { Router } from 'express';
import { z } from 'zod';

const orchestratorSettingsRoutes = Router();

const orchestratorSettingsSchema = z.object({
  enabled: z.boolean(),
  url: z.string().trim().min(1),
});

orchestratorSettingsRoutes.get('/', (_req, res) => {
  const settings = getSettings();

  return res.status(200).json(settings.orchestrator);
});

orchestratorSettingsRoutes.post('/', async (req, res, next) => {
  const parsed = orchestratorSettingsSchema.safeParse(req.body);
  if (!parsed.success) {
    return next({ status: 400, message: 'Invalid orchestrator settings.' });
  }

  const settings = getSettings();
  settings.orchestrator = {
    enabled: parsed.data.enabled,
    url: parsed.data.url.replace(/\/+$/, ''),
  };
  await settings.save();

  return res.status(200).json(settings.orchestrator);
});

orchestratorSettingsRoutes.post('/test', async (req, res, next) => {
  const url =
    typeof req.body?.url === 'string' && req.body.url.trim()
      ? req.body.url.trim().replace(/\/+$/, '')
      : getSettings().orchestrator.url.replace(/\/+$/, '');

  try {
    const resp = await axios.get(`${url}/healthz`, { timeout: 5000 });
    return res.status(200).json(resp.data);
  } catch (e) {
    logger.error('Failed to test Stream Orchestrator connection', {
      label: 'Orchestrator',
      errorMessage: (e as Error).message,
    });
    return next({
      status: 500,
      message: 'Failed to connect to Stream Orchestrator.',
    });
  }
});

export default orchestratorSettingsRoutes;
