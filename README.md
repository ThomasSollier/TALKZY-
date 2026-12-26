# TALKZY – Ta voix. Tes amis. En direct.

Version locale (phases 1 à 3) : React Native / Expo (Android et iOS), SQLite.

## Mettre en ligne la version installable (sans rien installer sur l'ordinateur)
Utiliser le dossier `TALKZY_site` fourni, le glisser sur https://app.netlify.com/drop, puis créer un compte gratuit pour le conserver.
Après une modification du code : `npm run build:web` régénère le dossier `site/`.

## Lancer l'application en développement
1. Installer Node.js 22 (version LTS) sur l'ordinateur, et l'application **Expo Go** sur le téléphone.
2. Dans ce dossier : `npm install` puis `npx expo start`.
3. Scanner le QR code affiché (même réseau Wi-Fi).

Si Expo Go refuse le projet (version du SDK différente), créer une « development build » :
`npx expo run:android` (Android Studio) ou `npx expo run:ios` (Mac avec Xcode).

`npm test` : tests de la couche de données. `npm run typecheck` : vérification du code.

## Ce qui fonctionne
- Inscription, connexion, déconnexion, mot de passe oublié (code de secours), changement de mot de passe, suppression du compte.
- Profil (photo, pseudo, nom, description, identifiant, QR code), statut « Disponible » ou « Ne pas déranger », message et masquage du statut.
- Contacts : invitation par pseudo ou QR code, accepter/refuser, favoris, recherche, suppression, blocage.
- Groupes privés : création, modification, invitations, administrateurs, retrait, départ, suppression.
- Notifications internes à l'application.
- En « Disponible » : une bannière dit qui a parlé et où, et la voix est jouée. En « Ne pas déranger » : ni notification ni son.
  (Version locale : cela se produit à la connexion du destinataire sur le même téléphone.)
- Messages vocaux : maintenir pour enregistrer (2 min max), réécouter, envoyer, lire, mettre en pause, répondre, statut d'écoute, recherche et suppression de conversations.

## Ce qui ne fonctionne pas encore
- Talkie-walkie en direct et notifications push (phase 4) : on choisit le destinataire, rien n'est transmis.
- Signalement des abus, réglages des notifications (phase 5).
- Synchronisation entre appareils (phase 6).

**Tester à deux :** créer deux comptes sur le même téléphone, inviter l'un depuis l'autre, puis se déconnecter pour accepter.

## Architecture
| Dossier | Rôle |
|---|---|
| `src/core` | Schéma, authentification, contacts, groupes (sans dépendance à l'interface) |
| `src/platform` | SQLite, session sécurisée, photos |
| `src/ui`, `src/screens` | Interface |

Schéma versionné dans `src/core/schema.ts`, identifiants UUID (les données pourront être importées dans PostgreSQL).

## Pour la suite, ce qu'il faudra
- Un serveur (API) avec PostgreSQL : comptes, invitations, synchronisation. Les contrôles d'accès devront y être refaits.
- Un service vocal temps réel (LiveKit, Agora ou WebRTC avec serveur TURN) et une development build.
- Un stockage des fichiers audio, Firebase Cloud Messaging (Android) et APNs (iOS, compte Apple Developer payant).
- Un service d'e-mail pour la récupération de mot de passe.

## Limites de sécurité de la version locale
- La base SQLite n'est pas chiffrée.
- Mots de passe hachés avec scrypt (N = 2^14), réglage choisi pour le téléphone ; le serveur devra utiliser un réglage plus fort.
