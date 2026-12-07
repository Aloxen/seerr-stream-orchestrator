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
  | 'dismissed';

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
