/* Frozen SQL-derived ST cohort. Catalog first; company bundles load on demand. */
(() => {
  const base=new URL('../data/st-20261208/',document.currentScript.src);
  const requests=new Map(),loaded=new Set();
  const fetchJSON=name=>{
    if(!requests.has(name))requests.set(name,fetch(new URL(name,base)).then(r=>{if(!r.ok)throw Error('资料加载失败，请重试。');return r.json();}).catch(e=>{requests.delete(name);throw e;}));
    return requests.get(name);
  };
  let pending;
  const load=()=>pending||(pending=fetchJSON('catalog.json').then(c=>({...c,details:new Map(),observations:[],events:[],documents:[],links:[],excerpts:[],daily:{},latest:{},provenance:{}})).catch(e=>{pending=null;throw e;}));
  async function chunk(data,name){
    const c=await fetchJSON(name);if(loaded.has(name))return;loaded.add(name);
    for(const company of c.companies)data.details.set(company.code,company);
    for(const key of ['observations','events','documents','links','excerpts'])data[key].push(...c[key]);
    for(const key of ['daily','latest','provenance'])Object.assign(data[key],c[key]);
  }
  async function entity(data,kind,id){
    const known=()=>kind==='provenance'?data.provenance[id]:data[kind==='event'?'events':'documents'].find(x=>x.id===id);
    if(known())return known();
    const routes=await fetchJSON(data.routes_file),name=routes[kind]?.[id];if(name)await chunk(data,name);
    return known();
  }
  const clone=value=>JSON.parse(JSON.stringify(value));
  const date=(v,fallback)=>{v=v||fallback;if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||Number.isNaN(Date.parse(v+'T00:00:00Z'))||new Date(v+'T00:00:00Z').toISOString().slice(0,10)!==v)throw Error('日期格式应为 YYYY-MM-DD');if(v>fallback)throw Error('研究日不能晚于数据包日期。');return v;};
  const page=(items,p,defaultLimit=12)=>{const offset=Number(p.get('offset')||0),limit=Number(p.get('limit')||defaultLimit);if(!Number.isInteger(offset)||offset<0||!Number.isInteger(limit)||limit<1||limit>100)throw Error('分页参数无效');return {items:items.slice(offset,offset+limit),total:items.length,next_offset:offset+limit<items.length?offset+limit:null,status:items.length?'ok':'no_records_in_integrated_scope'};};
  const desc=(a,b)=>(b.date||b.disclosure_date||'').localeCompare(a.date||a.disclosure_date||'')||a.id.localeCompare(b.id);
  const after=(v,d)=>!!v&&v<=d;
  async function api(path,options={}){
    if(options.method&&options.method!=='GET')throw Error('静态版不进行实时采集；请查看公告覆盖状态。');
    const data=await load(),u=new URL(path,'https://snapshot.invalid'),p=u.searchParams,asOf=date(p.get('as_of'),data.meta.as_of_default),parts=u.pathname.split('/').filter(Boolean).map(decodeURIComponent);
    // Undated indexes are visible only in the explicit all-index view at the export boundary.
    // They are never made eligible as historical evidence by inventing a disclosure date.
    const includeUndated=p.get('include_undated')==='1'&&asOf===data.meta.as_of_default;
    const docVisible=d=>after(d.disclosure_date,asOf)||(includeUndated&&d.date_status==='date_unresolved');
    let result;
    if(parts[0]==='meta'&&parts.length===1)result=data.meta;
    else if(parts[0]==='companies'&&parts.length===1){
      const q=(p.get('q')||'').trim().toLowerCase();
      let items=data.companies.filter(c=>(!p.get('pool')||p.get('pool')===c.pool)&&(!q||c.code.includes(q)||c.name.toLowerCase().includes(q))&&(!p.get('status')||c.status===p.get('status'))&&(!p.get('priority')||c.priority===p.get('priority')));
      items=[...items].sort((a,b)=>p.get('sort')==='events'?b.events-a.events||a.code.localeCompare(b.code):p.get('sort')==='code'?a.code.localeCompare(b.code):String(a.priority||'Z').localeCompare(b.priority||'Z')||(b.score||0)-(a.score||0)||a.code.localeCompare(b.code));
      result=page(items,p,20);
    }else if(parts[0]==='company'){
      const code=parts[1],summary=data.companies.find(c=>c.code===code);if(!summary)throw Error('该公司不在本次历史 ST／*ST 名单内。');
      await chunk(data,summary.chunk);const source=data.details.get(code);
      const visible=after(source.cutoff,asOf),observations=data.observations.filter(x=>x.code===code&&after(x.available_at,asOf));
      if(parts.length===2){result={...source,snapshot_visible:visible,as_of:asOf,prototype:visible?source.prototype:{},financial:visible?source.financial:{},priority:visible?source.priority:null,score:visible?source.score:null,status:visible?source.status:null,coverage:{historical_events:data.events.filter(e=>e.code===code&&after(e.date,asOf)).length,financial_observations:observations.length,release_page_records:data.excerpts.filter(e=>e.code===code&&after(e.disclosure_date,asOf)).length,indexed_documents:data.documents.filter(d=>d.code===code&&docVisible(d)).length,undated_documents:source.undated_documents,daily_rows:data.daily[code].filter(d=>after(d.date,asOf)).length}};}
      else if(parts[2]==='financial'&&parts.length===3)result={items:observations,scope:'unknown',note:'按源快照日控制可见性；报表范围保持 unknown，并非真实披露日回测。'};
      else if(parts[2]==='daily'&&parts.length===3){const items=data.daily[code].filter(d=>after(d.date,asOf));result={items,status:data.daily[code].length?'integrated':'not_integrated',note:'当前可用层尚未接入该公司日线；不计算连续交易日退市指标。'};}
      else if(parts[2]==='latest'&&parts.length===3){const cache=data.latest[code];result={...cache,items:cache.items.filter(x=>after(x.date,asOf)),requested_as_of:asOf,window_covers_as_of:!!cache.window_start&&cache.window_start<=asOf&&asOf<=cache.window_end};}
      else if(parts[2]==='documents'&&parts.length===3){const docs=data.documents.filter(d=>d.code===code&&docVisible(d)).sort((a,b)=>(b.pages>0)-(a.pages>0)||desc(a,b));result={...page(docs,p),undated_count:source.undated_documents,note:`保留全部来源文档身份和事件关系。${source.undated_documents} 份披露日期待核索引${includeUndated?'已单独标记展示':'未参与本次时点查询'}。每家公司最多附两份文档、每份三个物理页的页首节选，每页最多 600 字符。`};}
      else if(parts[2]==='search'&&parts.length===3){
        const q=(p.get('q')||'').trim();if(q.length<2||q.length>60)throw Error('请输入 2–60 个字符。');
        const items=data.excerpts.filter(e=>e.code===code&&after(e.disclosure_date,asOf)&&e.text.includes(q)).sort((a,b)=>a.document_id.localeCompare(b.document_id)||a.page-b.page||a.id.localeCompare(b.id)).map(e=>{const start=Math.max(0,e.text.indexOf(q)-70);return {...e,snippet:e.text.slice(start,start+240)};});
        result={...page(items,p,20),scope:'仅本包页首节选，不是公告全文检索',truncated:false};result.truncated=result.next_offset!==null;
      }
    }else if(parts[0]==='events'&&parts.length===1){
      const code=p.get('code'),q=(p.get('q')||'').trim();let items;
      if(code){const c=data.companies.find(c=>c.code===code);if(c)await chunk(data,c.chunk);items=data.events.filter(e=>e.code===code);}else items=await fetchJSON(data.events_file);
      result=page(items.filter(e=>after(e.date,asOf)&&(!q||e.title.includes(q))).sort(desc),p);
    }else if(parts[0]==='event'&&parts[2]==='documents'&&parts.length===3){
      const event=await entity(data,'event',parts[1]);if(!event||!after(event.date,asOf))throw Error('所选研究日内没有该事件。');
      const links=data.links.filter(l=>l.event_id===event.id),items=data.documents.filter(d=>d.code===event.code&&docVisible(d)&&links.some(l=>l.document_id===d.id)).map(d=>({...d,roles:[...new Set(links.filter(l=>l.document_id===d.id).map(l=>l.role))].join(','),link_basis:[...new Set(links.filter(l=>l.document_id===d.id).map(l=>l.basis))].join(',')}));
      result={items,total:items.length,note:'主函、回复、延期与多文件关系分别保留。日期待核文档仅作为待核索引，不能用于时点证据判断。'};
    }else if(parts[0]==='document'&&parts[2]==='pages'&&parts.length===3){
      const doc=await entity(data,'document',parts[1]);if(!doc||!docVisible(doc))throw Error('文档披露日期未确定或晚于研究日；不可用作该时点证据。');
      const n=Number(p.get('page')||1);if(!Number.isInteger(n)||n<1)throw Error('物理页码无效');
      const available=data.excerpts.filter(e=>e.document_id===doc.id&&e.code===doc.code&&after(e.disclosure_date,asOf));
      result={document:doc,items:available.filter(e=>e.page===n),max_page:doc.page_max,available_pages:available.map(e=>e.page),requested_page:n,status:available.some(e=>e.page===n)?'excerpt_available':'not_in_demo_package',note:doc.date_status==='date_unresolved'?'此文档披露日期待核。仅展示索引关系，不能当作研究时点已知证据。':'历史提取的页首节选，最多 600 字符。完整内容请打开披露源 PDF；本轮未重新视觉核验。'};
    }else if(parts[0]==='provenance'&&parts.length===2){
      result=await entity(data,'provenance',parts[1]);if(!result)throw Error('来源详情未纳入公开字段集；完整记录留在本地。');
    }
    if(result===undefined)throw Error('该接口未包含在静态版本中。');return clone(result);
  }
  window.RadarDemo={api,load};
})();
