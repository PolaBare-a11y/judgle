#!/usr/bin/env python3
"""Results-book converter tests: python3 tests/results-books-run.py

No PDFs and no pdfplumber needed (pdfplumber is only used to open a book, so a stand-in is loaded instead).
Checks:
  1. Helpers: names (title_case, split_name, find_entry), frame().
  2. Skill-count estimates (estimate_trp / estimate_dmt / estimate_tum) at their limits, including the dates the rules change.
  3. Every event file in data/events: the shape the Athlete Dashboard reads, index.json in step with the files, no full
     dates of birth, sensible skill counts, and the skills done still match what today's rules work out (golden check),
     except books that give the skills done (Arosa, Riccione, Junior Worlds and WAGC 2026), where the book's count is kept.
"""
import copy, glob, json, os, sys, types

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
sys.modules.setdefault('pdfplumber', types.ModuleType('pdfplumber'))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'results-books'))
sys.dont_write_bytecode = True
import convert as C  # noqa: E402

passed, failed = 0, 0


def check(name, ok, detail=''):
    global passed, failed
    if ok:
        passed += 1
    else:
        failed += 1
        print('FAIL', name, detail)


def eq(name, got, want):
    check(name, got == want, 'got %r, want %r' % (got, want))


# ---------- 1. helpers ----------
eq('title_case plain', C.title_case('SITKOWSKI'), 'Sitkowski')
eq('title_case Mc', C.title_case('McGUINNESS'), 'McGuinness')
eq('title_case two words', C.title_case('DIAZ BALLAS'), 'Diaz Ballas')
eq('title_case hyphen', C.title_case('BARDIN-PETRICH'), 'Bardin-Petrich')
eq("title_case apostrophe", C.title_case("O'BRIEN"), "O'Brien")
eq('split_name surname first', C.split_name('SITKOWSKI Troy', True), ('Troy', 'SITKOWSKI'))
eq('split_name given first', C.split_name('Troy SITKOWSKI', False), ('Troy', 'SITKOWSKI'))
eq('split_name two-word surname', C.split_name('DIAZ BALLAS Ana Maria', True), ('Ana Maria', 'DIAZ BALLAS'))
eq('split_name broken hyphen', C.split_name('BARDIN- PETRICH Lea', True), ('Lea', 'BARDIN-PETRICH'))
eq('split_name no capitals', C.split_name('Lea Smith', False), ('Lea', 'Smith'))

ENTRIES = [
    {'noc': 'AUS', 'given': 'Jessica', 'surname': 'PICKERING', 'yob': 2002, 'dob': None, 'gender': 'F'},
    {'noc': 'AUS', 'given': 'Jess', 'surname': 'PICKERING', 'yob': 2005, 'dob': None, 'gender': 'F'},
    {'noc': 'GBR', 'given': 'Martin', 'surname': 'SMITH', 'yob': 1999, 'dob': None, 'gender': 'M'},
]
eq('find_entry exact wins over a prefix', C.find_entry(ENTRIES, 'AUS', 'Jess', 'PICKERING', 'F')['yob'], 2005)
eq('find_entry accents folded', C.find_entry(ENTRIES, 'AUS', 'Jéssica', 'PICKERING', 'F')['yob'], 2002)
eq('find_entry wrong sex', C.find_entry(ENTRIES, 'AUS', 'Jessica', 'PICKERING', 'M'), None)
fz = C.find_entry(ENTRIES, 'USA', 'Martn', 'SMITH', 'M')   # garbled given name, lost NOC (Palm Beach 2023)
check('find_entry close given name, other NOC: matched, results name kept', fz and fz['yob'] == 1999 and fz['given'] is None, fz)
eq('find_entry nothing close', C.find_entry(ENTRIES, 'USA', 'Bob', 'SMITH', 'M'), None)

eq('frame DNS', C.frame(0, dns=True)['SubState'], 1)
f = C.frame(0, d=15.6, e=17.2, t=19.345, h=9.4, mark=61.545)
eq('frame TRP units', (f['MarkTTT_G'], f['DifficultyT_G'], f['ETotalT_G'], f['TimeTMS_G'], f['Displacement_G']),
   (61545, 156, 172, 19345, 940))
f = C.frame(2, d=7.6, e=18.4, mark=26.0)
check('frame DMT: no HD, no ToF', 'Displacement_G' not in f and f['TimeTMS_G'] == 0, f)


# ---------- 2. skill-count estimates ----------
def model(disc, start, frames_by_athlete):
    """frames_by_athlete: {athlete: [frame dict, ...]}, all in one competition and stage."""
    b = C.Book('Test', start, None, 'u')
    cid = b.comp('Test', disc)
    sid = b.stage(cid, 0, 'Qualification')
    for name, frames in frames_by_athlete.items():
        aid = b.athlete([], 'AUS', name, 'TEST', 'F', yob=2000)
        b.perform(sid, aid, [dict(fr) for fr in frames])
    b.finish()
    C.estimate_elements(b.m)
    return [[b.m['Frames'][fid]['NElements'] for fid in p['Frames']] for p in b.m['Performances'].values()]


