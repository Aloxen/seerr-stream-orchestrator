import { Permission } from '@server/lib/permissions';
import { getSettings } from '@server/lib/settings';
import logger from '@server/logger';
import { isAuthenticated } from '@server/middleware/auth';
import axios, { type Method } from 'axios';
import type { NextFunction, Request, Response } from 'express';
import { Router } from 'express';

const orchestratorRoutes = Router();

const getOrchestratorBaseUrl = (): string => {
  const settings = getSettings();
  const raw =
    settings.orchestrator?.url?.trim() ||
    process.env.ORCHESTRATOR_URL?.trim() ||
    'http://192.168.178.218:8000';
  return raw.replace(/\/+$/, '');
};

const forwardToOrchestrator = async (
  req: Request,
  res: Response,
  next: NextFunction,
  options: {
    method: Method;
    path: string;
    params?: Record<string, unknown>;
    data?: unknown;
  }
) => {
  const settings = getSettings();
  if (!settings.orchestrator?.enabled) {
    return res.status(503).json({
      message: 'Stream Orchestrator integration is disabled.',
    });
  }

  const baseUrl = getOrchestratorBaseUrl();
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (req.headers.cookie) {
    headers.Cookie = req.headers.cookie;
  }
  if (options.data !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  try {
    const upstream = await axios.request({
      method: options.method,
      url: `${baseUrl}${options.path}`,
      params: options.params,
      data: options.data,
      headers,
      timeout: 10000,
      validateStatus: () => true,
    });

    if (upstream.status >= 400) {
      const detail =
        (upstream.data &&
          (upstream.data.detail || upstream.data.message)) ||
        `Orchestrator returned HTTP ${upstream.status}`;
      return res.status(upstream.status).json({ message: String(detail) });
    }

    return res.status(upstream.status).json(upstream.data);
  } catch (e) {
    logger.debug('Failed to reach Stream Orchestrator', {
      label: 'Orchestrator',
      path: options.path,
      errorMessage: (e as Error).message,
    });
    return next({
      status: 502,
      message: 'Unable to reach Stream Orchestrator.',
    });
  }
};

orchestratorRoutes.get('/health', (req, res, next) =>
  forwardToOrchestrator(req, res, next, {
    method: 'GET',
    path: '/healthz',
  })
);

orchestratorRoutes.get('/requests', (req, res, next) =>
  forwardToOrchestrator(req, res, next, {
    method: 'GET',
    path: '/api/v1/requests',
    params: req.query.limit ? { limit: req.query.limit } : undefined,
  })
);

orchestratorRoutes.get('/status', (req, res, next) =>
  forwardToOrchestrator(req, res, next, {
    method: 'GET',
    path: '/api/v1/status',
    params: { tmdbId: req.query.tmdbId },
  })
);

orchestratorRoutes.get('/rate-limit', (req, res, next) =>
  forwardToOrchestrator(req, res, next, {
    method: 'GET',
    path: '/api/v1/rate-limit',
  })
);

orchestratorRoutes.post<{ tmdbId: string }>(
  '/requests/:tmdbId/retry',
  (req, res, next) =>
    forwardToOrchestrator(req, res, next, {
      method: 'POST',
      path: `/api/v1/requests/${encodeURIComponent(req.params.tmdbId)}/retry`,
    })
);

orchestratorRoutes.post<{ tmdbId: string }>(
  '/requests/:tmdbId/blacklist',
  (req, res, next) =>
    forwardToOrchestrator(req, res, next, {
      method: 'POST',
      path: `/api/v1/requests/${encodeURIComponent(req.params.tmdbId)}/blacklist`,
    })
);

orchestratorRoutes.get<{ tmdbId: string }>(
  '/requests/:tmdbId/blacklist',
  (req, res, next) =>
    forwardToOrchestrator(req, res, next, {
      method: 'GET',
      path: `/api/v1/requests/${encodeURIComponent(req.params.tmdbId)}/blacklist`,
      params: {
        ...(req.query.seasonNumber ? { seasonNumber: req.query.seasonNumber } : {}),
        ...(req.query.episodeNumber ? { episodeNumber: req.query.episodeNumber } : {}),
      },
    })
);

orchestratorRoutes.delete<{ tmdbId: string }>(
  '/requests/:tmdbId/blacklist',
  (req, res, next) =>
    forwardToOrchestrator(req, res, next, {
      method: 'DELETE',
      path: `/api/v1/requests/${encodeURIComponent(req.params.tmdbId)}/blacklist`,
      params: {
        ...(req.query.seasonNumber ? { seasonNumber: req.query.seasonNumber } : {}),
        ...(req.query.episodeNumber ? { episodeNumber: req.query.episodeNumber } : {}),
      },
    })
);

orchestratorRoutes.put<{ tmdbId: string }>(
  '/requests/:tmdbId/options',
  (req, res, next) =>
    forwardToOrchestrator(req, res, next, {
      method: 'PUT',
      path: `/api/v1/requests/${encodeURIComponent(req.params.tmdbId)}/options`,
      data: req.body,
    })
);

orchestratorRoutes.get<{ tmdbId: string }>(
  '/series/:tmdbId/overview',
  (req, res, next) =>
    forwardToOrchestrator(req, res, next, {
      method: 'GET',
      path: `/api/v1/series/${encodeURIComponent(req.params.tmdbId)}/overview`,
    })
);

orchestratorRoutes.post<{ tmdbId: string; season: string }>(
  '/series/:tmdbId/seasons/:season/grab',
  (req, res, next) =>
    forwardToOrchestrator(req, res, next, {
      method: 'POST',
      path: `/api/v1/series/${encodeURIComponent(req.params.tmdbId)}/seasons/${encodeURIComponent(req.params.season)}/grab`,
      data: req.body,
    })
);

orchestratorRoutes.post<{ tmdbId: string; season: string; episode: string }>(
  '/series/:tmdbId/seasons/:season/episodes/:episode/grab',
  (req, res, next) =>
    forwardToOrchestrator(req, res, next, {
      method: 'POST',
      path: `/api/v1/series/${encodeURIComponent(req.params.tmdbId)}/seasons/${encodeURIComponent(req.params.season)}/episodes/${encodeURIComponent(req.params.episode)}/grab`,
      data: req.body,
    })
);

orchestratorRoutes.post<{ tmdbId: string }>(
  '/series/:tmdbId/blacklist',
  (req, res, next) =>
    forwardToOrchestrator(req, res, next, {
      method: 'POST',
      path: `/api/v1/series/${encodeURIComponent(req.params.tmdbId)}/blacklist`,
      params: {
        ...(req.query.seasonNumber ? { seasonNumber: req.query.seasonNumber } : {}),
        ...(req.query.episodeNumber ? { episodeNumber: req.query.episodeNumber } : {}),
      },
    })
);

orchestratorRoutes.delete<{ tmdbId: string }>(
  '/series/:tmdbId/blacklist',
  (req, res, next) =>
    forwardToOrchestrator(req, res, next, {
      method: 'DELETE',
      path: `/api/v1/series/${encodeURIComponent(req.params.tmdbId)}/blacklist`,
      params: {
        ...(req.query.seasonNumber ? { seasonNumber: req.query.seasonNumber } : {}),
        ...(req.query.episodeNumber ? { episodeNumber: req.query.episodeNumber } : {}),
      },
    })
);

orchestratorRoutes.delete<{ tmdbId: string }>(
  '/requests/:tmdbId',
  (req, res, next) =>
    forwardToOrchestrator(req, res, next, {
      method: 'DELETE',
      path: `/api/v1/requests/${encodeURIComponent(req.params.tmdbId)}`,
      params: {
        deleteFromRadarr: req.query.deleteFromRadarr === 'true',
      },
    })
);

orchestratorRoutes.get(
  '/admin/settings',
  isAuthenticated(Permission.ADMIN),
  (req, res, next) =>
    forwardToOrchestrator(req, res, next, {
      method: 'GET',
      path: '/api/v1/admin/settings',
    })
);

orchestratorRoutes.patch(
  '/admin/settings',
  isAuthenticated(Permission.ADMIN),
  (req, res, next) =>
    forwardToOrchestrator(req, res, next, {
      method: 'PATCH',
      path: '/api/v1/admin/settings',
      data: req.body,
    })
);

export default orchestratorRoutes;
