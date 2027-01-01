#!/usr/bin/env python3
"""Results-book converter: World Gymnastics results-book PDFs -> event files the Athlete Dashboard loads like Sporttech events.

Usage:
  python3 tools/results-books/convert.py <book.pdf> --id <uuid> --title "<event title>" --start YYYY-MM-DD [--end YYYY-MM-DD] [--wgym <WGYM event id>]
      [--only "<first-line text>"] [--division "<division>"]

--only / --division (Swiss Timing books): the 2023 Birmingham book holds both the WAGC ("Age Group Competitions") and the
1st Junior World Championships; convert it twice, once with --only "Age Group Competitions" and once with
--only "Junior World Championships" --division "Junior U17".

The WGYM event ID (for the link to the event page on gymnastics.sport) is read from the file name as downloaded from WGYM
("17772-ResultsbookMedia_1.pdf") when --wgym isn't given.

Writes data/events/<uuid>.json (same shape as the proxy's saved Sporttech copies: Event, Competitions, Stages, Groups,
Performances, Frames, Athletes) and adds the event to data/events/index.json.

Layouts read:
  * Swiss Timing books (World Championships 2022-25; WAGC 2022-23 with "Men's Trampoline - Age Group 1" headings):
    "Men's Trampoline / Qualification / Results" pages, athlete names "SURNAME Given".
  * WAGC books (World Age Group Competitions 2025, the Junior World Championships, "Juniors" = Junior U17, and the
    Alkmaar 2026 World Cup, "Seniors"): pages with "__Marker__" lines and "Results: Age Group 1 Individual Women ..."
    titles, athlete names "Given SURNAME". Where the round label isn't above the title it is read from the marker.
  * "#1: / #2:" books (Palm Beach World Cup 2023): "Event Results - Individual Trampoline F / SR" pages, round in the
    page heading (Q1, Q2, Final1, Final 2).
  * Tissot books (World Games Chengdu 2025): "Men's Tumbling / ... Qualification / Results" pages; qualification,
    semi-finals and finals (bronze and gold finals together).
  * Arosa (Nissen Cup) books: "Individual Women - Qualification" tables with each skill's deductions (S1..S9, L), so the
    skills done are counted, not estimated.
  * A text copy of a book (a .txt file in place of the PDF; Baku World Cup 2024, whose book isn't on WGYM): the
    "Entry List by NOC" lines and the "Qualification 1 / TRA - Women's Individual / Results" sections, a blank line
    between sections. Each routine's parts are checked against its score; a mismatch is printed ("check: ...").
  * Gaofei books (Junior World Championships and WAGC, Nanjing 2026): "Individual trampoline — AG1 MEN — Qualification"
    pages with each skill's deductions (S1..S10, L), so the skills done are counted, not estimated. Each routine's E is
    checked against its deductions and its parts against its score; a mismatch is printed ("check: ...").
  * GymResult books (Riccione World Cup 2025, 2026): "INDIVIDUAL #1 total # E H D ToF" lines, with the skills done (#).
Individual trampoline, double mini and tumbling only (synchro and team-ranking pages are skipped; team finals are kept).

Results books don't give the number of skills done, so it is estimated. A trampoline routine is complete with HD over 9.0
or E over 18.0 (the most 9 skills can get); otherwise it is interrupted with HD under 8.0 (HD 7.0-7.9 with a full routine's
time of flight for its DD is complete), or a time of flight under 90% of the athlete's longest other routine in the book (no
other routine: HD under 8.5, 8.2 under the harsher HD deductions); its skills ~ HD (one point of HD per skill), see estimate_trp. A double mini pass is complete with E above the one-skill ceiling (18.0 in 2022-2024, 16.0 from 2025);
at or below it, it is one skill when its DD is no more than 75% of the athlete's DD on a full pass in that competition (with no
full pass of their own: 60% of the competition's median), see DMT_ONE_SKILL_*. A tumbling pass is interrupted with E under
13.5, or under 16.5 with a DD no more than 70% of the athlete's highest DD on another pass there; its skills are read from the
E ceiling (2 x (skills + 2): 18.0 for 7, 16.0 for 6), see estimate_tum.

Needs pdfplumber.
"""
import argparse, json, logging, os, re, sys, unicodedata

logging.disable(logging.CRITICAL)
import difflib  # noqa: E402
import pdfplumber  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'data', 'events')
NUM = r'-?\d+\.\d{3}'
DISC = {'trampoline': 0, 'tra': 0, 'double mini': 2, 'double mini trampoline': 2, 'dmt': 2, 'tumbling': 3, 'tum': 3}
DISC_TAG = {0: 'TRP', 2: 'DMT', 3: 'TUM'}
# WAGC age groups -> the Australian international stream names competitionSource reads
AGE_GROUP = {'Age Group 1': 'Youth U13', 'Age Group 2': 'Youth U15', 'Age Group 3': 'Junior 17+', 'Juniors': 'Junior U17'}
AGE_GROUP_4 = {'Age Group 1': 'Youth U13', 'Age Group 2': 'Youth U15', 'Age Group 3': 'Junior U17', 'Age Group 4': 'Junior 17+'}
MONTHS = {m: i + 1 for i, m in enumerate(['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'])}


def fold(s):
    return ''.join(c for c in unicodedata.normalize('NFKD', s) if not unicodedata.combining(c)).lower()


def title_case(surname):
    """SITKOWSKI -> Sitkowski, McGUINNESS -> McGuinness, DIAZ BALLAS -> Diaz Ballas, BARDIN-PETRICH -> Bardin-Petrich."""
    def word(w):
        if re.match(r"^M[cC][A-Z]", w):
            return 'Mc' + w[2:3].upper() + w[3:].lower()
        return re.sub(r"(^|[-'])(\w)", lambda m: m.group(1) + m.group(2).upper(), w.lower())
    return ' '.join(word(w) for w in surname.split())


def split_name(name, surname_first):
    """'SITKOWSKI Troy' / 'Troy SITKOWSKI' -> (given, SURNAME). Surname = the all-caps words."""
    name = re.sub(r'-\s+', '-', name)
    toks = name.split()
    up = [t for t in toks if t.upper() == t and re.search(r'[A-Z]', t) and len(t) > 1 or re.match(r'^Mc[A-Z]+$', t)]
    if not up:
        up = toks[:1] if surname_first else toks[-1:]
    given = [t for t in toks if t not in up]
    return ' '.join(given), ' '.join(up)


# ---------- entry lists (names, NOC, year / date of birth, gender) ----------
def read_entries(pages):
    entries, gender, noc = [], None, None
    for t in pages:
        # Alkmaar 2026: a marker is drawn over the first page's heading ("Entry List B__Marker__: ...")
        if not re.search(r'Entry List [Bb]y NOC', t) and not ('Entry List' in t and 'Year Of Birth' in t):
            continue
        g = 'M' if re.search(r'\bMen\b', t) else 'F' if re.search(r'\bWomen\b', t) else gender
        gender = g
        for line in t.split('\n'):
            if re.match(r'^(NOC|FIG|Number|Code)\b', line.strip()):
                continue
            m = re.match(r'^([A-Z]{3}\d?)\s+-?\s*[A-Z][\w ,.\'()-]*$', line.strip())
            if m and not re.search(r'\d{4,}', line):
                noc = m.group(1)
                continue
            # Worlds: NAME licence codes DD MON YYYY ; WAGC: NAME licence codes YYYY
            m = re.match(r'^(.+?)\s+(\d{3,6})\s+([A-Z](?:[ ,]+[A-Z])*)\s+(?:(\d{1,2}) ([A-Z]{3}) )?(\d{4})$', line.strip())
            if m and noc:
                given, sur = split_name(m.group(1), True)
                dob = '%s-%02d-%02d' % (m.group(6), MONTHS.get(m.group(5), 1), int(m.group(4))) if m.group(4) else None
                entries.append({'noc': noc, 'given': given, 'surname': sur, 'yob': int(m.group(6)), 'dob': dob, 'gender': gender})
    return entries


