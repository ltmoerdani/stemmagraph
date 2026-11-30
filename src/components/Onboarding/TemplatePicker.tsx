/**
 * TemplatePicker (GOAL v154 phase ii): the seed template picker in the onboarding flow.
 *
 * A purely presentational component: it receives a list of SeedTemplate (default
 * SEED_TEMPLATES from lib/onboarding), renders one button card per
 * template, and reports the user choice through onSelect. Structure validation
 * is delegated to validateSeedTemplate; a problematic template renders
 * disabled with a title containing the combined reasons.
 */
import {
  SEED_TEMPLATES,
  validateSeedTemplate,
  type SeedTemplate,
} from '../../lib/onboarding/seedTemplates';

interface TemplatePickerProps {
  templates?: SeedTemplate[];
  onSelect: (t: SeedTemplate) => void;
}

export function TemplatePicker({ templates = SEED_TEMPLATES, onSelect }: TemplatePickerProps) {
  return (
    <div>
      {templates.map((t) => {
        const problems = validateSeedTemplate(t);
        const disabled = problems.length > 0;
        return (
          <button
            key={t.templateId}
            type="button"
            data-testid={`template-card-${t.templateId}`}
            disabled={disabled}
            title={disabled ? problems.join('; ') : undefined}
            onClick={() => onSelect(t)}
          >
            <span>{t.nama}</span>
            <span>{t.deskripsi}</span>
            <span>{t.persons.length} persons</span>
          </button>
        );
      })}
    </div>
  );
}
