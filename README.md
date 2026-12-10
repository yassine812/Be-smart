# Marsa · Atelier PFE

Application francophone pour les étudiants de l’ISET de Zaghouan. Elle analyse un rapport Word, une présentation PowerPoint ou le texte d’un PDF. Une correction Word ou PowerPoint modifie une copie du fichier importé. Pour un PDF, l’export reconstruit un document Office à partir du texte extrait. Les PDF scannés nécessitent une reconnaissance de texte préalable.

## Démarrer en local

Utiliser Node.js 22.13 ou ultérieur. Depuis ce dossier, lancer les commandes suivantes.

```bash
npm ci
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_atelier.sql
npm run dev
```

La migration initialise une nouvelle base. Pour les démarrages suivants, utiliser `npm run dev`. Ouvrir [l’atelier local](http://127.0.0.1:5173). La connexion locale simulée fonctionne sur l’adresse de bouclage du serveur de développement. En hébergement, Sites fournit l’identité authentifiée. Le service attend que l’hébergeur contrôle les en-têtes d’identité.

## Guides et périmètre

Les rubriques, règles et pages sources des trois guides fournis figurent dans `data/guides.json`. Le diagnostic compare des propriétés mesurables et signale les titres à revoir. L’absence d’un intitulé détectable demande une vérification humaine. Les polices dépendant uniquement d’un thème et la mise en forme des PDF requièrent une relecture. La bibliothèque intégrée distingue les consignes de rapport des repères externes pour une soutenance.

- TI, guide v2.0 de 2026. Le studio distingue DSI classique, DSI Scrum et RSI.
- SEG, licence appliquée en administration des affaires, guide du 20 avril 2015. L’interligne imprimé en centimètres est laissé à la vérification du département.
- GPR, manuel 2020–2021. Le plan comprend une synthèse bibliographique, le matériel et les méthodes, et une étude pratique.

Les repères de soutenance proviennent de [l’ISET Siliana, 2025](https://isetsl.rnu.tn/fr/article/656/stages), du [livret MIT Tunis, 2024–2025, p. 27](https://admin.mit-monplaisir.tn/media/uploads/2022/04/25/livret_licences2021-2022-2-1-1.pdf#page=27) et du [guide ESIET, session 2022, p. 13–14](https://uas.ens.tn/wp-content/uploads/2022/09/GUIDE-DES-STAGES-ESIET.pdf#page=13).

## Rédaction et dictée

Le studio recueille le sujet, l’explication de l’étudiant, la démarche, sa réalisation, les résultats et les limites. Les faits confirmés permettent un export Word ou PowerPoint. La rédaction assistée développe séparément les parties que l’étudiant peut réviser avant l’export. Les références et les résultats doivent provenir du travail réellement effectué. Actualiser les tables automatiques dans Word après ouverture.

La dictée utilise le moteur vocal du navigateur en ar-TN ou fr-FR. Le mode de dictée local utilise Whisper multilingue. Pour une explication en caractères arabes, le logiciel normalise des expressions tunisiennes usuelles, puis utilise le traducteur OPUS-MT de l’Université d’Helsinki, export ONNX OptimaMT (environ 115 Mo, CC BY 4.0). Les propositions contenant un nouveau chiffre sont écartées. [Modèle et attribution](https://huggingface.co/OptimaMT/ar-fr)

Les autres reformulations et la rédaction locale utilisent Qwen2.5 1.5B Instruct dans le navigateur. Le premier téléchargement du modèle de texte représente environ 986 Mo. Chrome ou Edge sur ordinateur avec de l’espace disponible convient à ce mode. L’étudiant peut toujours saisir et éditer ses notes.

Le moteur distant facultatif utilise `GROQ_API_KEY` et, si nécessaire, `GROQ_TEXT_MODEL`. Après activation, les notes ou l’audio soumis à ces fonctions sont transmis à Groq. Les identifiants restent côté serveur. La formulation et la transcription restent à valider, notamment pour les noms et les passages alternant derja et français.

## Crédits et paiements

Chaque compte dispose de trois utilisations rapport et trois utilisations présentation. Lire un diagnostic est gratuit. Appliquer une correction ou générer un fichier consomme une utilisation du format correspondant. La base D1 applique la limite de façon atomique. Les tentatives identiques sont dédupliquées, y compris après une interruption de téléchargement.

L’achat d’un lot devient disponible après la configuration des valeurs serveur suivantes.

| Variable               | Valeur attendue                                   |
| ---------------------- | ------------------------------------------------- |
| `KONNECT_API_KEY`      | Clé API du marchand                               |
| `KONNECT_WALLET_ID`    | Portefeuille bénéficiaire                         |
| `PACK_AMOUNT_MILLIMES` | Prix du lot en millimes tunisiens, entier positif |
| `PACK_CREDITS`         | Nombre de crédits pour le format acheté           |
| `KONNECT_SANDBOX`      | `true` pour le bac à sable Konnect                |

Configurer les secrets au niveau de l’hébergeur, ou dans un fichier local ignoré `.dev.vars`. Le serveur vérifie la référence, la commande, la devise, le montant atteint et la confirmation de Konnect avant d’ouvrir les droits. Un paiement en attente peut être revérifié depuis Mes crédits. L’administrateur choisit le prix avant la mise en vente. [Documentation Konnect](https://docs.konnect.network/docs/fr/api-integration/endpoints/get-payment-details)

## Données

Les fichiers sont traités en mémoire pour les contrôles et l’export. L’historique des documents est conservé dans IndexedDB sur le navigateur, rattaché au compte utilisé. Les notes de saisie restent en session sur l’appareil. La base du serveur conserve les opérations de crédit et les commandes. La reconnaissance vocale native dépend du fournisseur du navigateur.

## Vérification

`npm test` vérifie le débit concurrent, les budgets séparés et la confirmation des paiements avec un prestataire simulé. `npm run build` produit le Worker et les ressources du site.

La typographie utilise DM Sans et Instrument Serif sous licence SIL Open Font License. Le lecteur PDF repose sur PDF.js ; le moteur de texte local utilise wllama et llama.cpp.
