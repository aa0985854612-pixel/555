"""Read cached values from a weighing workbook without changing farm data."""
import hashlib,math,re,uuid
from datetime import timedelta
from .domain import Invalid
from .legacy import read_workbook,unpack


def preview_weighing_workbook(encoded):
    raw=unpack(encoded);digest=hashlib.sha256(raw).hexdigest();sheets,epoch=read_workbook(raw);sessions=[]
    for sheet in sheets:
        cells=sheet['cells'];value=lambda ref:cells.get(ref,{}).get('value')
        if value('A2')!='豬隻秤重表':continue
        batch=value('C4');barn=value('K4')
        if not isinstance(batch,str) or not batch.strip() or barn is None:raise Invalid('invalid_weighing_workbook')
        barn=str(barn).strip()
        if not barn.endswith('棟'):barn+='棟'
        def iso(v):
            if not isinstance(v,(int,float)) or isinstance(v,bool) or not math.isfinite(v):raise Invalid('invalid_weighing_workbook')
            try:return (epoch+timedelta(days=int(v))).isoformat()
            except (ValueError,OverflowError):raise Invalid('invalid_weighing_workbook')
        for start,datecol in ((8,'C3'),(16,'G3')):
            pens=[];section=None
            for row in range(start,start+6):
                category=value(f'C{row}')
                if category in ('頭部','中部','尾部'):section={'頭部':'head','中部':'middle','尾部':'tail'}[category]
                weights=[value(f'{col}{row}') for col in 'EFGHIJ'];weights=[n for n in weights if n is not None and n!='']
                if not weights:continue
                if not section or value(f'D{row}') is None or any(isinstance(n,bool) or not isinstance(n,(int,float)) or not math.isfinite(n) or n<=0 for n in weights):raise Invalid('invalid_weighing_workbook')
                pens.append({'pen':str(value(f'D{row}')),'section':section,'individual_kg':weights})
            if not pens:continue
            date=value(datecol);date_from_other_column=False
            if date is None:
                alternatives=[v for v in (value('C3'),value('G3')) if v is not None]
                if len(alternatives)!=1:raise Invalid('invalid_weighing_workbook')
                date=alternatives[0];date_from_other_column=True
            written=re.search(r'(\d+)\s*週',str(value(f'A{start}') or ''))
            title=re.search(r'\((\d+)\)',sheet['name'])
            options=sorted(set(int(x.group(1)) for x in (written,title) if x))
            if not options or any(n<0 or n>100 for n in options):raise Invalid('invalid_weighing_workbook')
            chosen=int(title.group(1)) if title and len(options)>1 else options[0]
            sessions.append({'sheet':sheet['name'],'barn':barn,'batch':batch.strip(),'date':iso(date),'date_from_other_column':date_from_other_column,'age_days':chosen*7,'age_options':options if len(options)>1 else [],'session_id':str(uuid.uuid5(uuid.NAMESPACE_URL,'pig-weighing:'+digest+':'+sheet['name']+':'+str(start))),'pens':pens,'representative':False})
    if not sessions or len(sessions)>100:raise Invalid('invalid_weighing_workbook')
    return {'source_sha256':digest,'sessions':sessions}
