"""Read recordings and normal-activity logs into one table per kind of event.

Usage: python load.py practice | normal | final | third      Needs: evtx, pyarrow
"""
import html, io, json, os, re, sys, zipfile
from collections import defaultdict
from multiprocessing import Pool
from pathlib import Path
import pyarrow as pa, pyarrow.parquet as pq
from evtx import PyEvtxParser
W = Path(os.environ.get('REAL_ATTACK_DATA', 'real-attack-data'))
SYSMON = {1:'process_creation',2:'file_change',3:'network_connection',5:'process_termination',6:'driver_load',7:'image_load',8:'create_remote_thread',9:'raw_access_thread',
  10:'process_access',11:'file_event',12:'registry_add_delete',13:'registry_set',14:'registry_rename',15:'create_stream_hash',17:'pipe_created',18:'pipe_created',
  19:'wmi_event',20:'wmi_event',21:'wmi_event',22:'dns_query',23:'file_delete',24:'clipboard',25:'process_tampering',26:'file_delete',27:'file_block',28:'file_block',29:'file_executable'}
CH = {'Security':'security','System':'system','Application':'application','Windows PowerShell':'ps_classic','Microsoft-Windows-WMI-Activity/Operational':'wmi',
  'Microsoft-Windows-TaskScheduler/Operational':'taskscheduler','Microsoft-Windows-Windows Defender/Operational':'windefend','Microsoft-Windows-Bits-Client/Operational':'bits-client'}
DROP = {'Message','Keywords','ProviderGuid','SeverityValue','Severity','EventReceivedTime','SourceModuleType','SourceModuleName','host','port','tags','@version','RecordNumber','ThreadID','OpcodeValue','Opcode','Task','Version','ExecutionProcessID','EventType_','Category','EventTypeOrignal','AccountType','Domain','UserID','ActivityID','RelatedActivityID'}
def kind(ch, eid):
    if ch == 'Microsoft-Windows-Sysmon/Operational': return SYSMON.get(eid)
    if ch in ('Microsoft-Windows-PowerShell/Operational','PowerShellCore/Operational'): return {4104:'ps_script',4103:'ps_module'}.get(eid)
    if ch == 'Security' and eid == 4688: return 'process_creation'
    if ch == 'Security' and eid in (5156,5158,4658,4690): return None
    return CH.get(ch)
def norm(ch, eid, d):
    if ch == 'Security' and eid == 4688:
        d['Image'] = d.get('NewProcessName',''); d['ParentImage'] = d.get('ParentProcessName',''); d['CommandLine'] = d.get('CommandLine') or d.get('ProcessCommandLine',''); d['User'] = d.get('SubjectUserName','')
    return d
class Sink:
    def __init__(s, src, rec): s.src, s.rec, s.b, s.n, s.part = src, rec, defaultdict(list), defaultdict(int), 0
    def add(s, ch, eid, t, host, d):
        s.n['all'] += 1
        k = kind(ch, eid)
        if not k: return
        if k == 'ps_classic' and not d.get('Data') and d.get('Message'): d = dict(d, Data=d['Message'])
        r = {a:(b if isinstance(b,str) else json.dumps(b) if isinstance(b,(dict,list)) else '' if b is None else str(b)) for a,b in d.items() if a not in DROP}
        r = norm(ch, eid, r); r.update(_src=s.src,_rec=s.rec,_t=str(t),Computer=str(host),Channel=ch,EventID=str(eid)); s.n[k]+=1
        s.b[k].append(r)
        if len(s.b[k]) >= 50000: s.flush(k)
    def flush(s, k=None):
        for a in ([k] if k else list(s.b)):
            rows = s.b.pop(a, [])
            if not rows: continue
            low = {}; 
            for r in rows:
                for c in r: low.setdefault(c.lower(), c)
            cols = list(low.values())
            idx = {c.lower():c for c in cols}
            data = {c:[] for c in cols}
            for r in rows:
                rr = {idx[x.lower()]:y for x,y in r.items()}
                for c in cols: data[c].append(rr.get(c,''))
            o = W/'tables'/s.src/a; o.mkdir(parents=True, exist_ok=True)
            pq.write_table(pa.table({c:pa.array(v,pa.string()) for c,v in data.items()}), o/f"{re.sub(r'[^A-Za-z0-9]+','_',s.rec)[:80]}_{s.part}.parquet", compression='zstd'); s.part += 1
def from_json(src, rec, stream):
    k = Sink(src, rec)
    for line in stream:
        line = line.strip()
        if not line: continue
        try: e = json.loads(line)
        except ValueError: k.n['bad'] += 1; continue
        try: eid = int(e.get('EventID') or 0)
        except (TypeError,ValueError): continue
        k.add(e.get('Channel') or '', eid, e.get('UtcTime') or e.get('EventTime') or e.get('@timestamp') or '', e.get('Hostname') or e.get('Computer') or '', e)
    k.flush(); return (src, rec, dict(k.n))
