'use client';

interface ProgressBarProps {
  progress: number;
  stage: 'upload' | 'validation' | 'processing' | 'generation' | 'download' | 'complete' | 'error';
  animated?: boolean;
}

export function ProgressBar({ progress, stage, animated = false }: ProgressBarProps) {
  const getStageColor = (currentStage: typeof stage) => {
    switch (currentStage) {
      case 'upload':
        return 'bg-blue-500';
      case 'validation':
        return 'bg-yellow-500';
      case 'processing':
        return 'bg-purple-500';
      case 'generation':
        return 'bg-green-500';
      case 'download':
      case 'complete':
        return 'bg-green-600';
      case 'error':
        return 'bg-red-500';
      default:
        return 'bg-slate-400';
    }
  };

  const getStageLabel = (currentStage: typeof stage) => {
    switch (currentStage) {
      case 'upload':
        return 'Upload';
      case 'validation':
        return 'Validation';
      case 'processing':
        return 'Processing';
      case 'generation':
        return 'Generation';
      case 'download':
        return 'Download';
      case 'complete':
        return 'Complete';
      case 'error':
        return 'Error';
      default:
        return 'Unknown';
    }
  };

  const stages = ['upload', 'validation', 'processing', 'generation', 'download'] as const;
  const currentStageIndex = stages.indexOf(stage as any);

  return (
    <div className="space-y-4">
      {/* Stage Indicators */}
      <div className="flex justify-between items-center">
        {stages.map((stageName, index) => {
          const isActive = index <= currentStageIndex;
          const isCurrent = index === currentStageIndex;
          
          return (
            <div key={stageName} className="flex flex-col items-center flex-1">
              <div className="flex items-center w-full">
                {/* Stage Circle */}
                <div className={`
                  relative w-8 h-8 rounded-lg flex items-center justify-center text-xs font-medium transition-all duration-300
                  ${isActive 
                    ? isCurrent 
                      ? `${getStageColor(stage)} text-white shadow-lg` 
                      : 'bg-green-600 text-white' 
                    : 'bg-black bg-opacity-30 text-muted'
                  }
                `}>
                  {isActive && !isCurrent ? (
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  ) : (
                    <span>{index + 1}</span>
                  )}
                  
                  {/* Loading indicator for current stage */}
                  {isCurrent && animated && (
                    <div className="absolute -inset-1 rounded-lg border-2 border-purple-400 border-t-transparent">
                      <div className="spinner absolute inset-0"></div>
                    </div>
                  )}
                </div>

                {/* Connection Line */}
                {index < stages.length - 1 && (
                  <div className={`
                    flex-1 h-1 mx-2 transition-all duration-300 rounded
                    ${isActive ? 'bg-green-600' : 'bg-black bg-opacity-20'}
                  `}></div>
                )}
              </div>

              {/* Stage Label */}
              <span className={`
                mt-2 text-xs font-medium transition-colors duration-300
                ${isCurrent ? 'text-purple-400' : isActive ? 'text-green-400' : 'text-muted'}
              `}>
                {getStageLabel(stageName)}
              </span>
            </div>
          );
        })}
      </div>

      {/* Progress Bar */}
      <div className="space-y-2">
        <div className="flex justify-between items-center">
          <span className="text-sm font-medium text-primary">
            Progress
          </span>
          <span className="text-sm font-medium text-purple-400">
            {Math.round(progress)}%
          </span>
        </div>
        
        <div className="progress-bar">
          <div
            className={`
              progress-fill
              ${animated ? 'transition-all duration-500' : 'transition-all duration-300'}
            `}
            style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
          >
            {/* Animated shimmer effect */}
            {animated && (
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent animate-slide-right"></div>
            )}
          </div>
        </div>
      </div>

      {/* ETA Display */}
      {animated && stage === 'processing' && (
        <div className="text-center">
          <div className="inline-block bg-black bg-opacity-30 px-4 py-2 rounded border border-yellow-600">
            <p className="text-xs text-yellow-400 font-medium">
              Estimated time remaining: {progress < 50 ? '2-3 minutes' : progress < 80 ? '30-60 seconds' : '10-20 seconds'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}