def find_entry(entries, noc, given, sur, gender):
    fg, fs = fold(given), fold(sur)
    best = None
    for e in entries:
        if e['noc'] != noc or (gender and e['gender'] and e['gender'] != gender):
            continue
        es, eg = fold(e['surname']), fold(e['given'])
        if (es == fs or es.startswith(fs) or fs.startswith(es)) and (eg == fg or eg.startswith(fg) or fg.startswith(eg) or not fg):
            if es == fs and eg == fg:
                return e
            best = best or e
    if best or not fs:
        return best
    # Palm Beach 2023: garbled entry-list names ("MarKn", "Zinyi") and a lost NOC heading. Same surname and sex,
    # a close given name, the same NOC first; the name from the results is kept (given=None).
    cands = [e for e in entries if fold(e['surname']) == fs and (not gender or not e['gender'] or e['gender'] == gender)]
    score = lambda e: (e['noc'] == noc, difflib.SequenceMatcher(None, fold(e['given']), fg).ratio())
    cands = [e for e in cands if score(e)[1] >= 0.6]
    if cands:
        return dict(max(cands, key=score), given=None)
    return None


# ---------- model building ----------
class Book:
    def __init__(self, title, start, end, uid):
        self.m = {'Event': {'Title': title, 'StartDate': start + 'T00:00:00Z', 'EndDate': (end or start) + 'T00:00:00Z', 'UUID': uid},
                  'Competitions': {}, 'Stages': {}, 'Groups': {}, 'Performances': {}, 'Frames': {}, 'Athletes': {}}
        self.ids = {'c': 0, 's': 0, 'p': 0, 'f': 0, 'a': 0}
        self.comp_by, self.stage_by, self.ath_by, self.seen = {}, {}, {}, set()

    def nid(self, k):
        self.ids[k] += 1
        return self.ids[k]

    def comp(self, title, disc):
        if title not in self.comp_by:
            cid = self.nid('c')
            self.m['Competitions'][cid] = {'ID': cid, 'Title': title, 'Discipline': disc, 'Stages': []}
            self.comp_by[title] = cid
        return self.comp_by[title]

    def stage(self, cid, kind, name):
        key = (cid, kind, name)
        if key not in self.stage_by:
            sid = self.nid('s')
            self.m['Stages'][sid] = {'ID': sid, 'Kind': kind, 'Name': name, 'Groups': [sid]}
            self.m['Groups'][sid] = {'Performances': []}
            self.m['Competitions'][cid]['Stages'].append(sid)
            self.stage_by[key] = sid
        return self.stage_by[key]

    def athlete(self, entries, noc, given, sur, gender, yob=None):
        e = find_entry(entries, noc, given, sur, gender) or ({'given': given, 'surname': sur, 'yob': yob, 'dob': None} if yob else None)
        if e:
            given, sur = e['given'] or given, e['surname']
        key = (noc, fold(given), fold(sur))
        if key not in self.ath_by:
            aid = self.nid('a')
            a = {'GivenName': given, 'Surname': title_case(sur), 'Representing': noc, 'Sex': {'M': 'male', 'F': 'female'}.get(gender, '')}
            # Year of birth only: the full date isn't needed (many athletes are children), so it isn't kept.
            yob = e and (e['yob'] or (e['dob'] and int(e['dob'][:4])))
            if yob:
                a['YearOfBirth'] = yob
            self.m['Athletes'][aid] = a
            self.ath_by[key] = aid
        return self.ath_by[key]

    def perform(self, sid, aid, frames):
        """Frames stay a live list until finish(): a 2nd routine line can follow the athlete line."""
        if (sid, aid) in self.seen:
            return
        self.seen.add((sid, aid))
        pid = self.nid('p')
        self.m['Performances'][pid] = {'Athletes': [aid], 'Frames': frames}
        self.m['Groups'][sid]['Performances'].append(pid)

    def finish(self):
        for p in self.m['Performances'].values():
            fids = []
            for fr in p['Frames']:
                fid = self.nid('f')
                self.m['Frames'][fid] = fr
                fids.append(fid)
            p['Frames'] = fids


def frame(disc, d=None, e=None, t=None, h=None, mark=None, dns=False):
    if dns or mark is None:
        return {'State': 3, 'SubState': 1, 'NElements': 0, 'MarkTTT_G': 0, 'DifficultyT_G': 0, 'TimeTMS_G': 0}
    f = {'State': 3, 'SubState': 0, 'MarkTTT_G': round(mark * 1000), 'DifficultyT_G': round((d or 0) * 10), 'ETotalT_G': round((e or 0) * 10)}
    if disc == 0:
        f['TimeTMS_G'] = round((t or 0) * 1000)
        f['Displacement_G'] = round((h or 0) * 100)
    else:
        f['TimeTMS_G'] = 0
    return f


def estimate_elements(model):
    """NElements from the scores (results books don't give it)."""
    estimate_trp(model)
    estimate_dmt(model)
    estimate_tum(model)


# Trampoline: E and HD both come off 1.0 per skill not done, so a routine of n skills has E at most 2n and HD at most n
# (18.0 and 9.0 for 9 skills), and its time of flight is about one tenth shorter per skill. Checked against Sporttech's
# skill counts (AUS Championships and National Clubs 2022-2026, 6,900 routines).
TRP_FULL_HD = [('2022-01-01', 850), ('2026-11-01', 820)]   # HD (hundredths) below this: interrupted. Lower from the harsher
                                                            # HD deductions (2026-11-01 at WGYM events, every results book)
TRP_STOPPED_HD = 800             # HD under this: interrupted, whatever the time of flight; between this and TRP_FULL_HD the
                                 # time of flight decides when the athlete has another routine in the book
TRP_TOF_SHARE = 0.9              # ToF under this share of the athlete's longest other routine in the book: interrupted
# A full routine can score HD 7.0-7.9: in the books that give the skills done, 6 of the 15 second routines and finals with HD
# 7.6-7.9 had all ten. Its time of flight gives it away: a missing skill costs about a tenth. So it is complete when its ToF fits its DD (the line in DDRules.airTime, js/dd-rules.js: usually within 0.6 s) and is no
# shorter than the athlete's longest other routine. Checked against every book that gives the skills done: no false hits.
TRP_LOW_HD = 700                 # HD from here up to TRP_STOPPED_HD can still be a full routine
TRP_AIR = {'male': (11400, 31), 'female': (11700, 25)}   # ToF (ms) of a full routine = first + second x DD (tenths)
TRP_AIR_UNDER = 700              # ms under that line that still fits
TRP_AIR_DD = 60                  # the line was measured from DD 6.0 up; a 1st routine's part DD is under it
TRP_AIR_SHARE = 0.97             # and at least this share of the athlete's longest other routine


