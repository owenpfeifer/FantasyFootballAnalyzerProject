import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import FFAAnalyzerApp from '@/app/page';
import { Player, DEFAULT_ROSTER_SETTINGS, buildLineupSlots } from '@/lib/models';

const SCORING_TEST_PLAYERS: Player[] = [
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
    id: 'rb-jacobs',
    name: 'Josh Jacobs',
    position: 'RB',
    team: 'GB',
    opponent: '@ DET',
    byeWeek: 10,
    injuryStatus: 'ACTIVE',
    adp: 21.0,
    tier: 2,
    seasonProjPts: 272.0,
    weeklyProjPts: 16.0,
    avgPts: 16.0,
  },
];

function setSettingValue(labelRegex: RegExp, targetValue: string, clicksIfStepper = 1) {
  const matches = screen.getAllByText(labelRegex);
  for (const el of matches) {
    let node: HTMLElement | null = el;
    for (let depth = 0; depth < 3 && node; depth++) {
      const select = node.querySelector('select');
      if (select) {
        fireEvent.change(select, { target: { value: targetValue } });
        return;
      }
      const buttons = node.querySelectorAll('button');
      if (buttons.length >= 2) {
        for (let i = 0; i < clicksIfStepper; i++) {
          fireEvent.click(buttons[0]);
        }
        return;
      }
      node = node.parentElement;
    }
  }
  throw new Error(`Could not locate setting control matching ${labelRegex}`);
}

describe('LeagueSettingsPanel Global Integration Tests', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
    vi.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        source: 'ESPN Live API',
        currentWeek: 13,
        count: SCORING_TEST_PLAYERS.length,
        players: SCORING_TEST_PLAYERS,
      }),
    } as Response);
  });

  it('Scenario 1: toggles between Standard and Full PPR scoring without cumulative rounding drift', async () => {
    window.localStorage.setItem(
      'ffa_lineup_starters_v1',
      JSON.stringify([{ slot: 'WR1', player: SCORING_TEST_PLAYERS[0] }])
    );

    render(<FFAAnalyzerApp />);

    // Initial Full PPR projected total is 20.00
    expect(await screen.findByText('20.00')).toBeInTheDocument();

    // Expand LeagueSettingsPanel if collapsed
    const toggleBtn = screen.queryByRole('button', { name: /League Settings|Customize/i });
    if (toggleBtn) fireEvent.click(toggleBtn);

    const standardBtn = await screen.findByRole('button', { name: /Standard \(Non-PPR\)/i });
    fireEvent.click(standardBtn);

    // WR Standard multiplier reduces the projected total below 20.00
    expect(screen.queryByText('20.00')).not.toBeInTheDocument();

    // Toggle back to Full PPR and verify exact 20.00 restoration
    const pprBtn = screen.getByRole('button', { name: /Full PPR/i });
    fireEvent.click(pprBtn);
    expect(await screen.findByText('20.00')).toBeInTheDocument();
  });

  it('Scenario 2: moves displaced starters to the bench when reducing starting slot counts', async () => {
    const flexSlot = buildLineupSlots(DEFAULT_ROSTER_SETTINGS).find((s) => s.startsWith('FLEX'))!;
    window.localStorage.setItem(
      'ffa_lineup_starters_v1',
      JSON.stringify([{ slot: flexSlot, player: SCORING_TEST_PLAYERS[1] }])
    );

    render(<FFAAnalyzerApp />);
    expect(await screen.findByText('Josh Jacobs')).toBeInTheDocument();
    expect(screen.getByText('16.00')).toBeInTheDocument();

    // Expand LeagueSettingsPanel if collapsed
    const toggleBtn = screen.queryByRole('button', { name: /League Settings|Customize/i });
    if (toggleBtn) fireEvent.click(toggleBtn);

    // Reduce FLEX Slots from 1 to 0 (1 click on decrement button)
    await screen.findByText(/FLEX Slots/i);
    setSettingValue(/FLEX Slots/i, '0', 1);

    // Starting total drops to 0.00 while Josh Jacobs remains preserved on the Bench
    expect(await screen.findByText('0.00')).toBeInTheDocument();
    expect(screen.getByText('Josh Jacobs')).toBeInTheDocument();
  });

  it('Scenario 3: clamps draftPickSlot when reducing League Teams and syncs across tabs', async () => {
    window.localStorage.setItem('ffa_draft_slot_v1', '12');

    render(<FFAAnalyzerApp />);

    // Expand LeagueSettingsPanel if collapsed
    const toggleBtn = screen.queryByRole('button', { name: /League Settings|Customize/i });
    if (toggleBtn) fireEvent.click(toggleBtn);

    // Change League Teams from 12 to 10 (via select value '10' or 2 decrement clicks)
    await screen.findByText(/League Teams/i);
    setSettingValue(/League Teams/i, '10', 2);

    // Switch to Draft Assistance and confirm 10-Team League and clamped Pick #10
    fireEvent.click(screen.getByRole('button', { name: /Draft Assistance/i }));
    expect(await screen.findByText(/10-Team League/i)).toBeInTheDocument();

    const pickSelect = screen.getByLabelText(/Your Pick #/i) as HTMLSelectElement;
    expect(pickSelect.value).toBe('10');
  });
});