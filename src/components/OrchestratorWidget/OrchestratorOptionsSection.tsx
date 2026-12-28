import type { OrchestratorRequestOptions } from './types';

interface OrchestratorOptionsSectionProps {
  options: OrchestratorRequestOptions;
  onChange: (next: OrchestratorRequestOptions) => void;
  disabled?: boolean;
}

const OrchestratorOptionsSection = ({
  options,
  onChange,
  disabled = false,
}: OrchestratorOptionsSectionProps) => {
  return (
    <div className="mt-4 rounded-lg border border-gray-700 bg-gray-800/60 p-3">
      <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-300">
        Orchestrator Options
      </div>
      <label className="flex cursor-pointer items-start gap-2.5 text-sm text-gray-200">
        <input
          type="checkbox"
          disabled={disabled}
          checked={options.skip_size_check}
          onChange={(e) =>
            onChange({
              ...options,
              skip_size_check: e.target.checked,
            })
          }
          className="mt-0.5 h-4 w-4 rounded border-gray-600 bg-gray-700 text-indigo-500 focus:ring-indigo-500"
        />
        <span>
          <span className="font-medium">Skip reasonable size check</span>
          <span className="block text-xs text-gray-400">
            Allow releases outside the normal GB/hour budget. Malware/fake file
            extension checks remain active.
          </span>
        </span>
      </label>
    </div>
  );
};

export default OrchestratorOptionsSection;