def estimate_trp(model):
    """NElements for trampoline routines. Over either ceiling (HD 9.0, E 18.0): 10 skills. Otherwise interrupted with HD
    under TRP_STOPPED_HD (unless its time of flight is a full routine's, see full_air); from there the time of flight
    decides (under TRP_TOF_SHARE of the athlete's longest other routine in the book: interrupted), or, with no other routine,
    HD under TRP_FULL_HD. An interrupted routine's skills: HD rounded (about one point per skill), at least what its HD and
    E ceilings need."""
    def get(d, k):
        return d[k] if k in d else d[str(k)]
    date = model['Event']['StartDate'][:10]
    full_hd = next((h for since, h in reversed(TRP_FULL_HD) if date >= since), TRP_FULL_HD[0][1])
    def full_air(f, sex, ref):
        """HD 7.0-7.9, but in the air as long as a full routine of its DD, and as long as the athlete's other routines."""
        h, d, t = f.get('Displacement_G', 0), f.get('DifficultyT_G', 0), f.get('TimeTMS_G', 0)
        if h < TRP_LOW_HD or d < TRP_AIR_DD or sex not in TRP_AIR:
            return False
        return t >= TRP_AIR[sex][0] + TRP_AIR[sex][1] * d - TRP_AIR_UNDER and t >= TRP_AIR_SHARE * ref

    own = {}
    for c in model['Competitions'].values():
        if c['Discipline'] != 0:
            continue
        for sid in c['Stages']:
            for pid in get(model['Groups'], sid)['Performances']:
                p = get(model['Performances'], pid)
                for fid in p['Frames']:
                    f = get(model['Frames'], fid)
                    if not f.get('SubState') and f.get('MarkTTT_G'):
                        own.setdefault(p['Athletes'][0], []).append(f)
    for aid, fs in own.items():
        sex = get(model['Athletes'], aid).get('Sex')
        for f in fs:
            if 'NElements' in f:
                continue
            h, e, t = f.get('Displacement_G', 0), f.get('ETotalT_G', 0), f.get('TimeTMS_G', 0)
            ref = max([g.get('TimeTMS_G', 0) for g in fs if g is not f] or [0])
            if h > 900 or e > 180 or h < TRP_STOPPED_HD and full_air(f, sex, ref):
                stopped = False
            elif h < TRP_STOPPED_HD or not ref:
                stopped = h < full_hd
            else:
                stopped = t < TRP_TOF_SHARE * ref
            least = -(-max(h * 10, e * 50) // 1000)                # ceil(max(HD, E / 2)) in thousandths: HD in hundredths x 10, E in tenths x 100 / 2
            f['NElements'] = max(1, least, min(9, round(h / 100))) if stopped else 10


# Double mini: a pass stopped after one skill has a lower E ceiling than a full pass (20.0): 18.0 under the 2022-2024
# code, 16.0 from 2025. Date the ceiling changed -> ceiling (E in tenths), latest last.
DMT_ONE_SKILL_E_MAX = [('2022-01-01', 180), ('2025-01-01', 160)]
DMT_ONE_SKILL_DD = 0.75          # one skill: DD no more than this share of the athlete's DD on a full pass in the same competition
DMT_ONE_SKILL_DD_FIELD = 0.6     # no full pass of their own there: share of the competition's median full-pass DD
DMT_LOW_E = 120                  # E below this (tenths): one skill, whatever the DD


def estimate_dmt(model):
    """NElements for double mini passes (2 or 1). E above the one-skill ceiling: a full pass. At or below it, both are
    possible (a full pass with poor execution), so the DD decides: a one-skill pass carries only one skill's DD, about half a
    full pass's. Frames that already have NElements (the book gives the skills done) are kept, and count as references."""
    def get(d, k):
        return d[k] if k in d else d[str(k)]
    date = model['Event']['StartDate'][:10]
    cap = next((e for since, e in reversed(DMT_ONE_SKILL_E_MAX) if date >= since), DMT_ONE_SKILL_E_MAX[0][1])
    own, field = {}, {}                # (competition, athlete) -> [frame], competition -> [full-pass DD]
    for cid, c in model['Competitions'].items():
        if c['Discipline'] != 2:
            continue
        for sid in c['Stages']:
            for pid in get(model['Groups'], sid)['Performances']:
                p = get(model['Performances'], pid)
                for fid in p['Frames']:
                    f = get(model['Frames'], fid)
                    if f.get('SubState') or not f.get('ETotalT_G'):
                        continue
                    own.setdefault((cid, p['Athletes'][0]), []).append((fid, f))
                    if f['ETotalT_G'] > cap or f.get('NElements') == 2:
                        field.setdefault(cid, []).append(f['DifficultyT_G'])
    for (cid, _), fs in own.items():
        full = [f['DifficultyT_G'] for _, f in fs if f['ETotalT_G'] > cap or f.get('NElements') == 2]
        ref = max(full) if full else None
        dds = sorted(field.get(cid, []))
        med = dds[len(dds) // 2] if dds else None
        for fid, f in fs:
            if 'NElements' in f:
                continue
            e, dd = f['ETotalT_G'], f['DifficultyT_G']
            if e < DMT_LOW_E:
                one = True
            elif e >= cap:            # a one-skill pass at the ceiling would need no deduction at all: read it as full
                one = False
            elif ref:
                one = dd <= DMT_ONE_SKILL_DD * ref
            else:
                one = med is not None and dd <= DMT_ONE_SKILL_DD_FIELD * med
            f['NElements'] = 1 if one else 2


# Tumbling: each E judge marks out of 10 for 8 skills, 9 for 7 and so on, so the two E scores add to at most 2 x (skills + 2):
# 20.0 for 8, 18.0 for 7, 16.0 for 6. Checked against Sporttech's skill counts (AUS Championships and National Clubs
# 2022-2026, 5,600 passes): an interrupted pass rarely comes within a point of its ceiling and usually sits 1-2 points
# under it, and it loses its last skills, usually the hardest, so its DD drops well below the athlete's other passes.
TUM_FULL_E = 135                 # E (tenths) at or above this: 8 skills, unless the DD says otherwise (below)
TUM_LOW_DD_E = 165               # E below this and DD no more than TUM_LOW_DD x the athlete's highest other DD there: interrupted
TUM_LOW_DD = 0.7


def estimate_tum(model):
    """NElements for tumbling passes. A pass is interrupted with E under TUM_FULL_E, or with E under TUM_LOW_DD_E and a DD
    no more than TUM_LOW_DD of the athlete's highest DD on another pass in the same competition. An interrupted pass's
    skills: the count whose E ceiling (2 x (skills + 2)) is 1-2 points above its E, at most 7."""
    def get(d, k):
        return d[k] if k in d else d[str(k)]
    own = {}
    for cid, c in model['Competitions'].items():
        if c['Discipline'] != 3:
            continue
        for sid in c['Stages']:
            for pid in get(model['Groups'], sid)['Performances']:
                p = get(model['Performances'], pid)
                for fid in p['Frames']:
                    f = get(model['Frames'], fid)
                    if not f.get('SubState') and f.get('ETotalT_G'):
                        own.setdefault((cid, p['Athletes'][0]), []).append(f)
    for fs in own.values():
        for f in fs:
            if 'NElements' in f:
                continue
            e, dd = f['ETotalT_G'], f['DifficultyT_G']
            others = [g['DifficultyT_G'] for g in fs if g is not f]
            ref = max(others) if others else 0
            if e >= TUM_FULL_E and not (e < TUM_LOW_DD_E and ref and dd <= TUM_LOW_DD * ref):
                f['NElements'] = 8
            else:
                f['NElements'] = max(1, min(7, -(-e // 20) - 1))      # ceil(E / 2 - 1), E in points


# ---------- Swiss Timing (World Championships) ----------
ST_ROUND = {'Qualification': (0, 'Qualification'), 'Qualifications': (0, 'Qualification'), 'Qualification Round 2': (6, 'Qualification 2'), 'Individual Final': (3, 'Final'),
            'Final': (3, 'Final'), 'Final 1': (8, 'Final 1'), 'Final 2': (7, 'Final 2'), 'Team Final': (5, 'Team final'),
            'Semi Finals': (0, 'Semi-final')}   # 2023 Junior Worlds: a one-day event, semi-finals then finals


def swiss_timing(pages, book, entries, division='Senior', only=None):
    nocs = set(e['noc'] for e in entries)
    # Swiss Timing WAGC books (2023) head pages "Women's Trampoline - Age Group 1". Four age groups that year
    # (11-12, 13-14, 15-16, 17-21) against three from 2025, so the 15-16 group is Junior U17 and 17-21 Junior 17+.
    ages = AGE_GROUP_4 if any(re.search(r" - Age Group 4$", t, re.M) for t in pages) else AGE_GROUP
    for t in pages:
        lines = [l.strip() for l in t.split('\n')]
        if 'Results' not in lines or (only and only not in lines[0]):
            continue
        heads = [(i, re.match(r"^(Men|Women)'s (Trampoline|Double Mini|Double Mini Trampoline|Tumbling)(?: - (Age Group \d))?$", l))
                 for i, l in enumerate(lines)]
        head, hm = next(((i, m) for i, m in heads if m), (None, None))
        if head is None or head + 1 >= len(lines):
            continue
        rnd = lines[head + 1]
        if rnd not in ST_ROUND:
            continue
        gender = 'M' if hm.group(1) == 'Men' else 'F'
        disc = DISC[hm.group(2).lower()]
        kind, rname = ST_ROUND[rnd]
        div = ages[hm.group(3)] if hm.group(3) else division
        cid = book.comp('%s %s %s' % (div, 'Men' if gender == 'M' else 'Women', DISC_TAG[disc]), disc)
        sid = book.stage(cid, kind, rname)
        body = lines[lines.index('Results') + 1:]
        pending = []      # exercise lines seen before the athlete line (1st)
        cur = None        # (aid, frames) of the latest athlete, for a following 2nd exercise line
        for l in body:
            ex = re.match(r'^(1st|2nd)\s+(.*)$', l)
            if ex:
                nums = re.findall(NUM, ex.group(2))
                if disc == 0:
                    fr = frame(0, *map(float, nums[:4]), mark=float(nums[-1])) if len(nums) >= 5 else frame(0, dns=True)
                else:
                    fr = frame(disc, float(nums[0]), float(nums[1]), mark=float(nums[-1])) if len(nums) >= 3 else frame(disc, dns=True)
                if ex.group(1) == '1st':
                    pending = [fr]
                elif cur and len(cur[1]) < 2:
                    cur[1].append(fr)
                continue
            # Athlete line: [rank] NAME NOC [group] numbers. The rank is left off for an athlete who didn't start
            # ("ZUREK Sandra POL 3 DNS"); the NOC is the first token that is a real NOC ("del SER Carlos ESP").
            pre = re.match(r'^(?:(=?\d+|-|DNS|DNF)\s+)?(.*)$', l)
            toks = pre.group(2).split(' ')
            k = next((k for k in range(1, len(toks)) if toks[k] in nocs), None)
            if k is None or not re.match(r'^[A-Za-z]', toks[0]):
                continue
            name, noc, after = ' '.join(toks[:k]), toks[k], ' '.join(toks[k + 1:])
            given, sur = split_name(name, True)
            aid = book.athlete(entries, noc, given, sur, gender)
            rest = re.findall(NUM, after)
            if pending:
                frames = pending
                pending = []
            elif disc == 0 and len(rest) >= 5:           # finals: D E T H [Pen] Total on the athlete line
                frames = [frame(0, *map(float, rest[:4]), mark=float(rest[-1]))]
            elif disc != 0 and len(rest) >= 3:
                frames = [frame(disc, float(rest[0]), float(rest[1]), mark=float(rest[-1]))]
            else:
                continue
            cur = (aid, frames)
            book.perform(sid, aid, frames)


# ---------- WAGC ----------
WAGC_ROUND = {'Q1': (0, 'Qualification'), 'Q2': (6, 'Qualification 2'), 'Finals': (3, 'Final'), 'F1': (8, 'Final 1'), 'F2': (7, 'Final 2')}


def wagc(pages, book, entries):
    for t in pages:
        lines = [l.strip() for l in t.split('\n')]
        tl = next((l for l in lines if l.startswith('Results: ')), None)
        if not tl:
            continue
        m = re.match(r'^Results: (Age Group \d|Juniors|Seniors) Individual (Men|Women) (Trampoline|Double Mini Trampoline|Tumbling)$', tl)
        if not m:
            continue                                     # synchro pages
        rnd = lines[lines.index(tl) - 1]
        if rnd not in WAGC_ROUND:                        # Alkmaar 2026: the round is only in the page's marker
            # the round label is drawn over the marker, so its letters can turn up inside it ("Finalls")
            mk = next((l for l in lines if 'Marker' in l), '')
            rnd = next((r for r in ('Finals', 'F1', 'F2', 'Q1', 'Q2') if re.search(r'\|.?%s.?\|' % '.?'.join(r), mk)), rnd)
        if rnd not in WAGC_ROUND:
            continue
        group, gender, disc = m.group(1), 'M' if m.group(2) == 'Men' else 'F', DISC[m.group(3).lower()]
        kind, rname = WAGC_ROUND[rnd]
        cid = book.comp('%s %s %s' % ('Senior' if group == 'Seniors' else AGE_GROUP.get(group, group), m.group(2), DISC_TAG[disc]), disc)
        sid = book.stage(cid, kind, rname)
        body = lines[lines.index(tl) + 2:]
        nfield = 4 if disc == 0 else 2                   # D E T H / D E
        cur = None
        for l in body:
            if l.startswith('Legend'):
                break
            # 2nd routine / pass: "2 D E [T H] Pen Score"
            m2 = re.match(r'^2\s+(%s(?:\s+%s)+)$' % (NUM, NUM), l)
            if m2 and cur:
                nums = list(map(float, re.findall(NUM, m2.group(1))))
                cur[1].append(fr_wagc(disc, nums, nfield))
                continue
            # athlete line: rank [Q] Given SURNAME NOC [1] numbers...
            ma = re.match(r'^(\d+|-|DNS)\s+(?:(Q|NR|R\d|-)\s+)?(.+?)\s+([A-Z]{3}\d?)\s+(?:1\s+)?(%s.*)$' % NUM, l)
            if ma:
                given, sur = split_name(ma.group(3), False)
                nums = list(map(float, re.findall(NUM, ma.group(5))))
                fr = fr_wagc(disc, nums, nfield)
                cur = [ma.group(3), [fr], ma.group(4), gender, sid]
                cur.append(None)
                flush_wagc(book, entries, cur)
                continue
            # a wrapped surname on its own line ("PLEKHANOVI"): join it to the athlete just read
            if cur and re.match(r"^[A-ZÀ-Ý][A-ZÀ-Ý' -]+$", l) and not re.search(r'\d', l):
                rename_wagc(book, entries, cur, l)


def fr_wagc(disc, nums, nfield):
    if len(nums) < nfield + 2:
        return frame(disc, dns=True)
    d, e = nums[0], nums[1]
    if disc == 0:
        return frame(0, d, e, nums[2], nums[3], mark=nums[5])   # D E T H Pen Score [Total]
    return frame(disc, d, e, mark=nums[3])                     # D E Pen Score [Total]


def flush_wagc(book, entries, cur):
    name, frames, noc, gender, sid = cur[:5]
    given, sur = split_name(name, False)
    aid = book.athlete(entries, noc, given, sur, gender)
    cur[5] = aid
    book.perform(sid, aid, frames)


def rename_wagc(book, entries, cur, more):
    """The surname was on the next line: re-point the performance to the right athlete."""
    name, frames, noc, gender, sid, aid = cur
    cur[0] = name = name + ' ' + more          # a long surname can wrap over two lines ("BUTTERWORTH" / "PASCOE")
    given, sur = split_name(name, False)
    new = book.athlete(entries, noc, given, sur, gender)
    if new != aid:
        for pid, p in book.m['Performances'].items():
            if p['Athletes'] == [aid] and pid in book.m['Groups'][sid]['Performances']:
                p['Athletes'] = [new]
        # drop the placeholder athlete if nothing else uses it
        if not any(aid in p['Athletes'] for p in book.m['Performances'].values()):
            book.m['Athletes'].pop(aid, None)
            for k, v in list(book.ath_by.items()):
                if v == aid:
                    del book.ath_by[k]
        cur[5] = new


# ---------- "#1: / #2:" books (e.g. Palm Beach World Cup 2023) ----------
PB_DISC = {'Individual Trampoline': 0, 'Double Mini': 2, 'Tumbling': 3}


def pb_round(head, disc):
    if re.search(r'Final ?2$', head):
        return (7, 'Final 2')
    if re.search(r'Final ?1?$', head):
        return (3, 'Final') if disc == 0 else (8, 'Final 1')
    if head.endswith('Q2'):
        return (6, 'Qualification 2')
    return (0, 'Qualification')


def palm_beach(pages, book, entries):
    # start lists ("2 318 Ryan MACCAGNAN USA SR M") give the NOC of late entries, whose results rows have none
    bib_noc = {m.group(1): m.group(2) for t in pages for m in re.finditer(r'(?m)^\d+ (\d+) .+? ([A-Z]{3}) SR [MF]$', t)}
    for t in pages:
        lines = [l.strip() for l in t.split('\n')]
        ev = next((re.match(r'^Event Results - (Individual Trampoline|Double Mini|Tumbling) ([FM]) / SR', l) for l in lines
                   if l.startswith('Event Results - ')), None)
        if not ev:
            continue                                     # synchro and other pages
        disc, gender = PB_DISC[ev.group(1)], ev.group(2)
        head = re.sub(r'\s+Page: \d+$', '', lines[0])
        kind, rname = pb_round(head, disc)
        cid = book.comp('Senior %s %s' % ('Men' if gender == 'M' else 'Women', DISC_TAG[disc]), disc)
        sid = book.stage(cid, kind, rname)
        cur = None
        for l in lines:
            # 1 145 Xueying ZHU #1: 17.000 14.4 9.60 15.710 _._ 56.710 56.710   (trampoline: E D HD Time ND Score)
            ma = re.match(r'^(?:\d+T?|-|DNS|DNF)\s+(\d+)\s+(.+?)\s+#1:\s+(.*)$', l)
            m2 = re.match(r'^([A-Z]{3}\s+)?#2:\s+(.*)$', l)
            if ma:
                cur = [ma.group(2), [pb_frame(disc, ma.group(3))], ma.group(1)]
            elif m2 and cur:
                noc = (m2.group(1) or '').strip() or bib_noc.get(cur[2])
                f2 = pb_frame(disc, m2.group(2))
                frames = [f for f in cur[1] + [f2] if f]
                if frames and noc:
                    given, sur = split_name(cur[0], False)
                    book.perform(sid, book.athlete(entries, noc, given, sur, gender), frames)
                cur = None


def pb_frame(disc, rest):
    toks = re.sub(r'\b(\d+\.\d)(\d{1,2}\.\d\d)\b', r'\1 \2', rest).split()   # "17.610.00": D 17.6, HD 10.00
    n = 6 if disc == 0 else 4                            # E D HD Time ND Score / E D ND Score
    if len(toks) < n or not re.match(NUM + '$', toks[0]):
        return None                                      # "__.___": no routine
    v = [float(x) if re.match(r'^-?\d', x) else 0.0 for x in toks[:n]]
    if disc == 0:
        return frame(0, v[1], v[0], v[3], v[2], mark=v[5])
    return frame(disc, v[1], v[0], mark=v[3])


# ---------- World Games (Tissot; e.g. Chengdu 2025: DMT and tumbling, qualification, semi-finals, finals) ----------
WG_ROUND = {'Qualification': (0, 'Qualification'), 'Semi Finals': (2, 'Semi-final'), 'Finals': (3, 'Final')}


def world_games(pages, book, entries):
    for t in pages:
        lines = [l.strip() for l in t.split('\n')]
        if len(lines) < 4 or lines[3] != 'Results':
            continue
        ev = re.match(r"^(Men|Women)'s (Tumbling|Double Mini-Trampoline)$", lines[1])
        rd = re.match(r'^[A-Z]{3} \d+ [A-Z]{3} \d{4} (Qualification|Semi Finals|Finals)$', lines[2])
        if not ev or not rd:
            continue                                     # synchro pages
        gender = 'M' if ev.group(1) == 'Men' else 'F'
        disc = DISC['tumbling' if ev.group(2) == 'Tumbling' else 'dmt']
        cid = book.comp('Senior %s %s' % (ev.group(1), DISC_TAG[disc]), disc)
        sid = book.stage(cid, *WG_ROUND[rd.group(1)])
        first = cur = None
        for l in lines:
            if l.startswith('Legend'):
                break
            # qualification: "1st D E [Pen] Score (rank)" / "1 SURNAME Given NOC Total [Q|R1]" / "2nd ..."
            mx = re.match(r'^(1st|2nd) (%s) (%s)(?: (-%s))? (%s)' % (NUM, NUM, NUM, NUM), l)
            if mx:
                fr = frame(disc, float(mx.group(2)), float(mx.group(3)), mark=float(mx.group(5)), dns=float(mx.group(5)) == 0)
                if mx.group(1) == '1st':
                    first = fr
                elif cur:
                    cur[1].append(fr)
                continue
            ma = re.match(r'^(?:\d+ )?(.+?) ([A-Z]{3}) %s(?: (?:Q|R\d))?$' % NUM, l)
            if ma and rd.group(1) == 'Qualification':
                given, sur = split_name(ma.group(1), True)
                cur = [ma.group(1), [first] if first else []]
                book.perform(sid, book.athlete(entries, ma.group(2), given, sur, gender), cur[1])
                first = None
                continue
            # semi-finals / finals: "[Rank] SURNAME Given NOC Group D E [Pen] Total"
            mf = re.match(r'^(?:\d+ )?(.+?) ([A-Z]{3}) \d (%s) (%s)(?: (-%s))? (%s)$' % (NUM, NUM, NUM, NUM), l)
            if mf:
                given, sur = split_name(mf.group(1), True)
                fr = frame(disc, float(mf.group(3)), float(mf.group(4)), mark=float(mf.group(6)))
                book.perform(sid, book.athlete(entries, mf.group(2), given, sur, gender), [fr])
    order = [0, 2, 3]                                    # the book runs finals first
    for c in book.m['Competitions'].values():
        c['Stages'].sort(key=lambda sid: order.index(book.m['Stages'][sid]['Kind']))


# ---------- Text copies of a results book (Baku World Cup 2024: no PDF on WGYM, converted from the book's text) ----------
# Sections are separated by a blank line: "Entry List by NOC" with "SURNAME Given M|W [codes] licence year" lines under
# "AIN - ..." NOC headings, and "Qualification 1 / TRA - Women's Individual / Results" sections with the combined results.
TX_ROUND = {'Qualification 1': (0, 'Qualification'), 'Qualification 2': (6, 'Qualification 2'), 'Final 2': (7, 'Final 2')}


def text_book(text, book):
    entries, noc = [], None
    for sec in re.split(r'\n\s*\n', text):
        lines = [l.strip() for l in sec.strip().split('\n') if l.strip()]
        if not lines:
            continue
        if lines[0] == 'Entry List by NOC':
            for l in lines[1:]:
                m = re.match(r'^([A-Z]{3}) - ', l)
                if m:
                    noc = m.group(1)
                    continue
                m = re.match(r'^(.+?) ([MW]) (?:[ITSD](?:,[ITSD])* )?\d+ (\d{4})$', l)
                if m and noc:
                    given, sur = split_name(m.group(1), True)
                    entries.append({'noc': noc, 'given': given, 'surname': sur, 'yob': int(m.group(3)), 'dob': None,
                                    'gender': 'M' if m.group(2) == 'M' else 'F'})
            continue
        ev = re.match(r"^(TRA|TUM) - (Men|Women)'s Individual$", lines[1]) if len(lines) > 2 else None
        if not ev or lines[2] != 'Results':
            continue                                     # synchro and anything else
        disc = DISC[ev.group(1).lower()]
        gender = 'M' if ev.group(2) == 'Men' else 'F'
        rnd = lines[0]
        kind, rname = (3, 'Final') if rnd == 'Final 1' and disc == 0 else (8, 'Final 1') if rnd == 'Final 1' else TX_ROUND[rnd]
        cid = book.comp('Senior %s %s' % (ev.group(2), DISC_TAG[disc]), disc)
        sid = book.stage(cid, kind, rname)
        ranked = rnd == 'Qualification 1' or disc != 0  # a routine rank column after H (trampoline) / D (tumbling)
        frames = []
        for l in lines[3:]:
            ma = re.match(r'^\d+ (.+?) ([A-Z]{3}) 1 (.*)$', l)
            mc = re.match(r'^2 ([-\d. ]+)$', l)
            if ma:
                given, sur = split_name(ma.group(1), True)
                frames = [tx_frame(disc, ranked, ma.group(3), l)]
                book.perform(sid, book.athlete(entries, ma.group(2), given, sur, gender), frames)
            elif mc and frames:
                frames.append(tx_frame(disc, ranked, mc.group(1), l))


def tx_frame(disc, ranked, rest, line):
    v = [float(x) for x in re.findall(r'-?\d+\.\d+|\b\d+\b', rest)]
    n = (4 if disc == 0 else 2)                        # E T D H / E D
    if len(v) < n + 2 or not any(v[:n]):
        return frame(disc, dns=True)                    # "0.00 69 0.000 0.000": no routine
    e, rest_v = v[0], v[n:]
    if ranked:
        rest_v = rest_v[1:]                             # skip the routine rank
    score, pen = (rest_v[0], rest_v[1]) if ranked else (rest_v[1], rest_v[0])
    pen = -abs(pen)
    parts = v[:n]
    if abs(sum(parts) + pen - score) > 0.0015:
        print('check: %s' % line, file=sys.stderr)
    if disc == 0:
        return frame(0, v[2], e, v[1], v[3], mark=score)   # E T D H
    return frame(disc, v[1], e, mark=score)                # E D


# ---------- Arosa (Nissen Cup) ----------
AROSA_CAT = {'individual': 'Senior', 'ag2': 'Youth U15', 'ag1': 'Youth U13', 'junior': 'Junior U17'}
AROSA_ROUND = {'Qualification': (0, 'Qualification'), 'Qualification 2': (6, 'Qualification 2'), 'Final': (3, 'Final')}


def arosa(pages, book):
    sec = None              # (sid, gender) of the results table being read; tables run on over pages
    cur = None
    for t in pages:
        for l in (x.strip() for x in t.split('\n')):
            h = re.match(r'^(Individual|AG\d|Junior|Synchro)\s+(Women|Men|Girls|Boys)(?:\s+[\d-]+)?\s+-\s+(Qualification 2|Qualification|Final)(:.*)?$', l)
            if h:
                sec = cur = None
                if h.group(4) or h.group(1) == 'Synchro':
                    continue                            # start lists, judges panels; synchro
                gender = 'F' if h.group(2) in ('Women', 'Girls') else 'M'
                kind, rname = AROSA_ROUND[h.group(3)]
                cid = book.comp('%s %s TRP' % (AROSA_CAT[h.group(1).lower()], 'Women' if gender == 'F' else 'Men'), 0)
                sec = (book.stage(cid, kind, rname), gender)
                continue
            if re.search(r'Medallists|Starting Order|Judges Panel', l):
                sec = cur = None
            if not sec:
                continue
            a = re.match(r'^(\d+)\s+(\d+)\s+(.+?)\s+([A-Z]{3})\s+(\d{4})\s*(.*)$', l)
            if a:
                fr = arosa_routine(a.group(6).split(), True)
                if fr is None:
                    cur = None
                    continue
                given, sur = split_name(a.group(3), True)
                aid = book.athlete([], a.group(4), given, sur, sec[1], int(a.group(5)))
                cur = [fr]
                book.perform(sec[0], aid, cur)
            elif cur is not None and re.match(r'^[-\d. ]+$', l) and len(cur) < 2:
                fr = arosa_routine(l.split(), False)
                if fr:
                    cur.append(fr)


def arosa_routine(toks, first):
    """S1..Sn L E D HD ToF [P] Total [Score]: the deductions count the skills done."""
    if first:
        toks = toks[:-1]                     # cumulative score
    if len(toks) < 6:
        return None
    total = float(toks[-1])
    pen = 0.0
    rest = toks[:-1]
    if rest[-1].startswith('-'):
        pen = float(rest[-1]); rest = rest[:-1]
    e, d, hd, tof = map(float, rest[-4:])
    if abs(e + d + hd + tof + pen - total) > 0.02:
        print('  check: %s' % ' '.join(toks), file=sys.stderr)
    fr = frame(0, d, e, tof, hd, mark=total)
    # S1..S9 + L: L is the 10th skill's deduction with the landing, so a full routine has 10 values; a routine
    # stopped after n skills has n values plus the landing.
    nd = len(rest) - 4
    fr['NElements'] = 10 if nd >= 10 else max(0, nd - 1)
    return fr


# ---------- Gaofei (Junior World Championships and WAGC, Nanjing 2026) ----------
GF_DISC = {'Individual trampoline': 0, 'Double mini-trampoline': 2, 'Tumbling': 3}
GF_DIV = {'JUNIOR': 'Junior U17', 'AG1': AGE_GROUP['Age Group 1'], 'AG2': AGE_GROUP['Age Group 2'], 'AG3': AGE_GROUP['Age Group 3']}
GF_ROUND = {'Qualification': (0, 'Qualification'), 'Qualification2': (6, 'Qualification 2'), 'Final': (3, 'Final'),
            'Final 1': (8, 'Final 1'), 'Final 2': (7, 'Final 2')}
GF_SKILLS = {0: 10, 2: 2, 3: 8}


def gaofei(pages, book):
    """Each round has a results table (which can run on to pages with no title), then the E judges' marks, then a shorter
    table of who goes through. The first table is the full one; perform() ignores an athlete's repeat in the last."""
    sec = None                          # (title match, discipline) of the round being read
    for t in pages:
        lines = [l.strip() for l in t.split('\n')]
        title = next((l for l in lines[:6] if ' — ' in l), None)
        if title:
            sec = None
            m = re.match(r'^(.+?) — (JUNIOR|AG\d) (MEN|WOMEN) — (.+)$', title)
            if m and m.group(1) in GF_DISC:             # not synchro
                sec = (m, GF_DISC[m.group(1)])
        if not sec or not any(re.match(r'^Place\b.*\bScore$', l) for l in lines):
            continue                                    # judges, start lists, E judges' marks
        m, disc = sec
        gender = 'M' if m.group(3) == 'MEN' else 'F'
        cid = book.comp('%s %s %s' % (GF_DIV[m.group(2)], 'Men' if gender == 'M' else 'Women', DISC_TAG[disc]), disc)
        sid = book.stage(cid, *GF_ROUND[m.group(4)])
        rows = []                       # [aid, line, 1st routine, 2nd routine, spill]
        for l in lines:
            # "23. Q22 (24) #63292 SKLAVOS Efstathios GRE 2010 <routine> Score", then "<routine>" for the 2nd one
            a = re.match(r'^.*?#\d+ (.+?) ([A-Z]{3}) (\d{4})\b ?(.*)$', l)
            if a:
                given, sur = split_name(a.group(1), True)
                rows.append([book.athlete([], a.group(2), given, sur, gender, int(a.group(3))), l, a.group(4).split()[:-1]])
            elif l.startswith('Legend'):
                break
            elif rows and re.match(r'^(DNS|(-?\d+(\.\d+)? ?)+)$', l):
                rows[-1].append(l.split())
        for aid, l, *routines in rows:
            book.perform(sid, aid, gf_frames(disc, routines, l))


def gf_frames(disc, routines, line):
    """A trampoline athlete's 1st routine can lose 2.0 per missing requirement. The "-2.0" doesn't fit in its row: it is
    printed in the 2nd routine's D column, and pushes that D on to a line of its own."""
    less = 0.0
    if disc == 0 and len(routines) > 1:
        k = next((i for i, x in enumerate(routines[1]) if x.startswith('-')), None)
        if k is not None:
            less = float(routines[1][k])
            routines[1][k:k + 1] = routines[2] if len(routines) > 2 else []
            routines = routines[:2]
        k = next((i for i, x in enumerate(routines[0]) if x.startswith('-')), None)
        if k is not None:                               # it stays in its own row when the 2nd routine has no D
            less += float(routines[0].pop(k))
    if len(routines) > 2:
        print('  check: extra line for %s' % line, file=sys.stderr)
    return [gf_routine(disc, r, less if i == 0 else 0.0, line) for i, r in enumerate(routines[:2])]


def gf_routine(disc, toks, less, line):
    """S1..Sn [L] E [D] [HD ToF] [P] Total. Deductions are whole numbers (tenths); L is only given for a full routine.
    A blank D (e.g. most 1st trampoline routines) is 0."""
    n = next((i for i, x in enumerate(toks) if '.' in x), len(toks))
    if n == len(toks):
        return frame(disc, dns=True)                    # "0" or "DNS": no routine
    ded, v = [int(x) for x in toks[:n]], [float(x) for x in toks[n:]]
    full = GF_SKILLS[disc]
    skills = min(len(ded), full)
    e, mark, mid = v[0], v[-1], v[1:-1]
    ok = lambda d, h, tof, pen: abs(e + d + h + tof + less - pen - mark) < 0.011
    fits = []                                           # D and P can each be blank: keep the reading that adds up
    for hasd in (1, 0):
        rest = mid[hasd:]
        ht, rest = (rest[:2], rest[2:]) if disc == 0 and rest else ([0.0, 0.0], rest)   # HD and ToF both blank: 0
        if len(mid) >= hasd and len(ht) == 2 and len(rest) <= 1:
            fits.append((mid[0] if hasd else 0.0, ht[0], ht[1], sum(rest)))
    good = [f for f in fits if ok(*f)]
    top = 2 * skills if disc == 0 else 20 - (full - skills) * (4 if disc == 2 else 2)
    if not good or abs(top - sum(ded) / 10 - e) > 0.011 or len(ded) not in (skills, full + 1):
        print('  check: %s: %s' % (line, ' '.join(toks)), file=sys.stderr)
    d, h, tof, _ = (good or fits or [(0.0, 0.0, 0.0, 0.0)])[0]
    fr = frame(disc, d, e, tof, h, mark=mark)
    fr['NElements'] = skills
    return fr


# ---------- GymResult (e.g. Riccione World Cup) ----------
GR_ROUND = {'Q1': (0, 'Qualification'), 'Q2': (6, 'Qualification 2'), 'Final': (3, 'Final'), 'F1': (8, 'Final 1'), 'F2': (7, 'Final 2')}


def gymresult(pages, book):
    # Entry list: NOC codes for the country names on the results pages, and year of birth by name.
    names, people = {}, []
    for t in pages:
        if 'ENTRY LIST BY NOC' not in t:
            continue
        noc = None
        for l in t.split('\n'):
            m = re.match(r'^([A-Z]{2,3}\d?) ([A-Z][A-Z\'. ]+\d?)$', l.strip())
            if m and m.group(1) != 'NOC':
                noc = m.group(1); names[gr_country(m.group(2))] = noc
                continue
            m = re.match(r'^(.+?) (MEN|WOMEN) [A-Z ]+? (\d+)(?: (\d{4}))? [A-Z]+$', l.strip())
            if m and noc:
                people.append({'noc': noc, 'name': fold(m.group(1)), 'raw': m.group(1), 'gender': 'M' if m.group(2) == 'MEN' else 'F', 'yob': int(m.group(4)) if m.group(4) else None})
    for t in pages:
        lines = [l.strip() for l in t.split('\n')]
        # 2026: "... World Cup Women Q1"; 2025: "FIG TRA WORLD CUP - WOMEN'S INDIVIDUAL - Q1" / "... MEN'S DMT - F2"
        hd = next((l for l in lines[:3] if re.search(r"World Cup (Women|Men) (Q1|Q2|Final)$", l, re.I)
                   or re.search(r"WORLD CUP - (WOMEN|MEN)'S (INDIVIDUAL|DMT|TUMBLING|TUM) - (Q1|Q2|FINAL|F1|F2)$", l)), None)
        if not hd or 'TOTAL # E H D' not in t:
            continue                               # synchro pages say "Syncro Women" / "MEN'S SYNCHRO"
        m = re.search(r"(Women|Men)(?:'S)? (?:(INDIVIDUAL|DMT|TUMBLING|TUM) - )?(Q1|Q2|Final|F1|F2)$", hd, re.I)
        gender = 'F' if m.group(1).lower() == 'women' else 'M'
        disc = {'DMT': 2, 'TUMBLING': 3, 'TUM': 3}.get((m.group(2) or '').upper(), 0)
        kind, rname = GR_ROUND[m.group(3).upper() if m.group(3).lower() != 'final' else 'Final']
        cid = book.comp('Senior %s %s' % ('Women' if gender == 'F' else 'Men', DISC_TAG[disc]), disc)
        sid = book.stage(cid, kind, rname)
        cur = None
        for i, l in enumerate(lines):
            a = re.match(r'^(?:Q|R\d)?\s*\d+\s*(.+?) TOTAL$', l)
            if a and i + 1 < len(lines):
                c = re.match(r'^(.+?) [\d,]+$', lines[i + 1])
                noc = names.get(gr_country(c.group(1))) if c else None
                if not noc:
                    print('  no NOC for: %s / %s' % (l, lines[i + 1]), file=sys.stderr)
                    cur = None
                    continue
                given, sur = split_name(a.group(1), True)
                key = fold(sur + ' ' + given)
                e = next((p for p in people if p['noc'] == noc and (p['name'] == key or p['name'] == fold(given + ' ' + sur))), None)
                if not given:                      # 2025 books print the whole name in capitals: take the entry list's
                    e = next((p for p in people if p['noc'] == noc and p['name'] == fold(a.group(1))), None)   # "SURNAME Given"
                    if e:
                        given, sur = split_name(e['raw'], True)
                aid = book.athlete([], noc, given, sur, gender, e and e['yob'])
                cur = []
                book.perform(sid, aid, cur)
                continue
            v = lambda x: float(x.replace(',', '.'))
            if disc:                               # "DMT #1 29,400 2 18,600 10,800 [pen]": total, skills, E, D
                r = re.match(r'^(?:DMT|TUM) #\d ([\d,]+)(?: (\d+) ([\d,]+) ([\d,]+))?', l)
                if r and cur is not None:
                    if not r.group(2):
                        cur.append(frame(disc, dns=True))
                        continue
                    fr = frame(disc, v(r.group(4)), v(r.group(3)), mark=v(r.group(1)))
                    fr['NElements'] = int(r.group(2))
                    cur.append(fr)
                continue
            r = re.match(r'^(?:INDIVIDUAL|TRA) #\d ([\d,]+)(?: (\d+) ([\d,]+) ([\d,]+) ([\d,]+) ([\d,]+))?', l)
            if r and cur is not None:
                if not r.group(2):
                    cur.append(frame(0, dns=True))
                    continue
                fr = frame(0, v(r.group(5)), v(r.group(3)), v(r.group(6)), v(r.group(4)), mark=v(r.group(1)))
                fr['NElements'] = int(r.group(2))
                cur.append(fr)


def gr_country(s):
    return re.sub(r'GYMNASTICS', 'GYMASTICS', fold(s).upper().strip())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('pdf')
    ap.add_argument('--id', required=True)
    ap.add_argument('--title', required=True)
    ap.add_argument('--start', required=True)
    ap.add_argument('--end')
    ap.add_argument('--wgym', '--fig', dest='fig', help='WGYM event ID (default: from the file name; --fig still works)')
    ap.add_argument('--only', help='Swiss Timing books holding two events: read only pages whose first line has this text '
                    '(e.g. "Junior World Championships" or "Age Group Competitions" in the 2023 Birmingham book)')
    ap.add_argument('--division', default='Senior', help='Swiss Timing pages with no age group in the heading: the division '
                    'to name the competitions (default Senior; "Junior U17" for the Junior World Championships)')
    a = ap.parse_args()
    fm = re.search(r'(\d{4,6})-Resultsbook', os.path.basename(a.pdf), re.I)
    fig = a.fig or (fm.group(1) if fm else None)
    book = Book(a.title, a.start, a.end, a.id)
    if a.pdf.endswith('.txt'):
        pages = []
        text_book(open(a.pdf, encoding='utf-8').read(), book)
    else:
        with pdfplumber.open(a.pdf) as pdf:
            pages = [(p.extract_text() or '') for p in pdf.pages]
            if any('Gaofei official scoring system' in t for t in pages):    # tight columns: "10 6" would read "106"
                pages = [(p.extract_text(x_tolerance=1.5) or '') for p in pdf.pages]
    entries = read_entries(pages)
    if not pages:
        pass                                             # text copy: read above
    elif any('Powered by GymResult' in t for t in pages):
        gymresult(pages, book)
    elif any('Gaofei official scoring system' in t for t in pages):
        gaofei(pages, book)
    elif any(re.search(r'Rank FIG ID Last Name First Name NOC Year S1', t) for t in pages):
        arosa(pages, book)
    elif any('Timing and Results provided by Tissot' in t for t in pages):
        world_games(pages, book, entries)
    elif any(re.search(r'Rank Num Name/NOC Exec Diff', t) for t in pages):
        palm_beach(pages, book, entries)
    elif any('__Marker__' in t for t in pages):
        wagc(pages, book, entries)
    else:
        swiss_timing(pages, book, entries, a.division, a.only)
    book.finish()
    counted = any('NElements' in f for f in book.m['Frames'].values() if f.get('MarkTTT_G'))   # the book gives the skills done
    estimate_elements(book.m)
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, a.id + '.json'), 'w') as f:
        json.dump(book.m, f, separators=(',', ':'), ensure_ascii=False)
    idx_path = os.path.join(OUT, 'index.json')
    idx = json.load(open(idx_path)) if os.path.exists(idx_path) else []
    idx = [e for e in idx if e['id'] != a.id] + [{'id': a.id, 'name': a.title, 'begin': a.start, 'end': a.end or a.start, 'host': 'Other', 'source': 'results book', 'fig': fig, 'skills': 'counted' if counted else 'estimated'}]
    idx.sort(key=lambda e: e['begin'], reverse=True)
    with open(idx_path, 'w') as f:
        json.dump(idx, f, indent=1, ensure_ascii=False)
    m = book.m
    perf = len(m['Performances'])
    print('%s: %d competitions, %d rounds, %d athletes (%d matched to the entry list), %d results' % (
        a.title, len(m['Competitions']), len(m['Stages']), len(m['Athletes']),
        sum(1 for x in m['Athletes'].values() if x.get('YearOfBirth')), perf), file=sys.stderr)


if __name__ == '__main__':
    main()
