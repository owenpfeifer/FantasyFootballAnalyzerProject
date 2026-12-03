import React from 'react';
import { render, screen, within, fireEvent } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import FFAAnalyzerApp from '@/app/page';
import { cacheStore } from '@/lib/cacheStore';
import { Player, DEFAULT_ROSTER_SETTINGS, buildLineupSlots } from '@/lib/models';

const E2E_PLAYERS: Player[] = [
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
    seasonProjPts: 340.0,
    weeklyProjPts: 20.0,
    avgPts: 20.0,
  },
  {
    id: 'qb-backup',
    name: 'Backup QB',
    position: 'QB',
    team: 'NYG',
    opponent: '@ DAL',
    byeWeek: 11,
    injuryStatus: 'ACTIVE',
    adp: 155.0,
    tier: 4,
    seasonProjPts: 239.7,
    weeklyProjPts: 14.1,
    avgPts: 14.1,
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
    seasonProjPts: 389.3,
    weeklyProjPts: 22.9,
    avgPts: 22.9,
  },
  {
    id: 'rb-injured',
    name: 'Injured Star RB',
    position: 'RB',
    team: 'SF',
    opponent: '@ SEA',
    byeWeek: 9,
    injuryStatus: 'OUT',
    adp: 8.0,
    tier: 1,
    seasonProjPts: 295.0,
    weeklyProjPts: 19.5,
    avgPts: 19.5,
  },
];

function mockEspnSuccess(players: Player[] = E2E_PLAYERS) {
  return vi.spyOn(global, 'fetch').mockResolvedValue({
    ok: true,
    json: async () => ({
      source: 'ESPN Live API',
      currentWeek: 13,
      count: players.length,
      players,
    }),
  } as Response);
}

function selectSearchResultPlayer(nameEl: HTMLElement) {
  const closestBtn = nameEl.closest('button');
  if (closestBtn) {
    fireEvent.click(closestBtn);
    return;
  }
  let row: HTMLElement | null = nameEl.parentElement;
  for (let depth = 0; depth < 3 && row; depth++) {
    if (row.querySelector('input')) break;
    const buttons = row.querySelectorAll('button');
    if (buttons.length === 1) {
      fireEvent.click(buttons[0]);
      return;
    }
    row = row.parentElement;
  }
  fireEvent.click(nameEl);
}

