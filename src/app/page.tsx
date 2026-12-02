// src/app/page.tsx
'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Player,
  Position,
  LineupAssignment,
  RosterSettings,
  DEFAULT_ROSTER_SETTINGS,
  buildLineupSlots,
  isPositionEligibleForSlot,
  scalePlayerForScoring,
} from '@/lib/models';
import { INITIAL_PLAYER_POOL } from '@/lib/cacheStore';
import { fetchEspnPlayers } from '@/lib/espnClient';
import { solveBestRoster } from '@/lib/analysisEngine';
import Sidebar, { ActiveTab } from '@/components/Sidebar';
import DraftAssistant from '@/components/DraftAssistant';
import WeeklyLineup from '@/components/WeeklyLineup';
import TradeAnalyzer from '@/components/TradeAnalyzer';
import LeagueSettingsPanel from '@/components/LeagueSettingsPanel';

const STORAGE_KEYS = {
  STARTERS: 'ffa_lineup_starters_v1',
  BENCH: 'ffa_lineup_bench_v1',
  DRAFT_SLOT: 'ffa_draft_slot_v1',
  DRAFTED_IDS: 'ffa_drafted_ids_v1',
  USER_DRAFT_PICKS: 'ffa_user_draft_picks_v1',
  ROSTER_SETTINGS: 'ffa_roster_settings_v1',
  REFRESH_HISTORY: 'ffa_refresh_timestamps_v1',
};

const MAX_REFRESHES_PER_HOUR = 3;
const REFRESH_WINDOW_MS = 60 * 60 * 1000;
const COOLDOWN_MS = 60 * 1000;

