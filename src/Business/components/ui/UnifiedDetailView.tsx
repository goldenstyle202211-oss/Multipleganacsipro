import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, Store } from 'lucide-react';
import { BizButton, StatusBadge } from '@/src/Business/components/ui/Primitives';
import { useBusiness } from '@/src/Business/lib/businessContext';

export interface UnifiedTableColumn<T = any> {
  key: string;
  label: string;
  align?: 'left' | 'right' | 'center';
  render: (row: T, idx: number) => React.ReactNode;
}

export interface UnifiedTotalRow {
  label: string;
  value: React.ReactNode;
  bold?: boolean;
  tone?: 'default' | 'success' | 'danger' | 'warning' | 'primary';
  topDivider?: boolean;
}

export interface UnifiedTimelineEvent {
  id: string;
  timestamp: string;
  title: string;
  subtitle?: string;
  status?: string;
  statusLabel?: string;
  dotTone?: 'neutral' | 'success' | 'warning' | 'danger' | 'primary';
}

export interface UnifiedQuickAction {
  key: string;
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  tone?: 'default' | 'primary' | 'danger' | 'whatsapp';
  disabled?: boolean;
}

export interface UnifiedDetailViewProps<T = any> {
  backLabel: string;
  backTo: string;
  onBack?: () => void;
  title: string;
  status?: string;
  statusLabel?: string;

  // Top-right header actions
  topSecondaryActions?: React.ReactNode;
  topPrimaryAction?: {
    label: string;
    icon?: React.ReactNode;
    onClick: () => void;
    disabled?: boolean;
  };

  // Document card header (left + right)
  documentLabel: string;
  documentNumber: string;
  documentMetaLines?: { label: string; value: React.ReactNode }[];
  documentSecondaryMeta?: string;
  branchSubtitle?: string;

  // Party / Entity Details
  partyTitle?: string;
  partyName?: string;
  partyLines?: React.ReactNode[];
  secondaryPartyTitle?: string;
  secondaryPartyName?: string;
  secondaryPartyLines?: React.ReactNode[];

  // Optional custom content inside document card
  topExtraContent?: React.ReactNode;
  bottomExtraContent?: React.ReactNode;

  // Itemized breakdown table
  tableTitle?: string;
  tableColumns?: UnifiedTableColumn<T>[];
  tableRows?: T[];
  emptyTableText?: string;

  // Right-aligned Totals Box
  totals?: UnifiedTotalRow[];

  // Footer text
  footerNote?: string;

  // Right Column
  timelineTitle?: string;
  timeline: UnifiedTimelineEvent[];
  quickActions: UnifiedQuickAction[];
}

export function useSmartDetailBack(fallbackTo: string) {
  const navigate = useNavigate();
  return () => {
    const idx = typeof window !== 'undefined' ? (window.history.state?.idx as number | undefined) : undefined;
    if (typeof idx === 'number' && idx > 0) {
      navigate(-1);
    } else {
      navigate(fallbackTo);
    }
  };
}

