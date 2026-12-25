import pyarrow.fs as fs, pyarrow.parquet as pq, pyarrow.compute as pc, pyarrow as pa, sys, os
from concurrent.futures import ThreadPoolExecutor as TP
REL='2026-12-16.0'; TH={'segment':'transportation','building':'buildings','water':'base','land_use':'base','place':'places','land':'base'}
t=sys.argv[1]; B={'dn':(107.98,15.98,108.29,16.22),'hcm':(106.66,10.74,106.76,10.81),'ct':(105.72,9.98,105.84,10.08),'dl':(108.40,11.90,108.50,11.98)}
s3=fs.S3FileSystem(anonymous=True,region='us-west-2',proxy_options=os.environ.get('HTTPS_PROXY'),tls_ca_file_path='/root/.ccr/ca-bundle.crt') if 'tls_ca_file_path' in (fs.S3FileSystem.__init__.__doc__ or '') else fs.S3FileSystem(anonymous=True,region='us-west-2',proxy_options=os.environ.get('HTTPS_PROXY'))
fl=[f.path for f in s3.get_file_info(fs.FileSelector(f'overturemaps-us-west-2/release/{REL}/theme={TH[t]}/type={t}')) if f.path.endswith('parquet')]
print(t,len(fl),'file',flush=True)
def scan(p):
    f=pq.ParquetFile(s3.open_input_file(p)); m=f.metadata; out=[]
    n={m.row_group(0).column(i).path_in_schema:i for i in range(m.num_columns)} if m.num_row_groups else {}
    for g in range(m.num_row_groups):
        r=m.row_group(g); st=lambda k:r.column(n['bbox.'+k]).statistics
        for c,(x0,y0,x1,y1) in B.items():
            if st('xmin').min<=x1 and st('xmax').max>=x0 and st('ymin').min<=y1 and st('ymax').max>=y0: out.append((p,g)); break
    return out
with TP(24) as ex: hits=[h for l in ex.map(scan,fl) for h in l]
print(t,len(hits),'nhóm',flush=True)
cols={'segment':['geometry','bbox','names','class','subtype','road_flags','level_rules'],'building':['geometry','bbox','names','height','num_floors','class'],'water':['geometry','bbox','names','class','subtype'],'land_use':['geometry','bbox','names','class','subtype'],'land':['geometry','bbox','names','class','subtype'],'place':['geometry','bbox','names','categories','confidence']}[t]
def rd(h):
    f=pq.ParquetFile(s3.open_input_file(h[0])); av=set(f.schema_arrow.names); T=f.read_row_group(h[1],columns=[c for c in cols if c in av]); b=T['bbox'].combine_chunks(); q=lambda k:pc.struct_field(b,k); m=None
    for (x0,y0,x1,y1) in B.values():
        e=pc.and_(pc.and_(pc.less_equal(q('xmin'),x1),pc.greater_equal(q('xmax'),x0)),pc.and_(pc.less_equal(q('ymin'),y1),pc.greater_equal(q('ymax'),y0))); m=e if m is None else pc.or_(m,e)
    return T.filter(m)
with TP(8) as ex: T=pa.concat_tables(list(ex.map(rd,hits)))
pq.write_table(T,t+'.pq'); print(t,T.num_rows,flush=True)
