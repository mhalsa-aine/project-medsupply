import React, { useEffect } from 'react';
import { AlertCircle, CheckCircle2, Sparkles, X } from 'lucide-react';
import type { AIDecisionInsight } from '../engine/types';

interface InsightModalProps {
  insight: AIDecisionInsight | null;
  onClose: () => void;
  onExecuteTransfer?: (proposalId: string) => void;
  onOrderProcurement?: (procId: string) => void;
}

export const InsightModal: React.FC<InsightModalProps> = ({
  insight,
  onClose,
  onExecuteTransfer,
  onOrderProcurement,
}) => {
  useEffect(() => {
    if (!insight) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [insight, onClose]);

  if (!insight) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="insight-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="glass-card max-w-lg w-full rounded-2xl p-6 border border-sky-400/30 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-400/35 flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-sky-400" />
            </div>
            <div>
              <span className="text-[10px] uppercase tracking-wider text-sky-300 font-semibold">
                AI Decision Intelligence • {insight.category}
              </span>
              <h3 id="insight-modal-title" className="text-base font-bold text-white">
                {insight.title}
              </h3>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-xl bg-slate-900/70 border border-slate-700/60 p-3.5 space-y-2.5 text-xs">
          <div>
            <div className="text-slate-400 font-medium mb-0.5 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 text-amber-400" /> Why This Occurs
            </div>
            <p className="text-slate-200 leading-relaxed">{insight.whyItOccurs}</p>
          </div>

          <div className="pt-2 border-t border-slate-800">
            <div className="text-slate-400 font-medium mb-1">Affected Facilities</div>
            <div className="flex flex-wrap gap-1.5">
              {insight.affectedFacilities.map((f) => (
                <span
                  key={f}
                  className="px-2.5 py-0.5 rounded-full bg-sky-500/15 border border-sky-500/30 text-sky-200 font-medium"
                >
                  {f}
                </span>
              ))}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-800">
            <div className="text-slate-400 font-medium mb-0.5">Recommended Action</div>
            <p className="text-emerald-300 font-medium">{insight.recommendedAction}</p>
          </div>

          <div className="pt-2 border-t border-slate-800">
            <div className="text-slate-400 font-medium mb-0.5">Expected Impact</div>
            <p className="text-cyan-200">{insight.expectedImpact}</p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            Close
          </button>
          {insight.relatedProposalId && onExecuteTransfer && (
            <button
              onClick={() => {
                onExecuteTransfer(insight.relatedProposalId!);
                onClose();
              }}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" /> Approve & Execute Transfer
            </button>
          )}
          {insight.relatedProcurementId && onOrderProcurement && (
            <button
              onClick={() => {
                onOrderProcurement(insight.relatedProcurementId!);
                onClose();
              }}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" /> Issue Purchase Order
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
