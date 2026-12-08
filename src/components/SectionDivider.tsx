import React from 'react';

interface SectionDividerProps {
  title: string;
  activeCount?: number;
  totalCount?: number;
  onToggleSection?: (enableAll: boolean) => void;
}

export const SectionDivider: React.FC<SectionDividerProps> = ({
  title,
  activeCount,
  totalCount,
  onToggleSection,
}) => {
  const allActive = totalCount !== undefined && totalCount > 0 && activeCount === totalCount;

  return (
    <div className="flex items-center justify-between gap-2 mb-2 mt-1 px-1">
      <div className="flex items-center gap-2 min-w-0">
        <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--dt-text-secondary)] whitespace-nowrap shrink-0">
          {title}
        </span>
        {totalCount !== undefined && totalCount > 0 && activeCount !== undefined && activeCount > 0 && (
          <span
            className="text-[8.5px] font-bold px-1.5 py-0.5 rounded-full bg-[var(--dt-accent-soft)] text-[var(--dt-accent)] leading-none shrink-0"
            title={`${activeCount} of ${totalCount} active`}
          >
            {activeCount}/{totalCount}
          </span>
        )}
      </div>
      <div className="h-px flex-1 bg-[var(--dt-border)]" />
      {onToggleSection && totalCount !== undefined && totalCount > 1 && (
        <button
          type="button"
          onClick={() => onToggleSection(!allActive)}
          className="text-[9px] font-semibold px-1.5 py-0.5 rounded-[5px] text-[var(--dt-text-muted)] hover:text-[var(--dt-text-primary)] hover:bg-[var(--dt-surface-raised)] border border-transparent hover:border-[var(--dt-border)] transition-colors cursor-pointer bg-transparent shrink-0"
          title={allActive ? `Clear all in ${title}` : `Enable all in ${title}`}
        >
          {allActive ? 'Clear' : 'All'}
        </button>
      )}
    </div>
  );
};
