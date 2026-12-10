'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../cuisine-core.js'), recipes=require('../recipes.json');
const fixture=ingredients=>[{id:'test',ingredients,base:2}];
test('Masse, volume et pièces restent distincts et les synonymes fusionnent',()=>{
  const data=fixture([['Carottes',1,'kg'],['Carotte',100,'g'],['Carottes',1,'pièce'],['Carotte',1,'L'],['Carotte',20,'cl']]
    .map(([name,qty,unit])=>({name,qty,unit})));
  assert.deepEqual(C.rows(data,[{id:'test',n:4}]).map(i=>[i.qty,i.unit]),[[2200,'g'],[2,'pièce'],[2400,'ml']]);
});
test('Mélanges et alternatives conservent leurs quantités propres',()=>{
  const data=fixture(['Sel et poivre','Sel, poivre et muscade','Beurre ou huile d’olive','Sel'].map(name=>({name,rule:'taste'})));
  assert.deepEqual(C.rows(data,[{id:'test',n:2}]).map(i=>i.name),['Sel','Poivre','Sel, poivre et muscade','Beurre ou huile d’olive']);
});
test('Formats mixtes, arrondis et égalité avec moins de paquets',()=>{
  assert.equal(C.packages(1200,[500,1000]).total,1500);
  assert.deepEqual(C.packages(2000,[500,1000]).counts,[[1000,2]]);
  assert.equal(C.packages(17,[6,12]).total,18);
  assert.equal(C.packages(0,[6,12]),null);
});
test('Les règles de portions des fiches restent applicables',()=>{
  assert.equal(C.scaled({qty:.4,rule:'half'},2,2),.5);
  assert.equal(C.scaled({qty:null,rule:'unknown'},4,2),null);
});
test('Les contraintes de temps, de coût et les exclusions sont respectées',()=>{
  assert.equal(C.duration('25–35 min (estimation)'),35);assert.equal(C.duration('2 h 45–3 h 30'),210);
  const s=C.initial(),slot={n:2};s.options.time=40;s.options.budget=10;s.costs['051']=4;
  assert.deepEqual(C.rank(recipes,s,slot,[],[]),['051']);
  assert.deepEqual(C.rank(recipes,s,slot,[{id:'051',n:2}],[]),[]);
  s.options.exclude='reblochon';assert.deepEqual(C.rank(recipes,s,slot,[],[]),[]);
});
test('Reprise des achats antérieurs et stock indépendant',()=>{
  const s=C.initial([{name:'Pain',qty:'1 pièce',checked:true}]);
  assert.equal(s.manual[0].bought,true);assert.equal(s.manual[0].note,'1 pièce');
  assert.equal(s.stock.length,0);assert.deepEqual(s.pantry.map(p=>p.name),['Sel','Poivre']);
});
test('La préférence végétarienne retient les plats relus du catalogue',()=>{
  const s=C.initial();s.options.diet='Végétarien';
  assert.deepEqual(C.rank(recipes,s,{n:2},[],[]).sort(),['003','006']);
});
