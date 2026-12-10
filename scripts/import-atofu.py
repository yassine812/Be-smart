"""Rebuild the French national program index from the public MESRS catalog."""

import json
import os
from pathlib import Path
import re
from tempfile import NamedTemporaryFile
import unicodedata
from urllib.parse import urlencode
from urllib.request import Request, urlopen


ROOT = Path(__file__).resolve().parents[1]
API = 'https://bo-formation.rnu.tn/api/'
LANG = {'lang': 'fr-fr'}
PUBLIC_EXPORT = API + 'rechercheAvancee?' + urlencode(dict(LANG, actif=1))
OUTPUT = ROOT / 'data' / 'tunisia-programs.json'


def read_json(url):
    request = Request(url, headers={'Accept': 'application/json'})
    with urlopen(request, timeout=90) as response:
        return json.load(response)


def label(value):
    return ' '.join(value.split())


def comparison(value):
    decomposed = unicodedata.normalize('NFKD', value.casefold())
    return ' '.join(re.findall(r'[a-z0-9]+', decomposed))


def sort_key(value):
    return unicodedata.normalize('NFKD', value.casefold())


def program_name(mention, parcours):
    # Preserve both official fields when the track adds a distinct qualification.
    mention_words = comparison(mention).split()
    parcours_words = comparison(parcours).split()
    if parcours_words and mention_words[-len(parcours_words):] == parcours_words:
        return mention
    return f'{mention} — {parcours}'


def build_catalog(export, sector_groups):
    rows = export['result']
    if not rows or len(rows) != int(export['length']) or len({row['id'] for row in rows}) != len(rows):
        raise ValueError('Export ATOFU incomplet ou identifiants dupliqués')

    sector_by_school = {}
    for sector, members in sector_groups.items():
        for member in members:
            # The public service includes id=0 placeholders beside real identifiers.
            if member['id']:
                key = str(member['id'])
                if key in sector_by_school and sector_by_school[key] != sector:
                    raise ValueError(f'Secteurs contradictoires pour {key}')
                sector_by_school[key] = sector

    schools = {}
    for row in rows:
        university = label(row['idUniversite']['titre'])
        school_id = str(row['idEtablissement']['id'])
        sector = sector_by_school[school_id]
        school_name = label(row['idEtablissement']['titre'])
        school = schools.setdefault(school_id, {
            'id': f'atofu-{school_id}', 'name': school_name, 'university': university,
            'sector': sector, 'programs': {},
        })
        if (school['name'], school['university']) != (school_name, university):
            raise ValueError(f'Rattachement contradictoire pour {school_id}')
        mention = label(row['idMention']['titre'])
        parcours = label(row['idParcours']['titre'])
        degree = label(row['idDiplome']['titre'])
        if not all((mention, parcours, degree, university, school_name)):
            raise ValueError(f'Offre ATOFU incomplète {row["id"]}')
        name = program_name(mention, parcours)
        key = (degree, name)
        school['programs'][key] = {'name': name, 'degree': degree, 'source': 'atofu'}

    for school in schools.values():
        school['programs'] = sorted(school['programs'].values(),
                                    key=lambda p: (sort_key(p['degree']), sort_key(p['name'])))

    source = {
        'id': 'atofu',
        'label': 'MESRS · Annuaire tunisien des offres de formations universitaires',
        'url': 'https://uni-formation.rnu.tn/RechercheAvance',
        'scope': ('Établissements publics et privés, diplômes LMD et hors LMD. '
                  'Les intitulés associent mention et parcours. Le répertoire comprend plusieurs promotions '
                  'et périodes d’habilitation. Vérifiez l’ouverture actuelle auprès du département.'),
        'exportUrl': PUBLIC_EXPORT,
        'sourceRows': len(rows),
    }
    return {'sources': [source], 'schools': sorted(schools.values(), key=lambda s: sort_key(s['name']))}


def main():
    export = read_json(PUBLIC_EXPORT)
    filters = read_json(API + 'getEtablissementFilters?' + urlencode(dict(LANG, actif=1)))
    groups = {
        sector['titre']: read_json(API + 'getEtablissementFiltered?' +
                                   urlencode(dict(LANG, idSecteur=sector['id'])))
        for sector in filters['idSecteur']
    }
    catalog = build_catalog(export, groups)
    # Publish a complete refresh, including when the network is interrupted.
    with NamedTemporaryFile(dir=OUTPUT.parent, mode='w', encoding='utf-8', delete=False) as temporary:
        json.dump(catalog, temporary, ensure_ascii=False, separators=(',', ':'))
        temporary.write('\n')
    os.chmod(temporary.name, 0o644)
    os.replace(temporary.name, OUTPUT)
    programs = sum(len(s['programs']) for s in catalog['schools'])
    print(f'{len(catalog["schools"])} établissements et {programs} formations distinctes '
          f'pour {export["length"]} enregistrements officiels.')


if __name__ == '__main__':
    main()
