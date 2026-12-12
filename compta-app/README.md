# Compta Facile — application mobile (Android et iPhone)

L'application embarque exactement le site `../compta` (copié dans `www/` à chaque fabrication) : même fonctionnement, hors connexion,
avec en plus l'enregistrement et le partage des fichiers (FEC, sauvegardes, factures, XML) par le menu de partage du téléphone.

- Identifiant : `com.corpushovdjo.compta` (définitif après la première publication sur les stores ; à changer dans
  `capacitor.config.json`, `android/app/build.gradle` et le projet Xcode avant, si besoin).
- Fabrication automatique : onglet **Actions** de GitHub › « Compta Facile - Android » (APK + AAB) ou « Compta Facile - iPhone (App Store) ».
- En local : `npm install` puis `npm run android` (Android Studio) ou `npm run ios` (Xcode sur Mac).
- Comptes en ligne : l'application utilise le serveur https://compta.corpushovdjo.com/api/ (modifiable avec la variable GitHub `COMPTA_API_URL`).
