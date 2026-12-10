# Be Smart · Atelier PFE

Application en français et en anglais pour les étudiants des établissements tunisiens. Elle analyse un rapport Word, une présentation PowerPoint ou le texte d’un PDF. Une correction Word ou PowerPoint modifie une copie du fichier importé. Pour un PDF, l’export reconstruit un document Office à partir du texte extrait. Les PDF scannés nécessitent une reconnaissance de texte préalable.

Les fichiers DOCX et PPTX s’ouvrent dans deux éditeurs en français. L’éditeur de rapport propose les pages, les styles, les tableaux et les illustrations. L’éditeur de présentation propose les miniatures, les objets et les notes. Les modifications manuelles sont gratuites et enregistrées sur cet appareil. Le panneau « Diagnostic PFE » analyse la version en cours et permet d’appliquer les corrections proposées avant de télécharger une copie.

## Démarrer en local

Utiliser Node.js 22.13 ou ultérieur. Depuis ce dossier, lancer les commandes suivantes.

```bash
npm ci
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_atelier.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0001_approvals.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0002_web_scans.sql
npm run dev
```

La migration initialise une nouvelle base. Pour les démarrages suivants, utiliser `npm run dev`. Ouvrir [l’atelier local](http://127.0.0.1:5173). La connexion locale simulée fonctionne sur l’adresse de bouclage du serveur de développement. En hébergement, Sites fournit l’identité authentifiée. Le service attend que l’hébergeur contrôle les en-têtes d’identité.

## Déploiement Vercel

Le projet Vercel utilise Next.js et la commande `npm run build:vercel`. Les comptes Be Smart utilisent Better Auth. La base SQLite Turso conserve les sessions, les validations du studio et les crédits. Configurez `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` et une valeur aléatoire d’au moins 32 caractères pour `BETTER_AUTH_SECRET` dans les variables de production. Vercel fournit le domaine de production. Pour une exécution locale ou un domaine personnalisé, définissez `BETTER_AUTH_URL`. Le build applique les migrations avant de compiler.

Sur Vercel, les gros fichiers Office sont analysés dans le navigateur. Pour la correction ou la transcription de plus de 3,5 Mio, le client transfère des fragments rattachés au compte. Le serveur les supprime après reconstitution. Les fragments de transferts interrompus expirent après dix minutes et sont purgés lors d’un transfert ultérieur.

## Guides et périmètre

L’annuaire reprend les établissements et les formations publiés dans l’ATOFU. Les entrées couvrent plusieurs promotions. Le script `scripts/import-atofu.py` reconstruit le catalogue à partir de l’export du ministère. [Annuaire tunisien des offres de formations universitaires](https://uni-formation.rnu.tn/RechercheAvance)

Le diagnostic sélectionne les règles par établissement, diplôme, parcours et format. Les références institutionnelles publiques et leur périmètre figurent dans les fichiers de guides du dossier `data`. Les conseils généraux restent disponibles pour les parcours sans source vérifiée. Le diagnostic indique l’emplacement de chaque écart détecté et distingue les points qui demandent une vérification humaine.

## Rédaction et dictée

Un avatar accompagne la dictée. La transcription originale, la reformulation et les corrections successives restent visibles dans la conversation. L’étudiant valide chaque réponse puis approuve la fiche entière avant de générer. Un changement de faits ou de parcours exige un nouvel accord. Le studio recueille le sujet, l’explication de l’étudiant, la démarche, sa réalisation, les résultats et les limites. Les faits confirmés permettent un export Word ou PowerPoint. La rédaction assistée développe séparément les parties que l’étudiant peut réviser avant l’export. Les références et les résultats doivent provenir du travail réellement effectué. Actualiser les tables automatiques dans Word après ouverture.

La dictée utilise le moteur vocal du navigateur en ar-TN, fr-FR ou en-US. Le studio conserve une conversation par langue de rédaction (français ou anglais). Le choix de la langue de dictée est indépendant. Le mode de dictée local utilise Whisper multilingue. Pour une explication en caractères arabes, le logiciel normalise des expressions tunisiennes usuelles, puis utilise le traducteur OPUS-MT de l’Université d’Helsinki, export ONNX OptimaMT (environ 115 Mo, CC BY 4.0). Les propositions contenant un nouveau chiffre sont écartées. [Modèle et attribution](https://huggingface.co/OptimaMT/ar-fr)

Les révisions légères de français et d’anglais fonctionnent immédiatement. Les traductions locales entre français et anglais, ou d’arabe en anglais, utilisent les modèles OPUS-MT de l’Université d’Helsinki, exportés au format ONNX par Xenova. [Anglais–français](https://huggingface.co/Xenova/opus-mt-en-fr) · [Français–anglais](https://huggingface.co/Xenova/opus-mt-fr-en) · [Arabe–anglais](https://huggingface.co/Xenova/opus-mt-ar-en)

L’arabizi, la révision libre et la rédaction locale utilisent Qwen2.5 1.5B Instruct dans le navigateur. Le premier téléchargement du modèle de texte représente environ 986 Mo. Chrome ou Edge sur ordinateur avec de l’espace disponible convient à ce mode. L’étudiant peut toujours saisir et éditer ses notes.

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

Les fichiers sont traités en mémoire pour les contrôles et l’export. L’historique des documents est conservé dans IndexedDB sur le navigateur, rattaché au compte utilisé. Les notes de saisie restent en session sur l’appareil. La base du serveur conserve les opérations de crédit, les commandes et une empreinte de la fiche approuvée. La reconnaissance vocale native dépend du fournisseur du navigateur.

## Vérification

`npm test` vérifie le débit concurrent, les budgets séparés et la confirmation des paiements avec un prestataire simulé. `npm run build` produit le Worker et les ressources du site.

La typographie utilise DM Sans et Instrument Serif sous licence SIL Open Font License. Le lecteur PDF repose sur PDF.js ; le moteur de texte local utilise wllama et llama.cpp.

## Plagiat et style

La vue `#plagiat` accepte DOCX, PPTX, PDF texte, TXT et les passages collés. La comparaison locale recherche les suites d’au moins huit mots, en conservant les emplacements de l’original et des sources. Un même mot retrouvé dans plusieurs sources compte une seule fois dans le pourcentage. La recherche Wikipédia interroge l’édition choisie avec jusqu’à cinq extraits prévisualisables et compare le texte des articles trouvés. Les résultats précisent la couverture de la recherche.

La recherche Web étendue apparaît quand le serveur dispose de `QUETEXT_API_KEY`. Le bouton transmet le texte à Quetext, qui utilise le portefeuille API du compte marchand. La migration `drizzle/0002_web_scans.sql` rattache chaque analyse à son propriétaire et à l’empreinte du texte. Une demande identique retrouve le même rapport chez le prestataire. Les clés restent sur le serveur. [API Quetext](https://www.quetext.com/developers-api)

La vue `#humanizer` permet la révision rapide en français ou la réécriture approfondie avec le moteur linguistique existant. Les citations explicites, références entre crochets, liens et chiffres sont protégés pendant la transformation. Le texte proposé est éditable avant validation et export TXT.
