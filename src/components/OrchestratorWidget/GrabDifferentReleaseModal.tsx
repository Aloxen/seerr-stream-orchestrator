import OrchestratorOptionsSection from './OrchestratorOptionsSection';
import type { BlacklistSummary, OrchestratorRequestOptions } from './types';
import Modal from '@app/components/Common/Modal';
import useToasts from '@app/hooks/useToasts';
import { Permission, useUser } from '@app/hooks/useUser';
import { clearBlacklist } from '@app/utils/orchestratorActions';
import { Transition } from '@headlessui/react';
import axios from 'axios';
import { useState } from 'react';
import useSWR from 'swr';

interface GrabDifferentReleaseModalProps {
  show: boolean;
  title: string;
  subTitle?: string;
  tmdbId: number;
  seasonNumber?: number;
  episodeNumber?: number;
  isRegrab?: boolean;
  onCancel: () => void;
  onConfirm: (options: OrchestratorRequestOptions) => Promise<void>;
}

const GrabDifferentReleaseModal = ({
  show,
  title,
  subTitle,
  tmdbId,
  seasonNumber,
  episodeNumber,
  isRegrab = true,
  onCancel,
  onConfirm,
}: GrabDifferentReleaseModalProps) => {
  const { addToast } = useToasts();
  const { hasPermission } = useUser();
  const [options, setOptions] = useState<OrchestratorRequestOptions>({
    skip_size_check: false,
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isClearing, setIsClearing] = useState(false);

  const queryParams = new URLSearchParams();
  if (seasonNumber !== undefined) {
    queryParams.set('seasonNumber', String(seasonNumber));
  }
  if (episodeNumber !== undefined) {
    queryParams.set('episodeNumber', String(episodeNumber));
  }
  const qs = queryParams.toString();
  const blacklistKey = show
    ? `/api/v1/orchestrator/requests/${tmdbId}/blacklist${qs ? `?${qs}` : ''}`
    : null;

  const { data: blacklist, mutate: mutateBlacklist } =
    useSWR<BlacklistSummary>(blacklistKey, async (url: string) => {
      const resp = await axios.get<BlacklistSummary>(url);
      return resp.data;
    });

  if (!show) {
    return null;
  }

  const handleConfirm = async () => {
    setIsSubmitting(true);
    try {
      await onConfirm(options);
      onCancel();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClearBlacklist = async () => {
    setIsClearing(true);
    try {
      await clearBlacklist(tmdbId, { seasonNumber, episodeNumber });
      await mutateBlacklist();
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
      setIsClearing(false);
    }
  };

  return (
    <Transition
      as="div"
      enter="transition-opacity duration-300"
      enterFrom="opacity-0"
      enterTo="opacity-100"
      leave="transition-opacity duration-300"
      leaveFrom="opacity-100"
      leaveTo="opacity-0"
      show={show}
    >
      <Modal
        title={title}
        subTitle={subTitle}
        backgroundClickable
        onCancel={onCancel}
        onOk={handleConfirm}
        okDisabled={isSubmitting}
        okText={
          isSubmitting
            ? 'Starting…'
            : isRegrab
              ? 'Blacklist & Grab New Release'
              : 'Grab Release'
        }
        okButtonType="primary"
        cancelText="Cancel"
      >
        <p className="text-sm text-gray-300">
          {isRegrab
            ? 'The current release will be blacklisted, removed, and replaced with a new release.'
            : 'Configure orchestrator options before starting the download.'}
        </p>

        <OrchestratorOptionsSection
          options={options}
          onChange={setOptions}
          disabled={isSubmitting}
        />

        {hasPermission(Permission.MANAGE_REQUESTS) &&
          blacklist &&
          blacklist.count > 0 && (
            <div className="mt-4 flex items-center justify-between rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              <span>
                {blacklist.count} blacklisted release
                {blacklist.count === 1 ? '' : 's'} stored.
              </span>
              <button
                type="button"
                disabled={isClearing || isSubmitting}
                onClick={handleClearBlacklist}
                className="rounded border border-amber-400/40 bg-amber-500/20 px-2.5 py-1 font-semibold text-amber-100 transition hover:bg-amber-500/30 disabled:opacity-50"
              >
                {isClearing ? 'Clearing…' : 'Clear blacklist'}
              </button>
            </div>
          )}
      </Modal>
    </Transition>
  );
};

export default GrabDifferentReleaseModal;