def trp(h, e, t, mark=50.0, dd=15.0):
    return {'State': 3, 'SubState': 0, 'MarkTTT_G': round(mark * 1000), 'DifficultyT_G': round(dd * 10),
            'ETotalT_G': round(e * 10), 'TimeTMS_G': round(t * 1000), 'Displacement_G': round(h * 100)}


eq('TRP: HD over 9.0 is complete', model(0, '2025-05-01', {'a': [trp(9.1, 15.0, 18.0)]}), [[10]])
eq('TRP: E over 18.0 is complete', model(0, '2025-05-01', {'a': [trp(8.6, 18.1, 18.0)]}), [[10]])
eq('TRP: HD under 8.0 is stopped (HD 6.2 needs 7 skills)', model(0, '2025-05-01', {'a': [trp(6.2, 11.0, 12.0)]}), [[7]])
eq('TRP: stopped, at least the E ceiling needs (E 13.1 needs 7)', model(0, '2025-05-01', {'a': [trp(4.4, 13.1, 9.0)]}), [[7]])
eq('TRP: alone, HD 8.4 before Nov 2026 is stopped', model(0, '2025-05-01', {'a': [trp(8.4, 16.0, 17.0)]}), [[9]])
eq('TRP: alone, HD 8.4 from Nov 2026 is complete', model(0, '2026-11-04', {'a': [trp(8.4, 16.0, 17.0)]}), [[10]])
eq('TRP: short ToF against own other routine is stopped',
   model(0, '2025-05-01', {'a': [trp(8.5, 16.0, 15.0), trp(9.2, 16.5, 17.5)]}), [[9, 10]])
eq('TRP: ToF close to own other routine is complete',
   model(0, '2025-05-01', {'a': [trp(8.5, 16.0, 16.5), trp(9.2, 16.5, 17.5)]}), [[10, 10]])
# HD 7.0-7.9 is complete when the time of flight fits the DD (women, DD 15.0: 15.45 s, less 0.7) and the athlete's other routine
eq('TRP: HD 7.8 with a full routine\'s ToF for its DD is complete', model(0, '2026-11-04', {'a': [trp(7.8, 14.0, 14.8)]}), [[10]])
eq('TRP: HD 7.8 with a ToF too short for its DD is stopped', model(0, '2026-11-04', {'a': [trp(7.8, 14.0, 14.7)]}), [[8]])
eq('TRP: HD 7.8, ToF fits the DD but is short of their other routine: stopped',
   model(0, '2026-11-04', {'a': [trp(7.8, 14.0, 15.0), trp(9.2, 16.5, 16.0)]}), [[8, 10]])
eq('TRP: HD under 7.0 is stopped whatever the ToF', model(0, '2026-11-04', {'a': [trp(6.9, 13.0, 16.0)]}), [[7]])
eq('TRP: HD 7.8 on a 1st routine\'s part DD is stopped (the DD line doesn\'t apply)',
   model(0, '2026-11-04', {'a': [trp(7.8, 14.0, 14.8, dd=2.4)]}), [[8]])


def dmt(e, dd):
    return {'State': 3, 'SubState': 0, 'MarkTTT_G': round((e + dd) * 1000), 'DifficultyT_G': round(dd * 10),
            'ETotalT_G': round(e * 10), 'TimeTMS_G': 0}


eq('DMT: E above the one-skill ceiling (2025: 16.0) is two skills', model(2, '2025-05-01', {'a': [dmt(16.4, 3.0)]}), [[2]])
eq('DMT: E 16.4 in 2024 (ceiling 18.0) with a low DD is one skill',
   model(2, '2024-05-01', {'a': [dmt(16.4, 3.0), dmt(18.6, 8.0)]}), [[1, 2]])
eq('DMT: E under 12.0 is one skill', model(2, '2025-05-01', {'a': [dmt(11.8, 7.0)]}), [[1]])
eq('DMT: E at the ceiling counts as full', model(2, '2025-05-01', {'a': [dmt(16.0, 3.0)]}), [[2]])
eq('DMT: DD at 75% of own full pass is one skill',
   model(2, '2025-05-01', {'a': [dmt(15.0, 6.0), dmt(17.0, 8.0)]}), [[1, 2]])
eq('DMT: DD over 75% of own full pass is two skills',
   model(2, '2025-05-01', {'a': [dmt(15.0, 6.1), dmt(17.0, 8.0)]}), [[2, 2]])
