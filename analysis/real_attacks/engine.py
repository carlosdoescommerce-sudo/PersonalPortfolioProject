"""Run Sigma rules over the loaded logs. pySigma turns each rule into SQL, and DuckDB runs it.

Needs: pysigma, pysigma-backend-sqlite, duckdb
"""
import glob, os, re
from pathlib import Path
from collections import defaultdict
import duckdb
from sigma.collection import SigmaCollection
from sigma.backends.sqlite import sqliteBackend
W = Path(os.environ.get('REAL_ATTACK_DATA', 'real-attack-data'))
CAT = {'process_creation':['process_creation'],'registry_set':['registry_set'],'registry_event':['registry_set','registry_add_delete','registry_rename'],'registry_add':['registry_add_delete'],'registry_delete':['registry_add_delete'],
 'registry_rename':['registry_rename'],'file_event':['file_event'],'file_delete':['file_delete'],'file_change':['file_change'],'image_load':['image_load'],'network_connection':['network_connection'],'dns_query':['dns_query'],'pipe_created':['pipe_created'],
 'create_remote_thread':['create_remote_thread'],'process_access':['process_access'],'wmi_event':['wmi_event'],'ps_script':['ps_script'],'ps_module':['ps_module'],'ps_classic_start':['ps_classic'],'driver_load':['driver_load'],
 'create_stream_hash':['create_stream_hash'],'raw_access_thread':['raw_access_thread'],'process_tampering':['process_tampering'],'file_executable_detected':['file_executable'],'process_termination':['process_termination'],'file_block':['file_block']}
SVC = {'security':['security','process_creation'],'system':['system'],'application':['application'],'powershell-classic':['ps_classic'],'powershell':['ps_script','ps_module'],'taskscheduler':['taskscheduler'],'wmi':['wmi'],'windefend':['windefend'],'bits-client':['bits-client']}
EXTRA = {'registry_delete':"\"EventType\" ILIKE 'Delete%'",'registry_add':"\"EventType\" ILIKE 'Create%'",'ps_classic_start':"\"EventID\"='400'"}
def tables(ls):
    if ls.product not in ('windows',None): return None
    if ls.category: return CAT.get(ls.category)
    return SVC.get(ls.service)
LIT = re.compile(r"'(?:[^']|'')*'")
COL = r'("[^"]+"|\b[A-Za-z_][\w.]*)'
def where(sql):
    s, keep = sql.split(' WHERE ',1)[1], []
    s = LIT.sub(lambda m: (keep.append(m[0]), f"\x01{len(keep)-1}\x02")[1], s)  # text stays untouched
    s = re.sub(r'\bBinary\b', '"Binary"', s)
    s = re.sub(r'\bLIKE\b','ILIKE',s)
    s = re.sub(COL+r' REGEXP (\x01\d+\x02)', r'regexp_matches(\1,\2)', s)
    s = re.sub(COL+r' IS NOT NULL', r"\1<>''", s); s = re.sub(COL+r' IS NULL', r"\1=''", s)
    s = re.sub(COL+r'\s*=\s*(\x01\d+\x02)', r'lower(\1)=lower(\2)', s)
    s = re.sub(COL+r'\s*=\s*(-?\d+)\b', r"\1='\2'", s)
    s = re.sub(COL+r'\s*(<=|>=|<|>)\s*(-?\d+)\b', r"TRY_CAST(\1 AS DOUBLE)\2\3", s)
    return re.sub('\x01(\\d+)\x02', lambda m: keep[int(m[1])], s)
def load(paths):
    out, bad = [], []
    be = sqliteBackend()
    for p in paths:
        t = Path(p).read_text(encoding='utf-8')
        try:
            c = SigmaCollection.from_yaml(t)
            for r in c.rules:
                if not hasattr(r,'detection'): bad.append((p,'correlation')); continue
                tb = tables(r.logsource)
                if not tb: bad.append((p,'no log for it')); continue
                q = be.convert_rule(r)
                w = ' OR '.join('('+where(x)+')' for x in q)
                e = EXTRA.get(r.logsource.category)
                if e: w = f'({w}) AND {e}'
                fields = set(re.findall(r'"([^"]+)"', w))
                out.append(dict(id=str(r.id), title=r.title, level=str(r.level).lower() if r.level else '', path=str(p), tables=tb, where=w, tags=[str(x) for x in r.tags], cat=r.logsource.category or r.logsource.service))
        except Exception as x: bad.append((p, type(x).__name__+': '+str(x)[:120]))
    return out, bad
def words(w): # column names used, quoted or not
    s = re.sub(r"'(?:[^']|'')*'", "''", w)
    return {x.strip('"') for x in re.findall(r'"[^"]+"|[A-Za-z_][\w.]*', s)} - {'AND','OR','NOT','ILIKE','ESCAPE','lower','regexp_matches','TRY_CAST','AS','DOUBLE','IN','true','false','TRUE','FALSE'}
def run(rules, srcs):
    """Return hits[rule id][(source, recording)] = count, plus rules that would not run."""
    hits, bad = defaultdict(dict), []
    by = defaultdict(list)
    for r in rules:
        for t in r['tables']: by[t].append(r)
    for t, rs in by.items():
        files = [f for s in srcs for f in glob.glob(str(W/'tables'/s/t/'*.parquet'))]
        if not files: continue
        c = duckdb.connect(); c.execute("set memory_limit='5GB'; set threads=2")
        have = [d[0] for d in c.execute(f"describe select * from read_parquet({files!r},union_by_name=true)").fetchall()]
        low = {h.lower():h for h in have}
        need = {}
        for r in rs:
            for x in words(r['where']): need.setdefault(x.lower(), x)
        sel = ','.join(["_src","_rec"]+[f'coalesce("{low[k]}",\'\') as "{v}"' if k in low else f"'' as \"{v}\"" for k,v in need.items() if k not in ('_src','_rec')])
        c.execute(f"create table e as select {sel} from read_parquet({files!r},union_by_name=true)")
        def go(chunk):
            q = 'select _src,_rec,'+','.join(f"count(*) filter (where {r['where']})" for r in chunk)+' from e group by all'
            try:
                for row in c.execute(q).fetchall():
                    for r,n in zip(chunk,row[2:]):
                        if n: hits[r['id']][(row[0],row[1])] = hits[r['id']].get((row[0],row[1]),0)+n
            except Exception as x:
                if len(chunk)==1: bad.append((chunk[0]['path'],t,str(x)[:160]))
                else: m=len(chunk)//2; go(chunk[:m]); go(chunk[m:])
        for i in range(0,len(rs),40): go(rs[i:i+40])
        c.close()
    return hits, bad
