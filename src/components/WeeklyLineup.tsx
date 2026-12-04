// src/components/WeeklyLineup.tsx
'use client';

import React, { useState, useMemo } from 'react';
import {
  Search,
  Zap,
  AlertCircle,
  Plus,
  X,
  Trash2,
  HardDrive,
  Calendar,
  ArrowRight,
  ArrowLeft,
} from 'lucide-react';
import {
  Player,
  Position,
  LineupSlot,
  SCORING_LABELS,
  RosterSettings,
  buildLineupSlots,
  isPositionEligibleForSlot,
  isPlayerEligibleForIR,
  isPlayerUnavailableForWeek,
  getPlayerUnavailabilityLabel,
  getEffectiveWeeklyPts,
  LineupAssignment,
} from '@/lib/models';
import { OptimalLineup, solveBestRoster } from '@/lib/analysisEngine';

const POS_BADGE_STYLES: Record<Position, string> = {
  QB: 'bg-purple-950/80 text-purple-300 border-purple-700/50',
  RB: 'bg-emerald-950/80 text-emerald-300 border-emerald-700/50',
  WR: 'bg-blue-950/80 text-blue-300 border-blue-700/50',
  TE: 'bg-amber-950/80 text-amber-300 border-amber-700/50',
  K: 'bg-cyan-950/80 text-cyan-300 border-cyan-700/50',
  'D/ST': 'bg-slate-800 text-slate-300 border-slate-600',
};

