// src/components/LeagueSettingsPanel.tsx
'use client';

import React, { useState } from 'react';
import { SlidersHorizontal, Plus, Minus, ChevronDown, ChevronUp } from 'lucide-react';
import {
  RosterSettings,
  DEFAULT_ROSTER_SETTINGS,
  ScoringFormat,
  SCORING_LABELS,
} from '@/lib/models';

interface LeagueSettingsPanelProps {
  rosterSettings: RosterSettings;
  onUpdateRosterSettings: (next: RosterSettings) => void;
}

export default function LeagueSettingsPanel({
  rosterSettings,
  onUpdateRosterSettings,
}: LeagueSettingsPanelProps) {
  const [isOpen, setIsOpen] = useState(false);

  const adjustSetting = (
    key: Exclude<keyof RosterSettings, 'scoringFormat'>,
    delta: number,
    min: number,
    max: number
  ) => {
    const currentVal = rosterSettings[key] ?? 0;
    const nextVal = Math.max(min, Math.min(max, currentVal + delta));
    onUpdateRosterSettings({
      ...rosterSettings,
      [key]: nextVal,
    });
  };

  const handleScoringFormatChange = (format: ScoringFormat) => {
    onUpdateRosterSettings({
      ...rosterSettings,
      scoringFormat: format,
    });
  };

  const settingControls: {
    key: Exclude<keyof RosterSettings, 'scoringFormat' | 'currentWeek'>;
    label: string;
    sub: string;
    min: number;
    max: number;
  }[] = [
    { key: 'numTeams', label: 'League Teams', sub: '4–20 Teams', min: 4, max: 20 },
    { key: 'qb', label: 'QB Slots', sub: 'Quarterback', min: 0, max: 3 },
    { key: 'rb', label: 'RB Slots', sub: 'Running Back', min: 0, max: 4 },
    { key: 'wr', label: 'WR Slots', sub: 'Wide Receiver', min: 0, max: 5 },
    { key: 'te', label: 'TE Slots', sub: 'Tight End', min: 0, max: 3 },
    { key: 'flex', label: 'FLEX Slots', sub: 'RB / WR / TE', min: 0, max: 4 },
    { key: 'superflex', label: 'Superflex', sub: 'QB / RB / WR / TE', min: 0, max: 2 },
    { key: 'k', label: 'Kicker (K)', sub: 'Placekicker', min: 0, max: 2 },
    { key: 'dst', label: 'Team D/ST', sub: 'Defense', min: 0, max: 2 },
    { key: 'bench', label: 'Bench Spots', sub: 'Reserve Slots', min: 0, max: 15 },
    { key: 'ir', label: 'IR Slots', sub: 'Injured Reserve (OUT / IR)', min: 0, max: 5 },
  ];

  const irCount = rosterSettings.ir ?? 0;

  return (
    <div className="max-w-6xl mx-auto mb-6 space-y-3">
      {/* Compact Global Settings Bar Visible on Every Tab */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[#0b101e] border border-slate-800/90">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
          <span className="font-bold text-emerald-400">
            {SCORING_LABELS[rosterSettings.scoringFormat]}
          </span>
          <span className="text-slate-600">•</span>
          <span>{rosterSettings.numTeams} Teams</span>
          <span className="text-slate-600">•</span>
          <span className="text-slate-400">
            {rosterSettings.qb} QB, {rosterSettings.rb} RB, {rosterSettings.wr} WR,{' '}
            {rosterSettings.te} TE, {rosterSettings.flex} FLEX
            {rosterSettings.superflex > 0 ? `, ${rosterSettings.superflex} SFLX` : ''}
            {irCount > 0 ? `, ${irCount} IR` : ''}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
            isOpen
              ? 'bg-blue-600 text-white border-blue-500'
              : 'bg-[#070b14] hover:bg-slate-800 text-slate-200 border-slate-700'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          League Settings
          {isOpen ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {/* Expandable Settings Drawer */}
      {isOpen && (
        <div className="p-5 rounded-2xl bg-[#0b101e] border border-blue-500/40 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-blue-400" />
                Customize Scoring Format, League Size &amp; Starting Slots
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Changes apply immediately across Draft Assistance, Weekly Lineup, and Trade Analyzer.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onUpdateRosterSettings({
                    ...DEFAULT_ROSTER_SETTINGS,
                    scoringFormat: rosterSettings.scoringFormat,
                    currentWeek: rosterSettings.currentWeek,
                  })
                }
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 font-medium transition"
              >
                Standard (1 FLEX)
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateRosterSettings({
                    ...DEFAULT_ROSTER_SETTINGS,
                    scoringFormat: rosterSettings.scoringFormat,
                    currentWeek: rosterSettings.currentWeek,
                    flex: 2,
                  })
                }
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 font-medium transition"
              >
                Double FLEX (2 FLEX)
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateRosterSettings({
                    ...DEFAULT_ROSTER_SETTINGS,
                    scoringFormat: rosterSettings.scoringFormat,
                    currentWeek: rosterSettings.currentWeek,
                    wr: 3,
                    flex: 2,
                  })
                }
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 font-medium transition"
              >
                Deep (3 WR + 2 FLEX)
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateRosterSettings({
                    ...DEFAULT_ROSTER_SETTINGS,
                    scoringFormat: rosterSettings.scoringFormat,
                    currentWeek: rosterSettings.currentWeek,
                    superflex: 1,
                  })
                }
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 font-medium transition"
              >
                Superflex (2 QB Eligible)
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 p-3.5 rounded-xl bg-[#070b14] border border-slate-800">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                Reception Scoring Format
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
                Automatically scales RB, WR, and TE weekly and season projections across the entire app.
              </div>
            </div>

            <div className="inline-flex rounded-xl bg-[#0b101e] border border-slate-800 p-1 gap-1">
              {(['STANDARD', 'HALF_PPR', 'PPR'] as ScoringFormat[]).map((fmt) => {
                const isSelected = rosterSettings.scoringFormat === fmt;
                const buttonLabel =
                  fmt === 'STANDARD'
                    ? 'Standard (Non-PPR)'
                    : fmt === 'HALF_PPR'
                    ? 'Half-PPR (0.5)'
                    : 'Full PPR (1.0)';
                return (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => handleScoringFormatChange(fmt)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-bold transition ${
                      isSelected
                        ? 'bg-emerald-500 text-slate-950 shadow'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                    }`}
                  >
                    {buttonLabel}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
            {settingControls.map((ctrl) => {
              const value = rosterSettings[ctrl.key] ?? 0;
              return (
                <div
                  key={ctrl.key}
                  className="p-3 rounded-xl bg-[#070b14] border border-slate-800 flex flex-col justify-between gap-2"
                >
                  <div>
                    <div className="text-xs font-bold text-white">{ctrl.label}</div>
                    <div className="text-[10px] text-slate-500">{ctrl.sub}</div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      aria-label={`Decrease ${ctrl.label}`}
                      onClick={() => adjustSetting(ctrl.key, -1, ctrl.min, ctrl.max)}
                      disabled={value <= ctrl.min}
                      className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 flex items-center justify-center text-slate-200 transition"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="font-mono font-bold text-base text-emerald-400">
                      {value}
                    </span>
                    <button
                      type="button"
                      aria-label={`Increase ${ctrl.label}`}
                      onClick={() => adjustSetting(ctrl.key, 1, ctrl.min, ctrl.max)}
                      disabled={value >= ctrl.max}
                      className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 flex items-center justify-center text-slate-200 transition"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}