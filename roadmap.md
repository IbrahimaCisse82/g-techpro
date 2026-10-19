# Corrections G-TechPro v2.1

- [x] Corriger la pagination, les écritures PDF sans remplacement et la vérification SHA-256 ; 3 tests Deno et 11 tests financiers passent, accès invalide refusé (401).
- [x] Déclencher la conservation du PDF après émission, conversion en facture et création d'avoir.
- [ ] Vérifier les PDF, les avoirs partiels et Intégrité dans l'application — bloqué : aucun compte ne correspond à l'utilisateur demandant ; choix du compte de test nécessaire.
- [ ] Garantir la génération à l'émission indépendamment du navigateur, par traitement serveur durable ; la génération actuelle reste déclenchée depuis l'écran.
- [ ] Corriger les verrous d'inaltérabilité dépendant du statut et couvrir les devis envoyés avant validation.
- [~] Prompt 4 multi-entreprises : memberships créés et migrés (3/3), rôles manager/sales/technician/accountant/storekeeper ajoutés, helpers is_member/has_company_role/current_company, support_access_grants (24h max), sélecteur d'entreprise dans l'en-tête, script supabase/tests/rls_isolation.sql. Reste : réécriture des politiques RLS des 37 tables avec les nouveaux helpers, politiques Storage par préfixe entreprise, canaux Realtime privés company:{id}.