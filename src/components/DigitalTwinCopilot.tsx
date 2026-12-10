import React, { useState } from 'react';
import { Bot, CheckCircle2, Cpu, Send, Sparkles } from 'lucide-react';
import {
  answerCopilotQuery,
  type CopilotResponse,
  type DigitalTwinComparison,
  type MonteCarloResult,
} from '../engine/monteCarlo';
import type { Facility, IntelligenceSnapshot, Medicine } from '../engine/types';

interface DigitalTwinCopilotProps {
  snapshot: IntelligenceSnapshot;
  monteCarlo: MonteCarloResult[];
  digitalTwin: DigitalTwinComparison;
  facilities: Facility[];
  medicines: Medicine[];
  onApproveTransfer: (proposalId: string) => void;
}

const QUICK_PROMPTS = [
  'Why is Facility A at risk?',
  'Which batches are expiring soon?',
  'What is the best transfer plan?',
];

export const DigitalTwinCopilot: React.FC<DigitalTwinCopilotProps> = ({
  snapshot,
  monteCarlo,
  digitalTwin,
  facilities,
  medicines,
  onApproveTransfer,
}) => {
  const [query, setQuery] = useState('');
  const [response, setResponse] = useState<CopilotResponse>(() =>
    answerCopilotQuery('stockout risk', snapshot, monteCarlo, facilities, medicines)
  );

  const handleAsk = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setResponse(answerCopilotQuery(trimmed, snapshot, monteCarlo, facilities, medicines));
    setQuery('');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* 14-Day Digital Twin Counterfactual */}
      <div className="lg:col-span-6 glass-card glass-card-hover rounded-2xl p-4 flex flex-col justify-between">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-semibold text-white">
              14-Day Digital Twin: Reactive vs. MedSupply AI
            </h3>
          </div>
          <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
            +{digitalTwin.serviceLevelGainPct}% Service Level
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs">
          {/* Reactive Baseline */}
          <div className="rounded-xl bg-rose-950/30 border border-rose-500/25 p-3 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-rose-300">
              Without AI (Reactive)
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Service Level</span>
              <span className="font-bold text-rose-300">{digitalTwin.reactive.serviceLevelPct}%</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Stockout Events</span>
              <span className="font-semibold text-white">{digitalTwin.reactive.stockoutEvents}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Expired Wastage</span>
              <span className="font-semibold text-amber-300">
                {digitalTwin.reactive.expiredUnits} units (${digitalTwin.reactive.wastageCostUsd})
              </span>
            </div>
          </div>

          {/* Proactive AI */}
          <div className="rounded-xl bg-emerald-950/30 border border-emerald-500/30 p-3 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
              With MedSupply AI
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Service Level</span>
              <span className="font-bold text-emerald-300">{digitalTwin.proactiveAI.serviceLevelPct}%</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Stockout Events</span>
              <span className="font-semibold text-white">{digitalTwin.proactiveAI.stockoutEvents}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Net Savings</span>
              <span className="font-bold text-cyan-300">${digitalTwin.netSavingsUsd.toLocaleString()}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive AI Supply Copilot */}
      <div className="lg:col-span-6 glass-card glass-card-hover rounded-2xl p-4 flex flex-col justify-between space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bot className="w-4 h-4 text-sky-400" />
            <h3 className="text-sm font-semibold text-white">Ask MedSupply AI Copilot</h3>
          </div>
          <span className="text-[10px] text-sky-300 flex items-center gap-1">
            <Sparkles className="w-3 h-3" /> Monte Carlo (400 runs)
          </span>
        </div>

        {/* Response Card */}
        <div className="rounded-xl bg-slate-900/75 border border-sky-500/20 p-3 text-xs space-y-2">
          <p className="text-slate-100 font-medium leading-relaxed">{response.answer}</p>
          {response.highlights.length > 0 && (
            <ul className="space-y-1 text-[11px] text-sky-200/90 list-disc list-inside">
              {response.highlights.map((h, i) => (
                <li key={i}>{h}</li>
              ))}
            </ul>
          )}
          {response.actionProposalId && (
            <button
              onClick={() => onApproveTransfer(response.actionProposalId!)}
              className="mt-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" /> Execute Recommended Transfer
            </button>
          )}
        </div>

        {/* Quick Prompts + Input */}
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((qp) => (
              <button
                key={qp}
                onClick={() => handleAsk(qp)}
                className="text-[10px] px-2.5 py-1 rounded-full bg-slate-800/90 hover:bg-sky-600/30 border border-sky-500/20 text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                {qp}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAsk(query);
            }}
            className="flex items-center gap-2"
          >
            <input
              aria-label="Ask MedSupply AI Copilot"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ask about stockouts, expiry risk, or transfers..."
              className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-sky-400"
            />
            <button
              type="submit"
              aria-label="Send question to AI Copilot"
              className="p-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
