#!/usr/bin/env python3
"""Results-book converter: World Gymnastics results-book PDFs -> event files the Athlete Dashboard loads like Sporttech events.

Usage:
  python3 tools/results-books/convert.py <book.pdf> --id <uuid> --title "<event title>" --start YYYY-MM-DD [--end YYYY-MM-DD] [--wgym <WGYM event id>]

The WGYM event ID (for the link to the event page on gymnastics.sport) is read from the file name as downloaded from WGYM
("17772-ResultsbookMedia_1.pdf") when --wgym isn't given.

Writes data/events/<uuid>.json (same shape as the proxy's saved Sporttech copies: Event, Competitions, Stages, Groups,
Performances, Frames, Athletes) and adds the event to data/events/index.json.

Two layouts are read:
  * Swiss Timing books (World Championships): "Men's Trampoline / Qualification / Results" pages, athlete names "SURNAME Given".
  * WAGC books (World Age Group Competitions, and the Junior World Championships, "Juniors" = Junior U17): pages with "__Marker__" lines and "Results: Age Group 1 Individual Women ..."
    titles, athlete names "Given SURNAME".
  * Arosa (Nissen Cup) books: "Individual Women - Qualification" tables with each skill's deductions (S1..S9, L), so the
    skills done are counted, not estimated.
  * GymResult books (e.g. Riccione World Cup): "INDIVIDUAL #1 total # E H D ToF" lines, with the skills done (#).
Individual trampoline, double mini and tumbling only (synchro and team-ranking pages are skipped; team finals are kept).

Results books don't give the number of skills done, so it is estimated: a trampoline routine counts as complete with HD
of 8.0 or more and a time of flight no more than 1.5 s below the athlete's best in that book; otherwise skills ~ HD (one
point of HD per skill). A double mini pass counts as complete with E of 12.0 or more (else 1 skill), a tumbling pass with E of
13.5 or more (else about 8 x E / 18 skills).

Needs pdfplumber.
"""
import argparse, json, logging, os, re, sys, unicodedata

logging.disable(logging.CRITICAL)
import pdfplumber  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'data', 'events')
NUM = r'-?\d+\.\d{3}'
DISC = {'trampoline': 0, 'tra': 0, 'double mini': 2, 'double mini trampoline': 2, 'dmt': 2, 'tumbling': 3, 'tum': 3}
DISC_TAG = {0: 'TRP', 2: 'DMT', 3: 'TUM'}
# WAGC age groups -> the Australian international stream names competitionSource reads
AGE_GROUP = {'Age Group 1': 'Youth U13', 'Age Group 2': 'Youth U15', 'Age Group 3': 'Junior 17+', 'Juniors': 'Junior U17'}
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
        if not re.search(r'Entry List [Bb]y NOC', t):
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
    return best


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
    comps, stages = model['Competitions'], model['Stages']
    best_t = {}
    disc_of = {}
    for cid, c in comps.items():
        for sid in c['Stages']:
            for pid in model['Groups'][sid]['Performances']:
                p = model['Performances'][pid]
                disc_of[pid] = c['Discipline']
                for fid in p['Frames']:
                    f = model['Frames'][fid]
                    if c['Discipline'] == 0 and f.get('SubState') == 0 and f.get('Displacement_G', 0) >= 800:
                        a = p['Athletes'][0]
                        best_t[a] = max(best_t.get(a, 0), f['TimeTMS_G'])
    for pid, p in model['Performances'].items():
        disc = disc_of.get(pid)
        for fid in p['Frames']:
            f = model['Frames'][fid]
            if f.get('SubState') or 'NElements' in f:      # dns, or the book gives the skills done
                continue
            if disc == 0:
                h, t, ref = f.get('Displacement_G', 0), f['TimeTMS_G'], best_t.get(p['Athletes'][0], 0)
                f['NElements'] = 10 if h >= 800 and (not ref or t >= ref - 1500) else max(1, min(9, round(h / 100)))
            elif disc == 2:
                f['NElements'] = 2 if f['ETotalT_G'] >= 120 else 1
            else:
                f['NElements'] = 8 if f['ETotalT_G'] >= 135 else max(1, min(7, round(8 * f['ETotalT_G'] / 180)))


# ---------- Swiss Timing (World Championships) ----------
ST_ROUND = {'Qualification': (0, 'Qualification'), 'Qualification Round 2': (6, 'Qualification 2'), 'Individual Final': (3, 'Final'),
            'Final': (3, 'Final'), 'Final 1': (8, 'Final 1'), 'Final 2': (7, 'Final 2'), 'Team Final': (5, 'Team final')}


