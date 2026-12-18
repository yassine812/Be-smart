# Be Smart · Détection IA

Les deux modèles expérimentaux locaux comparent des formulations à des réponses humaines et à des réponses de ChatGPT. Ils ne permettent pas d’identifier l’auteur d’un passage. Une rédaction universitaire standard peut déclencher un signal. Une réécriture ou un modèle récent peut passer inaperçu. Ces modèles ne sont pas validés sur des PFE tunisiens et ne doivent pas servir à sanctionner un étudiant.

## Origine et licence

Adaptation de [HC3 French OOD, ALMAnaCH, Inria](https://huggingface.co/datasets/almanach/hc3_french_ood/tree/34acd9cc5eb1f9855d3485c7783f28a235dd87bd) par Be Smart. W. Antoun, V. Mouilleron, B. Sagot et D. Seddah, « Towards a Robust Detection of Language Model-Generated Text », 2023. Les réponses françaises de ce sous-ensemble sont traduites depuis l’anglais.

Source originale — B. Guo et al., [How Close is ChatGPT to Human Experts?](https://arxiv.org/abs/2301.07597), 2023.

Les fichiers de coefficients fr.json et en.json sont diffusés sous [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Ils contiennent des poids appris, sans les réponses d’origine.

## Méthode

Extraire data.tar.gz depuis la révision ci-dessus. Avec Python 3.10 et scikit-learn 1.7, exécuter python3 scripts/train-detector.py /chemin/vers/data. Utiliser les fichiers full_examples des ensembles hc3_fr et hc3_en. Pour chaque réponse d’au moins 60 mots, retenir les 180 premiers mots, puis les mots fréquents et les paires comportant un mot fréquent. Régression logistique sur les occurrences binaires normalisées, classes équilibrées. Le seuil de signal fort est choisi sur la validation. Le résultat intermédiaire reste indéterminé.

Sur la partition de test HC3 et après filtrage de longueur, le signal fort concerne 1 réponse humaine sur 225 et 287 réponses générées sur 346 en français, 1 sur 203 et 300 sur 345 en anglais. Ces observations concernent uniquement ce corpus de questions-réponses de 2023. Elles ne mesurent pas les performances sur des rapports, des textes mixtes ou des modèles récents.
