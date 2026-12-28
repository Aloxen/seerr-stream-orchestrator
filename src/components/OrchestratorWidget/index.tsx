import EpisodeOverviewModal from '@app/components/EpisodeOverviewModal';
import GrabDifferentReleaseModal from './GrabDifferentReleaseModal';
import OrchestratorIcon from './OrchestratorIcon';
import type {
  OrchestratorAdminSettings,
  OrchestratorRateLimit,
  OrchestratorRequestOptions,
  OrchestratorRequestSummary,
  OrchestratorState,
  OrchestratorStatusResponse,
} from './types';
import { Permission, useUser } from '@app/hooks/useUser';
import defineMessages from '@app/utils/defineMessages';
import { grabDifferentRelease } from '@app/utils/orchestratorActions';
import {
  ArrowLeftIcon,
  ArrowPathIcon,
  PauseIcon,
  PlayIcon,
  TrashIcon,
  XMarkIcon,
} from '@heroicons/react/24/solid';
import axios from 'axios';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import useSWR from 'swr';

const messages = defineMessages('components.OrchestratorWidget', {
  title: 'Stream Orchestrator',
  recentDownloads: 'Recent Downloads',
  noDownloads: 'No orchestrator downloads yet.',
  unavailable: 'Orchestrator is currently unreachable.',
  backToList: 'Back to list',
  close: 'Close',
  openWidget: 'Toggle Stream Orchestrator',
  statusQueued: 'Queued',
  statusSearching: 'Indexing',
  statusProbing: 'Testing Sources',
  statusSeeding: 'Seeding',
  statusDownloading: 'Downloading',
  statusImporting: 'Importing',
  statusAvailable: 'Available',
  statusWaiting: 'Waiting',
  statusFailed: 'Failed',
  statusDismissed: 'Dismissed',
  failureReason: 'Failure Reason',
  downloadedMedia: 'Downloaded Media',
  filesize: 'Filesize',
  format: 'Format',
  videoQuality: 'Video Quality',
  audioQuality: 'Audio Quality',
  language: 'Language',
  progressLabel: 'Progress',
  seedingLabel: 'Seeding Progress',
  indexingProgress: 'Indexing & Source Check',
  suitorsSummary: 'Testing {total} valid suitors · {tested} already tested',
  searchingSuitors: 'Searching Radarr for valid suitors…',
  seedersCount: '{count} seeders',
  etaRemaining: '~{eta} remaining',
  retryNow: 'Retry Now',
  remove: 'Remove',
  deleteFromRadarr: 'Also delete from Radarr',
  pauseOrchestrator: 'Pause',
  resumeOrchestrator: 'Resume',
  orchestratorPaused: 'Paused',
  orchestratorActive: 'Active',
  rdTries: 'RD Tries: {available}/{capacity}',
  rdRefill: 'refills in {seconds}s',
  nextAttempt: 'Next automatic attempt: {time}',
  viewMovie: 'Open movie page',
  grabDifferentRelease: 'Grab different release',
});

const ACTIVE_STATES = new Set<OrchestratorState>([
  'queued',
  'searching',
  'probing',
  'rd_fetching',
  'downloading',
  'importing',
]);

const ACTIVE_POLL_MS = 2000;
const IDLE_POLL_MS = 25000;
const MAX_LIST_ITEMS = 6;

function isActiveState(state: OrchestratorState): boolean {
  return ACTIVE_STATES.has(state);
}

function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null || bytes <= 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let val = bytes;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val >= 100 || idx === 0 ? val.toFixed(0) : val.toFixed(2)} ${units[idx]}`;
}

function formatSpeed(bps: number | null | undefined): string {
  if (bps == null || bps <= 0) return '';
  return `${formatBytes(bps)}/s`;
}

function formatEta(etaSeconds: number | null | undefined): string {
  if (etaSeconds == null || etaSeconds <= 0) return '';
  if (etaSeconds < 60) return `${etaSeconds}s`;
  const mins = Math.round(etaSeconds / 60);
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hours}h ${remMins}m` : `${hours}h`;
}

