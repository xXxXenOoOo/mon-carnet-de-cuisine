'use strict';

const Family = (() => {
  const validConfig=/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(familyConfig.url) &&
    /^sb_publishable_[a-zA-Z0-9_-]+$/.test(familyConfig.publishableKey);
  let token='', home=null, revision=0, baseline='', dirty=false, busy=false, membership=[], feedback='';
  const panel=document.querySelector('#family-tools');
  const navButton=document.querySelector('[data-view="family"]');
  navButton.hidden=!validConfig;
  const active=()=>Boolean(home);
  const local=()=>{home=null;revision=0;baseline='';dirty=false;Kitchen.restoreLocal();paint();};
  function paint() {
    panel.hidden=!home;
    panel.textContent=home?home.nom+' · '+(dirty?'Modifications à synchroniser':'Espace familial'):'';
    if(home){const button=document.createElement('button');button.className='btn';button.textContent='Gérer le foyer';button.onclick=()=>nav('family');panel.append(' ',button);}
  }
  function changed(){dirty=true;paint();}
  window.addEventListener('beforeunload',event=>{
    if(dirty){event.preventDefault();event.returnValue='';}
  });
  async function request(path,body) {
    const headers={'Content-Type':'application/json',apikey:familyConfig.publishableKey};
    if(token)headers.Authorization='Bearer '+token;
    const response=await fetch(familyConfig.url+path,{method:'POST',headers,body:JSON.stringify(body),cache:'no-store',referrerPolicy:'no-referrer'});
    const data=await response.json().catch(()=>null);
    if(!response.ok){
      const error=new Error(response.status===401?'Session expirée. Reconnecte-toi au même compte.':response.status===403?'Accès refusé pour ce foyer.':'Opération refusée. Vérifie les informations ou réessaie.');
      error.code=data?.code;throw error;
    }
    return data;
  }
  const rpc=(name,args={})=>request('/rest/v1/rpc/cuisine_'+name,args);
  async function getHome(id) {
    const [row]=await rpc('lire',{cible:id});
    if(!row)throw Error('Foyer inaccessible.');
    const data=Object.keys(row.contenu).length===0?Cuisine.initial():row.contenu;
    if(!Kitchen.valid(data))throw Error('Les données de ce foyer sont incompatibles avec cette version.');
    return {data,version:row.revision};
  }
  async function open(id) {
    const next=membership.find(m=>m.id===id);
    if(!next)throw Error('Foyer inaccessible.');
    const remote=await getHome(id);
    home=next;revision=remote.version;baseline=JSON.stringify(remote.data);dirty=false;
    Kitchen.load(remote.data);paint();
  }
  async function sync() {
    // Capture before the request so edits made while it is in flight stay pending.
    const sent=JSON.stringify(Kitchen.data());
    try {
      revision=await rpc('enregistrer',{cible:home.id,attendu:revision,donnees:JSON.parse(sent)});
      baseline=sent;dirty=JSON.stringify(Kitchen.data())!==sent;paint();feedback='Modifications synchronisées.';
    }catch(error) {
      if(error.code!=='40001')throw error;
      const remote=await getHome(home.id), parent=JSON.parse(baseline), mine=Kitchen.data(),merged={};
      const conflicts=[];
      for(const k of Object.keys(parent)){
        const before=JSON.stringify(parent[k]),a=JSON.stringify(mine[k]),b=JSON.stringify(remote.data[k]);
        if(a!==before && b!==before && a!==b)conflicts.push(k);
        merged[k]=a===before?remote.data[k]:mine[k];
      }
      if(conflicts.length){
        feedback='Un proche a modifié les mêmes données. Ton travail reste ouvert. Exporte tes courses ou consulte les deux versions ci-dessous avant de choisir.';
        conflict={remote,mine:JSON.stringify(mine),keys:conflicts};
      }else{
        baseline=JSON.stringify(remote.data);revision=remote.version;Kitchen.load(merged);changed();
        feedback='Les modifications indépendantes ont été réunies. Vérifie puis synchronise.';
      }
    }
  }
  let conflict=null, identity='';
  const titles={selected:'Recettes',fromMenu:'Courses des menus',manual:'Articles libres',edits:'Corrections',bought:'Achats',hidden:'Suppressions',pantry:'Indispensables',hideHome:'Affichage',packs:'Formats',stock:'Stock',costs:'Estimations',options:'Préférences',slots:'Menus'};
  const action=(id,label)=>`<button class="btn" data-family="${id}">${label}</button>`;
  function show() {
    if(!validConfig){main.textContent='Le partage de liste est disponible depuis Courses.';return;}
    const auth=`<form data-family-form="auth"><label>E-mail <input name="email" type="email" autocomplete="username" required></label>
      <label>Mot de passe <input name="password" type="password" autocomplete="current-password" minlength="8" required></label>
      <button class="btn" value="login">Se connecter</button>${!home?'<button class="btn" value="signup">Créer un compte</button>':''}</form>`;
    main.innerHTML=`<h2>Mon foyer</h2><p role="status">${esc(feedback)}</p>`+(!token?auth:
      `<p>Compte connecté · ${esc(identity)}</p>${home?`<section class="v-panel"><h3>${esc(home.nom)}</h3>
      <div class="v-actions">${action('sync','Synchroniser')}${action('reload','Charger la dernière version')}${action('local','Revenir à mon carnet personnel')}
      ${home.proprietaire?action('invite','Créer une invitation valable 24 h'):''}</div></section>`:
      `<form data-family-form="create"><label>Nom du foyer <input name="name" maxlength="100" required></label><button class="btn">Créer le foyer</button></form>
      <form data-family-form="join"><label>Code d’invitation <input name="code" maxlength="36" required></label><button class="btn">Rejoindre</button></form>
      ${membership.map((m,i)=>action('open-'+i,'Ouvrir '+esc(m.nom))).join(' ')}`}
      ${action('logout','Se déconnecter')}<details><summary>Renouveler la connexion</summary>${auth}</details>`)+
      (conflict?`<section class="v-panel"><h3>Données modifiées des deux côtés</h3>${conflict.keys.map(k=>`<details><summary>${esc(titles[k]||k)}</summary><p>Sur cet appareil</p><pre>${esc(JSON.stringify(Kitchen.data()[k],null,2))}</pre><p>Dans le foyer</p><pre>${esc(JSON.stringify(conflict.remote.data[k],null,2))}</pre></details>`).join('')}
      ${action('resolve','Conserver mes valeurs pour ces rubriques')}${action('reload','Reprendre la version du foyer')}</section>`:'');
  }
  async function perform(fn) {
    if(busy)return;busy=true;feedback='';
    try{await fn();}catch(e){feedback=e.message;}
    finally{busy=false;if(view==='family')show();}
  }
  const discard=()=>!dirty||confirm('Abandonner les modifications familiales non synchronisées ?');
  main.addEventListener('submit',e=>{
    const f=e.target,t=f.dataset.familyForm;if(!t)return;e.preventDefault();
    const v=Object.fromEntries(new FormData(f)),signup=e.submitter?.value==='signup';
    perform(async()=>{
      if(t==='auth'){
        if(home && v.email.trim().toLowerCase()!==identity.toLowerCase())throw Error('Reconnecte le même compte pour conserver les modifications du foyer.');
        const login=await request(signup?'/auth/v1/signup':'/auth/v1/token?grant_type=password',{email:v.email,password:v.password});
        if(!login.access_token){feedback='Consulte ton e-mail de confirmation puis connecte-toi.';return;}
        token=login.access_token;identity=login.user.email;membership=await rpc('foyers');return;
      }
      const id=t==='create'?await rpc('creer',{nom:v.name}):await rpc('rejoindre',{code:v.code.trim()});
      membership=await rpc('foyers');await open(id);
    });
  });
  main.addEventListener('click',e=>{
    const op=e.target.closest('[data-family]')?.dataset.family;if(!op)return;
    perform(async()=>{
      if(op.startsWith('open-')){await open(membership[Number(op.slice(5))].id);return;}
      if(op==='sync'){if(conflict)throw Error('Résous le conflit avant la prochaine synchronisation.');await sync();}
      if(op==='reload'&&discard()){await open(home.id);conflict=null;}
      if(op==='local'&&discard()){conflict=null;local();nav('shopping');}
      if(op==='logout'&&discard()){
        try{await request('/auth/v1/logout',{});}finally{token='';identity='';membership=[];conflict=null;local();}
      }
      if(op==='invite')feedback='Code à transmettre au proche : '+await rpc('inviter',{cible:home.id});
      if(op==='resolve'&&conflict){
        const mine=Kitchen.data(),parent=JSON.parse(baseline),remote=conflict.remote;
        for(const k of Object.keys(parent))if(JSON.stringify(mine[k])===JSON.stringify(parent[k]))mine[k]=remote.data[k];
        revision=remote.version;baseline=JSON.stringify(remote.data);conflict=null;changed();feedback='Choix conservés. Synchronise pour les partager.';
      }
    });
  });
  return {active,changed,show};
})();
