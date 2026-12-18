"""Rebuild the optional local style models with Python 3.10 and scikit-learn 1.7.
Usage and corpus provenance are in public/detection/README.md.
"""
import json
import re
import sys
from pathlib import Path
from collections import Counter
import numpy as np
from sklearn.feature_extraction.text import CountVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import normalize

root = Path(sys.argv[1])
dest = Path(__file__).resolve().parents[1] / 'public' / 'detection'
token = re.compile('[a-zà-öø-ÿœ]+', re.I)


def examples(lang, split):
    path = root / ('hc3_' + lang) / (split + '_full_examples.json')
    with path.open() as f:
        for row in map(json.loads, f):
            words = token.findall(row['text'].lower())[:180]
            if len(words) >= 60:
                yield ' '.join(words), int(not row['is_human'])


def features(text):
    words = text.split()
    yield from (w for w in words if w in frequent)
    yield from (a+' '+b for a, b in zip(words, words[1:]) if a in frequent or b in frequent)


for language in ('fr', 'en'):
    texts, labels = zip(*examples(language, 'train'))
    # Limit topic leakage. Only use common words and pairs containing one of them.
    frequent = {w for w, _ in Counter(w for t in texts for w in t.split()).most_common(250)}
    vectorizer = CountVectorizer(analyzer=features, min_df=75, binary=True, dtype=np.float64)
    matrix = normalize(vectorizer.fit_transform(texts))
    model = LogisticRegression(class_weight='balanced', C=8, max_iter=500)
    model.fit(matrix, labels)
    model.coef_ = np.round(model.coef_, 4)
    model.intercept_ = np.round(model.intercept_, 4)
    for split in ('val', 'test'):
        x, y = zip(*examples(language, split))
        margins = model.decision_function(normalize(vectorizer.transform(x)))
        ai = margins[np.array(y) == 1]
        human = margins[np.array(y) == 0]
        if split == 'val':
            # Use a conservative cut-off and leave intermediate matches undecided.
            threshold = round(max(2.5, np.quantile(human, .99)), 4)
        print(language, len(texts), matrix.shape[1], split, threshold, 'flagged reference texts:',
              'human', sum(human >= threshold), '/', len(human),
              'generated', sum(ai >= threshold), '/', len(ai), flush=True)
    data = {
        'bias': float(model.intercept_[0]),
        'threshold': float(threshold),
        'weights': dict(zip(vectorizer.get_feature_names_out(), model.coef_[0]))
    }
    (dest / (language+'.json')).write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':'))+'\n')