function statusBadgeStyle(state: OrchestratorState): {
  dot: string;
  pill: string;
} {
  if (state === 'available') {
    return {
      dot: 'bg-emerald-400',
      pill: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30',
    };
  }
  if (state === 'failed') {
    return {
      dot: 'bg-red-400',
      pill: 'bg-red-500/15 text-red-300 ring-red-500/30',
    };
  }
  if (state === 'waiting' || state === 'partially_failed') {
    return {
      dot: 'bg-amber-400',
      pill: 'bg-amber-500/15 text-amber-300 ring-amber-500/30',
    };
  }
  if (state === 'dismissed') {
    return {
      dot: 'bg-gray-400',
      pill: 'bg-gray-500/20 text-gray-300 ring-gray-500/30',
    };
  }
  return {
    dot: 'bg-indigo-400 animate-pulse',
    pill: 'bg-indigo-500/20 text-indigo-300 ring-indigo-500/40',
  };
}

const fetchOrNull = async <T,>(url: string): Promise<T | null> => {
  try {
    const resp = await axios.get<T>(url);
    return resp.data;
  } catch (err) {
    if (axios.isAxiosError(err) && err.response?.status === 404) {
      return null;
    }
    throw err;
  }
};

const OrchestratorWidget = () => {
  const intl = useIntl();
  const router = useRouter();
  const { user, hasPermission } = useUser();
  const isAdmin = hasPermission(Permission.ADMIN);

  const [isOpen, setIsOpen] = useState(false);
  const [selectedTmdbId, setSelectedTmdbId] = useState<number | null>(null);
  const [dismissedMovieId, setDismissedMovieId] = useState<number | null>(null);
  const [autoOpenedForMovieId, setAutoOpenedForMovieId] = useState<
    number | null
  >(null);
  const [deleteFromRadarr, setDeleteFromRadarr] = useState(false);
  const [actionPending, setActionPending] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [grabModalTarget, setGrabModalTarget] = useState<{
    tmdbId: number;
    title: string;
  } | null>(null);
  const [seriesOverviewTarget, setSeriesOverviewTarget] = useState<{
    tmdbId: number;
    title: string;
    seasonNumber?: number | null;
  } | null>(null);

  const prevRouteMovieIdRef = useRef<number | null>(null);

  const routeMovieId = useMemo(() => {
    if (router.pathname !== '/movie/[movieId]') {
      return null;
    }
    const raw = Array.isArray(router.query.movieId)
      ? router.query.movieId[0]
      : router.query.movieId;
    const parsed = Number(raw);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
  }, [router.pathname, router.query.movieId]);

  const statusTargetTmdbId = selectedTmdbId ?? routeMovieId;

  const {
    data: requests,
    error: requestsError,
    mutate: mutateRequests,
  } = useSWR<OrchestratorRequestSummary[]>(
    user ? `/api/v1/orchestrator/requests?limit=${MAX_LIST_ITEMS}` : null,
    {
      refreshInterval: (latest) => {
        if (latest?.some((r) => isActiveState(r.state))) {
          return ACTIVE_POLL_MS;
        }
        return routeMovieId ? 5000 : IDLE_POLL_MS;
      },
      refreshWhenHidden: false,
      shouldRetryOnError: false,
    }
  );

  const {
    data: detailStatus,
    error: detailError,
    mutate: mutateDetail,
  } = useSWR<OrchestratorStatusResponse | null>(
    user && statusTargetTmdbId !== null
      ? `/api/v1/orchestrator/status?tmdbId=${statusTargetTmdbId}`
      : null,
    fetchOrNull,
    {
      refreshInterval: (latest) => {
        if (latest && isActiveState(latest.state)) {
          return ACTIVE_POLL_MS;
        }
        if (routeMovieId !== null && !latest) {
          return 4000;
        }
        return IDLE_POLL_MS;
      },
      refreshWhenHidden: false,
      shouldRetryOnError: false,
    }
  );

  const hasAnyActive = useMemo(() => {
    if (detailStatus && isActiveState(detailStatus.state)) {
      return true;
    }
    return (requests ?? []).some((r) => isActiveState(r.state));
  }, [detailStatus, requests]);

  const { data: rateLimit, mutate: mutateRateLimit } =
    useSWR<OrchestratorRateLimit>(
      user && isOpen ? '/api/v1/orchestrator/rate-limit' : null,
      {
        refreshInterval: hasAnyActive ? 5000 : IDLE_POLL_MS,
        refreshWhenHidden: false,
        shouldRetryOnError: false,
      }
    );

  const { data: adminSettings, mutate: mutateAdminSettings } =
    useSWR<OrchestratorAdminSettings>(
      user && isOpen && isAdmin ? '/api/v1/orchestrator/admin/settings' : null,
      {
        refreshWhenHidden: false,
        shouldRetryOnError: false,
      }
    );

  // Handle navigation between /movie/[id] and other pages
  useEffect(() => {
    const prevMovieId = prevRouteMovieIdRef.current;
    if (routeMovieId !== prevMovieId) {
      prevRouteMovieIdRef.current = routeMovieId;
      setActionError(null);
      if (routeMovieId === null) {
        setDismissedMovieId(null);
        if (autoOpenedForMovieId !== null) {
          setIsOpen(false);
          setSelectedTmdbId(null);
          setAutoOpenedForMovieId(null);
        }
      } else {
        setDismissedMovieId(null);
        setSelectedTmdbId(null);
        setAutoOpenedForMovieId(null);
      }
    }
  }, [routeMovieId, autoOpenedForMovieId]);

  // Automatically open detailed view when visiting /movie/[id] and movie was requested
  useEffect(() => {
    if (
      routeMovieId !== null &&
      detailStatus &&
      detailStatus.tmdb_id === routeMovieId &&
      dismissedMovieId !== routeMovieId &&
      autoOpenedForMovieId !== routeMovieId
    ) {
      setSelectedTmdbId(routeMovieId);
      setIsOpen(true);
      setAutoOpenedForMovieId(routeMovieId);
    }
  }, [routeMovieId, detailStatus, dismissedMovieId, autoOpenedForMovieId]);

  // Allow other Seerr components (like MovieDetails/RequestButton) to trigger immediate refresh
  useEffect(() => {
    const handleRefresh = () => {
      void mutateRequests();
      void mutateDetail();
      if (isOpen) {
        void mutateRateLimit();
      }
    };
    window.addEventListener('orchestrator:refresh', handleRefresh);
    return () => {
      window.removeEventListener('orchestrator:refresh', handleRefresh);
    };
  }, [mutateRequests, mutateDetail, mutateRateLimit, isOpen]);

  const getStateLabel = useCallback(
    (state: OrchestratorState): string => {
      switch (state) {
        case 'queued':
          return intl.formatMessage(messages.statusQueued);
        case 'searching':
          return intl.formatMessage(messages.statusSearching);
        case 'probing':
          return intl.formatMessage(messages.statusProbing);
        case 'rd_fetching':
          return intl.formatMessage(messages.statusSeeding);
        case 'downloading':
          return intl.formatMessage(messages.statusDownloading);
        case 'importing':
          return intl.formatMessage(messages.statusImporting);
        case 'available':
          return intl.formatMessage(messages.statusAvailable);
        case 'waiting':
          return intl.formatMessage(messages.statusWaiting);
        case 'failed':
          return intl.formatMessage(messages.statusFailed);
        case 'partially_failed':
          return 'Partial';
        case 'dismissed':
          return intl.formatMessage(messages.statusDismissed);
      }
    },
    [intl]
  );

  const handleToggleWidget = () => {
    setActionError(null);
    if (isOpen) {
      setIsOpen(false);
      setAutoOpenedForMovieId(null);
      if (routeMovieId !== null) {
        setDismissedMovieId(routeMovieId);
      }
      return;
    }
    if (routeMovieId !== null) {
      setDismissedMovieId(routeMovieId);
    }
    setSelectedTmdbId(null);
    setAutoOpenedForMovieId(null);
    setIsOpen(true);
    void mutateRequests();
  };

  const handleClosePanel = () => {
    setActionError(null);
    setIsOpen(false);
    setAutoOpenedForMovieId(null);
    if (routeMovieId !== null) {
      setDismissedMovieId(routeMovieId);
    }
  };

  const handleBackToList = () => {
    setActionError(null);
    setSelectedTmdbId(null);
    setAutoOpenedForMovieId(null);
    if (routeMovieId !== null) {
      setDismissedMovieId(routeMovieId);
    }
  };

  const handleSelectItem = (tmdbId: number) => {
    setActionError(null);
    setSelectedTmdbId(tmdbId);
    setAutoOpenedForMovieId(null);
  };

  const handleRetry = async (tmdbId: number) => {
    setActionPending(true);
    setActionError(null);
    try {
      await axios.post(`/api/v1/orchestrator/requests/${tmdbId}/retry`);
      await Promise.all([mutateDetail(), mutateRequests()]);
    } catch (err) {
      const msg = axios.isAxiosError(err)
        ? err.response?.data?.message || err.message
        : 'Retry failed';
      setActionError(String(msg));
    } finally {
      setActionPending(false);
    }
  };

  const handleGrabDifferentConfirm = async (
    tmdbId: number,
    options: OrchestratorRequestOptions
  ) => {
    setActionPending(true);
    setActionError(null);
    try {
      await grabDifferentRelease(tmdbId, undefined, options);
      await Promise.all([mutateDetail(), mutateRequests()]);
    } catch (err) {
      const msg = axios.isAxiosError(err)
        ? err.response?.data?.message || err.message
        : 'Failed to grab different release';
      setActionError(String(msg));
    } finally {
      setActionPending(false);
    }
  };

  const handleRemove = async (tmdbId: number) => {
    setActionPending(true);
    setActionError(null);
    try {
      await axios.delete(
        `/api/v1/orchestrator/requests/${tmdbId}?deleteFromRadarr=${deleteFromRadarr}`
      );
      setSelectedTmdbId(null);
      setAutoOpenedForMovieId(null);
      if (routeMovieId === tmdbId) {
        setDismissedMovieId(tmdbId);
      }
      await Promise.all([mutateRequests(), mutateDetail()]);
    } catch (err) {
      const msg = axios.isAxiosError(err)
        ? err.response?.data?.message || err.message
        : 'Remove failed';
      setActionError(String(msg));
    } finally {
      setActionPending(false);
    }
  };

  const handleToggleEnabled = async () => {
    if (!adminSettings) return;
    setActionPending(true);
    setActionError(null);
    try {
      const resp = await axios.patch<OrchestratorAdminSettings>(
        '/api/v1/orchestrator/admin/settings',
        { enabled: !adminSettings.enabled }
      );
      await mutateAdminSettings(resp.data, false);
    } catch (err) {
      const msg = axios.isAxiosError(err)
        ? err.response?.data?.message || err.message
        : 'Update failed';
      setActionError(String(msg));
    } finally {
      setActionPending(false);
    }
  };

  if (!user) {
    return null;
  }

  const recentRequests = (requests ?? []).slice(0, MAX_LIST_ITEMS);
  const activeCount = (requests ?? []).filter((r) =>
    isActiveState(r.state)
  ).length;
  const hasFailed = (requests ?? []).some((r) => r.state === 'failed');

  const indicatorDotClass = requestsError
    ? 'bg-red-500'
    : activeCount > 0
      ? 'bg-indigo-400 animate-ping'
      : hasFailed
        ? 'bg-amber-400'
        : 'bg-emerald-400';

  const activeDetail =
    selectedTmdbId !== null && detailStatus?.tmdb_id === selectedTmdbId
      ? detailStatus
      : null;

  const selectedFallbackSummary =
    selectedTmdbId !== null
      ? (requests ?? []).find((r) => r.tmdb_id === selectedTmdbId) ?? null
      : null;

  const shownDetail = activeDetail ?? selectedFallbackSummary;

  const renderDetailedBody = (
    item: OrchestratorStatusResponse | OrchestratorRequestSummary
  ) => {
    const tone = statusBadgeStyle(item.state);
    const pct =
      typeof item.progress?.percent === 'number'
        ? Math.max(0, Math.min(100, item.progress.percent))
        : null;
    const speedText = formatSpeed(item.progress?.speed);
    const etaText = formatEta(item.progress?.eta_s);
    const bytesDone = item.progress?.bytes_done;
    const bytesTotal = item.progress?.bytes_total;

    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${tone.pill}`}
          >
            <span className={`h-2 w-2 rounded-full ${tone.dot}`} />
            <span>{getStateLabel(item.state)}</span>
          </span>
          <Link
            href={`/movie/${item.tmdb_id}`}
            className="text-xs font-medium text-indigo-400 hover:text-indigo-300"
          >
            {intl.formatMessage(messages.viewMovie)} →
          </Link>
        </div>

        <p className="text-xs leading-relaxed text-gray-300">
          {item.message_de}
        </p>

        {/* Failed: failure reason */}
        {item.state === 'failed' && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-2.5 text-xs">
            <div className="font-semibold text-red-300">
              {intl.formatMessage(messages.failureReason)}
            </div>
            <div className="mt-1 break-words text-red-200/90">
              {item.failure_reason || item.message_de}
            </div>
          </div>
        )}

        {/* Available: downloaded media details */}
        {item.state === 'available' && (
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs">
            <div className="mb-2 font-semibold text-emerald-300">
              {intl.formatMessage(messages.downloadedMedia)}
            </div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5">
              <div>
                <dt className="text-[11px] text-gray-400">
                  {intl.formatMessage(messages.filesize)}
                </dt>
                <dd className="font-medium text-gray-100">
                  {formatBytes(item.download_details?.filesize)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-gray-400">
                  {intl.formatMessage(messages.format)}
                </dt>
                <dd className="font-medium text-gray-100">
                  {item.download_details?.format || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-gray-400">
                  {intl.formatMessage(messages.videoQuality)}
                </dt>
                <dd className="font-medium text-gray-100">
                  {item.download_details?.video_quality || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-gray-400">
                  {intl.formatMessage(messages.audioQuality)}
                </dt>
                <dd className="font-medium text-gray-100">
                  {item.download_details?.audio_quality || '—'}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-[11px] text-gray-400">
                  {intl.formatMessage(messages.language)}
                </dt>
                <dd className="font-medium text-gray-100">
                  {item.download_details?.language || '—'}
                </dd>
              </div>
            </dl>
            {hasPermission(Permission.MANAGE_REQUESTS) && (
              <button
                type="button"
                disabled={actionPending}
                onClick={() =>
                  setGrabModalTarget({
                    tmdbId: item.tmdb_id,
                    title: item.title,
                  })
                }
                className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-50"
              >
                <ArrowPathIcon className="h-3.5 w-3.5" />
                <span>{intl.formatMessage(messages.grabDifferentRelease)}</span>
              </button>
            )}
          </div>
        )}

        {/* Downloading & Seeding (rd_fetching): progress */}
        {(item.state === 'downloading' || item.state === 'rd_fetching') && (
          <div className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 p-2.5 text-xs">
            <div className="flex items-center justify-between font-medium text-indigo-200">
              <span>
                {item.state === 'rd_fetching'
                  ? intl.formatMessage(messages.seedingLabel)
                  : intl.formatMessage(messages.progressLabel)}
              </span>
              <span>{pct !== null ? `${pct}%` : '—'}</span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-gray-700">
              <div
                className="h-full rounded-full bg-indigo-500 transition-all duration-300"
                style={{ width: `${pct ?? 0}%` }}
              />
            </div>
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-300">
              <span>
                {bytesDone != null && bytesTotal != null && bytesTotal > 0
                  ? `${formatBytes(bytesDone)} / ${formatBytes(bytesTotal)}`
                  : item.state === 'rd_fetching' &&
                      item.progress?.seeders != null
                    ? intl.formatMessage(messages.seedersCount, {
                        count: item.progress.seeders,
                      })
                    : ''}
              </span>
              <span>
                {[
                  speedText,
                  etaText
                    ? intl.formatMessage(messages.etaRemaining, {
                        eta: etaText,
                      })
                    : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </div>
          </div>
        )}

        {/* Indexing / Probing: valid suitors testing & already tested */}
        {(item.state === 'searching' || item.state === 'probing') && (
          <div className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 p-2.5 text-xs">
            <div className="font-semibold text-indigo-200">
              {intl.formatMessage(messages.indexingProgress)}
            </div>
            {item.progress?.probe_m != null && item.progress.probe_m > 0 ? (
              <>
                <div className="mt-1 text-gray-200">
                  {intl.formatMessage(messages.suitorsSummary, {
                    total:
                      item.progress.valid_candidates ?? item.progress.probe_m,
                    tested: item.progress.probe_n ?? 0,
                  })}
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-gray-700">
                  <div
                    className="h-full rounded-full bg-indigo-400 transition-all duration-300"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round(
                          ((item.progress.probe_n ?? 0) /
                            item.progress.probe_m) *
                            100
                        )
                      )}%`,
                    }}
                  />
                </div>
              </>
            ) : (
              <div className="mt-1 text-gray-300">
                {intl.formatMessage(messages.searchingSuitors)}
              </div>
            )}
          </div>
        )}

        {/* Waiting info */}
        {item.state === 'waiting' && item.next_attempt_at && (
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-xs text-amber-200">
            {intl.formatMessage(messages.nextAttempt, {
              time: new Date(item.next_attempt_at).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              }),
            })}
          </div>
        )}

        {/* Controls for Failed / Waiting */}
        {(item.state === 'failed' || item.state === 'waiting') && (
          <div className="space-y-2 border-t border-gray-700 pt-2">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-gray-300">
              <input
                type="checkbox"
                checked={deleteFromRadarr}
                onChange={(e) => setDeleteFromRadarr(e.target.checked)}
                className="rounded border-gray-600 bg-gray-700 text-indigo-500 focus:ring-indigo-500"
              />
              <span>{intl.formatMessage(messages.deleteFromRadarr)}</span>
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={actionPending}
                onClick={() => handleRetry(item.tmdb_id)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
              >
                <ArrowPathIcon className="h-3.5 w-3.5" />
                <span>{intl.formatMessage(messages.retryNow)}</span>
              </button>
              <button
                type="button"
                disabled={actionPending}
                onClick={() => handleRemove(item.tmdb_id)}
                className="inline-flex items-center justify-center gap-1.5 rounded-md border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-300 transition hover:bg-red-500/20 disabled:opacity-50"
              >
                <TrashIcon className="h-3.5 w-3.5" />
                <span>{intl.formatMessage(messages.remove)}</span>
              </button>
            </div>
          </div>
        )}

        {actionError && (
          <div className="rounded bg-red-500/20 px-2.5 py-1.5 text-xs text-red-200">
            {actionError}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="fixed bottom-20 right-4 z-40 flex flex-col items-end gap-2.5 sm:bottom-5 sm:right-5">
      {isOpen && (
        <section
          aria-label={intl.formatMessage(messages.title)}
          className="w-[min(23rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-gray-700 bg-gray-800/95 text-gray-100 shadow-2xl backdrop-blur-md"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-gray-700 px-3.5 py-2.5">
            <div className="flex min-w-0 items-center gap-2">
              {selectedTmdbId !== null ? (
                <button
                  type="button"
                  onClick={handleBackToList}
                  aria-label={intl.formatMessage(messages.backToList)}
                  className="rounded p-1 text-gray-400 transition hover:bg-gray-700 hover:text-white"
                >
                  <ArrowLeftIcon className="h-4 w-4" />
                </button>
              ) : (
                <OrchestratorIcon className="h-5 w-5 flex-shrink-0 text-indigo-400" />
              )}
              <div className="min-w-0">
                <h2 className="truncate text-sm font-semibold text-white">
                  {selectedTmdbId !== null && shownDetail
                    ? shownDetail.year
                      ? `${shownDetail.title} (${shownDetail.year})`
                      : shownDetail.title
                    : intl.formatMessage(messages.recentDownloads)}
                </h2>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              {isAdmin && adminSettings && selectedTmdbId === null && (
                <button
                  type="button"
                  disabled={actionPending}
                  onClick={handleToggleEnabled}
                  title={
                    adminSettings.enabled
                      ? intl.formatMessage(messages.pauseOrchestrator)
                      : intl.formatMessage(messages.resumeOrchestrator)
                  }
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold ring-1 transition ${
                    adminSettings.enabled
                      ? 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30 hover:bg-emerald-500/25'
                      : 'bg-amber-500/15 text-amber-300 ring-amber-500/30 hover:bg-amber-500/25'
                  }`}
                >
                  {adminSettings.enabled ? (
                    <>
                      <PauseIcon className="h-3 w-3" />
                      <span>
                        {intl.formatMessage(messages.orchestratorActive)}
                      </span>
                    </>
                  ) : (
                    <>
                      <PlayIcon className="h-3 w-3" />
                      <span>
                        {intl.formatMessage(messages.orchestratorPaused)}
                      </span>
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={handleClosePanel}
                aria-label={intl.formatMessage(messages.close)}
                className="rounded p-1 text-gray-400 transition hover:bg-gray-700 hover:text-white"
              >
                <XMarkIcon className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="max-h-[24rem] overflow-y-auto p-3.5">
            {selectedTmdbId !== null ? (
              shownDetail ? (
                renderDetailedBody(shownDetail)
              ) : detailError ? (
                <div className="text-xs text-red-300">
                  {intl.formatMessage(messages.unavailable)}
                </div>
              ) : (
                <div className="py-4 text-center text-xs text-gray-400">
                  Loading…
                </div>
              )
            ) : requestsError ? (
              <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">
                {intl.formatMessage(messages.unavailable)}
              </div>
            ) : recentRequests.length === 0 ? (
              <div className="py-4 text-center text-xs text-gray-400">
                {intl.formatMessage(messages.noDownloads)}
              </div>
            ) : (
              <ul className="space-y-2">
                {recentRequests.map((req) => {
                  const tone = statusBadgeStyle(req.state);
                  return (
                    <li
                      key={`${req.media_type ?? 'movie'}-${req.radarr_id}-${req.tmdb_id}-${req.season_number ?? 0}`}
                      className="flex items-center gap-1.5"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          req.media_type === 'tv'
                            ? setSeriesOverviewTarget({
                                tmdbId: req.tmdb_id,
                                title: req.title,
                                seasonNumber: req.season_number,
                              })
                            : handleSelectItem(req.tmdb_id)
                        }
                        className="flex min-w-0 flex-1 items-center justify-between gap-2.5 rounded-lg border border-gray-700/80 bg-gray-900/60 px-3 py-2 text-left transition hover:border-indigo-500/60 hover:bg-gray-900"
                      >
                        <span className="flex min-w-0 items-center gap-1.5">
                          {req.media_type === 'tv' && (
                            <span className="flex-shrink-0 rounded bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-indigo-300">
                              TV
                            </span>
                          )}
                          <span className="min-w-0 truncate text-xs font-medium text-gray-100">
                            {req.year ? `${req.title} (${req.year})` : req.title}
                          </span>
                        </span>
                        <span
                          className={`inline-flex flex-shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${tone.pill}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${tone.dot}`}
                          />
                          <span>{getStateLabel(req.state)}</span>
                        </span>
                      </button>
                      {req.state === 'available' &&
                        req.media_type !== 'tv' &&
                        hasPermission(Permission.MANAGE_REQUESTS) && (
                          <button
                            type="button"
                            disabled={actionPending}
                            onClick={() =>
                              setGrabModalTarget({
                                tmdbId: req.tmdb_id,
                                title: req.title,
                              })
                            }
                            title={intl.formatMessage(
                              messages.grabDifferentRelease
                            )}
                            aria-label={intl.formatMessage(
                              messages.grabDifferentRelease
                            )}
                            className="flex-shrink-0 rounded-lg border border-gray-700/80 bg-gray-900/60 p-2 text-gray-300 transition hover:border-indigo-500/60 hover:bg-gray-900 hover:text-white disabled:opacity-50"
                          >
                            <ArrowPathIcon className="h-3.5 w-3.5" />
                          </button>
                        )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Footer: RD rate-limit info when in list view */}
          {selectedTmdbId === null && rateLimit && (
            <div className="flex items-center justify-between border-t border-gray-700/80 bg-gray-900/50 px-3.5 py-1.5 text-[11px] text-gray-400">
              <span>
                {intl.formatMessage(messages.rdTries, {
                  available: rateLimit.available_tokens,
                  capacity: rateLimit.capacity,
                })}
              </span>
              {rateLimit.full_refill_in_s > 0 && (
                <span>
                  {intl.formatMessage(messages.rdRefill, {
                    seconds: Math.ceil(rateLimit.full_refill_in_s),
                  })}
                </span>
              )}
            </div>
          )}
        </section>
      )}

      {/* Bottom-right Orchestrator Icon Button (visible everywhere) */}
      <button
        type="button"
        onClick={handleToggleWidget}
        aria-label={intl.formatMessage(messages.openWidget)}
        aria-expanded={isOpen}
        data-testid="orchestrator-widget-button"
        className="relative flex h-12 w-12 items-center justify-center rounded-full border border-gray-600/80 bg-gray-800/95 text-indigo-400 shadow-lg backdrop-blur transition hover:scale-105 hover:border-indigo-400 hover:text-indigo-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
      >
        <OrchestratorIcon className="h-6 w-6" />
        <span
          className={`absolute right-0.5 top-0.5 h-3 w-3 rounded-full ring-2 ring-gray-800 ${indicatorDotClass}`}
        />
        {activeCount > 0 && (
          <span className="absolute -left-1 -top-1 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-indigo-600 px-1 text-[10px] font-bold text-white shadow">
            {activeCount}
          </span>
        )}
      </button>
      {grabModalTarget && (
        <GrabDifferentReleaseModal
          show={Boolean(grabModalTarget)}
          title={intl.formatMessage(messages.grabDifferentRelease)}
          subTitle={grabModalTarget.title}
          tmdbId={grabModalTarget.tmdbId}
          isRegrab
          onCancel={() => setGrabModalTarget(null)}
          onConfirm={(opts) =>
            handleGrabDifferentConfirm(grabModalTarget.tmdbId, opts)
          }
        />
      )}
      {seriesOverviewTarget && (
        <EpisodeOverviewModal
          show={Boolean(seriesOverviewTarget)}
          tmdbId={seriesOverviewTarget.tmdbId}
          title={seriesOverviewTarget.title}
          initialSeason={seriesOverviewTarget.seasonNumber}
          onClose={() => setSeriesOverviewTarget(null)}
        />
      )}
    </div>
  );
};

export default OrchestratorWidget;
