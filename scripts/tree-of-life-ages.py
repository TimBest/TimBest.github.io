"""Builds the study dates for the tree of life page.

  python3 scripts/tree-of-life-ages.py node_ages.json equal_splits_median_tree.tre OUT_DIR

node_ages.json: dates that Open Tree of Life studies give for the nodes of its tree, each with
  its source. In date_cache/ of https://zenodo.org/records/25488030
equal_splits_median_tree.tre: https://zenodo.org/records/19049120 (Duke, CC BY 4.0). Used only
  for its shape and names. Its own dates are partly interpolated, so they are not used.
"""
import collections
import heapq
import json
import os
import re
import statistics
import sys

# Hedges et al. 2015, the TimeTree team's tree. TimeTree doesn't allow redistribution.
EXCLUDED = {'ot_409'}
# Studies that date these cover only a corner of the group, so they come out far too young.
PARTIAL = {'Gastropoda', 'Agaricomycetes'}
# Lizards on iNaturalist, but all of the diapsid reptiles in Open Tree.
DIFFERENT = {'Sauria'}
# iNaturalist's name for the same group.
ALIASES = {'Metazoa': 'Animalia', 'Magnoliopsida': 'Angiospermae'}
# A whole group younger than this comes from a study with too little of it.
YOUNGEST_GROUP = 0.5

ages_file, tree_file, out = sys.argv[1:]
dates = {}
for node, found in json.load(open(ages_file))['node_ages'].items():
    by_study = collections.defaultdict(list)
    for d in found:
        study = d['source_id'].split('@')[0]
        if study not in EXCLUDED:
            by_study[study].append(d['age'])
    if by_study:  # one vote per study, however many trees it has
        dates[node] = statistics.median(statistics.median(a) for a in by_study.values())

# Children come before their parent in Newick, so parents get higher numbers.
newick = re.sub(r':[\d.eE+-]+', '', open(tree_file).read().strip())
names, parent, stack = [], [], [[]]
for m in re.finditer(r'(\()|\)([^,();]*)|([^,();]+)', newick):
    if m.group(1):
        stack.append([])
        continue
    kids = stack.pop() if m.group(2) is not None else []
    for k in kids:
        parent[k] = len(names)
    stack[-1].append(len(names))
    names.append(m.group(2) if m.group(2) is not None else m.group(3))
    parent.append(-1)

def key(label):
    m = re.search(r'_(ott[1-9]\d*)$', label)
    return m.group(1) if m else label

age = [dates.get(key(n)) for n in names]

# Studies disagree. Where a group comes out younger than something inside it, drop whichever
# of the two clashes with the most other dates, until everything is in order.
clash = collections.defaultdict(set)
above = [None] * len(names)  # nearest dated ancestor
for i in range(len(names) - 1, -1, -1):
    p = parent[i]
    if p >= 0:
        above[i] = p if age[p] is not None else above[p]
for i, a in enumerate(age):
    p = above[i] if a is not None else None
    while p is not None:
        if age[p] < a:
            clash[i].add(p)
            clash[p].add(i)
        p = above[p]
heap = [(-len(c), i) for i, c in clash.items()]
heapq.heapify(heap)
dropped = 0
while heap:
    n, i = heapq.heappop(heap)
    if not clash[i]:
        continue
    if -n != len(clash[i]):
        heapq.heappush(heap, (-len(clash[i]), i))
        continue
    for j in clash.pop(i):
        clash[j].discard(i)
    age[i] = None
    dropped += 1

# What to call each node: a group, or a species whose own split is dated.
def plain(label):
    if label.startswith('mrca'):
        return ''
    return re.sub(r'_\([^)]*\)$', '', re.sub(r'_ott\d+$', '', label)).replace('_', ' ')

plains = [plain(label) for label in names]
seen = collections.Counter(plains)
kids = [[] for _ in names]
for i, p in enumerate(parent):
    if p >= 0:
        kids[p].append(i)

short = lambda a: f'{a:.0f}' if a >= 10 else f'{a:.1f}' if a >= 1 else f'{a:.2f}'.lstrip('0')
# Written as nested brackets, like Newick: (inside,inside)Name:age. Nodes with neither a date
# nor a name are skipped, and so is everything that leads to no dated species or group.
text = [None] * len(names)  # the pieces for each node, joined at the very end
count = collections.Counter()
for i in range(len(names)):  # children first
    name, p = plains[i], parent[i]
    clear = seen[name] == 1  # one name for a plant and an animal: no way to tell which
    if re.fullmatch(r'[A-Z][a-z]+ [a-z-]+', name):  # a species; what is inside is left out
        if clear and p >= 0 and age[p] is not None:
            text[i] = [[name]]
            count['species'] += 1
        continue
    inside = [piece for k in kids[i] for piece in text[k] or []]
    for k in kids[i]:
        text[k] = None
    group = ''
    if re.fullmatch(r'[A-Z][a-z]+', name) and clear and name not in PARTIAL | DIFFERENT:
        if age[i] is None or age[i] >= YOUNGEST_GROUP:
            group = ALIASES.get(name, name)
    date = age[i]
    # A species needs the node it splits from; anything else alone in a node doesn't.
    lone = len(inside) == 1 and not re.fullmatch(r'\w+ [a-z-]+', inside[0][0])
    if not inside and not (group and date):
        continue
    if (not group and date is None) or (not group and lone):
        text[i] = inside
        continue
    count['groups'] += bool(group)
    count['dates'] += date is not None
    out_piece = ['(' if inside else '']
    for j, piece in enumerate(inside):
        out_piece += [','] * (j > 0) + piece
    out_piece += [')' if inside else '', group, f':{short(date)}' if date is not None else '']
    text[i] = [[''.join(out_piece)]]

tree = ','.join(''.join(piece) for piece in text[-1])
# Species follow others of their genus: Buteo lineatus,_jamaicensis
parts = []
at, before = 0, ''
for m in re.finditer(r'([A-Z][a-z]+) ([a-z-]+)', tree):
    parts += [tree[at:m.start()], f'_{m.group(2)}' if m.group(1) == before else m.group(0)]
    at, before = m.end(), m.group(1)
tree = ''.join(parts) + tree[at:]
json.dump(tree, open(os.path.join(out, 'dated-tree.json'), 'w'))
print(f'{len(dates)} dated nodes, {dropped} dropped as inconsistent; written: {dict(count)}')
