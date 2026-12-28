export type OrchestratorState =
  | 'queued'
  | 'searching'
  | 'probing'
  | 'rd_fetching'
  | 'downloading'
  | 'importing'
  | 'available'
  | 'waiting'
  | 'failed'
  | 'partially_failed'
  | 'dismissed';

export interface OrchestratorRequestOptions {
  skip_size_check: boolean;
}

export interface OrchestratorProgress {
  step: string;
  probe_n: number | null;
  probe_m: number | null;
  valid_candidates?: number | null;
  percent: number | null;
  speed: number | null;
  eta_s: number | null;
  bytes_done?: number | null;
  bytes_total?: number | null;
  seeders?: number | null;
}

export interface OrchestratorDownloadDetails {
  filesize: number | null;
  format: string | null;
  video_quality: string | null;
  audio_quality: string | null;
  language: string | null;
  filename?: string | null;
}

export interface OrchestratorEvent {
  ts: string;
  kind: string;
  message_de: string;
}

export interface OrchestratorRequestSummary {
  tmdb_id: number;
  radarr_id: number;
  title: string;
  year: number | null;
  state: OrchestratorState;
  message_de: string;
  failure_reason?: string | null;
  progress: OrchestratorProgress;
  download_details?: OrchestratorDownloadDetails | null;
  attempts: number;
  next_attempt_at: string | null;
  created_at: string;
  updated_at: string;
  media_type?: 'movie' | 'tv';
  season_number?: number | null;
  download_mode?: 'season_pack' | 'episodes' | null;
  options?: OrchestratorRequestOptions | null;
}

export interface OrchestratorStatusResponse {
  tmdb_id: number;
  radarr_id: number;
  title: string;
  year: number | null;
  state: OrchestratorState;
  message_de: string;
  failure_reason?: string | null;
  progress: OrchestratorProgress;
  download_details?: OrchestratorDownloadDetails | null;
  events: OrchestratorEvent[];
  next_attempt_at: string | null;
  media_type?: 'movie' | 'tv';
  season_number?: number | null;
  download_mode?: 'season_pack' | 'episodes' | null;
  options?: OrchestratorRequestOptions | null;
}

export interface OrchestratorRateLimit {
  available_tokens: number;
  capacity: number;
  rate_per_min: number;
  next_token_in_s: number;
  full_refill_in_s: number;
  full_refill_at: string;
}

export interface OrchestratorAdminSettings {
  enabled: boolean;
  dry_run: boolean;
  reconcile_interval_s: number;
  rd_rate_limit_per_min: number;
  max_parallel_probes: number;
}

export interface BlacklistSummary {
  tmdb_id: number;
  count: number;
  entries: {
    title: string;
    info_hash: string | null;
    size: number | null;
    season_number: number | null;
    episode_number: number | null;
    created_at: string;
  }[];
}

export interface SeriesEpisodeOverview {
  episode_number: number;
  episode_id: number;
  title: string;
  air_date_utc: string | null;
  monitored: boolean;
  has_file: boolean;
  status: string;
  failure_reason?: string | null;
  progress?: Partial<OrchestratorProgress> | null;
  download_details?: OrchestratorDownloadDetails | null;
}

export interface SeriesSeasonOverview {
  season_number: number;
  state: string;
  download_mode: 'season_pack' | 'episodes' | null;
  message_de: string | null;
  failure_reason: string | null;
  progress: Partial<OrchestratorProgress> | null;
  episode_count: number;
  downloaded_count: number;
  episodes: SeriesEpisodeOverview[];
}

export interface SeriesOverviewResponse {
  tmdb_id: number;
  sonarr_id: number;
  tvdb_id: number | null;
  title: string;
  year: number | null;
  default_season: number;
  blacklist_count: number;
  seasons: SeriesSeasonOverview[];
}
