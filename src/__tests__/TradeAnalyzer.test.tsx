import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import TradeAnalyzer from '@/components/TradeAnalyzer';
import FFAAnalyzerApp from '@/app/page';
import { Player, DEFAULT_ROSTER_SETTINGS } from '@/lib/models';

const USER_ROSTER: Player[] = [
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
    id: 'rb-hall',
    name: 'Breece Hall',
    position: 'RB',
    team: 'NYJ',
    opponent: 'vs NE',
    byeWeek: 12,
    injuryStatus: 'ACTIVE',
    adp: 14.0,
    tier: 1,
    seasonProjPts: 310.0,
    weeklyProjPts: 18.2,
    avgPts: 18.2,
  },
];

const MARKET_PLAYERS: Player[] = [
  ...USER_ROSTER,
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

describe('TradeAnalyzer Component Tests', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('Scenario 1: handles an empty user roster gracefully and navigates back to Weekly Lineup', () => {
    const handleGoToLineup = vi.fn();

    render(
      <TradeAnalyzer
        allEspnPlayers={MARKET_PLAYERS}
        currentUserTeamPlayers={[]}
        rosterSettings={DEFAULT_ROSTER_SETTINGS}
        onApplyTradeToRoster={vi.fn()}
        onGoToLineup={handleGoToLineup}
      />
    );

    expect(screen.getByText(/Trade Analyzer/i)).toBeInTheDocument();
    const navBtn = screen.getByRole('button', { name: /Weekly Lineup|Add Players/i });
    fireEvent.click(navBtn);
    expect(handleGoToLineup).toHaveBeenCalledTimes(1);
  });

  it('Scenario 2: grades multi-player trades and flags incoming OUT injury designations', async () => {
    render(
      <TradeAnalyzer
        allEspnPlayers={MARKET_PLAYERS}
        currentUserTeamPlayers={USER_ROSTER}
        rosterSettings={DEFAULT_ROSTER_SETTINGS}
        onApplyTradeToRoster={vi.fn()}
        onGoToLineup={vi.fn()}
      />
    );

    // Select outgoing player from user roster
    fireEvent.click(screen.getByText('Breece Hall'));

    // Search and add incoming injured player via the Receive input
    const receiveInput = screen.getByPlaceholderText(/Search ESPN player to receive/i);
    fireEvent.change(receiveInput, { target: { value: 'Injured Star RB' } });
    const injuredMatch = await screen.findByText('Injured Star RB');
    selectSearchResultPlayer(injuredMatch);

    const analyzeBtn = screen.queryByRole('button', { name: /Analyze Trade|Grade Trade/i });
    if (analyzeBtn) fireEvent.click(analyzeBtn);

    // Verify trade grade output and injury warning render
    expect(await screen.findByText(/Injury Alert/i)).toBeInTheDocument();
    expect(screen.getAllByText(/\+1\.3/).length).toBeGreaterThan(0);
  });

  it('Scenario 3: applies an accepted trade to the user roster and updates Weekly Lineup starters', async () => {
    window.localStorage.setItem(
      'ffa_lineup_starters_v1',
      JSON.stringify([{ slot: 'QB1', player: USER_ROSTER[0] }])
    );

    vi.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        source: 'ESPN Live API',
        currentWeek: 13,
        count: MARKET_PLAYERS.length,
        players: MARKET_PLAYERS,
      }),
    } as Response);

    render(<FFAAnalyzerApp />);

    // Verify starting total is 14.10 before trade
    expect(await screen.findByText('14.10')).toBeInTheDocument();

    // Switch to Trade Analyzer
    fireEvent.click(screen.getByRole('button', { name: /Trade Analyzer/i }));

    // Select Backup QB to send from carried-over roster chips
    const backupMatches = await screen.findAllByText('Backup QB');
    selectSearchResultPlayer(backupMatches[0]);

    // Search and add Josh Allen to receive
    const receiveInput = screen.getByPlaceholderText(/Search ESPN player to receive/i);
    fireEvent.change(receiveInput, { target: { value: 'Josh Allen' } });
    const allenMatches = await screen.findAllByText('Josh Allen');
    selectSearchResultPlayer(allenMatches[allenMatches.length - 1]);

    const analyzeBtn = screen.queryByRole('button', { name: /Analyze Trade|Grade Trade/i });
    if (analyzeBtn) fireEvent.click(analyzeBtn);

    // Apply trade to roster
    const applyBtn = await screen.findByRole('button', {
      name: /Apply|Accept|Execute|Roster/i,
    });
    fireEvent.click(applyBtn);

    // Navigate to Weekly Lineup if not auto-switched
    if (!screen.queryByText(/Weekly Lineup Optimizer/i)) {
      fireEvent.click(screen.getByRole('button', { name: /Weekly Lineup/i }));
    }

    // Verify Weekly Lineup now shows Josh Allen and updated 22.90 total
    expect(await screen.findByText('Josh Allen')).toBeInTheDocument();
    expect(screen.getByText('22.90')).toBeInTheDocument();
  });
});