def swiss_timing(pages, book, entries, division='Senior'):
    nocs = set(e['noc'] for e in entries)
    for t in pages:
        lines = [l.strip() for l in t.split('\n')]
        if 'Results' not in lines:
            continue
        head = next((i for i, l in enumerate(lines) if re.match(r"^(Men|Women)'s (Trampoline|Double Mini|Tumbling)$", l)), None)
        if head is None or head + 1 >= len(lines):
            continue
        rnd = lines[head + 1]
        if rnd not in ST_ROUND:
            continue
        gender = 'M' if lines[head].startswith("Men") else 'F'
        disc = DISC[lines[head].split("'s ", 1)[1].lower()]
        kind, rname = ST_ROUND[rnd]
        cid = book.comp('%s %s %s' % (division, 'Men' if gender == 'M' else 'Women', DISC_TAG[disc]), disc)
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
WAGC_ROUND = {'Q1': (0, 'Qualification'), 'Finals': (3, 'Final'), 'F1': (8, 'Final 1'), 'F2': (7, 'Final 2')}


def wagc(pages, book, entries):
    for t in pages:
        lines = [l.strip() for l in t.split('\n')]
        tl = next((l for l in lines if l.startswith('Results: ')), None)
        if not tl:
            continue
        m = re.match(r'^Results: (Age Group \d|Juniors) Individual (Men|Women) (Trampoline|Double Mini Trampoline|Tumbling)$', tl)
        if not m:
            continue                                     # synchro pages
        rnd = lines[lines.index(tl) - 1]
        if rnd not in WAGC_ROUND:
            continue
        group, gender, disc = m.group(1), 'M' if m.group(2) == 'Men' else 'F', DISC[m.group(3).lower()]
        kind, rname = WAGC_ROUND[rnd]
        cid = book.comp('%s %s %s' % (AGE_GROUP.get(group, group), m.group(2), DISC_TAG[disc]), disc)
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


# ---------- GymResult (e.g. Riccione World Cup) ----------
GR_ROUND = {'Q1': (0, 'Qualification'), 'Q2': (6, 'Qualification 2'), 'Final': (3, 'Final')}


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
                people.append({'noc': noc, 'name': fold(m.group(1)), 'gender': 'M' if m.group(2) == 'MEN' else 'F', 'yob': int(m.group(4)) if m.group(4) else None})
    for t in pages:
        lines = [l.strip() for l in t.split('\n')]
        hd = next((l for l in lines[:3] if re.search(r'World Cup (Women|Men) (Q1|Q2|Final)$', l, re.I)), None)
        if not hd or 'TOTAL # E H D' not in t:
            continue                               # synchro pages say "Syncro Women"
        m = re.search(r'(Women|Men) (Q1|Q2|Final)$', hd, re.I)
        gender = 'F' if m.group(1).lower() == 'women' else 'M'
        kind, rname = GR_ROUND[m.group(2).upper() if m.group(2).lower() != 'final' else 'Final']
        cid = book.comp('Senior %s TRP' % ('Women' if gender == 'F' else 'Men'), 0)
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
                aid = book.athlete([], noc, given, sur, gender, e and e['yob'])
                cur = []
                book.perform(sid, aid, cur)
                continue
            r = re.match(r'^INDIVIDUAL #\d ([\d,]+)(?: (\d+) ([\d,]+) ([\d,]+) ([\d,]+) ([\d,]+))?', l)
            if r and cur is not None:
                v = lambda x: float(x.replace(',', '.'))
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
    a = ap.parse_args()
    fm = re.search(r'(\d{4,6})-Resultsbook', os.path.basename(a.pdf), re.I)
    fig = a.fig or (fm.group(1) if fm else None)
    with pdfplumber.open(a.pdf) as pdf:
        pages = [(p.extract_text() or '') for p in pdf.pages]
    entries = read_entries(pages)
    book = Book(a.title, a.start, a.end, a.id)
    if any('Powered by GymResult' in t for t in pages):
        gymresult(pages, book)
    elif any(re.search(r'Rank FIG ID Last Name First Name NOC Year S1', t) for t in pages):
        arosa(pages, book)
    elif any('__Marker__' in t for t in pages):
        wagc(pages, book, entries)
    else:
        swiss_timing(pages, book, entries)
    book.finish()
    estimate_elements(book.m)
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, a.id + '.json'), 'w') as f:
        json.dump(book.m, f, separators=(',', ':'), ensure_ascii=False)
    idx_path = os.path.join(OUT, 'index.json')
    idx = json.load(open(idx_path)) if os.path.exists(idx_path) else []
    idx = [e for e in idx if e['id'] != a.id] + [{'id': a.id, 'name': a.title, 'begin': a.start, 'end': a.end or a.start, 'host': 'Other', 'source': 'results book', 'fig': fig}]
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
