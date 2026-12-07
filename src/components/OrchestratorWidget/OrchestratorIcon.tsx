interface OrchestratorIconProps {
  className?: string;
}

const OrchestratorIcon = ({
  className = 'h-6 w-6',
}: OrchestratorIconProps) => {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeOpacity="0.85"
      />
      <path
        d="M9.75 8.5L15.75 12L9.75 15.5V8.5Z"
        fill="currentColor"
      />
      <circle cx="12" cy="3" r="1.5" fill="currentColor" />
      <circle cx="19.8" cy="16.5" r="1.5" fill="currentColor" />
      <circle cx="4.2" cy="16.5" r="1.5" fill="currentColor" />
    </svg>
  );
};

export default OrchestratorIcon;