function renderStatusBadge(player: Player, currentWeek: number) {
  const label = getPlayerUnavailabilityLabel(player, currentWeek);
  if (!label) return null;

  const isSevere =
    player.byeWeek === currentWeek ||
    ['OUT', 'IR', 'SUSPENDED', 'DOUBTFUL'].includes(player.injuryStatus || '');

  return (
    <span
      className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide border ${
        isSevere
          ? 'bg-rose-950/90 text-rose-300 border-rose-700/70'
          : 'bg-amber-950/90 text-amber-300 border-amber-700/70'
      }`}
    >
      {label}
    </span>
  );
}

interface WeeklyLineupProps {
  allEspnPlayers: Player[];
  starters: { slot: LineupAssignment['slot']; player: Player }[];
  setStarters: React.Dispatch<
    React.SetStateAction<{ slot: LineupAssignment['slot']; player: Player }[]>
  >;
  bench: Player[];
  setBench: React.Dispatch<React.SetStateAction<Player[]>>;
  irPlayers?: Player[];
  setIrPlayers?: React.Dispatch<React.SetStateAction<Player[]>>;
  rosterSettings: RosterSettings;
  onUpdateRosterSettings: (next: RosterSettings) => void;
  isHydrated: boolean;
  onClearRoster: () => void;
}

export default function WeeklyLineup({
  allEspnPlayers,
  starters,
  setStarters,
  bench,
  setBench,
  irPlayers = [],
  setIrPlayers,
  rosterSettings,
  onUpdateRosterSettings,
  isHydrated,
  onClearRoster,
}: WeeklyLineupProps) {
  const [addPlayerSearchQuery, setAddPlayerSearchQuery] = useState('');
  const [rosterFilterQuery, setRosterFilterQuery] = useState('');

  const currentWeek = rosterSettings.currentWeek;
  const maxBenchSpots = Math.max(0, rosterSettings.bench ?? 0);
  const maxIrSpots = Math.max(0, rosterSettings.ir ?? 0);
  const isBenchFull = bench.length >= maxBenchSpots;
  const isIrFull = irPlayers.length >= maxIrSpots;

  const activeSlots = useMemo(
    () => buildLineupSlots(rosterSettings),
    [rosterSettings]
  );

  const currentUserTeamPlayers = useMemo(() => {
    return [...starters.map((s) => s.player), ...bench, ...irPlayers];
  }, [starters, bench, irPlayers]);

  const lineupEvaluation = useMemo(
    () => OptimalLineup(starters, bench, rosterSettings),
    [starters, bench, rosterSettings]
  );

  const espnAddToTeamResults = useMemo(() => {
    const q = addPlayerSearchQuery.toLowerCase().trim();
    if (!q) return [];
    const existingIds = new Set(currentUserTeamPlayers.map((p) => p.id));
    return allEspnPlayers
      .filter(
        (p) =>
          !existingIds.has(p.id) &&
          (p.name.toLowerCase().includes(q) ||
            p.team.toLowerCase().includes(q) ||
            p.position.toLowerCase().includes(q))
      )
      .slice(0, 10);
  }, [addPlayerSearchQuery, allEspnPlayers, currentUserTeamPlayers]);

  const findOpenSlotForPosition = (pos: Position): LineupSlot | null => {
    const filledSlots = new Set(starters.map((s) => s.slot));
    const dedicatedSlot = activeSlots.find(
      (slot) =>
        !filledSlots.has(slot) &&
        !slot.startsWith('FLEX') &&
        !slot.startsWith('SFLX') &&
        isPositionEligibleForSlot(pos, slot)
    );
    if (dedicatedSlot) return dedicatedSlot;

    const flexSlot = activeSlots.find(
      (slot) => !filledSlots.has(slot) && isPositionEligibleForSlot(pos, slot)
    );
    return flexSlot || null;
  };

  const handleAddPlayerToRoster = (
    player: Player,
    destination: 'AUTO_STARTER' | 'BENCH' | 'IR'
  ) => {
    const alreadyRostered = currentUserTeamPlayers.some((p) => p.id === player.id);
    if (alreadyRostered) return;

    if (destination === 'IR') {
      if (!isPlayerEligibleForIR(player) || isIrFull || !setIrPlayers) return;
      setIrPlayers((prev) => (prev.length >= maxIrSpots ? prev : [...prev, player]));
      setAddPlayerSearchQuery('');
      return;
    }

    const unavailable = isPlayerUnavailableForWeek(player, currentWeek);
    if (destination === 'BENCH' || unavailable) {
      if (isBenchFull) return;
      setBench((prev) => (prev.length >= maxBenchSpots ? prev : [...prev, player]));
    } else {
      const targetSlot = findOpenSlotForPosition(player.position);
      if (targetSlot) {
        setStarters((prev) => [...prev, { slot: targetSlot, player }]);
      } else {
        if (isBenchFull) return;
        setBench((prev) => (prev.length >= maxBenchSpots ? prev : [...prev, player]));
      }
    }
    setAddPlayerSearchQuery('');
  };

  const handleMoveBenchToIR = (player: Player) => {
    if (!setIrPlayers || !isPlayerEligibleForIR(player) || isIrFull) return;
    setBench((prev) => prev.filter((p) => p.id !== player.id));
    setIrPlayers((prev) => (prev.length >= maxIrSpots ? prev : [...prev, player]));
  };

  const handleMoveIRToBench = (player: Player) => {
    if (!setIrPlayers || isBenchFull) return;
    setIrPlayers((prev) => prev.filter((p) => p.id !== player.id));
    setBench((prev) => (prev.length >= maxBenchSpots ? prev : [...prev, player]));
  };

  const handleRemoveStarter = (slot: LineupSlot) => {
    setStarters((prev) => prev.filter((s) => s.slot !== slot));
  };

  const handleRemoveFromBench = (playerId: string) => {
    setBench((prev) => prev.filter((p) => p.id !== playerId));
  };

  const handleRemoveFromIR = (playerId: string) => {
    if (!setIrPlayers) return;
    setIrPlayers((prev) => prev.filter((p) => p.id !== playerId));
  };

  const handleOptimizeLineup = () => {
    const activeRosterPool = [...starters.map((s) => s.player), ...bench];
    if (activeRosterPool.length === 0) return;
    const solved = solveBestRoster(activeRosterPool, rosterSettings);
    setStarters(solved.starters);
    setBench(solved.bench.slice(0, maxBenchSpots));
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/80 pb-5">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-2xl font-bold text-white">Weekly Lineup Optimizer</h2>
            {isHydrated && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-medium bg-slate-900 text-slate-400 border border-slate-800">
                <HardDrive className="w-3 h-3 text-emerald-400" />
                Saved to localStorage
              </span>
            )}
          </div>
          <p className="text-sm text-slate-400 mt-1">
            <strong className="text-emerald-400">{SCORING_LABELS[rosterSettings.scoringFormat]}</strong> •{' '}
            Week {currentWeek} • {activeSlots.length} Starters ({rosterSettings.flex} FLEX
            {rosterSettings.superflex > 0 ? `, ${rosterSettings.superflex} SFLX` : ''}
            {maxIrSpots > 0 ? `, ${maxIrSpots} IR` : ''})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-[#0b101e] border border-slate-700/80">
            <Calendar className="w-4 h-4 text-emerald-400" />
            <label htmlFor="week-select" className="text-xs font-semibold text-slate-300">
              NFL Week:
            </label>
            <select
              id="week-select"
              value={currentWeek}
              onChange={(e) =>
                onUpdateRosterSettings({
                  ...rosterSettings,
                  currentWeek: Number(e.target.value),
                })
              }
              className="bg-slate-900 border border-slate-700 text-white font-bold text-xs rounded-lg px-2 py-1 focus:outline-none focus:border-emerald-500 cursor-pointer"
            >
              {Array.from({ length: 18 }, (_, i) => i + 1).map((wk) => (
                <option key={wk} value={wk}>
                  Week {wk}
                </option>
              ))}
            </select>
          </div>

          <div className="text-right mx-2">
            <div className="text-[11px] uppercase tracking-wider text-slate-400">
              Projected Total
            </div>
            <div className="text-3xl font-extrabold text-white">
              {lineupEvaluation.projectedTotal.toFixed(2)}
            </div>
          </div>

          {currentUserTeamPlayers.length > 0 && (
            <button
              onClick={onClearRoster}
              className="flex items-center gap-1.5 px-3.5 py-3 rounded-xl bg-slate-900 hover:bg-rose-950/80 text-slate-300 hover:text-rose-300 border border-slate-800 text-xs font-semibold transition"
            >
              <Trash2 className="w-4 h-4" />
              Clear
            </button>
          )}

          <button
            onClick={handleOptimizeLineup}
            disabled={starters.length + bench.length === 0}
            className="flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-bold text-sm transition shadow-lg shadow-emerald-500/10"
          >
            <Zap className="w-4 h-4 fill-current" />
            Optimize Lineup
          </button>
        </div>
      </div>

      {/* Search & Add Players Bar */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-5 rounded-2xl bg-[#0b101e] border border-slate-800">
        <div className="md:col-span-2 relative">
          <label className="block text-xs font-semibold uppercase tracking-wider text-emerald-400 mb-1.5">
1. Search All {allEspnPlayers.length} ESPN Players &amp; Click to Add to Your Team
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={addPlayerSearchQuery}
              onChange={(e) => setAddPlayerSearchQuery(e.target.value)}
              placeholder="Search any NFL player or D/ST (e.g., Patrick Mahomes, Jahmyr Gibbs, CeeDee Lamb)..."
              className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-[#070b14] border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-500"
            />
            {addPlayerSearchQuery && (
              <button
                onClick={() => setAddPlayerSearchQuery('')}
                className="absolute right-3 top-3 text-slate-500 hover:text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {espnAddToTeamResults.length > 0 && (
            <div className="absolute z-30 mt-1.5 w-full rounded-xl bg-[#0f172a] border border-slate-700 shadow-2xl divide-y divide-slate-800 max-h-80 overflow-y-auto">
              {espnAddToTeamResults.map((p) => {
                const unavailable = isPlayerUnavailableForWeek(p, currentWeek);
                const irEligible = isPlayerEligibleForIR(p);
                const effPts = getEffectiveWeeklyPts(p, currentWeek);
                const hasEligibleStarterSlot =
                  !unavailable && findOpenSlotForPosition(p.position) !== null;
                const canAddToStarter = hasEligibleStarterSlot || !isBenchFull;
                const canAddToBench = !isBenchFull;
                const canAddToIR = irEligible && !isIrFull && Boolean(setIrPlayers);

                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between px-4 py-3 hover:bg-slate-800/80 transition"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                          POS_BADGE_STYLES[p.position]
                        }`}
                      >
                        {p.position}
                      </span>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-white">{p.name}</span>
                          {renderStatusBadge(p, currentWeek)}
                        </div>
                        <div className="text-xs text-slate-400">
                          {p.team} • Bye Wk {p.byeWeek} •{' '}
                          <strong className={unavailable ? 'text-rose-400' : 'text-slate-200'}>
                            {effPts.toFixed(1)} Proj Pts (Wk {currentWeek})
                          </strong>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {!unavailable && (
                        <button
                          disabled={!canAddToStarter}
                          onClick={() => handleAddPlayerToRoster(p, 'AUTO_STARTER')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold transition"
                        >
                          <Plus className="w-3.5 h-3.5" /> Add Starter
                        </button>
                      )}
                      {irEligible && maxIrSpots > 0 && (
                        <button
                          disabled={!canAddToIR}
                          onClick={() => handleAddPlayerToRoster(p, 'IR')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-900/80 hover:bg-rose-800 disabled:opacity-40 disabled:cursor-not-allowed text-rose-200 border border-rose-700/60 text-xs font-bold transition"
                        >
                          <Plus className="w-3.5 h-3.5" /> {isIrFull ? 'IR Full' : 'Add IR'}
                        </button>
                      )}
                      <button
                        disabled={!canAddToBench}
                        onClick={() => handleAddPlayerToRoster(p, 'BENCH')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-slate-200 text-xs font-semibold transition"
                      >
                        <Plus className="w-3.5 h-3.5" /> {isBenchFull ? 'Bench Full' : 'Add Bench'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
2. Filter Your Added Players
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
            <input
              type="text"
              value={rosterFilterQuery}
              onChange={(e) => setRosterFilterQuery(e.target.value)}
              placeholder="Filter added roster..."
              className="w-full pl-10 pr-8 py-2.5 rounded-xl bg-[#070b14] border border-slate-800 text-sm text-white focus:outline-none focus:border-blue-500"
            />
            {rosterFilterQuery && (
              <button
                onClick={() => setRosterFilterQuery('')}
                className="absolute right-3 top-3 text-slate-500 hover:text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Starting Lineup */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-base text-white flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-blue-500" />
              Starting Lineup ({starters.length} / {activeSlots.length} Filled)
            </h3>

            {lineupEvaluation.suboptimalCount > 0 && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium bg-amber-950/70 text-amber-400 border border-amber-700/50">
                <AlertCircle className="w-3.5 h-3.5" />
                {lineupEvaluation.suboptimalCount} Bye / Injury / Suboptimal Alert(s)
              </span>
            )}
          </div>

          <div className="p-4 rounded-2xl bg-[#0b101e] border border-slate-800/90 space-y-2.5">
            {activeSlots.map((slot) => {
              const assigned = lineupEvaluation.starters.find((s) => s.slot === slot);
              const q = rosterFilterQuery.toLowerCase().trim();

              if (
                q &&
                assigned &&
                !assigned.player.name.toLowerCase().includes(q) &&
                !assigned.player.team.toLowerCase().includes(q) &&
                !slot.toLowerCase().includes(q)
              ) {
                return null;
              }

              if (!assigned) {
                return (
                  <div
                    key={slot}
                    className="flex items-center justify-between p-3.5 rounded-xl bg-[#070b14]/50 border border-dashed border-slate-800 text-slate-500"
                  >
                    <div className="flex items-center gap-4">
                      <span className="w-14 py-1.5 rounded-lg text-center font-bold text-xs bg-slate-900 border border-slate-800 text-slate-400">
                        {slot}
                      </span>
                      <span className="text-xs italic">
                        Empty {slot} slot — search above and click &quot;Add Starter&quot;
                      </span>
                    </div>
                    <span className="text-xs font-mono text-slate-600">0.0 PTS</span>
                  </div>
                );
              }

              const effPts = getEffectiveWeeklyPts(assigned.player, currentWeek);
              const isUnavailable = isPlayerUnavailableForWeek(assigned.player, currentWeek);

              return (
                <div
                  key={slot}
                  className={`flex items-center justify-between p-3.5 rounded-xl bg-[#070b14] border ${
                    isUnavailable
                      ? 'border-rose-700/70 bg-rose-950/10'
                      : assigned.isSuboptimal
                      ? 'border-amber-700/60'
                      : 'border-slate-800/90'
                  }`}
                >
                  <div className="flex items-center gap-4">
                    <span
                      className={`w-14 py-1.5 rounded-lg text-center font-bold text-xs border ${
                        POS_BADGE_STYLES[assigned.player.position]
                      }`}
                    >
                      {slot}
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-white text-sm">
                          {assigned.player.name}
                        </span>
                        {renderStatusBadge(assigned.player, currentWeek)}
                        {assigned.isSuboptimal && (
                          <span
                            title={assigned.warningReason || 'Suboptimal start'}
                            className="text-amber-400 flex items-center gap-1 text-xs"
                          >
                            <AlertCircle className="w-4 h-4" />
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {assigned.player.position} - {assigned.player.team} • Bye Wk{' '}
                        {assigned.player.byeWeek}
                        {assigned.warningReason && (
                          <span className="text-amber-400 ml-2 font-medium">
- {assigned.warningReason}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <div
                        className={`font-bold text-base ${
                          isUnavailable ? 'text-rose-400 line-through' : 'text-white'
                        }`}
                      >
                        {effPts.toFixed(1)}
                      </div>
                      <div className="text-[10px] uppercase text-slate-500">Proj Pts</div>
                    </div>
                    <button
                      title="Remove from Starting Lineup"
                      onClick={() => handleRemoveStarter(slot)}
                      className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-500 hover:text-rose-400 transition"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Column: Bench + Injured Reserve (IR) */}
        <div className="space-y-6">
          {/* Bench */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base text-white flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-slate-500" />
                Bench
              </h3>
              <span className="text-xs text-slate-400">
                {bench.length} / {maxBenchSpots} Spots
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-[#0b101e] border border-slate-800/90 space-y-2.5">
              {bench.length === 0 ? (
                <div className="p-8 rounded-xl border border-dashed border-slate-800 text-center space-y-2">
                  <p className="text-xs font-medium text-slate-400">
                    {maxBenchSpots === 0 ? 'Bench is set to 0 spots' : 'No bench players added'}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {maxBenchSpots === 0
                      ? 'Increase Bench Spots in League Settings to add reserve players.'
                      : 'Players on a Bye week or listed as Out/IR are automatically placed on your bench.'}
                  </p>
                </div>
              ) : (
                bench
                  .filter((p) => {
                    const q = rosterFilterQuery.toLowerCase().trim();
                    return (
                      !q ||
                      p.name.toLowerCase().includes(q) ||
                      p.team.toLowerCase().includes(q) ||
                      p.position.toLowerCase().includes(q)
                    );
                  })
                  .map((player) => {
                    const effPts = getEffectiveWeeklyPts(player, currentWeek);
                    const unavailable = isPlayerUnavailableForWeek(player, currentWeek);
                    const canMoveToIR =
                      isPlayerEligibleForIR(player) && maxIrSpots > 0 && Boolean(setIrPlayers);

                    return (
                      <div
                        key={player.id}
                        className="flex items-center justify-between p-3.5 rounded-xl bg-[#070b14] border border-slate-800/90 gap-2"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 font-semibold text-xs shrink-0">
                            Bench
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-white text-sm truncate">
                                {player.name}
                              </span>
                              {renderStatusBadge(player, currentWeek)}
                            </div>
                            <div className="text-xs text-slate-500 mt-0.5">
                              {player.position} - {player.team} • Bye Wk {player.byeWeek}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {canMoveToIR && (
                            <button
                              type="button"
                              disabled={isIrFull}
                              title={
                                isIrFull
                                  ? 'All IR slots are full'
                                  : 'Move eligible player to IR slot'
                              }
                              onClick={() => handleMoveBenchToIR(player)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-950/80 hover:bg-rose-900/90 disabled:opacity-40 disabled:cursor-not-allowed text-rose-300 border border-rose-700/60 text-[11px] font-bold transition"
                            >
                              Move to IR <ArrowRight className="w-3 h-3" />
                            </button>
                          )}
                          <div className="text-right">
                            <div
                              className={`font-bold text-base ${
                                unavailable ? 'text-rose-400' : 'text-white'
                              }`}
                            >
                              {effPts.toFixed(1)}
                            </div>
                            <div className="text-[10px] uppercase text-slate-500">Proj Pts</div>
                          </div>
                          <button
                            title="Remove from Bench"
                            onClick={() => handleRemoveFromBench(player.id)}
                            className="p-1 text-slate-500 hover:text-rose-400 transition"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })
              )}
            </div>
          </div>

          {/* Injured Reserve (IR) */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base text-white flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-rose-500" />
                Injured Reserve (IR)
              </h3>
              <span className="text-xs text-slate-400">
                {irPlayers.length} / {maxIrSpots} Spots
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-[#0b101e] border border-slate-800/90 space-y-2.5">
              {irPlayers.length === 0 ? (
                <div className="p-6 rounded-xl border border-dashed border-slate-800 text-center space-y-1.5">
                  <p className="text-xs font-medium text-slate-400">
                    {maxIrSpots === 0 ? 'IR is set to 0 spots' : 'No players on IR'}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {maxIrSpots === 0
                      ? 'Increase IR Slots in League Settings to stash OUT/IR players off your bench.'
                      : 'Move OUT or IR-designated players from your bench here to open a bench spot.'}
                  </p>
                </div>
              ) : (
                irPlayers
                  .filter((p) => {
                    const q = rosterFilterQuery.toLowerCase().trim();
                    return (
                      !q ||
                      p.name.toLowerCase().includes(q) ||
                      p.team.toLowerCase().includes(q) ||
                      p.position.toLowerCase().includes(q)
                    );
                  })
                  .map((player) => (
                    <div
                      key={player.id}
                      className="flex items-center justify-between p-3.5 rounded-xl bg-[#070b14] border border-rose-900/40 gap-2"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="px-2.5 py-1.5 rounded-lg bg-rose-950/70 border border-rose-800/60 text-rose-300 font-bold text-xs shrink-0">
                          IR
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-white text-sm truncate">
                              {player.name}
                            </span>
                            {renderStatusBadge(player, currentWeek)}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {player.position} - {player.team} • Bye Wk {player.byeWeek}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isBenchFull}
                          title={
                            isBenchFull
                              ? 'Bench is full — free a bench spot first'
                              : 'Move player back to Bench'
                          }
                          onClick={() => handleMoveIRToBench(player)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed text-slate-300 border border-slate-700 text-[11px] font-semibold transition"
                        >
                          <ArrowLeft className="w-3 h-3" /> To Bench
                        </button>
                        <button
                          title="Remove from IR"
                          onClick={() => handleRemoveFromIR(player.id)}
                          className="p-1 text-slate-500 hover:text-rose-400 transition"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}