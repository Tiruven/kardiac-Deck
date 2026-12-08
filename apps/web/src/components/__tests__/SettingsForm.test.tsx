import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { highCardModule } from '@card-game/engine';
import '../../i18n/index.js';
import { SettingsForm } from '../SettingsForm.js';

describe('SettingsForm', () => {
  it('renders fields and presets from highCardModule.configSchema', () => {
    const onChange = vi.fn();
    render(
      <SettingsForm
        schema={highCardModule.configSchema}
        value={highCardModule.defaultConfig}
        onChange={onChange}
      />,
    );

    expect(screen.getByLabelText('Decks')).toBeInTheDocument();
    expect(screen.getByLabelText('Include Jokers')).toBeInTheDocument();
    expect(screen.getByLabelText('Ace High')).toBeInTheDocument();
    expect(screen.getByLabelText('Hand Size')).toBeInTheDocument();
    expect(screen.getByLabelText('Target Score')).toBeInTheDocument();
    expect(screen.getByLabelText('Tie Breaker')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Quick' })).toBeInTheDocument();
  });

  it('applies presets and rejects invalid values without calling onChange', () => {
    const onChange = vi.fn();
    render(
      <SettingsForm
        schema={highCardModule.configSchema}
        value={highCardModule.defaultConfig}
        onChange={onChange}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Quick' }));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        includeJokers: true,
        handSize: 2,
        targetScore: 2,
      }),
    );

    onChange.mockClear();
    const decksInput = screen.getByLabelText('Decks');
    fireEvent.change(decksInput, { target: { value: '99' } });

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });
});
