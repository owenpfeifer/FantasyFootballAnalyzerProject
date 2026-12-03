import React from 'react';
import { render, screen, within, fireEvent } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import DraftAssistant from '@/components/DraftAssistant';
import FFAAnalyzerApp from '@/app/page';
import { Player, DEFAULT_ROSTER_SETTINGS, buildLineupSlots } from '@/lib/models';

const MOCK_DRAFT_POOL: Player[] = [
  {
    id: 'rb-gibbs',
    name: 'Jahmyr Gibbs',
    position: 'RB',
    team: 'DET',
    opponent: 'vs GB',
    byeWeek: 6,
    injuryStatus: 'ACTIVE',
    adp: 1.5,
    tier: 1,
    seasonProjPts: 345.0,
    weeklyProjPts: 20.3,
    avgPts: 20.3,
  },
  {
    id: 'wr-lamb',
    name: 'CeeDee Lamb',
    position: 'WR',
    team: 'DAL',
    opponent: '@ PHI',
    byeWeek: 7,
    injuryStatus: 'ACTIVE',
    adp: 2.2,
    tier: 1,
    seasonProjPts: 338.0,
    weeklyProjPts: 19.9,
    avgPts: 19.9,
  },
  {
    id: 'qb-allen',
    name: 'Josh Allen',
    position: 'QB',
    team: 'BUF',
    opponent: 'vs MIA',
    byeWeek: 12,
    injuryStatus: 'ACTIVE',
    adp: 18.0,
    tier: 1,
    seasonProjPts: 390.0,
    weeklyProjPts: 22.9,
    avgPts: 22.9,
  },
  {
    id: 'k-shrader',
    name: 'Spencer Shrader',
    position: 'K',
    team: 'IND',
    opponent: 'vs TEN',
    byeWeek: 14,
    injuryStatus: 'ACTIVE',
    adp: 140.0,
    tier: 4,
    seasonProjPts: 165.0,
    weeklyProjPts: 9.7,
    avgPts: 9.7,
  },
];

describe('DraftAssistant Component Tests', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('Scenario 1: ranks elite Round 1 skill players at Pick 1.01 and gates Kickers out of early picks', () => {
    render(
      <DraftAssistant
        allEspnPlayers={MOCK_DRAFT_POOL}
        draftPickSlot={1}
        setDraftPickSlot={vi.fn()}
        rosterSettings={DEFAULT_ROSTER_SETTINGS}
      />
    );

    expect(screen.getByText(/Optimal Picks for Pick 1\.01/i)).toBeInTheDocument();
    const optimalButtons = screen.getAllByRole('button', { name: /^Draft$/i });
    expect(optimalButtons.length).toBe(2);
    expect(screen.getAllByText('Jahmyr Gibbs').length).toBeGreaterThan(0);
    expect(screen.getAllByText('CeeDee Lamb').length).toBeGreaterThan(0);
    expect(screen.queryByText(/Highest VORP Available • \+.* vs next K/i)).not.toBeInTheDocument();
  });

  it('Scenario 2: auto-adds user-drafted picks to Weekly Lineup and persists draft state across tab switches', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        source: 'ESPN Live API',
        currentWeek: 13,
        count: MOCK_DRAFT_POOL.length,
        players: MOCK_DRAFT_POOL,
      }),
    } as Response);

    render(<FFAAnalyzerApp />);

    // Navigate to Draft Assistance
    fireEvent.click(await screen.findByRole('button', { name: /Draft Assistance/i }));
    expect(await screen.findByText(/Live Draft Assistant/i)).toBeInTheDocument();

    // Draft the top recommended pick (Jahmyr Gibbs)
    const draftButtons = screen.getAllByRole('button', { name: /^Draft$/i });
    fireEvent.click(draftButtons[0]);

    expect(screen.getByText(/1 \/ \d+ Spots/i)).toBeInTheDocument();
    expect(screen.getByText(/Round 2, Pick 1 \(2\.01\)/i)).toBeInTheDocument();

    // Switch to Weekly Lineup and verify Jahmyr Gibbs was added to the active team
    fireEvent.click(screen.getByRole('button', { name: /Weekly Lineup/i }));
    expect(await screen.findByText('Jahmyr Gibbs')).toBeInTheDocument();

    // Switch back to Draft Assistance and verify draft progress persisted across tabs
    fireEvent.click(screen.getByRole('button', { name: /Draft Assistance/i }));
    expect(screen.getByText(/Round 2, Pick 1 \(2\.01\)/i)).toBeInTheDocument();

    // Reset Draft clears the draft class and returns to Round 1, Pick 1 (1.01)
    const resetBtn = screen.getByRole('button', { name: /Reset Draft/i });
    fireEvent.click(resetBtn);
    expect(screen.getByText(/Round 1, Pick 1 \(1\.01\)/i)).toBeInTheDocument();
    expect(resetBtn).toBeDisabled();
  });

  it('Scenario 3: disables RB/WR draft buttons and displays limit banner when RB/WR starters and bench are full', async () => {
    const defaultSlots = buildLineupSlots(DEFAULT_ROSTER_SETTINGS);
    const flexSlot = defaultSlots.find((s) => s.startsWith('FLEX'))!;

    // Fill RB1, RB2, WR1, WR2, FLEX + 6 Bench spots (leaving QB, TE, K, D/ST open)
    const filledStarters = [
      { slot: 'RB1', player: { ...MOCK_DRAFT_POOL[0], id: 's-rb1', name: 'Starter RB1' } },
      { slot: 'RB2', player: { ...MOCK_DRAFT_POOL[0], id: 's-rb2', name: 'Starter RB2' } },
      { slot: 'WR1', player: { ...MOCK_DRAFT_POOL[1], id: 's-wr1', name: 'Starter WR1' } },
      { slot: 'WR2', player: { ...MOCK_DRAFT_POOL[1], id: 's-wr2', name: 'Starter WR2' } },
      { slot: flexSlot, player: { ...MOCK_DRAFT_POOL[0], id: 's-flx1', name: 'Starter FLEX' } },
    ];
    const filledBench = Array.from({ length: 6 }, (_, idx) => ({
      ...MOCK_DRAFT_POOL[1],
      id: `bench-wr-${idx}`,
      name: `Bench WR ${idx + 1}`,
    }));

    window.localStorage.setItem('ffa_lineup_starters_v1', JSON.stringify(filledStarters));
    window.localStorage.setItem('ffa_lineup_bench_v1', JSON.stringify(filledBench));

    vi.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        source: 'ESPN Live API',
        currentWeek: 13,
        count: MOCK_DRAFT_POOL.length,
        players: MOCK_DRAFT_POOL,
      }),
    } as Response);

    render(<FFAAnalyzerApp />);
    fireEvent.click(await screen.findByRole('button', { name: /Draft Assistance/i }));

    expect(await screen.findByText(/Bench is full \(6\/6\)/i)).toBeInTheDocument();

    const gibbsRow = screen.getByText('Jahmyr Gibbs').closest('tr')!;
    const addUserBtn = within(gibbsRow).getAllByRole('button')[0];
    expect(addUserBtn).toBeDisabled();
  });
});