eq('DMT: no full pass of their own, field median decides',
   model(2, '2025-05-01', {'a': [dmt(15.0, 4.0)], 'b': [dmt(17.0, 8.0)], 'c': [dmt(17.0, 7.0)]}), [[1], [2], [2]])


def tum(e, dd):
    return {'State': 3, 'SubState': 0, 'MarkTTT_G': round((e + dd) * 1000), 'DifficultyT_G': round(dd * 10),
            'ETotalT_G': round(e * 10), 'TimeTMS_G': 0}


eq('TUM: E 13.5 is a full pass', model(3, '2025-05-01', {'a': [tum(13.5, 5.0)]}), [[8]])
eq('TUM: E under 13.5 is interrupted (skills from the E ceiling)', model(3, '2025-05-01', {'a': [tum(13.4, 5.0)]}), [[6]])
eq('TUM: E 16.0 with DD at 70% of own other pass is interrupted',
   model(3, '2025-05-01', {'a': [tum(16.0, 7.0), tum(18.0, 10.0)]}), [[7, 8]])
eq('TUM: E 16.5 is full whatever the DD', model(3, '2025-05-01', {'a': [tum(16.5, 4.0), tum(18.0, 10.0)]}), [[8, 8]])
eq('TUM: very low E is at least one skill', model(3, '2025-05-01', {'a': [tum(1.0, 0.5)]}), [[1]])


# ---------- Gaofei pages (Junior Worlds and WAGC 2026), made-up athletes ----------
def gaofei(title, *rows):
    b = C.Book('Test', '2026-11-12', None, 'u')
    C.gaofei(['Revised\n%s\nPlace Surname Given name Repr Year Level S1 L E D P Total Score\n%s\nLegend\n1 2 3.0 4.0' % (title, '\n'.join(rows))], b)
    b.finish()
    return b.m


def gf_marks(m):
    return [[(f['MarkTTT_G'], f['DifficultyT_G'], f['NElements']) for f in (m['Frames'][i] for i in p['Frames'])]
            for p in m['Performances'].values()]


g = gaofei('Individual trampoline \u2014 AG1 WOMEN \u2014 Qualification',
           '1. Q1 (2) #11111 VAN TEST Mia Jo AUS 2014 0 0 0 2 2 2 2 2 0 3 0 18.7 9.70 17.37 45.77 105.10',
           '4 4 4 4 4 6 4 6 4 5 0 15.5 17.4 9.50 16.93 59.33',
           '2. #22222 SAMPLE Ana NZL 2013 8 4 6 6 6 4 6 6 6 8 2 13.8 9.00 13.60 34.40 74.00',
           '8 6 6 8 8 5 7 6 8 8 20 11.0 -2.0 9.40 13.60 39.60', '5.6',
           '3. #33333 EXAMPLE Zoe GBR 2013 6 9 2.5 1.50 3.12 0.2 6.92 6.92', '0')
eq('Gaofei: competition and round', ([c['Title'] for c in g['Competitions'].values()], [s['Name'] for s in g['Stages'].values()]),
   (['Youth U13 Women TRP'], ['Qualification']))
eq('Gaofei: name, country, year of birth', g['Athletes'][1],
   {'GivenName': 'Mia Jo', 'Surname': 'Van Test', 'Representing': 'AUS', 'Sex': 'female', 'YearOfBirth': 2014})
eq('Gaofei TRP: full routines; -2.0 for the 1st routine printed in the 2nd one\'s row; stopped after 2 skills, then not started',
   gf_marks(g), [[(45770, 0, 10), (59330, 174, 10)], [(34400, 0, 10), (39600, 56, 10)], [(6920, 0, 2), (0, 0, 0)]])
eq('Gaofei DMT: penalty, one-skill pass, DNS',
   gf_marks(gaofei('Double mini-trampoline \u2014 JUNIOR MEN \u2014 Qualification',
                   '1. #44444 TEST Sam AUS 2010 9 10 6 17.5 6.8 0.6 23.70 42.90', '4 15.6 3.6 19.20',
                   '2. #55555 SAMPLE Lee NZL 2010 DNS 0', 'DNS')),
   [[(23700, 68, 2), (19200, 36, 1)], [(0, 0, 0), (0, 0, 0)]])
eq('Gaofei TUM: 8 and 7 skills', gf_marks(gaofei('Tumbling \u2014 AG3 MEN \u2014 Final 1',
   '1. #66666 TEST Max AUS 2008 1 0 4 2 2 0 0 5 0 18.6 8.8 27.40 27.40', '2. #77777 SAMPLE Kim NZL 2008 1 4 4 4 2 2 1 16.2 3.3 19.50 19.50')),
   [[(27400, 88, 8)], [(19500, 33, 7)]])
eq('Gaofei: synchro is skipped', gaofei('Synchronised trampoline \u2014 AG1 MIXED \u2014 Final', '1. #1 TEST Max AUS 2008 1 2.0 3.0')['Performances'], {})