export function UnifiedDetailView<T = any>({
  backLabel,
  backTo,
  onBack,
  title,
  status,
  statusLabel,
  topSecondaryActions,
  topPrimaryAction,
  documentLabel,
  documentNumber,
  documentMetaLines = [],
  documentSecondaryMeta,
  branchSubtitle,
  partyTitle,
  partyName,
  partyLines = [],
  secondaryPartyTitle,
  secondaryPartyName,
  secondaryPartyLines = [],
  topExtraContent,
  bottomExtraContent,
  tableTitle,
  tableColumns = [],
  tableRows = [],
  emptyTableText = 'No itemized lines recorded.',
  totals = [],
  footerNote,
  timelineTitle = 'Activity & Payment Timeline',
  timeline,
  quickActions,
}: UnifiedDetailViewProps<T>) {
  const { app, activeOrg } = useBusiness();
  const handleSmartBack = useSmartDetailBack(backTo);
  const bizProfile = app.state.business;

  const totalToneClass = (tone?: UnifiedTotalRow['tone']) => {
    if (tone === 'success') return 'text-emerald-600 dark:text-emerald-400';
    if (tone === 'danger') return 'text-rose-600 dark:text-rose-400';
    if (tone === 'warning') return 'text-amber-600 dark:text-amber-400';
    if (tone === 'primary') return 'text-primary';
    return 'text-foreground';
  };

  const dotClass = (tone?: UnifiedTimelineEvent['dotTone']) => {
    if (tone === 'success') return 'bg-emerald-500';
    if (tone === 'warning') return 'bg-amber-500';
    if (tone === 'danger') return 'bg-rose-500';
    if (tone === 'primary') return 'bg-primary';
    return 'bg-slate-400 dark:bg-slate-500';
  };

  return (
    <div className="space-y-5">
      {/* Top Action Header */}
      <div className="print:hidden flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack || handleSmartBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-card text-xs font-semibold text-foreground hover:bg-muted/70 transition-colors cursor-pointer shrink-0"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>Back to {backLabel}</span>
          </button>

          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground truncate">
              {title}
            </h1>
            {status && <StatusBadge status={status} label={statusLabel} />}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {topSecondaryActions}
          {topPrimaryAction && (
            <BizButton
              onClick={topPrimaryAction.onClick}
              disabled={topPrimaryAction.disabled}
            >
              {topPrimaryAction.icon}
              {topPrimaryAction.label}
            </BizButton>
          )}
        </div>
      </div>

      {/* Main 2-Column Split */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-6 items-start">
        {/* Left Column: Main Document / Record Card */}
        <div className="rounded-2xl border border-border bg-card shadow-xs p-6 sm:p-8 min-w-0">
          {/* Document Header */}
          <div className="flex flex-col sm:flex-row justify-between gap-6 pb-6 border-b border-border">
            <div className="space-y-3 min-w-0">
              <div className="flex items-center gap-3">
                {bizProfile.logo ? (
                  <img
                    src={bizProfile.logo}
                    alt={activeOrg.name}
                    className="h-11 w-11 rounded-xl object-cover border border-border shrink-0"
                  />
                ) : (
                  <div className="h-11 w-11 rounded-xl bg-orange-50 text-orange-600 dark:bg-orange-950/50 dark:text-orange-400 border border-orange-200/70 dark:border-orange-900/50 flex items-center justify-center shrink-0">
                    <Store className="h-5 w-5" />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-base sm:text-lg font-bold text-foreground truncate">
                    {activeOrg.name}
                  </div>
                  <div className="text-xs text-muted-foreground truncate">
                    {branchSubtitle || activeOrg.tagline || 'Modern Retail & Wholesale ERP'}
                  </div>
                </div>
              </div>

              <div className="text-xs text-muted-foreground space-y-0.5 leading-relaxed">
                {(bizProfile.address || activeOrg.city) && (
                  <div>Address: {bizProfile.address || activeOrg.city}</div>
                )}
                {bizProfile.phone && <div>Phone: {bizProfile.phone}</div>}
                {bizProfile.email && <div>Email: {bizProfile.email}</div>}
                {bizProfile.regNo && <div>Tax ID: {bizProfile.regNo}</div>}
              </div>
            </div>

            <div className="sm:text-right space-y-1.5 shrink-0">
              <div className="text-lg sm:text-xl font-extrabold uppercase tracking-wide text-foreground">
                {documentLabel}
              </div>
              <div className="text-sm font-semibold text-foreground/85 tabular-nums">
                {documentNumber}
              </div>
              {documentMetaLines.length > 0 && (
                <div className="text-xs text-muted-foreground space-y-0.5 pt-1">
                  {documentMetaLines.map((line, i) => (
                    <div key={i}>
                      {line.label}: <span className="font-medium text-foreground">{line.value}</span>
                    </div>
                  ))}
                </div>
              )}
              {status && (
                <div className="pt-1 flex sm:justify-end">
                  <StatusBadge status={status} label={statusLabel} />
                </div>
              )}
              {documentSecondaryMeta && (
                <div className="text-xs text-muted-foreground pt-0.5">{documentSecondaryMeta}</div>
              )}
            </div>
          </div>

          {/* Party / Entity Details Block */}
          {(partyTitle || partyName || secondaryPartyTitle || secondaryPartyName) && (
            <div className="py-5 grid grid-cols-1 sm:grid-cols-2 gap-5">
              {(partyTitle || partyName) && (
                <div className="space-y-1">
                  {partyTitle && (
                    <div className="text-[11px] font-bold uppercase tracking-wider text-foreground">
                      {partyTitle}
                    </div>
                  )}
                  {partyName && (
                    <div className="text-sm font-semibold text-foreground">{partyName}</div>
                  )}
                  {partyLines.length > 0 && (
                    <div className="text-xs text-muted-foreground space-y-0.5 leading-relaxed">
                      {partyLines.map((line, i) => (
                        <div key={i}>{line}</div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {(secondaryPartyTitle || secondaryPartyName) && (
                <div className="space-y-1 sm:text-right">
                  {secondaryPartyTitle && (
                    <div className="text-[11px] font-bold uppercase tracking-wider text-foreground">
                      {secondaryPartyTitle}
                    </div>
                  )}
                  {secondaryPartyName && (
                    <div className="text-sm font-semibold text-foreground">{secondaryPartyName}</div>
                  )}
                  {secondaryPartyLines.length > 0 && (
                    <div className="text-xs text-muted-foreground space-y-0.5 leading-relaxed">
                      {secondaryPartyLines.map((line, i) => (
                        <div key={i}>{line}</div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Optional Top Extra Content */}
          {topExtraContent && <div className="pb-5">{topExtraContent}</div>}

          {/* Itemized Breakdown Table */}
          {tableColumns.length > 0 && (
            <div className="space-y-2.5">
              {tableTitle && (
                <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  {tableTitle}
                </div>
              )}
              <div className="overflow-x-auto rounded-xl border border-border/80">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-muted/45 border-b border-border text-xs font-bold text-foreground">
                      {tableColumns.map((col) => (
                        <th
                          key={col.key}
                          className={`px-4 py-2.5 whitespace-nowrap ${
                            col.align === 'right'
                              ? 'text-right'
                              : col.align === 'center'
                              ? 'text-center'
                              : 'text-left'
                          }`}
                        >
                          {col.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {tableRows.length > 0 ? (
                      tableRows.map((row, idx) => (
                        <tr key={idx} className="hover:bg-muted/20">
                          {tableColumns.map((col) => (
                            <td
                              key={col.key}
                              className={`px-4 py-3 text-[13px] text-foreground ${
                                col.align === 'right'
                                  ? 'text-right tabular-nums'
                                  : col.align === 'center'
                                  ? 'text-center'
                                  : 'text-left'
                              }`}
                            >
                              {col.render(row, idx)}
                            </td>
                          ))}
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td
                          colSpan={tableColumns.length}
                          className="px-4 py-6 text-center text-xs text-muted-foreground"
                        >
                          {emptyTableText}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Right-Aligned Totals Box */}
          {totals.length > 0 && (
            <div className="flex justify-end pt-5">
              <div className="w-full sm:w-72 space-y-2 text-sm">
                {totals.map((row, idx) => (
                  <div
                    key={idx}
                    className={`flex items-center justify-between gap-4 ${
                      row.topDivider ? 'pt-2 border-t border-border' : ''
                    } ${row.bold ? 'font-bold' : 'font-medium'}`}
                  >
                    <span className={row.bold ? 'text-foreground' : 'text-muted-foreground'}>
                      {row.label}
                    </span>
                    <span className={`tabular-nums ${totalToneClass(row.tone)}`}>{row.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Optional Bottom Extra Content */}
          {bottomExtraContent && <div className="pt-5">{bottomExtraContent}</div>}

          {/* Footer Note */}
          <div className="pt-6 mt-6 border-t border-border text-center text-xs text-muted-foreground">
            {footerNote || bizProfile.receiptFooter || `Thank you for doing business with ${activeOrg.name}!`}
          </div>
        </div>

        {/* Right Column: Context & Actions */}
        <div className="print:hidden space-y-5 lg:sticky lg:top-20 min-w-0">
          {/* Card 1: Activity / Payment / Audit Timeline */}
          <div className="rounded-2xl border border-border bg-card shadow-xs p-5 space-y-4">
            <h2 className="text-[15px] font-bold text-foreground">{timelineTitle}</h2>
            {timeline.length > 0 ? (
              <div className="relative pl-5 space-y-5 before:absolute before:left-[4px] before:top-2 before:bottom-2 before:w-px before:bg-border">
                {timeline.map((ev) => (
                  <div key={ev.id} className="relative space-y-1">
                    <span
                      className={`absolute -left-5 top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-card ${dotClass(
                        ev.dotTone
                      )}`}
                    />
                    <div className="text-xs text-muted-foreground">{ev.timestamp}</div>
                    <div className="text-[13px] font-semibold text-foreground leading-snug">
                      {ev.title}
                    </div>
                    {ev.subtitle && (
                      <div className="text-xs text-muted-foreground leading-snug">{ev.subtitle}</div>
                    )}
                    {ev.status && (
                      <div className="pt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                        <span>Status:</span>
                        <StatusBadge status={ev.status} label={ev.statusLabel} />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-xs text-muted-foreground py-2">No timeline events recorded yet.</div>
            )}
          </div>

          {/* Card 2: Quick Actions */}
          <div className="rounded-2xl border border-border bg-card shadow-xs p-5 space-y-3">
            <h2 className="text-[15px] font-bold text-foreground">Quick Actions</h2>
            <div className="space-y-2">
              {quickActions.map((act) => (
                <button
                  key={act.key}
                  type="button"
                  disabled={act.disabled}
                  onClick={act.onClick}
                  className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border text-xs sm:text-[13px] font-medium transition-colors text-left cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                    act.tone === 'danger'
                      ? 'border-rose-200 dark:border-rose-900/60 bg-background text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30'
                      : act.tone === 'whatsapp'
                      ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/75 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100/80 dark:hover:bg-emerald-950/50'
                      : act.tone === 'primary'
                      ? 'border-primary/40 bg-primary/5 text-primary hover:bg-primary/10'
                      : 'border-border bg-background text-foreground hover:bg-muted/60'
                  }`}
                >
                  <span className="shrink-0 opacity-80">{act.icon}</span>
                  <span className="truncate">{act.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
