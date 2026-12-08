window.__mockSB=(ns)=>{const K='__mockdb',load=()=>JSON.parse(localStorage.getItem(K)||'{}'),sv=d=>localStorage.setItem(K,JSON.stringify(d));
 const uid=()=>([1e7]+-1e3+-4e3+-8e3+-1e11).replace(/[018]/g,c=>(c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>c/4).toString(16));
 let me=localStorage.getItem('__uid'+ns);const PK={profiles:['id'],entries:['id'],pings:['entry_id','seq'],follows:['follower_id','runner_id'],cheers:['id'],races:['id']};
 class Q{constructor(t){this.t=t;this.f=[];this.op='select'}
  select(){if(this.op!=='select')this.ret=true;return this}eq(k,v){this.f.push(r=>r[k]===v);return this}in(k,vs){this.f.push(r=>vs.includes(r[k]));return this}gt(k,v){this.f.push(r=>r[k]>v);return this}gte(k,v){this.f.push(r=>r[k]>=v);return this}lt(k,v){this.f.push(r=>r[k]<v);return this}
  ilike(k,p){const re=new RegExp('^'+p.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/%/g,'.*')+'$','i');this.f.push(r=>re.test(r[k]||''));return this}
  order(k,o){this.ord=[k,o&&o.ascending===false];return this}limit(n){this.lim=n;return this}single(){this.one=true;return this}maybeSingle(){this.one=true;return this}
  upsert(rows,o={}){this.op='upsert';this.rows=[].concat(rows);this.o=o;return this}insert(rows){this.op='insert';this.rows=[].concat(rows);return this}update(v){this.op='update';this.v=v;return this}delete(){this.op='delete';return this}
  then(res){let r;try{r=this.run()}catch(e){r={data:null,error:e}}return Promise.resolve(r).then(res)}
  run(){const db=load(),T=db[this.t]=db[this.t]||[];let out=[];const m=r=>this.f.every(f=>f(r));
   if(this.op==='select'){out=T.filter(m);if(this.ord){const[k,d]=this.ord;out.sort((a,b)=>(a[k]>b[k]?1:a[k]<b[k]?-1:0)*(d?-1:1))}if(this.lim)out=out.slice(0,this.lim)}
   else if(this.op==='upsert'||this.op==='insert'){const keys=this.o&&this.o.onConflict?this.o.onConflict.split(','):PK[this.t];for(const row of this.rows){const ex=T.find(r=>keys.every(k=>r[k]===row[k]&&row[k]!==undefined));if(ex){if(this.op==='insert')throw new Error('duplicate');if(!(this.o&&this.o.ignoreDuplicates))Object.assign(ex,row);out.push(ex)}else{const n={...(PK[this.t][0]==='id'&&!row.id?{id:uid()}:{}),created_at:new Date().toISOString(),...row};if(this.t==='races')n.created_by=me;T.push(n);out.push(n)}}}
   else if(this.op==='update'){for(const r of T)if(m(r)){Object.assign(r,this.v);out.push(r)}}
   else if(this.op==='delete'){db[this.t]=T.filter(r=>!m(r))}
   if(this.op!=='select')sv(db);window.__ops=(window.__ops||0)+1;return{data:this.one?(out[0]||null):out,error:null}}}
 return{auth:{async getSession(){return{data:{session:me?{user:{id:me}}:null}}},async signInAnonymously(){me=uid();localStorage.setItem('__uid'+ns,me);return{data:{session:{user:{id:me}}},error:null}}},
  from:t=>new Q(t),async rpc(n,a){const db=load();if(n==='cheer_counts'){const C=(db.cheers||[]).filter(c=>a.eids.includes(c.entry_id)&&c.k==='cheer'),o={};for(const c of C){o[c.entry_id]=o[c.entry_id]||{entry_id:c.entry_id,n:0,mine:false};o[c.entry_id].n++;if(c.from_id===me)o[c.entry_id].mine=true}return{data:Object.values(o),error:null}}if(n==='my_cheers'){const E=(db.entries||[]).filter(e=>e.runner_id===me).map(e=>e.id);return{data:(db.cheers||[]).filter(c=>E.includes(c.entry_id)&&c.k==='cheer').length,error:null}}return{data:(db.entries||[]).filter(e=>e.code_hash===a.h).map(e=>({entry_id:e.id,runner_id:e.runner_id,race_id:e.race_id,visibility:e.visibility,display_name:((db.profiles||[]).find(p=>p.id===e.runner_id)||{}).display_name||''})),error:null}},
  functions:{async invoke(){return{data:null,error:new Error('mock')}}}}};
