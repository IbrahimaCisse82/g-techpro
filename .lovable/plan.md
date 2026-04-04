
## Plan d'implémentation des flux métier

### 1. Modifications base de données
- Ajouter `intervention_id` sur la table `documents` pour lier factures/devis aux interventions
- Ajouter `service_type` (diagnostic/depannage) sur la table `interventions` pour distinguer les deux flux
- Ajouter un statut `demande` dans l'enum `intervention_status` pour les nouvelles demandes clients
- Ajouter `validation_token` et `validated_at` sur la table `documents` pour la validation en ligne des devis
- Mettre à jour les politiques RLS

### 2. Page Demandes (nouveau module)
- Interface pour créer des demandes clients (diagnostic ou intervention)
- Vue liste avec filtres par type de service et statut
- Bouton d'assignation à un technicien (gérant)
- Lien vers l'intervention créée

### 3. Flux Diagnostic
- Demande → Assignation technicien → Diagnostic terrain + rapport → Facturation diagnostic
- Le rapport du technicien déclenche la possibilité de générer la facture de diagnostic

### 4. Flux Intervention/Dépannage  
- Demande → Création devis → Envoi au client (lien de validation) → Validation (en ligne ou manuelle) → Assignation technicien → Intervention + rapport → Conversion devis→facture

### 5. Validation devis en ligne
- Edge function pour page de validation publique (token unique)
- Le client peut accepter ou refuser le devis via un lien
- Le gérant peut aussi valider/refuser manuellement

### 6. Conversion devis → facture
- Bouton sur un devis validé pour le convertir automatiquement en facture
- Pré-remplissage des lignes et montants

### 7. Mise à jour Dashboard et Navigation
- Ajout du module "Demandes" dans la sidebar
- Widget demandes en attente sur le dashboard
