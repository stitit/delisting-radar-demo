/* Browser-only read adapter. The frozen sample is intentionally not a live API. */
(() => {
  const dataURL=new URL('../data/demo.json',document.currentScript.src);
  let pending;
  const load=()=>pending||(pending=fetch(dataURL).then(r=>{if(!r.ok)throw Error('演示数据加载失败，请刷新页面。');return r.json();}).catch(e=>{pending=null;throw e;}));
  const clone=value=>JSON.parse(JSON.stringify(value));
  const date=(value,fallback)=>{const v=value||fallback;if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||Number.isNaN(Date.parse(v+'T00:00:00Z'))||new Date(v+'T00:00:00Z').toISOString().slice(0,10)!==v)throw Error('日期格式应为 YYYY-MM-DD');if(v>fallback)throw Error('研究日不能晚于演示快照日期。');return v;};
  const page=(items,p,defaultLimit=12)=>{const offset=Number(p.get('offset')||0),limit=Number(p.get('limit')||defaultLimit);if(!Number.isInteger(offset)||offset<0||!Number.isInteger(limit)||limit<1||limit>100)throw Error('分页参数无效');return {items:items.slice(offset,offset+limit),total:items.length,next_offset:offset+limit<items.length?offset+limit:null,status:items.length?'ok':'no_records_in_sample_scope'};};
  const desc=(a,b)=>(b.date||b.disclosure_date||'').localeCompare(a.date||a.disclosure_date||'')||a.id.localeCompare(b.id);
  const after=(v,d)=>!!v&&v<=d;
  async function api(path,options={}){
    if(options.method&&options.method!=='GET')throw Error('静态演示版不进行实时采集；请查看公告快照日期。');
    const data=await load(),u=new URL(path,'https://sample.invalid'),p=u.searchParams,asOf=date(p.get('as_of'),data.meta.as_of_default),parts=u.pathname.split('/').filter(Boolean).map(decodeURIComponent);
    let result;
    if(parts[0]==='meta'&&parts.length===1)result=data.meta;
    else if(parts[0]==='companies'){
      const q=(p.get('q')||'').trim().toLowerCase(),pool=p.get('pool')||'snapshot';
      let items=data.companies.filter(c=>c.pool===pool&&(!q||c.code.includes(q)||c.name.toLowerCase().includes(q))&&(!p.get('priority')||c.priority===p.get('priority')));
      items=[...items].sort((a,b)=>p.get('sort')==='events'?b.events-a.events||a.code.localeCompare(b.code):p.get('sort')==='code'?a.code.localeCompare(b.code):String(a.priority||'Z').localeCompare(b.priority||'Z')||(b.score||0)-(a.score||0)||a.code.localeCompare(b.code));
      result=page(items,p,20);
    }else if(parts[0]==='company'){
      const code=parts[1],source=data.companies.find(c=>c.code===code);if(!source)throw Error('该公司未纳入三家公司演示包，请使用完整本地版查询。');
      const visible=after(source.cutoff,asOf),observations=data.observations.filter(x=>x.code===code&&after(x.available_at,asOf));
      if(parts.length===2){result={...source,snapshot_visible:visible,as_of:asOf,prototype:visible?source.prototype:{},financial:visible?source.financial:{},priority:visible?source.priority:null,score:visible?source.score:null,status:visible?source.status:null,coverage:{historical_events:data.events.filter(e=>e.code===code&&after(e.date,asOf)).length,financial_observations:observations.length,release_page_records:data.excerpts.filter(e=>e.code===code&&after(e.disclosure_date,asOf)).length,indexed_documents:data.documents.filter(d=>d.code===code&&after(d.disclosure_date,asOf)).length,daily_rows:data.daily[code].filter(d=>after(d.date,asOf)).length}};}
      else if(parts[2]==='financial')result={items:observations,scope:'unknown',note:'静态样例；报表范围保持 unknown。'};
      else if(parts[2]==='daily')result={items:data.daily[code].filter(d=>after(d.date,asOf)),note:'历史日线候选；复权和价格单位未核验，不能用于连续交易日退市条件判断。'};
      else if(parts[2]==='latest'&&parts.length===3){const cache=data.latest[code];result={...cache,status:'frozen_snapshot',items:cache.items.filter(x=>after(x.date,asOf)),requested_as_of:asOf,window_covers_as_of:cache.window_start<=asOf&&asOf<=cache.window_end};}
      else if(parts[2]==='documents'){const docs=data.documents.filter(d=>d.code===code&&after(d.disclosure_date,asOf)).sort((a,b)=>(b.pages>0)-(a.pages>0)||desc(a,b));result={...page(docs,p),note:'演示包仅附六份文档的 18 段页首节选，每段最多 600 字符；其余文档保留公开源链接，不代表全文缺失。'};}
      else if(parts[2]==='search'){
        const q=(p.get('q')||'').trim();if(q.length<2||q.length>60)throw Error('请输入 2–60 个字符。');
        const items=data.excerpts.filter(e=>e.code===code&&after(e.disclosure_date,asOf)&&e.text.includes(q)).sort((a,b)=>a.document_id.localeCompare(b.document_id)||a.page-b.page||a.id.localeCompare(b.id)).map(e=>{const start=Math.max(0,e.text.indexOf(q)-70);return {...e,snippet:e.text.slice(start,start+240)};});
        result={...page(items,p,20),scope:'仅本演示包的页首节选，不是公告全文检索',truncated:false};result.truncated=result.next_offset!==null;
      }
    }else if(parts[0]==='events'){
      const code=p.get('code'),q=(p.get('q')||'').trim();result=page(data.events.filter(e=>after(e.date,asOf)&&(!code||e.code===code)&&(!q||e.title.includes(q))).sort(desc),p);
    }else if(parts[0]==='event'&&parts[2]==='documents'){
      const event=data.events.find(e=>e.id===parts[1]&&after(e.date,asOf));if(!event)throw Error('演示范围或所选研究日内没有该事件。');
      const links=data.links.filter(l=>l.event_id===event.id),items=data.documents.filter(d=>d.code===event.code&&after(d.disclosure_date,asOf)&&links.some(l=>l.document_id===d.id)).map(d=>({...d,roles:[...new Set(links.filter(l=>l.document_id===d.id).map(l=>l.role))].join(','),link_basis:[...new Set(links.filter(l=>l.document_id===d.id).map(l=>l.basis))].join(',')}));
      result={items,total:items.length,note:'同公司事件—文档关系；没有节选的文档可查看公开披露源。主函、回复、延期关系分别保留。'};
    }else if(parts[0]==='document'&&parts[2]==='pages'){
      const doc=data.documents.find(d=>d.id===parts[1]);if(!doc||!after(doc.disclosure_date,asOf))throw Error('文档未纳入演示包，或披露日期晚于研究日。');
      const n=Number(p.get('page')||1);if(!Number.isInteger(n)||n<1)throw Error('物理页码无效');
      const available=data.excerpts.filter(e=>e.document_id===doc.id&&e.code===doc.code&&after(e.disclosure_date,asOf));
      result={document:doc,items:available.filter(e=>e.page===n),max_page:doc.page_max,available_pages:available.map(e=>e.page),requested_page:n,status:available.some(e=>e.page===n)?'excerpt_available':'not_in_demo_package',note:'以下是历史提取的页首节选，最多 600 字符，不是完整页原文。完整内容请打开披露源 PDF；本轮未重新视觉核验。'};
    }else if(parts[0]==='provenance'){
      result=data.provenance[parts[1]];if(!result)throw Error('此来源详情未纳入公开演示字段集；完整记录保留在本地。');
    }
    if(result===undefined)throw Error('该接口未包含在静态演示版本中。');return clone(result);
  }
  window.RadarDemo={api,load};
})();
