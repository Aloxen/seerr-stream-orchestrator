import axios from 'axios';

export async function grabDifferentRelease(
  tmdbId: number,
  mediaId?: number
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

  await axios.post('/api/v1/request', {
    mediaType: 'movie',
    mediaId: tmdbId,
  });

  window.dispatchEvent(new Event('orchestrator:refresh'));
}
