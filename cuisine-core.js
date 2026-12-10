'use strict';

const Cuisine = (() => {
  const clean = s => String(s ?? '').trim().toLowerCase().normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replace(/œ/g,'oe').replace(/[’‘]/g,"'").replace(/\s+/g,' ');
  const aliases = new Map(Object.entries({
    oignons:'oignon', carottes:'carotte', poireaux:'poireau', echalotes:'echalote',
    oeufs:'oeuf', 'cuisses de poulet':'cuisse de poulet', 'spaghetti secs':'spaghetti',
    'gousses d\'ail':"gousse d'ail", 'sel pour la marinade':'sel'
  }));
  function product(name) { const key = clean(name); return aliases.get(key) || key; }
  const units = {kg:['g',1000],g:['g',1],l:['ml',1000],cl:['ml',10],ml:['ml',1],
    pieces:['pièce',1],piece:['pièce',1],gousses:['gousse',1],boites:['boîte',1],
    boite:['boîte',1],tranches:['tranche',1]};
  const normalizeUnit = unit => Object.hasOwn(units,clean(unit)) ? units[clean(unit)] : [unit||'',1];
  const departments = [
    ['Poissonnerie',/cabillaud|saint-jacques|saumon|crevette/],
    ['Épicerie',/bouillon|huile|vinaigre|poudre|sauce|concentre|beurre de cacahuete|lait de coco|moutarde|cornichon|olives|nouille|confiture/],
    ['Boucherie et charcuterie',/poulet|boeuf|canard|lard|sauciss|diots|porc|veau|agneau|poitrine|volaille|jambon|merguez|palette|chorizo|steak|viande/],
    ['Crèmerie et œufs',/creme|lait|beurre|oeuf|comte|fromage|cheddar|chevre|feta|raclette|morbier|yaourt|reblochon|parmesan|mozzarella|beaufort|maroilles/],
    ['Fruits et légumes',/oignon|carotte|poireau|ail\b|citron|tomate|pomme de terre|pommes de terre|chou|courgette|persil|champignon|echalote|poivron|celer/i],
    ['Boulangerie',/pain|baguette/], ['Entretien et maison',/savon|lessive|papier|eponge|liquide vaisselle|sac poubelle/]
  ];
  const aisle = name => departments.find(([,re])=>re.test(clean(name)))?.[0] || 'Épicerie';
  const aisles = departments.map(([name])=>name).concat('Autres');
  const defaults = [
    ['Poulet','g',500,1000],['Blancs de poulet','g',500,1000],['Filets de poulet','g',500,1000],
    ...['Crème','Crème liquide','Crème entière','Crème fraîche','Crème fraîche épaisse'].map(n=>[n,'ml',200,500]),
    ['Pommes de terre','g',1000,2500],['Œufs','pièce',6,12],
    ...['Riz','Pâtes','Spaghetti','Macaronis'].map(n=>[n,'g',500,1000])
  ];
  function initial(legacy=[]) {
    return {selected:{}, fromMenu:[], manual:legacy.map((r,j)=>({id:'ancien-'+j,name:r.name,
      note:r.qty, bought:!!r.checked, aisle:aisle(r.name)})), edits:{}, bought:{}, hidden:[],
      pantry:[{name:'Sel',available:true},{name:'Poivre',available:true}], hideHome:false,
      packs:defaults.map(([name,unit,...sizes])=>({name,unit,sizes})), stock:[], costs:{},
      options:{days:3,people:2,lunch:false,dinner:true,mode:'Anti-gaspillage',budget:0,time:0,
        exclude:'',diet:'Tous les plats',useFav:true}, slots:[]};
  }
  function scaled(i,n,b) {
    if(i.qty==null || ['taste','unknown'].includes(i.rule)) return null;
    const raw=i.qty*n/(b||2);
    const step={half:0.5,whole:1,weight:Number(i.step)||1}[i.rule];
    return step ? Math.max(step,Math.round(raw/step)*step) : raw;
  }
  function rows(recipes,selections) {
    const groups=new Map();
    for(const {id,n} of selections) {
      const r=recipes.find(r=>r.id===id);
      if(!r) continue;
      for(const i of r.ingredients) {
        const qty=scaled(i,n,r.base);
        const names=qty===null && /^sel et poivre( pour la farce)?$/.test(clean(i.name)) ? ['Sel','Poivre'] : [i.name];
        for(const name of names) {
          const [unit,factor]=normalizeUnit(i.unit);
          const note=qty===null ? (i.rule==='taste'?'Selon le goût':'À préciser') : '';
          const key=JSON.stringify([product(name),unit,note]);
          const row=groups.get(key)||{key,name,unit,qty:qty===null?null:0,note,aisle:aisle(name)};
          if(qty!==null) row.qty+=qty*factor;
          groups.set(key,row);
        }
      }
    }
    return [...groups.values()];
  }
  // Unbounded coin change: smallest sufficient total, then fewest packages.
  function packages(need,sizes) {
    if(!(need>0) || !sizes.length) return null;
    const gcd=(a,b)=>b?gcd(b,a%b):a;
    const step=sizes.reduce(gcd);
    const target=Math.ceil(need/step), scaled=sizes.map(n=>n/step);
    const limit=target+Math.min(...scaled)-1;
    if(limit>200000) return null;
    const count=new Float64Array(limit+1).fill(Infinity), last=new Int32Array(limit+1);
    count[0]=0;
    for(let i=1;i<=limit;i++) {
      for(const size of scaled) if(size<=i && count[i-size]+1<count[i]) {
        count[i]=count[i-size]+1;last[i]=size;
      }
      if(i>=target && last[i]) {
        const counts=new Map();
        for(let j=i;j>0;j-=last[j]) {const size=last[j]*step; counts.set(size,(counts.get(size)||0)+1);}
        return {total:i*step,counts:[...counts]};
      }
    }
    return null;
  }
  function duration(s) {
    const t=clean(s).replace(/\s*\(estimation\)/g,'').replace(/^environ /,'');
    if(/nuit|non precise|selon|repos|allumage|finition|cuisson en poele/.test(t)) return Infinity;
    const parts=t.split(/\s*\+\s*/);
    return parts.reduce((sum,p)=>{
      const range=p.split(/\s*[–-]\s*/).pop();
      const m=range.match(/^(?:(\d+)\s*h\s*)?(\d+)?\s*(min)?(?:\s|$)/);
      if(!m || (!m[1]&&!m[3])) return Infinity;
      return sum+60*Number(m[1]||0)+Number(m[2]||0);
    },0);
  }
  function rank(recipes,state,slot,others,favorites,skip) {
    const o=state.options, excluded=clean(o.exclude).split(',').map(s=>s.trim()).filter(Boolean);
    const used=rows(recipes,others), known=new Map(used.map(r=>[r.key,r.qty]));
    const staples=new Set(state.pantry.filter(p=>p.available).map(p=>product(p.name)));
    const costBefore=others.reduce((sum,s)=>sum+(state.costs[s.id]||0)*s.n,0);
    const result=[];
    for(const r of recipes) {
      if(r.id===skip || r.status==='À compléter' || ['Desserts','Apéritifs','Boissons','Pains et boulangerie','Accompagnements','Charcuterie maison'].includes(r.category)) continue;
      if(o.diet==='Végétarien' && !['003','006'].includes(r.id)) continue;
      const text=clean([r.title,...r.ingredients.map(i=>i.name)].join(' '));
      const time=duration(r.prep)+duration(r.cook);
      if(excluded.some(word=>text.includes(word)) || (o.time && time>o.time)) continue;
      const price=state.costs[r.id];
      if(o.budget && (!price || costBefore+price*slot.n>o.budget+1e-8)) continue;
      const items=rows([r],[{id:r.id,n:slot.n}]);
      let overlap=0,newItems=0,packGain=0;
      for(const i of items) {
        if(staples.has(product(i.name))) continue;
        if(known.has(i.key)) overlap++; else newItems++;
        const p=state.packs.find(p=>product(p.name)===product(i.name)&&p.unit===i.unit);
        if(!p||i.qty===null) continue;
        const before=known.get(i.key)||0;
        const old=packages(before,p.sizes)?.total||0;
        const next=packages(before+i.qty,p.sizes);
        if(next) packGain+=(old-before-(next.total-before-i.qty))/Math.max(...p.sizes);
      }
      const repeat=others.filter(s=>s.id===r.id).length;
      let score=-repeat*16+(o.useFav&&favorites.includes(r.id)?4:0);
      if(o.mode==='Plaisir') score+=(o.useFav&&favorites.includes(r.id)?9:0)+Math.random()*5;
      if(o.mode==='Express') score-=Math.min(time,600)/8;
      if(o.mode==='Économique') score+=overlap-newItems+packGain-(price||0)*slot.n;
      if(o.mode==='Anti-gaspillage') score+=overlap*2+packGain*5-newItems*.4;
      if(o.mode==='Batch cooking') score+=overlap*2+packGain+(repeat===1?20:0);
      result.push({id:r.id,score});
    }
    return result.sort((a,b)=>b.score-a.score).map(r=>r.id);
  }
  return {normalizeUnit,initial,rows,scaled,packages,rank,product,aisle,aisles,duration,clean};
})();
if(typeof module!=='undefined') module.exports=Cuisine;
