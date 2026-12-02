const STEPS = ['Menu', 'Customize', 'Review', 'Pay'];

export default function ProgressBar({ currentStep }) {
  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-3">
        {STEPS.map((label, i) => {
          const isActive = i <= currentStep;
          const isCurrent = i === currentStep;
          return (
            <span
              key={label}
              className={`font-label-lg transition-colors ${
                isCurrent
                  ? 'text-primary font-bold'
                  : isActive
                    ? 'text-primary'
                    : 'text-on-surface-variant opacity-50'
              }`}
            >
              {label}
            </span>
          );
        })}
      </div>

      <div className="flex gap-1">
        {STEPS.map((_, i) => (
          <div
            key={i}
            className={`h-2 flex-1 rounded-full transition-colors ${
              i <= currentStep ? 'bg-primary' : 'bg-surface-variant'
            }`}
          />
        ))}
      </div>
    </div>
  );
}
