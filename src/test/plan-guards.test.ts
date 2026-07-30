import { describe, it, expect } from 'vitest';
import {
  canCreateUser, canCreateIntervention, isAtLimit, isNearLimit,
  usageRatio, remaining, isUnlimited, UNLIMITED,
} from '@/lib/planGuards';

const free = { max_users: 5, max_interventions_per_month: 100, used_users: 5, used_interventions: 100 };

describe('contrôle d’accès basé sur l’offre', () => {
  it('bloque la création d’utilisateur au quota atteint', () => {
    expect(canCreateUser(free)).toBe(false);
    expect(canCreateUser({ ...free, used_users: 4 })).toBe(true);
  });

  it('bloque la création d’intervention au quota mensuel atteint', () => {
    expect(canCreateIntervention(free)).toBe(false);
    expect(canCreateIntervention({ ...free, used_interventions: 99 })).toBe(true);
  });

  it('n’applique aucune limite aux offres illimitées', () => {
    const unlimited = { max_users: UNLIMITED, max_interventions_per_month: UNLIMITED, used_users: 900, used_interventions: 9000 };
    expect(isUnlimited(UNLIMITED)).toBe(true);
    expect(canCreateUser(unlimited)).toBe(true);
    expect(canCreateIntervention(unlimited)).toBe(true);
    expect(isNearLimit(900, UNLIMITED)).toBe(false);
    expect(remaining(900, UNLIMITED)).toBeNull();
  });

  it('déclenche l’alerte à 80% et pas avant', () => {
    expect(isNearLimit(3, 5)).toBe(false);   // 60%
    expect(isNearLimit(4, 5)).toBe(true);    // 80%
    expect(isNearLimit(5, 5)).toBe(false);   // 100% => dépassement, pas "proche"
    expect(isAtLimit(5, 5)).toBe(true);
    expect(usageRatio(80, 100)).toBeCloseTo(0.8);
  });

  it('ne bloque rien quand l’offre est inconnue (chargement)', () => {
    expect(canCreateUser(null)).toBe(true);
    expect(canCreateIntervention(null)).toBe(true);
  });
});
