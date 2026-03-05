export interface User {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  role: 'super_admin' | 'admin_entreprise' | 'technicien' | 'assistant';
  company_id: string | null;
  is_active: boolean;
  two_fa_enabled: boolean;
  last_login_at: string;
  companies: { name: string };
}

export interface Company {
  id: string;
  name: string;
  plan: string;
  status: string;
  client_count: number;
  user_count: number;
  monthly_revenue: number;
  licence_expires_at: string;
  contact_email?: string;
  contact_phone?: string;
}

export interface Client {
  id: string;
  company_id: string;
  raison_sociale: string;
  email: string;
  phone: string;
  city: string;
  postal_code: string;
  category: string;
  is_active: boolean;
  score_rentabilite: number;
  siret: string;
}

export interface Intervention {
  id: string;
  company_id: string;
  title: string;
  type: string;
  status: string;
  priority: string;
  scheduled_at: string;
  client_id: string;
  assigned_to: string;
  description: string;
  completed_at?: string;
  rapport_json?: RapportJson;
  clients: { raison_sociale: string };
  users: { first_name: string; last_name: string };
}

export interface RapportJson {
  travaux_effectues: string;
  pieces_changees: string;
  observations: string;
  duree_heures: number;
  type_resolution?: string;
  satisfaction: number | null;
  signature_client: boolean;
  signature_data?: string | null;
  cloture_at?: string;
}

export interface Document {
  id: string;
  company_id: string;
  number: string;
  type: string;
  status: string;
  payment_status: string;
  client_id: string;
  subtotal: number;
  tax_rate: number;
  tax_amount: number;
  total: number;
  issue_date: string;
  discount_amount?: number;
  notes?: string;
  line_items: LineItem[];
  clients: { raison_sociale: string };
}

export interface LineItem {
  description: string;
  quantity: number;
  unit: string;
  unit_price: number;
}

export interface Conversation {
  id: string;
  company_id: string;
  name: string;
  created_at: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  created_at: string;
  users: { first_name: string; last_name: string };
}

export interface Notification {
  id: string;
  company_id: string;
  user_id: string | null;
  type: string;
  title: string;
  body: string;
  is_read: boolean;
  created_at: string;
}

