"""The sample's transcripts: the words of the script (dev/footage/scripts.json), at the times a speech engine heard them.
true-words.py HEARD.json SCRIPT_KEY OUT.json"""
import difflib, json, re, sys
heard = json.load(open(sys.argv[1])); lines = json.load(open('dev/footage/scripts.json'))[sys.argv[2]]
true = ' '.join(lines).split()
norm = lambda w: re.sub(r'[^a-z0-9]', '', w.lower())
a, b = [norm(w) for w in true], [norm(w['word']) for w in heard]
out = []
for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
    if op == 'equal':
        out += [dict(word=true[i1 + k], start=heard[j1 + k]['start'], end=heard[j1 + k]['end']) for k in range(i2 - i1)]
    elif i2 > i1:
        s = heard[j1]['start'] if j2 > j1 else out[-1]['end']; e = heard[j2 - 1]['end'] if j2 > j1 else s + 0.1
        n = i2 - i1
        out += [dict(word=true[i1 + k], start=round(s + (e - s) * k / n, 3), end=round(s + (e - s) * (k + 1) / n, 3)) for k in range(n)]
json.dump(dict(language='en', words=out), open(sys.argv[3], 'w'))
print(len(true), len(out))
