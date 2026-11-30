/**
 * @vitest-environment jsdom
 *
 * AssociationEditor UI test (v468): AC1 picker of existing INDI without a new
 * person option, AC2 saving without ROLE is rejected with a clear message, AC3 the
 * outside-tree person mode produces ASSO VOID + name PHRASE and ROLE OTHER
 * + role PHRASE, AC4 labels use the name without an xref shown.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { AssociationEditor } from './AssociationEditor';
import type { FamilyMember } from '../../types/family';

const mocks = vi.hoisted(() => ({
  members: [] as FamilyMember[],
}));

vi.mock('../../store/familyStore', () => ({
  useFamilyStore: (sel: (s: { members: FamilyMember[] }) => FamilyMember[]) =>
    sel({ members: mocks.members }),
}));

function member(id: string, name: string): FamilyMember {
  return { id, name } as unknown as FamilyMember;
}

const BUDI = member('m1', 'Budi Santoso');
const SITI = member('m2', 'Siti Aminah');
const AHMAD = member('m3', 'Ahmad Hidayat');

beforeEach(() => {
  mocks.members = [BUDI, SITI, AHMAD];
  cleanup();
});

describe('AssociationEditor (v468)', () => {
  it('AC1: the picker only lists existing members, with no new person option', () => {
    render(<AssociationEditor member={BUDI} />);
    const picker = screen.getByTestId('asso-person-picker') as HTMLSelectElement;
    const labels = [...picker.options].map((o) => o.textContent);
    expect(labels).toContain('Siti Aminah');
    expect(labels).toContain('Ahmad Hidayat');
    expect(labels).not.toContain('Budi Santoso');
    expect(labels.join(' ')).not.toMatch(/new person|create/i);
    expect(picker.options).toHaveLength(3);
  });

  it('AC2: saving without ROLE is rejected with a clear error message', () => {
    render(<AssociationEditor member={BUDI} />);
    const picker = screen.getByTestId('asso-person-picker');
    fireEvent.change(picker, { target: { value: 'm2' } });
    fireEvent.click(screen.getByTestId('asso-save'));
    const errs = screen.getByTestId('asso-errors');
    expect(errs.textContent).toContain('Role is required');
  });

  it('AC2: choosing a person and ROLE passes, the association is saved labeled by name', () => {
    render(<AssociationEditor member={BUDI} />);
    fireEvent.change(screen.getByTestId('asso-person-picker'), { target: { value: 'm2' } });
    fireEvent.change(screen.getByTestId('asso-role-select'), { target: { value: 'WITN' } });
    fireEvent.click(screen.getByTestId('asso-save'));
    expect(screen.queryByTestId('asso-errors')).toBeNull();
    const list = screen.getByTestId('association-editor');
    expect(list.textContent).toContain('Siti Aminah');
    expect(list.textContent).toContain('WITN');
    expect(list.textContent).not.toContain('@');
  });

  it('AC3: outside-tree mode imitates the spec example VOID + name PHRASE, ROLE OTHER + role PHRASE', () => {
    render(<AssociationEditor member={BUDI} />);
    fireEvent.click(screen.getByTestId('asso-outside-tree'));
    fireEvent.change(screen.getByTestId('asso-outside-name'), { target: { value: 'Mr Stockdale' } });
    fireEvent.change(screen.getByTestId('asso-role-select'), { target: { value: 'OTHER' } });
    fireEvent.change(screen.getByTestId('asso-role-phrase'), { target: { value: 'Teacher' } });
    fireEvent.click(screen.getByTestId('asso-save'));
    expect(screen.queryByTestId('asso-errors')).toBeNull();
    const list = screen.getByTestId('association-editor');
    expect(list.textContent).toContain('Mr Stockdale');
    expect(list.textContent).toContain('OTHER');
    expect(list.textContent).not.toContain('@VOID@');
  });

  it('AC3: outside-tree mode without a name is rejected', () => {
    render(<AssociationEditor member={BUDI} />);
    fireEvent.click(screen.getByTestId('asso-outside-tree'));
    fireEvent.change(screen.getByTestId('asso-role-select'), { target: { value: 'OTHER' } });
    fireEvent.change(screen.getByTestId('asso-role-phrase'), { target: { value: 'Teacher' } });
    fireEvent.click(screen.getByTestId('asso-save'));
    expect(screen.getByTestId('asso-errors').textContent).toContain('outside the tree');
  });

  it('AC4: the member id xref is never shown as a label', () => {
    render(<AssociationEditor member={BUDI} />);
    fireEvent.change(screen.getByTestId('asso-person-picker'), { target: { value: 'm3' } });
    fireEvent.change(screen.getByTestId('asso-role-select'), { target: { value: 'FRIEND' } });
    fireEvent.click(screen.getByTestId('asso-save'));
    const list = screen.getByTestId('association-editor');
    expect(list.textContent).toContain('Ahmad Hidayat');
    expect(list.textContent).not.toContain('m3');
  });

  it('AC2: role OTHER without a role phrase is rejected in the UI', () => {
    render(<AssociationEditor member={BUDI} />);
    fireEvent.change(screen.getByTestId('asso-person-picker'), { target: { value: 'm2' } });
    fireEvent.change(screen.getByTestId('asso-role-select'), { target: { value: 'OTHER' } });
    fireEvent.click(screen.getByTestId('asso-save'));
    expect(screen.getByTestId('asso-errors').textContent).toContain('OTHER requires a phrase');
  });
});
