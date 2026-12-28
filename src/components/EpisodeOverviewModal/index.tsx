import GrabDifferentReleaseModal from '@app/components/OrchestratorWidget/GrabDifferentReleaseModal';
import type {
  OrchestratorRequestOptions,
  SeriesEpisodeOverview,
  SeriesOverviewResponse,
} from '@app/components/OrchestratorWidget/types';
import useToasts from '@app/hooks/useToasts';
import { Permission, useUser } from '@app/hooks/useUser';
import { clearBlacklist, grabSeriesEpisode } from '@app/utils/orchestratorActions';
import { ArrowPathIcon, XMarkIcon } from '@heroicons/react/24/solid';
import axios from 'axios';
import { useEffect, useMemo, useState } from 'react';
import useSWR from 'swr';

interface EpisodeOverviewModalProps {
  show: boolean;
  tmdbId: number;
  title?: string;
  initialSeason?: number | null;
  onClose: () => void;
}

const ACTIVE_STATES = new Set([
  'queued',
  'searching',
  'probing',
  'rd_fetching',
  'downloading',
  'importing',
]);

function formatBytes(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let val = bytes;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val.toFixed(val >= 10 || idx === 0 ? 0 : 1)} ${units[idx]}`;
}

function statusPillClass(state: string): string {
  switch (state) {
    case 'available':
      return 'bg-emerald-500/20 text-emerald-300 ring-emerald-500/40';
    case 'failed':
      return 'bg-red-500/20 text-red-300 ring-red-500/40';
    case 'partially_failed':
    case 'waiting':
      return 'bg-amber-500/20 text-amber-300 ring-amber-500/40';
    case 'missing':
      return 'bg-gray-600/30 text-gray-300 ring-gray-500/40';
    default:
      return 'bg-indigo-500/20 text-indigo-300 ring-indigo-500/40';
  }
}

const EpisodeOverviewModal = ({
  show,
  tmdbId,
  title,
  initialSeason,
  onClose,
}: EpisodeOverviewModalProps) => {
  const { hasPermission } = useUser();
  const { addToast } = useToasts();
  const [selectedSeason, setSelectedSeason] = useState<number | null>(
    initialSeason ?? null
  );
  const [isClearingBlacklist, setIsClearingBlacklist] = useState(false);
  const [pendingEp, setPendingEp] = useState<{
    seasonNumber: number;
    episode: SeriesEpisodeOverview;
  } | null>(null);

  const canManage = hasPermission(Permission.MANAGE_REQUESTS);

  const { data, error, mutate } = useSWR<SeriesOverviewResponse>(
    show ? `/api/v1/orchestrator/series/${tmdbId}/overview` : null,
    async (url: string) => {
      const resp = await axios.get<SeriesOverviewResponse>(url);
      return resp.data;
    },
    {
      refreshInterval: (latest) => {
        if (!latest) return 4000;
        const anyActive = latest.seasons.some(
          (s) =>
            ACTIVE_STATES.has(s.state) ||
            s.episodes.some((ep) => ACTIVE_STATES.has(ep.status))
        );
        return anyActive ? 2500 : 15000;
      },
      refreshWhenHidden: false,
    }
  );

  useEffect(() => {
    if (!show) {
      setSelectedSeason(initialSeason ?? null);
      setPendingEp(null);
      return;
    }
    if (selectedSeason === null && data) {
      setSelectedSeason(initialSeason ?? data.default_season ?? null);
    }
  }, [show, data, selectedSeason, initialSeason]);

  const currentSeason = useMemo(() => {
    if (!data || data.seasons.length === 0) return null;
    if (selectedSeason !== null) {
      const found = data.seasons.find(
        (s) => s.season_number === selectedSeason
      );
      if (found) return found;
    }
    return (
      data.seasons.find((s) => s.season_number === data.default_season) ??
      data.seasons[data.seasons.length - 1]
    );
  }, [data, selectedSeason]);

  if (!show) {
    return null;
  }

  const handleClearBlacklist = async () => {
    setIsClearingBlacklist(true);
    try {
      await clearBlacklist(tmdbId);
      await mutate();
      addToast('Manual blacklist entries cleared.', {
        appearance: 'success',
        autoDismiss: true,
      });
    } catch {
      addToast('Failed to clear blacklist.', {
        appearance: 'error',
        autoDismiss: true,
      });
    } finally {
      setIsClearingBlacklist(false);
    }
  };

  const handleConfirmEpisodeGrab = async (
    options: OrchestratorRequestOptions
  ) => {
    if (!pendingEp) return;
    try {
      await grabSeriesEpisode(
        tmdbId,
        pendingEp.seasonNumber,
        pendingEp.episode.episode_number,
        {
          skip_size_check: options.skip_size_check,
          regrab: pendingEp.episode.has_file,
        }
      );
      addToast(
        `Scheduled S${String(pendingEp.seasonNumber).padStart(2, '0')}E${String(
          pendingEp.episode.episode_number
        ).padStart(2, '0')}.`,
        { appearance: 'success', autoDismiss: true }
      );
      await mutate();
    } catch {
      addToast('Failed to start episode grab.', {
        appearance: 'error',
        autoDismiss: true,
      });
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        onClick={onClose}
      >
        <div
          className="flex max-h-[85vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-gray-700 bg-gray-900 text-gray-100 shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-700 px-5 py-4">
            <div className="min-w-0">
              <h2 className="truncate text-lg font-semibold text-white">
                {data?.title || title || 'Series'} — Episode Overview
              </h2>
              {currentSeason && (
                <p className="text-xs text-gray-400">
                  Season {currentSeason.season_number}:{' '}
                  {currentSeason.downloaded_count} /{' '}
                  {currentSeason.episode_count} episodes downloaded
                  {currentSeason.download_mode
                    ? ` · mode: ${currentSeason.download_mode}`
                    : ''}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              {data && data.seasons.length > 0 && (
                <select
                  value={currentSeason?.season_number ?? data.default_season}
                  onChange={(e) => setSelectedSeason(Number(e.target.value))}
                  className="rounded-md border border-gray-600 bg-gray-800 px-3 py-1.5 text-sm text-gray-100 focus:border-indigo-500 focus:outline-none"
                >
                  {data.seasons.map((s) => (
                    <option key={s.season_number} value={s.season_number}>
                      Season {s.season_number} ({s.downloaded_count}/
                      {s.episode_count})
                    </option>
                  ))}
                </select>
              )}
              {canManage && data && data.blacklist_count > 0 && (
                <button
                  type="button"
                  disabled={isClearingBlacklist}
                  onClick={handleClearBlacklist}
                  className="rounded-md border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25 disabled:opacity-50"
                >
                  {isClearingBlacklist
                    ? 'Clearing…'
                    : `Clear blacklist (${data.blacklist_count})`}
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="rounded-md p-1.5 text-gray-400 transition hover:bg-gray-800 hover:text-white"
              >
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Season pack / failure banner */}
          {currentSeason &&
            (ACTIVE_STATES.has(currentSeason.state) ||
              currentSeason.state === 'failed' ||
              currentSeason.state === 'partially_failed') && (
              <div
                className={`border-b px-5 py-2.5 text-xs ${
                  currentSeason.state === 'failed'
                    ? 'border-red-500/30 bg-red-500/10 text-red-200'
                    : currentSeason.state === 'partially_failed'
                      ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                      : 'border-indigo-500/30 bg-indigo-500/10 text-indigo-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">
                    {currentSeason.message_de ||
                      currentSeason.failure_reason ||
                      currentSeason.state}
                  </span>
                  {currentSeason.progress?.percent != null && (
                    <span className="font-semibold">
                      {currentSeason.progress.percent}%
                    </span>
                  )}
                </div>
                {ACTIVE_STATES.has(currentSeason.state) &&
                  currentSeason.progress?.percent != null && (
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-gray-700">
                      <div
                        className="h-full rounded-full bg-indigo-500 transition-all duration-300"
                        style={{
                          width: `${Math.min(
                            100,
                            Math.max(0, currentSeason.progress.percent)
                          )}%`,
                        }}
                      />
                    </div>
                  )}
              </div>
            )}

          {/* Body table */}
          <div className="flex-1 overflow-auto p-4">
            {error ? (
              <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
                Unable to load series overview from the orchestrator.
              </div>
            ) : !data ? (
              <div className="py-12 text-center text-sm text-gray-400">
                Loading episodes…
              </div>
            ) : !currentSeason ? (
              <div className="py-12 text-center text-sm text-gray-400">
                No seasons found in Sonarr.
              </div>
            ) : (
              <table className="min-w-full divide-y divide-gray-700 text-left text-sm">
                <thead className="bg-gray-800/70 text-xs uppercase tracking-wide text-gray-400">
                  <tr>
                    <th className="px-3 py-2.5">Ep</th>
                    <th className="px-3 py-2.5">Name</th>
                    <th className="px-3 py-2.5">Download Info</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-800">
                  {currentSeason.episodes.map((ep) => {
                    const details = ep.download_details;
                    const isEpActive = ACTIVE_STATES.has(ep.status);
                    return (
                      <tr
                        key={ep.episode_id}
                        className="transition hover:bg-gray-800/40"
                      >
                        <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs text-gray-300">
                          E{String(ep.episode_number).padStart(2, '0')}
                        </td>
                        <td className="px-3 py-2.5 font-medium text-gray-100">
                          {ep.title}
                        </td>
                        <td className="px-3 py-2.5 text-xs text-gray-300">
                          {details ? (
                            <div className="space-y-0.5">
                              <div>{formatBytes(details.filesize)}</div>
                              <div className="text-gray-400">
                                {[details.video_quality, details.audio_quality]
                                  .filter(Boolean)
                                  .join(' · ') || '—'}
                              </div>
                            </div>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${statusPillClass(
                              ep.status
                            )}`}
                          >
                            {ep.status}
                            {isEpActive && ep.progress?.percent != null
                              ? ` · ${ep.progress.percent}%`
                              : ''}
                          </span>
                          {ep.status === 'failed' && ep.failure_reason && (
                            <div className="mt-1 max-w-xs truncate text-[11px] text-red-300">
                              {ep.failure_reason}
                            </div>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right">
                          {canManage && (
                            <button
                              type="button"
                              disabled={isEpActive}
                              onClick={() =>
                                setPendingEp({
                                  seasonNumber: currentSeason.season_number,
                                  episode: ep,
                                })
                              }
                              className="inline-flex items-center gap-1.5 rounded-md border border-indigo-500/40 bg-indigo-500/15 px-2.5 py-1 text-xs font-semibold text-indigo-200 transition hover:bg-indigo-500/25 disabled:opacity-50"
                            >
                              <ArrowPathIcon className="h-3.5 w-3.5" />
                              <span>
                                {ep.has_file ? 'Grab new release' : 'Grab'}
                              </span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {pendingEp && (
        <GrabDifferentReleaseModal
          show={Boolean(pendingEp)}
          title={
            pendingEp.episode.has_file
              ? 'Grab New Episode Release'
              : 'Grab Episode Release'
          }
          subTitle={`S${String(pendingEp.seasonNumber).padStart(2, '0')}E${String(
            pendingEp.episode.episode_number
          ).padStart(2, '0')} · ${pendingEp.episode.title}`}
          tmdbId={tmdbId}
          seasonNumber={pendingEp.seasonNumber}
          episodeNumber={pendingEp.episode.episode_number}
          isRegrab={pendingEp.episode.has_file}
          onCancel={() => setPendingEp(null)}
          onConfirm={handleConfirmEpisodeGrab}
        />
      )}
    </>
  );
};

export default EpisodeOverviewModal;