def from_evtx(a):
    src, rec, path = a
    k = Sink(src, rec)
    try:
        for r in PyEvtxParser(str(path)).records_json():
            try: ev = json.loads(r['data'])['Event']
            except Exception: k.n['bad'] += 1; continue
            s = ev['System']; eid = s['EventID']; eid = eid.get('#text') if isinstance(eid, dict) else eid
            d = dict(ev.get('EventData') or {}) if isinstance(ev.get('EventData'), dict) else {}
            if isinstance(ev.get('UserData'), dict):
                for v in ev['UserData'].values():
                    if isinstance(v, dict): d.update({x:y for x,y in v.items() if x != '#attributes'})
            if 'Data' in d and isinstance(d['Data'], dict): d['Data'] = '\n'.join(map(str, d['Data'].get('#text') or [])) if isinstance(d['Data'].get('#text'), list) else str(d['Data'].get('#text'))
            d['Provider_Name'] = (s.get('Provider') or {}).get('#attributes',{}).get('Name','')
            k.add(s.get('Channel') or '', int(eid), d.get('UtcTime') or s['TimeCreated']['#attributes']['SystemTime'], s.get('Computer') or '', d)
    except Exception as x: k.n['error:'+str(x)[:60]] += 1
    k.flush(); return (src, rec, dict(k.n))
TAG = re.compile(r"<Data Name='([^']*)'(?:/>|>(.*?)</Data>)", re.S)
def from_xml(src, rec, paths):
    k = Sink(src, rec)
    for p in paths:
        text = Path(p).read_text(encoding='utf-8', errors='replace')
        for e in re.finditer(r"<Event xmlns=.*?</Event>", text, re.S):
            e = e[0]
            head = lambda x: (re.search(x, e) or [None, ''])[1]
            eid, ch = head(r"<EventID[^>]*>(\d+)<"), head(r"<Channel>([^<]*)<")
            if not eid: k.n['bad'] += 1; continue
            d = {a: html.unescape(b or '') for a, b in TAG.findall(e)}
            d['Provider_Name'] = head(r"<Provider Name='([^']*)'")
            k.add(ch, int(eid), d.get('UtcTime') or head(r"SystemTime='([^']*)'"), head(r"<Computer>([^<]*)<"), d)
    k.flush(); return (src, rec, dict(k.n))
def job(a):
    if a[0] == 'xml': return from_xml(*a[1:])
    if a[0] == 'zip':
        _, src, rec, path, member = a
        with zipfile.ZipFile(path) as z, z.open(member) as f: return from_json(src, rec, io.TextIOWrapper(f, 'utf-8', errors='replace'))
    return from_evtx(a[1:])
if __name__ == '__main__':
    what = sys.argv[1]; jobs = []
    if what == 'practice':
        for p in sorted((W/'Security-Datasets/datasets/atomic/windows').glob('*/host/*.zip')):
            with zipfile.ZipFile(p) as z:
                for m in z.namelist():
                    if m.endswith('.json') and not m.startswith('__MACOSX'): jobs.append(('zip','practice',p.parent.parent.name+'/'+p.stem,p,m))
    elif what == 'normal':
        for d in sorted((W/'normal').iterdir()):
            for p in d.rglob('*.evtx'):
                if re.match(r'(Security|System|Application|Windows PowerShell|Microsoft-Windows-(Sysmon|PowerShell|WMI-Activity|TaskScheduler|Windows Defender|Bits-Client)%4Operational)\.evtx$', p.name): jobs.append(('evtx',d.name,p.stem,p))
    elif what == 'final':
        R = W/'EVTX-ATTACK-SAMPLES'
        for p in sorted(R.rglob('*.evtx')): jobs.append(('evtx','final',str(p.relative_to(R))[:-5],p))
    elif what == 'third':
        R = W/'attack_data/datasets/attack_techniques'
        for d in sorted({Path(x).parent for x in (W/'attack_data/use.txt').read_text().split()}):
            jobs.append(('xml','third',str((W/'attack_data'/d).relative_to(R)),sorted((W/'attack_data'/d).glob('windows-*.log'))))
    out = []
    with Pool(2) as pool:
        for r in pool.imap_unordered(job, jobs): out.append(r)
    json.dump(sorted(out), open(W/f'load-{what}.json','w'), indent=1)
    tot = defaultdict(lambda: defaultdict(int))
    for s,_,n in out:
        for a,b in n.items(): tot[s][a]+=b
    for s,v in tot.items(): print(s, dict(sorted(v.items(), key=lambda x:-x[1])))
