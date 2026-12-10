'use strict';

const Kitchen = (() => {
  const C=Cuisine, key='carnet-cuisine-v2';
  let snapshot=null, state=C.initial(shopping);
  try {snapshot=localStorage.getItem(key);if(snapshot)state=JSON.parse(snapshot);} catch { /* The cart remains usable in memory. */ }
  const title=id=>recipes.find(r=>r.id===id)?.title || 'Recette indisponible';
  const compact=n=>Number(n).toLocaleString('fr-FR',{maximumFractionDigits:2});
  const label=r=>r.note || [compact(r.qty),r.unit].filter(Boolean).join(' ');
  const opt=(value,text,selected)=>`<option value="${esc(value)}" ${value===selected?'selected':''}>${esc(text)}</option>`;
  const choices=(values,value)=>values.map(v=>opt(v,v,value)).join('');
  const recipeOptions=value=>recipes.map(r=>opt(r.id,r.title,value)).join('');
  const btn=(action,text,index='')=>`<button class="btn" type="button" data-action="${action}" data-index="${index}">${esc(text)}</button>`;
  const field=(name,text,control)=>`<label class="v-field">${esc(text)}${control.replace('<input','<input name="'+name+'"').replace('<select','<select name="'+name+'"')}</label>`;
  const num=(v,min,max,step=1)=>`<input type="number" value="${esc(v)}" min="${min}" max="${max}" step="${step}" required>`;
  const str=(v='',required=true)=>`<input maxlength="160" value="${esc(v)}" ${required?'required':''}>`;
  function persist() {
    if(Family.active()){Family.changed();return true;}
    try {
      const currentValue=localStorage.getItem(key);
      if(currentValue!==snapshot) {
        snapshot=currentValue;state=snapshot?JSON.parse(snapshot):C.initial(shopping);
        alert('La liste a changé dans un autre onglet. Vérifie les données puis reprends ta modification.');
        render();return false;
      }
      const next=JSON.stringify(state);localStorage.setItem(key,next);snapshot=next;return true;
    } catch {alert('Sauvegarde locale indisponible. Garde cette page ouverte et exporte tes courses.');return false;}
  }
  window.addEventListener('storage',e=>{
    if(Family.active() || (e.key!==key && e.key!==null)) return;
    snapshot=localStorage.getItem(key);state=snapshot?JSON.parse(snapshot):C.initial(shopping);render();
  });
  function addRecipe(id,n) {state.selected[id]=n;persist();nav('shopping');}
  function items() {
    const selections=Object.entries(state.selected).map(([id,n])=>({id,n})).concat(state.fromMenu);
    const grouped=new Map(C.rows(recipes,selections).map(r=>[r.key,r]));
    const separate=[];
    for(const entry of state.manual){
      if(entry.note || !Number.isFinite(entry.qty)){separate.push({...entry,key:entry.id});continue;}
      const [unit,factor]=C.normalizeUnit(entry.unit);
      const key=JSON.stringify([C.product(entry.name),unit,'']);
      const existing=grouped.get(key);
      if(existing && existing.aisle!==entry.aisle){separate.push({...entry,key:entry.id});continue;}
      if(existing)existing.qty+=entry.qty*factor;
      else grouped.set(key,{...entry,key,unit,qty:entry.qty*factor});
    }
    const base=[...grouped.values(),...separate];
    const home=new Set(state.pantry.filter(p=>p.available).map(p=>C.product(p.name)));
    return base.filter(r=>!state.hidden.includes(r.key)).map(r=>{
      const signature=JSON.stringify([r.name,r.qty,r.unit,r.note]);
      const edit=state.edits[r.key];
      const row=edit?.signature===signature?{...r,...edit}:r;
      const stamp=JSON.stringify([row.name,label(row)]);
      const bought=state.bought[r.key]===stamp || (r.bought && !(r.key in state.bought) && !edit);
      return {...row,signature,stamp,bought,home:home.has(C.product(row.name))};
    });
  }
  function packageText(row) {
    const pack=state.packs.find(p=>C.product(p.name)===C.product(row.name)&&p.unit===row.unit);
    const plan=pack && C.packages(row.qty,pack.sizes);
    if(!plan) return '';
    return plan.counts.map(([s,n])=>n+' × '+compact(s)+' '+row.unit).join(' + ')+
      (plan.total>row.qty?' · reste prévu '+compact(plan.total-row.qty)+' '+row.unit:'');
  }
  function cart() {
    const rows=items();
    const groups=C.aisles.map(aisle=>{
      const list=rows.map((r,j)=>{
        if(r.aisle!==aisle || (r.home && state.hideHome)) return '';
        const info=packageText(r);
        return `<div class="v-row"><label class="v-item"><input type="checkbox" data-buy="${j}" ${r.bought||r.home?'checked':''} ${r.home?'disabled':''}><span><strong>${esc(r.name)}</strong> · ${esc(label(r))}<small>${r.home?'À la maison':r.bought?'Acheté en magasin':'À acheter'}${!r.home&&info?' · '+esc(info):''}</small></span></label>${r.home?btn('empty','Épuisé',j):''}${btn('edit','Modifier',j)}${btn('remove','Retirer',j)}</div>`;
      }).join('');
      return list?`<section class="v-panel"><h3>${esc(aisle)}</h3>${list}</section>`:'';
    }).join('');
    const selection=Object.entries(state.selected).map(([id,n])=>
      `<div class="v-row"><label class="v-item">${esc(title(id))}<input class="v-count" type="number" aria-label="Portions" min="1" max="30" value="${esc(n)}" data-portions="${esc(id)}"></label>${btn('drop','Retirer',recipes.findIndex(r=>r.id===id))}</div>`).join('');
    return `<h2>Mes courses</h2><details class="v-panel" ${!rows.length?'open':''}><summary>Recettes et portions (${Object.keys(state.selected).length})</summary>
      ${selection}<form data-form="recipe">${field('id','Ajouter une recette','<select>'+recipeOptions('')+'</select>')}${field('n','Personnes',num(2,1,30))}<button class="btn">Ajouter</button></form></details>
      ${state.fromMenu.length?`<p>${state.fromMenu.length} repas du menu inclus. ${btn('menus','Ajuster les portions dans Menus')} ${btn('detach','Retirer les repas')}</p>`:''}
      <details class="v-panel"><summary>Ajouter un article libre</summary>${articleForm()}</details>
      <label class="v-item"><input type="checkbox" id="hideHome" ${state.hideHome?'checked':''}> Masquer les produits à la maison</label>
      ${groups||'<p class="empty">Aucun article à afficher.</p>'}
      <div class="v-actions">${btn('share','Partager')}${btn('export','Exporter en .txt')}${btn('clear','Vider la liste')}</div>`;
  }
  function articleForm(r={},index='') {
    return `<form data-form="article" data-index="${index}">${field('name','Produit',str(r.name))}
      ${field('qty','Quantité',num(r.qty??1,0.01,100000,0.01))}${field('unit','Unité',str(r.unit||'',false))}
      ${field('note','Indication libre (prioritaire)',str(r.note||'',false))}
      ${field('aisle','Rayon','<select>'+choices(['Automatique',...C.aisles],r.aisle||'Automatique')+'</select>')}
      <button class="btn primary">Enregistrer</button></form>`;
  }
  function house() {
    return `<h2>À la maison</h2><section class="v-panel"><h3>Indispensables</h3>
      ${state.pantry.map((p,j)=>`<div class="v-row"><label class="v-item"><input type="checkbox" data-pantry="${j}" ${p.available?'checked':''}>${esc(p.name)} · ${p.available?'Disponible':'Épuisé'}</label>${btn('forget','Retirer',j)}</div>`).join('')}
      <form data-form="pantry">${field('name','Nouvel indispensable',str())}<button class="btn">Ajouter</button></form></section>
      <section class="v-panel"><h3>Stock confirmé</h3><p class="muted">Saisis les quantités réellement rangées et la date indiquée sur l’emballage.</p>
      ${state.stock.map((s,j)=>`<div class="v-row"><span>${esc(s.name)} · ${esc(s.qty)} ${esc(s.unit)} · ${esc(s.place)}${s.date?' · '+esc(s.date):''}</span>${btn('consume','Retirer du stock',j)}</div>`).join('')}
      <form data-form="stock">${field('name','Produit',str())}${field('qty','Quantité confirmée',num(1,.01,100000,.01))}${field('unit','Unité',str('pièce'))}
      ${field('place','Emplacement','<select>'+choices(['Placard','Réfrigérateur','Congélateur'])+'</select>')}${field('date','Date de l’emballage','<input type="date">')}<button class="btn">Confirmer le stock</button></form></section>
      <details class="v-panel"><summary>Conditionnements en magasin</summary>
      ${state.packs.map((p,j)=>`<div class="v-row"><span>${esc(p.name)} · ${p.sizes.map(compact).join(' / ')} ${esc(p.unit)}</span>${btn('packedit','Modifier',j)}${btn('packdrop','Retirer',j)}</div>`).join('')}
      ${packForm()}</details>`;
  }
  function packForm(p={}) {
    return `<form data-form="pack">${field('name','Produit',str(p.name))}${field('unit','Unité','<select>'+choices(['g','ml','pièce'],p.unit)+'</select>')}
      ${field('sizes','Formats entiers séparés par des virgules',str(p.sizes?.join(', ')||''))}<button class="btn">Enregistrer les formats</button></form>`;
  }
  function menus() {
    const o=state.options;
    const checks=(key,text)=>`<label><input type="checkbox" name="${key}" ${o[key]?'checked':''}> ${text}</label>`;
    return `<h2>Mes menus</h2><form class="v-panel" data-form="plan">
      ${field('days','Jours','<select>'+[3,5,7].map(n=>opt(n,n,o.days)).join('')+'</select>')}
      ${field('people','Personnes par défaut',num(o.people,1,30))}
      <div class="v-actions">${checks('lunch','Déjeuners')}${checks('dinner','Dîners')}${checks('useFav','Favoriser mes favoris')}</div>
      ${field('mode','Mode','<select>'+choices(['Économique','Anti-gaspillage','Plaisir','Express','Batch cooking'],o.mode)+'</select>')}
      ${field('time','Temps total maximum par repas (min, 0 = libre)',num(o.time,0,1440))}
      ${field('budget','Budget total indicatif (€ ; 0 = libre)',num(o.budget,0,9999,.01))}
      ${field('diet','Préférence alimentaire','<select>'+choices(['Tous les plats','Végétarien'],o.diet)+'</select>')}
      ${field('exclude','Ingrédients à éviter (séparés par des virgules)',str(o.exclude,false))}
      <button class="btn primary">Proposer les menus</button></form>
      <details class="v-panel"><summary>Mes estimations de coût par personne</summary><p class="muted">Avec un budget, seules les recettes chiffrées par toi peuvent être proposées.</p>
      <form data-form="cost">${field('id','Recette','<select>'+recipes.map(r=>opt(r.id,r.title+(state.costs[r.id]?' · '+compact(state.costs[r.id])+' €':''))).join('')+'</select>')}${field('cost','Estimation en euros',num(3,.01,999,.01))}<button class="btn">Enregistrer</button></form></details>
      ${state.slots.map((s,j)=>`<section class="v-panel"><h3>Jour ${esc(s.day)} · ${esc(s.meal)}</h3>
        ${s.id?`<strong>${esc(title(s.id))}</strong>`:'Aucune proposition compatible'}
        <div class="v-actions"><label>Personnes <input class="v-count" type="number" min="1" max="30" value="${esc(s.n)}" data-slot-n="${j}"></label>
        <label><input type="checkbox" data-lock="${j}" ${s.lock?'checked':''} ${!s.id?'disabled':''}> Verrouiller</label>
        ${s.lock?'':btn('replace','Remplacer',j)}</div>
        <details><summary>Imposer une recette</summary><form data-form="force" data-index="${j}">${field('id','Recette','<select>'+recipeOptions(s.id)+'</select>')}<button class="btn">Choisir et verrouiller</button></form></details></section>`).join('')}
      ${state.slots.length?`<p class="muted">Estimation connue : ${compact(state.slots.reduce((a,s)=>a+(state.costs[s.id]||0)*s.n,0))} € · ${state.slots.filter(s=>s.id&&!state.costs[s.id]).length} repas sans estimation. Les choix imposés sont prioritaires.</p>${btn('transfer','Mettre à jour mes courses avec ces menus')}`:''}`;
  }
  function generate(o) {
    const old=state.slots, slots=[];
    for(let d=1;d<=o.days;d++) for(const [active,meal] of [[o.lunch,'Déjeuner'],[o.dinner,'Dîner']]) {
      if(!active) continue;
      const prev=old.find(s=>s.day===d&&s.meal===meal);
      slots.push({day:d,meal,n:prev?.custom?prev.n:o.people,custom:!!prev?.custom,id:prev?.lock?prev.id:'',lock:!!prev?.lock});
    }
    for(const s of slots) if(!s.lock) s.id=C.rank(recipes,state,s,slots.filter(x=>x!==s&&x.id),favorites)[0]||'';
    state.slots=slots;
  }
  function dialog(html) {
    const d=document.createElement('dialog');d.innerHTML=html+'<button type="button" class="btn" data-close>Fermer</button>';
    main.append(d);d.showModal();d.querySelector('[data-close]').onclick=()=>d.close();
    d.onclose=()=>d.remove();
  }
  function listText() {
    const rows=items().filter(r=>!state.hideHome||!r.home);
    return ['Mes courses',...C.aisles.flatMap(a=>{
      const group=rows.filter(r=>r.aisle===a);return group.length?['',a,...group.map(r=>
        (r.home?'[Maison]':r.bought?'[Acheté]':'[ ]')+' '+r.name+' — '+label(r)+(packageText(r)?' · '+packageText(r):''))]:[];
    })].join('\n');
  }
  main.addEventListener('submit',e=>{
    const f=e.target,t=f.dataset.form;if(!t)return;e.preventDefault();
    const v=Object.fromEntries(new FormData(f)),j=Number(f.dataset.index);
    if('name' in v && !v.name.trim()) return alert('Indique le nom du produit.');
    if(t==='recipe') state.selected[v.id]=Number(v.n);
    if(t==='pantry'){
      const p=state.pantry.find(p=>C.product(p.name)===C.product(v.name));if(p)p.available=true;else state.pantry.push({name:v.name.trim(),available:true});
    }
    if(t==='article'){
      const entry={name:v.name.trim(),qty:Number(v.qty),unit:v.unit.trim(),note:v.note.trim(),aisle:v.aisle==='Automatique'?C.aisle(v.name):v.aisle};
      if(f.dataset.index==='')state.manual.push({...entry,id:crypto.randomUUID()});
      else {const r=items()[j];state.edits[r.key]={...entry,signature:r.signature};}
    }
    if(t==='stock')state.stock.push({...v,qty:Number(v.qty)});
    if(t==='pack'){
      const sizes=[...new Set(v.sizes.split(',').map(Number))].sort((a,b)=>a-b);
      if(sizes.length>20 || sizes.some(n=>!Number.isInteger(n)||n<1||n>100000))return alert('Indique de 1 à 20 formats entiers entre 1 et 100 000.');
      const entry={name:v.name.trim(),unit:v.unit,sizes};
      if(f.closest('dialog'))state.packs.splice(Number(f.closest('dialog').dataset.index),1);
      state.packs=state.packs.filter(p=>C.product(p.name)!==C.product(v.name)||p.unit!==v.unit).concat(entry);
    }
    if(t==='plan'){
      if(!v.lunch&&!v.dinner)return alert('Choisis au moins un type de repas.');
      state.options={...v,days:Number(v.days),people:Number(v.people),budget:Number(v.budget),time:Number(v.time),lunch:!!v.lunch,dinner:!!v.dinner,useFav:!!v.useFav};
      generate(state.options);
    }
    if(t==='force')Object.assign(state.slots[j],{id:v.id,lock:true});
    if(t==='cost')state.costs[v.id]=Number(v.cost);
    persist();render();
  });
  main.addEventListener('change',e=>{
    const el=e.target,d=el.dataset;
    if(d.buy!==undefined){const r=items()[Number(d.buy)];state.bought[r.key]=el.checked?r.stamp:false;}
    else if(d.pantry!==undefined)state.pantry[Number(d.pantry)].available=el.checked;
    else if(el.id==='hideHome')state.hideHome=el.checked;
    else if(d.portions!==undefined||d.slotN!==undefined){
      if(!el.value||!el.checkValidity()){el.reportValidity();return;}
      if(d.portions!==undefined)state.selected[d.portions]=Number(el.value);
      else Object.assign(state.slots[Number(d.slotN)],{n:Number(el.value),custom:true});
    }else if(d.lock!==undefined)state.slots[Number(d.lock)].lock=el.checked;
    else return;
    persist();render();
  });
  main.addEventListener('click',async e=>{
    const el=e.target.closest('[data-action]');if(!el)return;
    const j=Number(el.dataset.index), action=el.dataset.action;
    if(action==='edit')return dialog(articleForm(items()[j],j));
    if(action==='packedit'){dialog(packForm(state.packs[j]));main.querySelector('dialog').dataset.index=j;return;}
    if(action==='menus')return nav('menus');
    if(action==='share'){
      try{if(navigator.share)return await navigator.share({text:listText()});if(navigator.clipboard){await navigator.clipboard.writeText(listText());alert('Liste copiée.');return;}}
      catch(err){if(err.name==='AbortError')return;}
      dialog('<textarea readonly aria-label="Texte à copier">'+esc(listText())+'</textarea>');return;
    }
    if(action==='export'){
      const url=URL.createObjectURL(new Blob([listText()],{type:'text/plain;charset=utf-8'}));
      const a=document.createElement('a');a.href=url;a.download='mes-courses.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);return;
    }
    if(action==='drop')delete state.selected[recipes[j].id];
    if(action==='remove')state.hidden.push(items()[j].key);
    if(action==='empty')state.pantry.find(p=>C.product(p.name)===C.product(items()[j].name)).available=false;
    if(action==='detach')state.fromMenu=[];
    if(action==='clear'){
      if(!confirm('Vider les courses ? Tes indispensables et tes menus seront conservés.'))return;
      Object.assign(state,{selected:{},fromMenu:[],manual:[],hidden:[],edits:{},bought:{}});
    }
    if(action==='forget')state.pantry.splice(j,1);
    if(action==='consume')state.stock.splice(j,1);
    if(action==='packdrop')state.packs.splice(j,1);
    if(action==='replace'){
      const slot=state.slots[j], next=C.rank(recipes,state,slot,state.slots.filter(s=>s!==slot&&s.id),favorites,slot.id)[0];
      if(!next)return alert('Aucune autre recette compatible.');slot.id=next;
    }
    if(action==='transfer'){
      state.fromMenu=state.slots.filter(s=>s.id).map(({id,n})=>({id,n}));persist();nav('shopping');return;
    }
    persist();render();
  });
  function valid(s) {
    if(!s || typeof s!=='object')return false;
    const initial=C.initial();
    if(!Object.entries(initial).every(([k,v])=>s[k]!=null && typeof s[k]===typeof v && Array.isArray(s[k])===Array.isArray(v)))return false;
    const portion=n=>Number.isInteger(n)&&n>=1&&n<=30;
    const item=r=>r && typeof r.name==='string' && typeof r.aisle==='string';
    return Object.values(s.selected).every(portion) && s.fromMenu.every(r=>r&&typeof r.id==='string'&&portion(r.n)) &&
      s.slots.every(r=>r&&typeof r.id==='string'&&portion(r.n)&&Number.isInteger(r.day)&&['Déjeuner','Dîner'].includes(r.meal)) &&
      s.pantry.every(p=>p&&typeof p.name==='string'&&typeof p.available==='boolean') &&
      s.packs.every(p=>p&&typeof p.name==='string'&&Array.isArray(p.sizes)&&p.sizes.length>0&&p.sizes.length<=20&&p.sizes.every(n=>Number.isInteger(n)&&n>0&&n<=100000)) &&
      s.manual.every(item)&&Object.values(s.edits).every(item)&&s.stock.every(p=>p&&typeof p.name==='string')&&
      [3,5,7].includes(s.options.days)&&portion(s.options.people)&&Object.values(s.costs).every(n=>Number.isFinite(n)&&n>=0);
  }
  return {addRecipe,valid,data:()=>state,load(s){state=s;},restoreLocal(){
    try {snapshot=localStorage.getItem(key);state=snapshot?JSON.parse(snapshot):C.initial(shopping);}
    catch {state=C.initial(shopping);}
  },show(v){main.innerHTML=({shopping:cart,menus,house}[v])();}};
})();
if('serviceWorker' in navigator) window.addEventListener('load',()=>{
  navigator.serviceWorker.register('./sw.js').catch(()=>console.warn('Mode hors connexion indisponible.'));
});