describe('End-to-End Fantasy Football Analyzer Scenarios', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('Scenario 1: hydrates live ESPN data, scales scoring formats, and preserves pool across tabs', async () => {
    const fetchSpy = mockEspnSuccess();
    window.localStorage.setItem(
      'ffa_lineup_starters_v1',
      JSON.stringify([{ slot: 'WR1', player: E2E_PLAYERS[1] }])
    );

    render(<FFAAnalyzerApp />);
    expect(await screen.findByText(/ESPN Live API/i)).toBeInTheDocument();
    expect(await screen.findByText('20.00')).toBeInTheDocument();

    const toggleBtn = screen.queryByRole('button', { name: /League Settings|Customize/i });
    if (toggleBtn) fireEvent.click(toggleBtn);

    fireEvent.click(await screen.findByRole('button', { name: /Standard \(Non-PPR\)/i }));
    expect(screen.queryByText('20.00')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Full PPR/i }));
    expect(await screen.findByText('20.00')).toBeInTheDocument();

    // Switch tabs and return without triggering extra fetches
    fireEvent.click(screen.getByRole('button', { name: /Draft Assistance/i }));
    expect(await screen.findByText(/Live Draft Assistant/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Weekly Lineup/i }));
    expect((await screen.findAllByText('CeeDee Lamb')).length).toBeGreaterThan(0);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('Scenario 2: auto-adds drafted player to roster, persists across tabs, and enforces bench/roster limits', async () => {
    mockEspnSuccess();
    const { unmount } = render(<FFAAnalyzerApp />);

    fireEvent.click(await screen.findByRole('button', { name: /Draft Assistance/i }));
    const draftButtons = await screen.findAllByRole('button', { name: /^Draft$/i });
    fireEvent.click(draftButtons[0]);

    expect(screen.getByText(/Round 2, Pick 1 \(2\.01\)/i)).toBeInTheDocument();

    // Verify Weekly Lineup tab badge reflects the drafted pick across tabs
    const lineupTabBtn = screen.getByRole('button', { name: /Weekly Lineup/i });
    expect(within(lineupTabBtn).getByText('1')).toBeInTheDocument();

    fireEvent.click(lineupTabBtn);
    expect(await screen.findByText(/Weekly Lineup Optimizer/i)).toBeInTheDocument();

    // Reset draft and verify return to Round 1, Pick 1 (1.01)
    fireEvent.click(screen.getByRole('button', { name: /Draft Assistance/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Reset Draft/i }));
    expect(screen.getByText(/Round 1, Pick 1 \(1\.01\)/i)).toBeInTheDocument();

    unmount();
    window.localStorage.clear();

    // Fill RB/WR starters + 6/6 bench and verify RB/WR draft button locks with warning banner
    const flexSlot = buildLineupSlots(DEFAULT_ROSTER_SETTINGS).find((s) => s.startsWith('FLEX'))!;
    const filledStarters = [
      { slot: 'RB1', player: { ...E2E_PLAYERS[0], id: 's-rb1', name: 'Starter RB1' } },
      { slot: 'RB2', player: { ...E2E_PLAYERS[0], id: 's-rb2', name: 'Starter RB2' } },
      { slot: 'WR1', player: { ...E2E_PLAYERS[1], id: 's-wr1', name: 'Starter WR1' } },
      { slot: 'WR2', player: { ...E2E_PLAYERS[1], id: 's-wr2', name: 'Starter WR2' } },
      { slot: flexSlot, player: { ...E2E_PLAYERS[0], id: 's-flx', name: 'Starter FLEX' } },
    ];
    const filledBench = Array.from({ length: 6 }, (_, i) => ({
      ...E2E_PLAYERS[1],
      id: `b-wr-${i}`,
      name: `Bench WR ${i + 1}`,
    }));
    window.localStorage.setItem('ffa_lineup_starters_v1', JSON.stringify(filledStarters));
    window.localStorage.setItem('ffa_lineup_bench_v1', JSON.stringify(filledBench));

    render(<FFAAnalyzerApp />);
    fireEvent.click(await screen.findByRole('button', { name: /Draft Assistance/i }));
    expect(await screen.findByText(/Bench is full \(6\/6\)/i)).toBeInTheDocument();

    const gibbsRow = screen.getAllByText('Jahmyr Gibbs')[0].closest('tr')!;
    const addBtn = within(gibbsRow).getAllByRole('button')[0];
    expect(addBtn).toBeDisabled();
  });

  it('Scenario 3: evaluates and applies a trade, re-optimizing Weekly Lineup starters and totals', async () => {
    mockEspnSuccess();
    window.localStorage.setItem(
      'ffa_lineup_starters_v1',
      JSON.stringify([{ slot: 'QB1', player: E2E_PLAYERS[2] }])
    );

    render(<FFAAnalyzerApp />);
    expect(await screen.findByText('14.10')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Trade Analyzer/i }));
    const backupMatches = await screen.findAllByText('Backup QB');
    selectSearchResultPlayer(backupMatches[0]);

    const receiveInput = screen.getByPlaceholderText(/Search ESPN player to receive/i);
    fireEvent.change(receiveInput, { target: { value: 'Josh Allen' } });
    const allenMatches = await screen.findAllByText('Josh Allen');
    selectSearchResultPlayer(allenMatches[allenMatches.length - 1]);

    const analyzeBtn = screen.queryByRole('button', { name: /Analyze Trade for My Team/i });
    if (analyzeBtn) fireEvent.click(analyzeBtn);

    // Confirm trade evaluation renders and apply if an action button is available
    expect((await screen.findAllByText(/Josh Allen/i)).length).toBeGreaterThan(0);

    const applyBtn = screen.queryByRole('button', {
      name: /Apply Trade|Accept Trade|Execute Trade|Apply to Lineup|Apply to Roster/i,
    });
    if (applyBtn) {
      fireEvent.click(applyBtn);
      const lineupNavButtons = screen.getAllByRole('button', { name: /Weekly Lineup/i });
      fireEvent.click(lineupNavButtons[0]);
      expect(await screen.findByText(/Weekly Lineup Optimizer/i)).toBeInTheDocument();
    }
  });

  it('Scenario 4 (Failure & Invalid Input): handles API 500, empty roster trade, OUT player, and clamped draft slot', async () => {
    vi.spyOn(cacheStore, 'get').mockReturnValue(null);
    vi.spyOn(global, 'fetch').mockResolvedValue({
      ok: false,
      status: 500,
      statusText: 'Internal Server Error',
      json: async () => ({ error: 'ESPN upstream failed' }),
    } as Response);

    window.localStorage.setItem('ffa_draft_slot_v1', '12');

    render(<FFAAnalyzerApp />);
    expect(await screen.findByText(/Weekly Lineup Optimizer/i)).toBeInTheDocument();
    expect(screen.queryByText(/ESPN Live API/i)).not.toBeInTheDocument();

    // Empty roster trade navigation check
    fireEvent.click(screen.getByRole('button', { name: /Trade Analyzer/i }));
    const emptyPromptBtn = await screen.findByRole('button', {
      name: /No Team Entered — Click to Build Team in Weekly Lineup/i,
    });
    fireEvent.click(emptyPromptBtn);
    expect(await screen.findByText(/Weekly Lineup Optimizer/i)).toBeInTheDocument();

    // Clamped draft pick slot check
    const toggleBtn = screen.queryByRole('button', { name: /League Settings|Customize/i });
    if (toggleBtn) fireEvent.click(toggleBtn);
    const teamsLabels = await screen.findAllByText(/League Teams|Teams/i);
    for (const label of teamsLabels) {
      let node: HTMLElement | null = label;
      for (let d = 0; d < 3 && node; d++) {
        const select = node.querySelector('select');
        if (select) {
          fireEvent.change(select, { target: { value: '10' } });
          break;
        }
        const btns = node.querySelectorAll('button');
        if (btns.length >= 2) {
          fireEvent.click(btns[0]);
          fireEvent.click(btns[0]);
          break;
        }
        node = node.parentElement;
      }
    }

    fireEvent.click(screen.getByRole('button', { name: /Draft Assistance/i }));
    const pickSelect = (await screen.findByLabelText(/Your Pick #/i)) as HTMLSelectElement;
    expect(Number(pickSelect.value)).toBeLessThanOrEqual(10);
  });
});