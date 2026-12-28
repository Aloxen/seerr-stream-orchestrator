import type { OrchestratorRequestOptions } from '@app/components/OrchestratorWidget/types';
import axios from 'axios';

export async function saveRequestOptions(
  tmdbId: number,
  options: OrchestratorRequestOptions,
  scope?: {
    mediaType?: 'movie' | 'tv';
    seasonNumber?: number;
    episodeNumber?: number;
  }
): Promise<void> {
  await axios.put(`/api/v1/orchestrator/requests/${tmdbId}/options`, {
    media_type: scope?.mediaType ?? 'movie',
    season_number: scope?.seasonNumber ?? null,
    episode_number: scope?.episodeNumber ?? null,
    skip_size_check: options.skip_size_check,
  });
}

export async function clearBlacklist(
  tmdbId: number,
  scope?: {
    seasonNumber?: number;
    episodeNumber?: number;
  }
): Promise<{ deleted_releases: number; deleted_hashes: number }> {
  const params: Record<string, number> = {};
  if (scope?.seasonNumber !== undefined) {
    params.seasonNumber = scope.seasonNumber;
  }
  if (scope?.episodeNumber !== undefined) {
    params.episodeNumber = scope.episodeNumber;
  }
  const resp = await axios.delete<{
    deleted_releases: number;
    deleted_hashes: number;
  }>(`/api/v1/orchestrator/requests/${tmdbId}/blacklist`, { params });
  window.dispatchEvent(new Event('orchestrator:refresh'));
  return resp.data;
}

export async function grabDifferentRelease(
  tmdbId: number,
  mediaId?: number,
  options?: OrchestratorRequestOptions
): Promise<void> {
  await axios.post(`/api/v1/orchestrator/requests/${tmdbId}/blacklist`);

  let targetMediaId = mediaId;
  if (targetMediaId == null) {
    const movieResp = await axios.get<{ mediaInfo?: { id?: number } }>(
      `/api/v1/movie/${tmdbId}`
    );
    targetMediaId = movieResp.data?.mediaInfo?.id;
  }

  if (targetMediaId != null) {
    await axios.delete(`/api/v1/media/${targetMediaId}/file?is4k=false`);
  }

  if (options) {
    await saveRequestOptions(tmdbId, options, { mediaType: 'movie' });
  }

  await axios.post('/api/v1/request', {
    mediaType: 'movie',
    mediaId: tmdbId,
  });

  window.dispatchEvent(new Event('orchestrator:refresh'));
}

export async function triggerSeriesSeasonGrab(
  tmdbId: number,
  seasonNumber: number,
  options?: OrchestratorRequestOptions
): Promise<void> {
  await axios.post(
    `/api/v1/orchestrator/series/${tmdbId}/seasons/${seasonNumber}/grab`,
    options ? { skip_size_check: options.skip_size_check } : {}
  );
  window.dispatchEvent(new Event('orchestrator:refresh'));
}

export async function grabSeriesEpisode(
  tmdbId: number,
  seasonNumber: number,
  episodeNumber: number,
  params: { skip_size_check: boolean; regrab: boolean }
): Promise<void> {
  await axios.post(
    `/api/v1/orchestrator/series/${tmdbId}/seasons/${seasonNumber}/episodes/${episodeNumber}/grab`,
    params
  );
  window.dispatchEvent(new Event('orchestrator:refresh'));
}