# ---------- 3. the event files in data/events ----------
EVENTS = os.path.join(ROOT, 'data', 'events')
files = sorted(p for p in glob.glob(os.path.join(EVENTS, '*.json')) if not p.endswith('index.json'))
index = json.load(open(os.path.join(EVENTS, 'index.json'), encoding='utf-8'))
ids = {os.path.basename(p)[:-5] for p in files}
check('index.json lists every event file', ids <= {e['id'] for e in index}, sorted(ids - {e['id'] for e in index}))
check('index.json has no missing files', {e['id'] for e in index} <= ids, sorted({e['id'] for e in index} - ids))
check('index.json ids are unique', len(index) == len({e['id'] for e in index}))
for e in index:
    check('index %s: name, begin, end, source' % e['id'][-6:],
          e.get('name') and len(e.get('begin', '')) == 10 and len(e.get('end', '')) == 10 and e['begin'] <= e['end']
          and e.get('source') == 'results book', e)
    check('index %s: says if the book gives the skills done' % e['id'][-6:], e.get('skills') in ('counted', 'estimated'), e)

MAX_SKILLS = {0: 10, 2: 2, 3: 8}
# Arosa, GymResult and Gaofei (Nanjing 2026 Junior Worlds and WAGC, not the senior Worlds) books give each routine's skills done
BOOK_GIVES_SKILLS = ('Arosa', 'Nissen', 'Riccione', 'Junior World Championships Nanjing', 'Age Group Competitions Nanjing')
for path in files:
    tag = os.path.basename(path)[-11:-5]
    m = json.load(open(path, encoding='utf-8'))
    eq(tag + ': sections', sorted(m), sorted(['Event', 'Competitions', 'Stages', 'Groups', 'Performances', 'Frames', 'Athletes']))
    eq(tag + ': UUID is the file name', m['Event']['UUID'], os.path.basename(path)[:-5])
    entry = next((e for e in index if e['id'] == m['Event']['UUID']), {})
    eq(tag + ': index dates match the event', (entry.get('begin'), entry.get('end')),
       (m['Event']['StartDate'][:10], m['Event']['EndDate'][:10]))
    bad = []
    for cid, c in m['Competitions'].items():
        if c['Discipline'] not in MAX_SKILLS:
            bad.append('competition %s discipline %r' % (cid, c['Discipline']))
        for sid in c['Stages']:
            if str(sid) not in m['Stages'] or str(sid) not in m['Groups']:
                bad.append('competition %s: stage %s missing' % (cid, sid))
                continue
            for pid in m['Groups'][str(sid)]['Performances']:
                p = m['Performances'].get(str(pid))
                if not p:
                    bad.append('performance %s missing' % pid)
                    continue
                if any(str(a) not in m['Athletes'] for a in p['Athletes']):
                    bad.append('performance %s: athlete missing' % pid)
                for fid in p['Frames']:
                    f = m['Frames'].get(str(fid))
                    if f is None:
                        bad.append('frame %s missing' % fid)
                    elif not (0 <= f.get('NElements', -1) <= MAX_SKILLS[c['Discipline']]):
                        bad.append('frame %s: %r skills' % (fid, f.get('NElements')))
                    elif f.get('SubState') != 1 and not (0 <= f.get('MarkTTT_G', 0) <= 90000):
                        bad.append('frame %s: score %r' % (fid, f.get('MarkTTT_G')))
    check(tag + ': every link resolves, skill counts and scores in range', not bad, bad[:5])
    names = [a for a in m['Athletes'].values() if not (a.get('Surname') and a.get('Representing'))]
    check(tag + ': every athlete has a surname and country', not names, names[:3])
    dates = [a for a in m['Athletes'].values() if set(a) - {'GivenName', 'Surname', 'Representing', 'Sex', 'YearOfBirth'}]
    check(tag + ': athletes keep only name, country, sex and year of birth', not dates, dates[:3])

    gives = any(w in m['Event']['Title'] for w in BOOK_GIVES_SKILLS)
    eq(tag + ': index says counted or estimated skills', entry.get('skills'), 'counted' if gives else 'estimated')
    if gives:
        continue
    redo = copy.deepcopy(m)
    for f in redo['Frames'].values():
        if f.get('SubState') != 1 and f.get('MarkTTT_G'):
            f.pop('NElements', None)
    C.estimate_elements(redo)
    diff = [k for k in m['Frames'] if m['Frames'][k].get('NElements') != redo['Frames'][k].get('NElements')]
    check(tag + ': skills done match the estimate rules (re-run convert.py after changing them)', not diff,
          '%d frames differ, e.g. %s' % (len(diff), diff[:5]))

print('%d results-book tests passed, %d failed' % (passed, failed))
sys.exit(1 if failed else 0)
