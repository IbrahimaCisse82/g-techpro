import React from 'react';

const BADGE_MAP: Record<string, [string, string]> = {
  active: ['b-green', 'Actif'],
  pending: ['b-yellow', 'En attente'],
  suspended: ['b-red', 'Suspendu'],
  expired: ['b-red', 'Expiré'],
  planifiee: ['b-blue', 'Planifiée'],
  en_cours: ['b-yellow', 'En cours'],
  terminee: ['b-green', 'Terminée'],
  annulee: ['b-gray', 'Annulée'],
  devis: ['b-blue', 'Devis'],
  facture: ['b-purple', 'Facture'],
  commande: ['b-yellow', 'Commande'],
  avoir: ['b-gray', 'Avoir'],
  paye: ['b-green', 'Payé'],
  envoye: ['b-cyan', 'Envoyé'],
  brouillon: ['b-gray', 'Brouillon'],
  valide: ['b-green', 'Validé'],
  accepte: ['b-green', 'Accepté'],
  refuse: ['b-red', 'Refusé'],
  retard: ['b-red', 'En retard'],
  en_attente: ['b-yellow', 'En attente'],
  demande: ['b-cyan', 'Nouvelle demande'],
};

interface StatusBadgeProps {
  status: string;
  pulse?: boolean;
}

const StatusBadge: React.FC<StatusBadgeProps> = ({ status, pulse }) => {
  const [cls, label] = BADGE_MAP[status] || ['b-gray', status];
  return <span className={`badge ${cls}${pulse ? ' badge-pulse' : ''}`}>{label}</span>;
};

export default StatusBadge;
