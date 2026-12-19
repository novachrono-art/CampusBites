import { ChevronLeft, ChevronRight } from 'lucide-react';

function getPageNumbers(currentPage, totalPages) {
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }
  const pages = new Set([1, totalPages, currentPage]);
  if (currentPage > 1) pages.add(currentPage - 1);
  if (currentPage < totalPages) pages.add(currentPage + 1);
  return Array.from(pages).sort((a, b) => a - b);
}

export function Pagination({ page = 1, totalPages = 1, onPageChange, className = '' }) {
  if (totalPages <= 1) return null;
  const pages = getPageNumbers(page, totalPages);

  return (
    <nav
      aria-label="Pagination"
      className={`flex items-center justify-center gap-1.5 pt-4 ${className}`}
    >
      <button
        type="button"
        onClick={() => onPageChange?.(page - 1)}
        disabled={page <= 1}
        aria-label="Previous page"
        className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md border border-border bg-surface px-2.5 text-sm text-ink transition-colors hover:bg-surface-subtle disabled:cursor-not-allowed disabled:opacity-45"
      >
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
      </button>

      {pages.map((pageNum, idx) => {
        const prev = pages[idx - 1];
        const showEllipsis = prev && pageNum - prev > 1;
        const isCurrent = pageNum === page;

        return (
          <span key={pageNum} className="inline-flex items-center gap-1.5">
            {showEllipsis && (
              <span className="px-1 text-sm text-ink-subtle" aria-hidden="true">
                …
              </span>
            )}
            <button
              type="button"
              onClick={() => onPageChange?.(pageNum)}
              aria-current={isCurrent ? 'page' : undefined}
              aria-label={`Page ${pageNum}`}
              className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md border text-sm font-medium tabular-nums transition-colors ${
                isCurrent
                  ? 'border-primary bg-primary text-white'
                  : 'border-border bg-surface text-ink hover:bg-surface-subtle'
              }`}
            >
              {pageNum}
            </button>
          </span>
        );
      })}

      <button
        type="button"
        onClick={() => onPageChange?.(page + 1)}
        disabled={page >= totalPages}
        aria-label="Next page"
        className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md border border-border bg-surface px-2.5 text-sm text-ink transition-colors hover:bg-surface-subtle disabled:cursor-not-allowed disabled:opacity-45"
      >
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </button>
    </nav>
  );
}
