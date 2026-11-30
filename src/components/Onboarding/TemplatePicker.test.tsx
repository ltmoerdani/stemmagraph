/**
 * @vitest-environment jsdom
 *
 * TemplatePicker tests (GOAL v154 phase ii): render seed-template cards during
 * onboarding. Contract behaviour focus: default card count, unique testid per
 * templateId, onSelect called exactly once with the template object, invalid
 * card disabled with a validation reason in its title, custom props support.
 * Functional assertions only, no layout-class assertions so it survives refactors.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { TemplatePicker } from './TemplatePicker';
import { SEED_TEMPLATES, type SeedTemplate } from '../../lib/onboarding/seedTemplates';

const invalidTemplate: SeedTemplate = {
  templateId: 'invalid-1',
  nama: 'Invalid Template',
  deskripsi: 'Sample broken structure for the disabled case.',
  persons: [
    { id: 'x1', nama: 'A', gender: 'M', parentLinks: ['takada'], childLinks: [], pasangan: null },
  ],
};

describe('TemplatePicker', () => {
  beforeEach(() => {
    cleanup();
  });

  it('renders the 3 default cards from SEED_TEMPLATES', () => {
    const { container } = render(<TemplatePicker onSelect={vi.fn()} />);
    const cards = container.querySelectorAll('[data-testid^="template-card-"]');
    expect(cards).toHaveLength(3);
    expect(screen.getByText('Nuclear Family')).toBeTruthy();
    expect(screen.getByText('Tarombo (Batak)')).toBeTruthy();
    expect(screen.getByText('Zupu (Clan Genealogy)')).toBeTruthy();
  });

  it('gives every templateId a unique data-testid', () => {
    const { container } = render(<TemplatePicker onSelect={vi.fn()} />);
    const ids = Array.from(container.querySelectorAll('[data-testid^="template-card-"]')).map(
      (el) => el.getAttribute('data-testid'),
    );
    expect(ids).toHaveLength(3);
    expect(new Set(ids).size).toBe(3);
    expect(ids).toContain('template-card-keluarga-inti');
    expect(ids).toContain('template-card-tarombo-batak');
    expect(ids).toContain('template-card-zupu');
  });

  it('clicking a card calls onSelect exactly once with the template object', () => {
    const onSelect = vi.fn();
    render(<TemplatePicker onSelect={onSelect} />);
    fireEvent.click(screen.getByTestId('template-card-keluarga-inti'));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect.mock.calls[0][0]).toBe(SEED_TEMPLATES[0]);
  });

  it('does not call onSelect before any click', () => {
    const onSelect = vi.fn();
    render(<TemplatePicker onSelect={onSelect} />);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('renders a template with non-empty validation as disabled', () => {
    render(<TemplatePicker templates={[invalidTemplate]} onSelect={vi.fn()} />);
    const card = screen.getByTestId('template-card-invalid-1') as HTMLButtonElement;
    expect(card.disabled).toBe(true);
  });

  it('clicking a disabled card does not call onSelect', () => {
    const onSelect = vi.fn();
    render(<TemplatePicker templates={[invalidTemplate]} onSelect={onSelect} />);
    fireEvent.click(screen.getByTestId('template-card-invalid-1'));
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('renders custom templates prop with the right count', () => {
    const custom: SeedTemplate[] = [SEED_TEMPLATES[0], invalidTemplate];
    const { container } = render(<TemplatePicker templates={custom} onSelect={vi.fn()} />);
    const cards = container.querySelectorAll('[data-testid^="template-card-"]');
    expect(cards).toHaveLength(2);
    expect(screen.getByTestId('template-card-keluarga-inti')).toBeTruthy();
    expect(screen.getByTestId('template-card-invalid-1')).toBeTruthy();
  });

  it('the invalid card title carries the validation reason', () => {
    render(<TemplatePicker templates={[invalidTemplate]} onSelect={vi.fn()} />);
    const card = screen.getByTestId('template-card-invalid-1');
    const title = card.getAttribute('title') ?? '';
    expect(title).toContain('unknown id');
    expect(title).toContain('x1');
  });
});