export default function FFAAnalyzerApp() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('lineup');

  const [rawEspnPlayers, setRawEspnPlayers] = useState<Player[]>(INITIAL_PLAYER_POOL);
  const [apiSource, setApiSource] = useState<string>('Loading...');
  const [isLoadingApi, setIsLoadingApi] = useState<boolean>(true);

  const [rosterSettings, setRosterSettings] = useState<RosterSettings>(DEFAULT_ROSTER_SETTINGS);
  const scoringFormatRef = useRef(rosterSettings.scoringFormat);
  scoringFormatRef.current = rosterSettings.scoringFormat;

  const [draftPickSlot, setDraftPickSlot] = useState<number>(1);
  const [draftedIds, setDraftedIds] = useState<Set<string>>(new Set());
  const [userDraftPicks, setUserDraftPicks] = useState<Player[]>([]);
  const [draftLimitNotice, setDraftLimitNotice] = useState<string | null>(null);

  const [starters, setStarters] = useState<{ slot: LineupAssignment['slot']; player: Player }[]>([]);
  const [bench, setBench] = useState<Player[]>([]);
  const [isHydrated, setIsHydrated] = useState<boolean>(false);

  // [DEMO-6] Loads ESPN player data and syncs updated projections and statuses onto saved rosters.
  const loadEspnData = useCallback(async (forceRefresh = false) => {
    setIsLoadingApi(true);
    const { players, source, currentWeek } = await fetchEspnPlayers(2026, forceRefresh);
    setRawEspnPlayers(players);
    setApiSource(`${source} (${players.length})`);
    setIsLoadingApi(false);

    const playerById = new Map<string, Player>(players.map((p) => [p.id, p]));
    const playerByName = new Map<string, Player>(
      players.map((p) => [p.name.toLowerCase(), p])
    );
    const activeScoringFormat = scoringFormatRef.current;

    setStarters((prev) =>
      prev.map((s) => {
        const rawFresh =
          playerById.get(s.player.id) || playerByName.get(s.player.name.toLowerCase());
        if (!rawFresh) return s;
        const fresh = scalePlayerForScoring(rawFresh, activeScoringFormat);
        return {
          ...s,
          player: {
            ...s.player,
            ...fresh,
          },
        };
      })
    );

    setBench((prev) =>
      prev.map((p) => {
        const rawFresh =
          playerById.get(p.id) || playerByName.get(p.name.toLowerCase());
        if (!rawFresh) return p;
        const fresh = scalePlayerForScoring(rawFresh, activeScoringFormat);
        return {
          ...p,
          ...fresh,
        };
      })
    );

    setUserDraftPicks((prev) =>
      prev.map((p) => {
        const rawFresh =
          playerById.get(p.id) || playerByName.get(p.name.toLowerCase());
        if (!rawFresh) return p;
        const fresh = scalePlayerForScoring(rawFresh, activeScoringFormat);
        return {
          ...p,
          ...fresh,
        };
      })
    );

    if (currentWeek) {
      setRosterSettings((prev) => ({ ...prev, currentWeek }));
    }
  }, []);

  // [DEMO-7] Enforces a 60-second cooldown and 3-per-hour limit on live ESPN refreshes.
  const handleSilentRefreshEspn = useCallback(() => {
    const now = Date.now();
    let allowLivePull = true;

    try {
      const rawHistory = window.localStorage.getItem(STORAGE_KEYS.REFRESH_HISTORY);
      const parsed: number[] = rawHistory ? JSON.parse(rawHistory) : [];
      const validRecent = Array.isArray(parsed)
        ? parsed.filter((ts) => now - ts < REFRESH_WINDOW_MS)
        : [];
      const lastTs = validRecent[validRecent.length - 1] || 0;

      if (validRecent.length >= MAX_REFRESHES_PER_HOUR || now - lastTs < COOLDOWN_MS) {
        allowLivePull = false;
      } else {
        window.localStorage.setItem(
          STORAGE_KEYS.REFRESH_HISTORY,
          JSON.stringify([...validRecent, now])
        );
      }
    } catch {
      allowLivePull = false;
    }

    loadEspnData(allowLivePull);
  }, [loadEspnData]);

  useEffect(() => {
    loadEspnData(false);
  }, [loadEspnData]);

  const allEspnPlayers = useMemo(() => {
    return rawEspnPlayers.map((p) => scalePlayerForScoring(p, rosterSettings.scoringFormat));
  }, [rawEspnPlayers, rosterSettings.scoringFormat]);

  useEffect(() => {
    try {
      const savedStarters = window.localStorage.getItem(STORAGE_KEYS.STARTERS);
      const savedBench = window.localStorage.getItem(STORAGE_KEYS.BENCH);
      const savedDraftSlot = window.localStorage.getItem(STORAGE_KEYS.DRAFT_SLOT);
      const savedDraftedIds = window.localStorage.getItem(STORAGE_KEYS.DRAFTED_IDS);
      const savedUserPicks = window.localStorage.getItem(STORAGE_KEYS.USER_DRAFT_PICKS);
      const savedSettings = window.localStorage.getItem(STORAGE_KEYS.ROSTER_SETTINGS);

      let activeFormat = DEFAULT_ROSTER_SETTINGS.scoringFormat;
      if (savedSettings) {
        const parsedSettings = JSON.parse(savedSettings);
        const merged = { ...DEFAULT_ROSTER_SETTINGS, ...parsedSettings };
        activeFormat = merged.scoringFormat;
        setRosterSettings(merged);
      }
      if (savedStarters) {
        const parsedStarters = JSON.parse(savedStarters);
        if (Array.isArray(parsedStarters)) {
          setStarters(
            parsedStarters.map((s) => ({
              ...s,
              player: scalePlayerForScoring(s.player, activeFormat),
            }))
          );
        }
      }
      if (savedBench) {
        const parsedBench = JSON.parse(savedBench);
        if (Array.isArray(parsedBench)) {
          setBench(parsedBench.map((p) => scalePlayerForScoring(p, activeFormat)));
        }
      }
      if (savedDraftSlot) {
        const slotNum = Number(savedDraftSlot);
        if (slotNum >= 1 && slotNum <= 20) setDraftPickSlot(slotNum);
      }
      if (savedDraftedIds) {
        const parsedIds = JSON.parse(savedDraftedIds);
        if (Array.isArray(parsedIds)) {
          setDraftedIds(new Set(parsedIds));
        }
      }
      if (savedUserPicks) {
        const parsedPicks = JSON.parse(savedUserPicks);
        if (Array.isArray(parsedPicks)) {
          setUserDraftPicks(parsedPicks.map((p) => scalePlayerForScoring(p, activeFormat)));
        }
      }
    } catch (err) {
      console.error('Failed to load state from localStorage:', err);
    } finally {
      setIsHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEYS.STARTERS, JSON.stringify(starters));
      window.localStorage.setItem(STORAGE_KEYS.BENCH, JSON.stringify(bench));
      window.localStorage.setItem(STORAGE_KEYS.DRAFT_SLOT, String(draftPickSlot));
      window.localStorage.setItem(STORAGE_KEYS.DRAFTED_IDS, JSON.stringify(Array.from(draftedIds)));
      window.localStorage.setItem(STORAGE_KEYS.USER_DRAFT_PICKS, JSON.stringify(userDraftPicks));
      window.localStorage.setItem(STORAGE_KEYS.ROSTER_SETTINGS, JSON.stringify(rosterSettings));
    } catch (err) {
      console.error('Failed to save state to localStorage:', err);
    }
  }, [starters, bench, draftPickSlot, draftedIds, userDraftPicks, rosterSettings, isHydrated]);

  const currentUserTeamPlayers = useMemo(() => {
    return [...starters.map((s) => s.player), ...bench];
  }, [starters, bench]);

  // [DEMO-8] Updates scoring format and roster slots across all tabs and rescales saved players.
  const handleUpdateRosterSettings = (nextSettings: RosterSettings) => {
    const formatChanged = nextSettings.scoringFormat !== rosterSettings.scoringFormat;
    setRosterSettings(nextSettings);
    setDraftLimitNotice(null);

    if (draftPickSlot > nextSettings.numTeams) {
      setDraftPickSlot(nextSettings.numTeams);
    }

    const validSlotSet = new Set(buildLineupSlots(nextSettings));
    const keptStarters: { slot: LineupAssignment['slot']; player: Player }[] = [];
    const displacedToBench: Player[] = [];

    starters.forEach((s) => {
      const scaledPlayer = formatChanged
        ? scalePlayerForScoring(s.player, nextSettings.scoringFormat)
        : s.player;

      if (validSlotSet.has(s.slot)) {
        keptStarters.push({ slot: s.slot, player: scaledPlayer });
      } else {
        displacedToBench.push(scaledPlayer);
      }
    });

    setStarters(keptStarters);
    setBench((prev) => {
      const scaledBench = formatChanged
        ? prev.map((p) => scalePlayerForScoring(p, nextSettings.scoringFormat))
        : prev;
      return [...scaledBench, ...displacedToBench];
    });

    if (formatChanged) {
      setUserDraftPicks((prev) =>
        prev.map((p) => scalePlayerForScoring(p, nextSettings.scoringFormat))
      );
    }
  };

  // [DEMO-10] Adds drafted user picks to open starter or bench slots while enforcing roster limits.
  const handleDraftPlayer = (player: Player, byUser: boolean) => {
    // Tracking picks made by other teams is always allowed
    if (!byUser) {
      setDraftedIds((prev) => new Set(prev).add(player.id));
      return;
    }

    const activeSlots = buildLineupSlots(rosterSettings);
    const totalRosterLimit = activeSlots.length + rosterSettings.bench;

    if (currentUserTeamPlayers.length >= totalRosterLimit) {
      setDraftLimitNotice(
        `Roster limit reached (${currentUserTeamPlayers.length}/${totalRosterLimit} players). Clear your roster or reset the draft to add more.`
      );
      return;
    }

    const scaledPlayer = scalePlayerForScoring(player, rosterSettings.scoringFormat);

    const alreadyOnTeam =
      starters.some((s) => s.player.id === scaledPlayer.id) ||
      bench.some((p) => p.id === scaledPlayer.id);
    if (alreadyOnTeam) return;

    const filledSlots = new Set(starters.map((s) => s.slot));

    const dedicatedSlot = activeSlots.find(
      (slot) =>
        !filledSlots.has(slot) &&
        !slot.startsWith('FLEX') &&
        !slot.startsWith('SFLX') &&
        isPositionEligibleForSlot(scaledPlayer.position, slot)
    );

    const targetSlot =
      dedicatedSlot ||
      activeSlots.find(
        (slot) =>
          !filledSlots.has(slot) &&
          isPositionEligibleForSlot(scaledPlayer.position, slot)
      );

    // Block adding extra bench-only positions once all bench spots are full so required starter slots stay open
    if (!targetSlot && bench.length >= rosterSettings.bench) {
      const openStarterNames = activeSlots.filter((slot) => !filledSlots.has(slot));
      setDraftLimitNotice(
        `All ${scaledPlayer.position}-eligible starting slots and bench spots (${bench.length}/${rosterSettings.bench}) are full. Fill your remaining starting slots (${openStarterNames.join(', ')}) first.`
      );
      return;
    }

    setDraftLimitNotice(null);
    setDraftedIds((prev) => new Set(prev).add(scaledPlayer.id));
    setUserDraftPicks((prev) =>
      prev.some((p) => p.id === scaledPlayer.id) ? prev : [...prev, scaledPlayer]
    );

    if (targetSlot) {
      setStarters((prev) => [...prev, { slot: targetSlot, player: scaledPlayer }]);
    } else {
      setBench((prev) => [...prev, scaledPlayer]);
    }
  };

  // [DEMO-11] Resets the draft board and draft class.
  const handleResetDraft = () => {
    setDraftedIds(new Set());
    setUserDraftPicks([]);
    setDraftLimitNotice(null);
    try {
      window.localStorage.removeItem(STORAGE_KEYS.DRAFTED_IDS);
      window.localStorage.removeItem(STORAGE_KEYS.USER_DRAFT_PICKS);
    } catch {
      // Ignore storage errors
    }
  };

  const handleClearRoster = () => {
    setStarters([]);
    setBench([]);
    setDraftLimitNotice(null);
    try {
      window.localStorage.removeItem(STORAGE_KEYS.STARTERS);
      window.localStorage.removeItem(STORAGE_KEYS.BENCH);
    } catch {
      // Ignore storage errors
    }
  };

  // [DEMO-9] Swaps traded players on the user's roster and auto-optimizes the new lineup.
  const handleApplyTradeToRoster = (sendPlayers: Player[], receivePlayers: Player[]) => {
    const sendIds = new Set(sendPlayers.map((p) => p.id));
    const remainingRoster = currentUserTeamPlayers.filter((p) => !sendIds.has(p.id));
    const updatedRoster = [...remainingRoster, ...receivePlayers];
    const solved = solveBestRoster(updatedRoster, rosterSettings);
    setStarters(solved.starters);
    setBench(solved.bench);
  };

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100 flex font-sans">
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        rosterCount={currentUserTeamPlayers.length}
        isHydrated={isHydrated}
        isLoadingApi={isLoadingApi}
        apiSource={apiSource}
        onRefreshEspn={handleSilentRefreshEspn}
      />

      <main className="flex-1 p-8 overflow-y-auto">
        <LeagueSettingsPanel
          rosterSettings={rosterSettings}
          onUpdateRosterSettings={handleUpdateRosterSettings}
        />

        {activeTab === 'draft' && (
          <DraftAssistant
            allEspnPlayers={allEspnPlayers}
            draftPickSlot={draftPickSlot}
            setDraftPickSlot={setDraftPickSlot}
            rosterSettings={rosterSettings}
            draftedIds={draftedIds}
            userDraftPicks={userDraftPicks}
            starters={starters}
            bench={bench}
            draftLimitNotice={draftLimitNotice}
            onDraftPlayer={handleDraftPlayer}
            onResetDraft={handleResetDraft}
          />
        )}

        {activeTab === 'lineup' && (
          <WeeklyLineup
            allEspnPlayers={allEspnPlayers}
            starters={starters}
            setStarters={setStarters}
            bench={bench}
            setBench={setBench}
            rosterSettings={rosterSettings}
            onUpdateRosterSettings={handleUpdateRosterSettings}
            isHydrated={isHydrated}
            onClearRoster={handleClearRoster}
          />
        )}

        {activeTab === 'trade' && (
          <TradeAnalyzer
            allEspnPlayers={allEspnPlayers}
            currentUserTeamPlayers={currentUserTeamPlayers}
            rosterSettings={rosterSettings}
            onApplyTradeToRoster={handleApplyTradeToRoster}
            onGoToLineup={() => setActiveTab('lineup')}
          />
        )}
      </main>
    </div>
  );
}