export const MOCK = {
  users: [
    { id: 'u1', email: 'superadmin@gtechpro.fr', first_name: 'Sophie', last_name: 'Martin', role: 'super_admin' as const, company_id: null, is_active: true, two_fa_enabled: true, last_login_at: '2026-03-01T09:00:00Z', companies: { name: 'G-TechPro' } },
    { id: 'u2', email: 'chef@electropro.fr', first_name: 'Jean', last_name: 'Dupont', role: 'admin_entreprise' as const, company_id: 'c1', is_active: true, two_fa_enabled: false, last_login_at: '2026-03-01T08:30:00Z', companies: { name: 'ElectroPro' } },
    { id: 'u3', email: 'tech1@electropro.fr', first_name: 'Marc', last_name: 'Lebrun', role: 'technicien' as const, company_id: 'c1', is_active: true, two_fa_enabled: false, last_login_at: '2026-03-01T07:45:00Z', companies: { name: 'ElectroPro' } },
    { id: 'u4', email: 'assistante@electropro.fr', first_name: 'Amina', last_name: 'Diallo', role: 'assistant' as const, company_id: 'c1', is_active: true, two_fa_enabled: false, last_login_at: '2026-02-28T14:00:00Z', companies: { name: 'ElectroPro' } },
    { id: 'u5', email: 'tech2@electropro.fr', first_name: 'Oumar', last_name: 'Sow', role: 'technicien' as const, company_id: 'c1', is_active: true, two_fa_enabled: false, last_login_at: '2026-02-27T09:00:00Z', companies: { name: 'ElectroPro' } },
    { id: 'u6', email: 'dg@cooltech.sn', first_name: 'Fatou', last_name: 'Ndiaye', role: 'admin_entreprise' as const, company_id: 'c2', is_active: true, two_fa_enabled: true, last_login_at: '2026-03-01T10:00:00Z', companies: { name: 'CoolTech Réfrigération' } },
    { id: 'u7', email: 'tech@cooltech.sn', first_name: 'Ibrahima', last_name: 'Fall', role: 'technicien' as const, company_id: 'c2', is_active: true, two_fa_enabled: false, last_login_at: '2026-02-28T08:00:00Z', companies: { name: 'CoolTech Réfrigération' } },
    { id: 'u8', email: 'admin@plombfix.sn', first_name: 'Cheikh', last_name: 'Ba', role: 'admin_entreprise' as const, company_id: 'c3', is_active: true, two_fa_enabled: false, last_login_at: '2026-03-01T07:00:00Z', companies: { name: 'PlombFix Services' } },
    { id: 'u9', email: 'tech1@plombfix.sn', first_name: 'Moussa', last_name: 'Diop', role: 'technicien' as const, company_id: 'c3', is_active: true, two_fa_enabled: false, last_login_at: '2026-03-01T06:30:00Z', companies: { name: 'PlombFix Services' } },
  ] as User[],

  companies: [
    { id: 'c1', name: 'ElectroPro', plan: 'pro', status: 'active', client_count: 12, user_count: 4, monthly_revenue: 1850000, licence_expires_at: '2026-12-31' },
    { id: 'c2', name: 'CoolTech Réfrigération', plan: 'starter', status: 'active', client_count: 7, user_count: 2, monthly_revenue: 620000, licence_expires_at: '2026-06-30' },
    { id: 'c3', name: 'PlombFix Services', plan: 'enterprise', status: 'active', client_count: 23, user_count: 6, monthly_revenue: 3400000, licence_expires_at: '2027-01-31' },
  ] as Company[],

  clients: [
    { id: 'cl1', company_id: 'c1', raison_sociale: 'Clinique Saint-Luc', email: 'contact@saintluc.sn', phone: '+221 33 820 00 00', city: 'Dakar', postal_code: '12000', category: 'Santé', is_active: true, score_rentabilite: 92, siret: 'SN-2019-001234' },
    { id: 'cl2', company_id: 'c1', raison_sociale: 'Restaurant La Bonne Table', email: 'resto@labonnetable.sn', phone: '+221 77 123 4567', city: 'Dakar', postal_code: '12001', category: 'Hôtellerie', is_active: true, score_rentabilite: 76, siret: 'SN-2020-005678' },
    { id: 'cl3', company_id: 'c1', raison_sociale: 'Hôtel Teranga Palace', email: 'tech@teranga.sn', phone: '+221 33 869 00 00', city: 'Saly', postal_code: '22000', category: 'Hôtellerie', is_active: true, score_rentabilite: 88, siret: 'SN-2018-009012' },
    { id: 'cl4', company_id: 'c1', raison_sociale: 'Centre Commercial Dakar City', email: 'maintenance@dakarcity.sn', phone: '+221 33 865 00 00', city: 'Dakar', postal_code: '12002', category: 'Commerce', is_active: true, score_rentabilite: 65, siret: 'SN-2021-003456' },
    { id: 'cl5', company_id: 'c1', raison_sociale: 'Lycée Technique Thiès', email: 'admin@lyceetech.sn', phone: '+221 33 951 00 00', city: 'Thiès', postal_code: '21000', category: 'Collectivité', is_active: false, score_rentabilite: 45, siret: 'SN-2017-007890' },
    { id: 'cl6', company_id: 'c2', raison_sociale: 'Supermarché FreshMart', email: 'tech@freshmart.sn', phone: '+221 77 234 5678', city: 'Dakar', postal_code: '12003', category: 'Commerce', is_active: true, score_rentabilite: 84, siret: 'SN-2020-011234' },
    { id: 'cl7', company_id: 'c2', raison_sociale: 'Pharmacie Centrale Mbour', email: 'pharma@mbour.sn', phone: '+221 33 957 00 00', city: 'Mbour', postal_code: '23000', category: 'Santé', is_active: true, score_rentabilite: 91, siret: 'SN-2019-015678' },
    { id: 'cl8', company_id: 'c2', raison_sociale: 'Boulangerie Moderne', email: 'contact@boulmod.sn', phone: '+221 77 345 6789', city: 'Thiès', postal_code: '21001', category: 'Industrie', is_active: true, score_rentabilite: 70, siret: 'SN-2022-019012' },
    { id: 'cl9', company_id: 'c3', raison_sociale: 'Résidence Les Almadies', email: 'syndic@almadies.sn', phone: '+221 33 820 11 00', city: 'Dakar', postal_code: '12100', category: 'Résidentiel', is_active: true, score_rentabilite: 78, siret: 'SN-2016-023456' },
    { id: 'cl10', company_id: 'c3', raison_sociale: 'Hôpital Principal Dakar', email: 'maintenance@hpd.sn', phone: '+221 33 839 50 00', city: 'Dakar', postal_code: '12005', category: 'Santé', is_active: true, score_rentabilite: 95, siret: 'SN-2010-027890' },
    { id: 'cl11', company_id: 'c3', raison_sociale: 'Université Cheikh Anta Diop', email: 'travaux@ucad.sn', phone: '+221 33 825 00 20', city: 'Dakar', postal_code: '12004', category: 'Collectivité', is_active: true, score_rentabilite: 82, siret: 'SN-2005-031234' },
  ] as Client[],

  interventions: [
    { id: 'i1', company_id: 'c1', title: 'Maintenance climatisation annuelle', type: 'Maintenance', status: 'planifiee', priority: 'normale', scheduled_at: '2026-03-05T09:00:00Z', client_id: 'cl1', assigned_to: 'u3', description: 'Vérification annuelle des 4 groupes froids', clients: { raison_sociale: 'Clinique Saint-Luc' }, users: { first_name: 'Marc', last_name: 'Lebrun' } },
    { id: 'i2', company_id: 'c1', title: 'Dépannage frigo urgence', type: 'Dépannage', status: 'en_cours', priority: 'urgente', scheduled_at: '2026-03-01T14:00:00Z', client_id: 'cl2', assigned_to: 'u3', description: 'Panne compresseur chambre froide', clients: { raison_sociale: 'Restaurant La Bonne Table' }, users: { first_name: 'Marc', last_name: 'Lebrun' } },
    { id: 'i3', company_id: 'c1', title: 'Installation split 24000 BTU', type: 'Installation', status: 'terminee', priority: 'haute', scheduled_at: '2026-02-20T08:00:00Z', client_id: 'cl3', assigned_to: 'u3', description: 'Installation 3 splits dans les suites premium', clients: { raison_sociale: 'Hôtel Teranga Palace' }, users: { first_name: 'Marc', last_name: 'Lebrun' }, rapport_json: { travaux_effectues: 'Installation complète de 3 unités split 24000 BTU.', pieces_changees: 'Fournitures neuves', observations: 'RAS. Client satisfait.', duree_heures: 6, signature_client: true, satisfaction: 5 } },
    { id: 'i4', company_id: 'c1', title: 'Contrôle VMC centre commercial', type: 'Contrôle', status: 'planifiee', priority: 'normale', scheduled_at: '2026-03-10T10:00:00Z', client_id: 'cl4', assigned_to: 'u5', description: 'Contrôle annuel VMC double flux', clients: { raison_sociale: 'Centre Commercial Dakar City' }, users: { first_name: 'Oumar', last_name: 'Sow' } },
    { id: 'i5', company_id: 'c1', title: 'Révision tableau électrique', type: 'Maintenance', status: 'terminee', priority: 'haute', scheduled_at: '2026-02-15T08:00:00Z', client_id: 'cl4', assigned_to: 'u5', description: 'Révision et mise en conformité', clients: { raison_sociale: 'Centre Commercial Dakar City' }, users: { first_name: 'Oumar', last_name: 'Sow' }, rapport_json: { travaux_effectues: 'Remplacement de 3 disjoncteurs défectueux.', pieces_changees: '3x Disjoncteur 20A Schneider', observations: 'Mise en conformité effectuée.', duree_heures: 4, signature_client: true, satisfaction: 4 } },
    { id: 'i6', company_id: 'c2', title: 'Maintenance chambre froide FreshMart', type: 'Maintenance', status: 'planifiee', priority: 'normale', scheduled_at: '2026-03-06T09:00:00Z', client_id: 'cl6', assigned_to: 'u7', description: 'Maintenance préventive', clients: { raison_sociale: 'Supermarché FreshMart' }, users: { first_name: 'Ibrahima', last_name: 'Fall' } },
    { id: 'i7', company_id: 'c2', title: 'Remplacement compresseur pharmacie', type: 'Dépannage', status: 'terminee', priority: 'urgente', scheduled_at: '2026-02-22T07:00:00Z', client_id: 'cl7', assigned_to: 'u7', description: 'Compresseur HS — médicaments en danger', clients: { raison_sociale: 'Pharmacie Centrale Mbour' }, users: { first_name: 'Ibrahima', last_name: 'Fall' }, rapport_json: { travaux_effectues: 'Remplacement compresseur Danfoss SC18G.', pieces_changees: 'Compresseur Danfoss SC18G', observations: 'Délai critique respecté.', duree_heures: 5, signature_client: true, satisfaction: 5 } },
    { id: 'i8', company_id: 'c3', title: 'Réparation fuite réseau principal', type: 'Dépannage', status: 'en_cours', priority: 'urgente', scheduled_at: '2026-03-01T08:00:00Z', client_id: 'cl9', assigned_to: 'u9', description: 'Fuite importante conduite principale', clients: { raison_sociale: 'Résidence Les Almadies' }, users: { first_name: 'Moussa', last_name: 'Diop' } },
    { id: 'i9', company_id: 'c3', title: 'Installation sanitaires bloc B', type: 'Installation', status: 'planifiee', priority: 'haute', scheduled_at: '2026-03-12T08:00:00Z', client_id: 'cl10', assigned_to: 'u9', description: 'Installation 8 sanitaires', clients: { raison_sociale: 'Hôpital Principal Dakar' }, users: { first_name: 'Moussa', last_name: 'Diop' } },
    { id: 'i10', company_id: 'c3', title: 'Détartrage réseau eau chaude', type: 'Maintenance', status: 'terminee', priority: 'normale', scheduled_at: '2026-02-10T09:00:00Z', client_id: 'cl11', assigned_to: 'u9', description: 'Détartrage complet', clients: { raison_sociale: 'Université Cheikh Anta Diop' }, users: { first_name: 'Moussa', last_name: 'Diop' }, rapport_json: { travaux_effectues: 'Détartrage complet du réseau ECS.', pieces_changees: 'Produit détartrant 20L', observations: 'Pression rétablie.', duree_heures: 8, signature_client: true, satisfaction: 4 } },
  ] as Intervention[],

  documents: [
    { id: 'd1', company_id: 'c1', number: 'FAC-2026-001', type: 'facture', status: 'envoye', payment_status: 'paye', client_id: 'cl1', subtotal: 3200000, tax_rate: 18, tax_amount: 576000, total: 3776000, issue_date: '2026-02-01', clients: { raison_sociale: 'Clinique Saint-Luc' }, line_items: [{ description: 'Maintenance climatisation x4', quantity: 4, unit: 'h', unit_price: 800000 }] },
    { id: 'd2', company_id: 'c1', number: 'DEV-2026-012', type: 'devis', status: 'envoye', payment_status: 'en_attente', client_id: 'cl3', subtotal: 8500000, tax_rate: 18, tax_amount: 1530000, total: 10030000, issue_date: '2026-02-10', clients: { raison_sociale: 'Hôtel Teranga Palace' }, line_items: [{ description: 'Installation split 24000 BTU', quantity: 3, unit: 'u', unit_price: 2500000 }] },
    { id: 'd3', company_id: 'c1', number: 'FAC-2026-002', type: 'facture', status: 'brouillon', payment_status: 'en_attente', client_id: 'cl2', subtotal: 450000, tax_rate: 18, tax_amount: 81000, total: 531000, issue_date: '2026-02-28', clients: { raison_sociale: 'Restaurant La Bonne Table' }, line_items: [{ description: 'Dépannage urgence frigo', quantity: 3, unit: 'h', unit_price: 150000 }] },
    { id: 'd4', company_id: 'c1', number: 'FAC-2026-003', type: 'facture', status: 'envoye', payment_status: 'paye', client_id: 'cl4', subtotal: 1200000, tax_rate: 18, tax_amount: 216000, total: 1416000, issue_date: '2026-02-20', clients: { raison_sociale: 'Centre Commercial Dakar City' }, line_items: [{ description: 'Révision tableau électrique', quantity: 1, unit: 'u', unit_price: 1200000 }] },
    { id: 'd5', company_id: 'c2', number: 'FAC-2026-C01', type: 'facture', status: 'envoye', payment_status: 'paye', client_id: 'cl7', subtotal: 2800000, tax_rate: 18, tax_amount: 504000, total: 3304000, issue_date: '2026-02-23', clients: { raison_sociale: 'Pharmacie Centrale Mbour' }, line_items: [{ description: 'Remplacement compresseur Danfoss', quantity: 1, unit: 'u', unit_price: 2800000 }] },
    { id: 'd6', company_id: 'c2', number: 'DEV-2026-C05', type: 'devis', status: 'brouillon', payment_status: 'en_attente', client_id: 'cl6', subtotal: 650000, tax_rate: 18, tax_amount: 117000, total: 767000, issue_date: '2026-03-01', clients: { raison_sociale: 'Supermarché FreshMart' }, line_items: [{ description: 'Maintenance chambre froide', quantity: 1, unit: 'u', unit_price: 650000 }] },
    { id: 'd7', company_id: 'c3', number: 'FAC-2026-P01', type: 'facture', status: 'envoye', payment_status: 'paye', client_id: 'cl11', subtotal: 1850000, tax_rate: 18, tax_amount: 333000, total: 2183000, issue_date: '2026-02-12', clients: { raison_sociale: 'Université Cheikh Anta Diop' }, line_items: [{ description: 'Détartrage réseau ECS', quantity: 8, unit: 'h', unit_price: 200000 }] },
    { id: 'd8', company_id: 'c3', number: 'DEV-2026-P08', type: 'devis', status: 'envoye', payment_status: 'accepte', client_id: 'cl10', subtotal: 4200000, tax_rate: 18, tax_amount: 756000, total: 4956000, issue_date: '2026-02-28', clients: { raison_sociale: 'Hôpital Principal Dakar' }, line_items: [{ description: 'Installation sanitaires bloc B', quantity: 8, unit: 'u', unit_price: 450000 }] },
  ] as Document[],

  conversations: [
    { id: 'cv1', company_id: 'c1', name: 'Équipe Technique ElectroPro', created_at: '2026-02-01T08:00:00Z' },
    { id: 'cv2', company_id: 'c1', name: 'Coordination Admin', created_at: '2026-02-10T08:00:00Z' },
    { id: 'cv3', company_id: 'c2', name: 'Équipe CoolTech', created_at: '2026-02-15T08:00:00Z' },
    { id: 'cv4', company_id: 'c3', name: 'Chantiers PlombFix', created_at: '2026-02-20T08:00:00Z' },
  ] as Conversation[],

  messages: [
    { id: 'm1', conversation_id: 'cv1', sender_id: 'u3', content: 'En route pour la Clinique Saint-Luc. Arrivée dans 20min.', created_at: '2026-03-01T08:30:00Z', users: { first_name: 'Marc', last_name: 'Lebrun' } },
    { id: 'm2', conversation_id: 'cv1', sender_id: 'u2', content: "Parfait Marc. N'oublie pas le rapport de clôture.", created_at: '2026-03-01T08:35:00Z', users: { first_name: 'Jean', last_name: 'Dupont' } },
    { id: 'm3', conversation_id: 'cv1', sender_id: 'u3', content: 'Intervention terminée. Rapport envoyé. Client très satisfait.', created_at: '2026-03-01T11:15:00Z', users: { first_name: 'Marc', last_name: 'Lebrun' } },
    { id: 'm4', conversation_id: 'cv2', sender_id: 'u4', content: 'Facture FAC-2026-001 payée par Clinique Saint-Luc. 3 776 000 FCFA.', created_at: '2026-02-28T14:00:00Z', users: { first_name: 'Amina', last_name: 'Diallo' } },
    { id: 'm5', conversation_id: 'cv3', sender_id: 'u7', content: 'Compresseur pharmacie remplacé. Opération réussie en urgence.', created_at: '2026-02-22T13:00:00Z', users: { first_name: 'Ibrahima', last_name: 'Fall' } },
    { id: 'm6', conversation_id: 'cv4', sender_id: 'u9', content: 'Fuite résidence Almadies en cours de réparation.', created_at: '2026-03-01T09:30:00Z', users: { first_name: 'Moussa', last_name: 'Diop' } },
  ] as Message[],

  notifications: [
    { id: 'n1', company_id: 'c1', user_id: 'u3', type: 'intervention', title: 'Nouvelle intervention assignée', body: 'Maintenance climatisation — Clinique Saint-Luc — 5 mars 09h', is_read: false, created_at: '2026-03-01T07:00:00Z' },
    { id: 'n2', company_id: 'c1', user_id: 'u2', type: 'financier', title: 'Facture payée', body: '3 776 000 FCFA reçus de Clinique Saint-Luc', is_read: false, created_at: '2026-02-28T14:00:00Z' },
    { id: 'n3', company_id: 'c1', user_id: 'u2', type: 'message', title: 'Marc Lebrun', body: 'Intervention terminée. Client très satisfait.', is_read: true, created_at: '2026-03-01T11:15:00Z' },
    { id: 'n4', company_id: 'c1', user_id: 'u2', type: 'licence', title: 'Licence expirante', body: 'Votre licence Pro expire dans 305 jours', is_read: false, created_at: '2026-02-28T09:00:00Z' },
    { id: 'n5', company_id: 'c1', user_id: 'u3', type: 'intervention', title: 'Dépannage urgent', body: 'Frigo restaurant La Bonne Table — EN COURS', is_read: false, created_at: '2026-03-01T13:55:00Z' },
    { id: 'n6', company_id: 'c2', user_id: 'u6', type: 'financier', title: 'Facture payée', body: '3 304 000 FCFA — Pharmacie Centrale Mbour', is_read: false, created_at: '2026-02-23T16:00:00Z' },
    { id: 'n7', company_id: 'c3', user_id: 'u8', type: 'intervention', title: 'Urgence en cours', body: 'Fuite résidence Almadies — Moussa Diop sur place', is_read: false, created_at: '2026-03-01T08:05:00Z' },
  ] as Notification[],
};

export const pushNotif = (companyId: string, userId: string | null, type: string, title: string, body: string) => {
  const n: Notification = {
    id: 'n_' + Date.now(),
    company_id: companyId,
    user_id: userId,
    type, title, body,
    is_read: false,
    created_at: new Date().toISOString()
  };
  MOCK.notifications.unshift(n);
  return n;
};
