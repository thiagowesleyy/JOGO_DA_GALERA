import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,command,expire,publicView} from '../dist/engine.js';
const players=[{id:'ana',name:'Ana'},{id:'davi',name:'Davi'},{id:'maria',name:'Maria'}];
const host={id:'ana',host:true};
const act=(id)=>({id,host:id==='ana'});
let n=0;const cmd=(type,body={})=>({id:'action__'+String(++n).padStart(8,'0'),type,...body});
const fixed=()=>0;
test('Mímica: segredo exclusivo do ator; TV e adversários não veem',()=>{
 let r=createGame('mimica',players,{seconds:60});r=command(r,host,cmd('start'),1000,fixed);
 assert.equal(publicView(r,{tv:true}).mime.secret,undefined);
 assert.equal(publicView(r,{id:'davi'}).mime.secret,undefined);
 assert.ok(publicView(r,{id:'ana'}).mime.secret);
 const wrong=command(r,act('davi'),cmd('guess',{text:'errado'}),1200,fixed);
 assert.equal(wrong.phase,'playing');assert.equal(publicView(wrong,{tv:true}).mime.secret,undefined);
 const solution=r.mime.secret;
 r=command(wrong,act('davi'),cmd('guess',{text:solution}),1300,fixed);
 assert.equal(r.phase,'result');assert.equal(r.scores.davi,10);assert.equal(r.scores.ana,5);
 assert.equal(publicView(r,{tv:true}).mime.secret,solution);
});
test('Impostor: carta secreta individual e votação sem revelar antes do fim',()=>{
 let r=createGame('impostor',players,{rounds:1});r=command(r,host,cmd('start'),1000,fixed);
 const tv=publicView(r,{tv:true}),spy=publicView(r,{id:'ana'}),normal=publicView(r,{id:'davi'});
 assert.equal(spy.impostor.card,'IMPOSTOR');assert.ok(normal.impostor.card && normal.impostor.card!=='IMPOSTOR');
 assert.equal(tv.impostor.card,undefined);assert.equal(tv.impostor.spy,undefined);assert.equal(tv.impostor.word,undefined);
 for(const id of ['ana','davi','maria'])r=command(r,act(id),cmd('clue',{text:'uma pista'}),1100,fixed);
 assert.equal(r.phase,'voting');
 r=command(r,act('ana'),cmd('vote',{to:'davi'}),1200,fixed);
 r=command(r,act('davi'),cmd('vote',{to:'ana'}),1200,fixed);
 assert.equal(publicView(r,{tv:true}).impostor.votes,undefined);
 r=command(r,act('maria'),cmd('vote',{to:'ana'}),1200,fixed);
 assert.equal(r.phase,'impostor_guess');
 assert.equal(publicView(r,{tv:true}).impostor.word,undefined);
 r=command(r,act('ana'),cmd('spy_guess',{text:'não sei'}),1300,fixed);
 assert.equal(r.phase,'result');assert.equal(r.imp.outcome,'group');
 assert.equal(r.scores.ana,0);assert.equal(r.scores.davi,5);
});
test('Telefone sem fio: cada jogador só recebe o último item de sua corrente',()=>{
 let r=createGame('telefone',players,{seconds:80});r=command(r,host,cmd('start'),1000,fixed);
 assert.equal(publicView(r,{tv:true}).telephone.previous,undefined);
 for(const id of ['ana','davi','maria'])r=command(r,act(id),cmd('submit',{text:`frase de ${id}`}),1500,fixed);
 assert.equal(r.tel.step,1);assert.equal(publicView(r,{tv:true}).telephone.previous,undefined);
 assert.equal(publicView(r,{id:'davi'}).telephone.previous.value,'frase de ana');
 assert.equal(publicView(r,{id:'maria'}).telephone.previous.value,'frase de davi');
 const drawing={strokes:[{width:3,points:[[0.1,0.2],[0.4,0.8]]}]};
 for(const id of ['ana','davi','maria'])r=command(r,act(id),cmd('submit',{drawing}),1800,fixed);
 assert.equal(r.tel.step,2);assert.equal(publicView(r,{tv:true}).telephone.previous,undefined);
 for(const id of ['ana','davi','maria'])r=command(r,act(id),cmd('submit',{text:`parece um pato ${id}`}),2000,fixed);
 assert.equal(r.phase,'reveal');
 assert.equal(publicView(r,{tv:true}).telephone.chain.length,3);
});
test('comando idempotente não soma pontos de novo',()=>{
 let r=createGame('mimica',players);r=command(r,host,cmd('start'),1000,fixed);
 const c=cmd('guess',{text:r.mime.secret});r=command(r,act('davi'),c,2000,fixed);
 assert.deepEqual(command(r,act('davi'),c,3000,fixed),r);
 assert.equal(r.scores.davi,10);
});
test('comandos tardios recusados mesmo se o celular estiver atrasado',()=>{
 let r=createGame('mimica',players,{seconds:20});r=command(r,host,cmd('start'),1000,fixed);
 assert.throws(()=>command(r,act('davi'),cmd('guess',{text:r.mime.secret}),22000,fixed));
 const closed=expire(r,22000);assert.equal(closed.phase,'result');
});
test('TV e não integrantes não executam ações; adivinhador não recebe segredo',()=>{
 let r=createGame('mimica',players);r=command(r,host,cmd('start'),1000,fixed);
 assert.throws(()=>command(r,{id:'desconhecido',host:false},cmd('guess',{text:'x'}),1100,fixed));
 assert.throws(()=>command(r,act('davi'),cmd('next'),1100,fixed));
});
test('Desenho com payload inválido é bloqueado',()=>{
 let r=createGame('telefone',players);r=command(r,host,cmd('start'),1000,fixed);
 for(const id of ['ana','davi','maria'])r=command(r,act(id),cmd('submit',{text:'frase inicial'}),1500,fixed);
 assert.throws(()=>command(r,act('davi'),cmd('submit',{drawing:{strokes:[{width:2,points:[[999,0]]}]}}),2000,fixed));
});
test('Impostor: em empate, ninguém é condenado e o impostor vence',()=>{
  let r=createGame('impostor',players);r=command(r,host,cmd('start'),1000,fixed);
  r=command(r,act('ana'),cmd('begin_vote'),1500,fixed);
  r=command(r,act('ana'),cmd('vote',{to:'davi'}),1600,fixed);
  r=command(r,act('davi'),cmd('vote',{to:'maria'}),1600,fixed);
  r=command(r,act('maria'),cmd('vote',{to:'ana'}),1600,fixed);
  assert.equal(r.phase,'result');assert.equal(r.imp.accused,null);assert.equal(r.imp.outcome,'spy');
});
test('Impostor: adivinhar a palavra salva o impostor',()=>{
  let r=createGame('impostor',players);r=command(r,host,cmd('start'),1000,fixed);
  r=command(r,act('ana'),cmd('begin_vote'),1050,fixed);
  r=command(r,act('ana'),cmd('vote',{to:'davi'}),1100,fixed);
  r=command(r,act('davi'),cmd('vote',{to:'ana'}),1100,fixed);
  r=command(r,act('maria'),cmd('vote',{to:'ana'}),1100,fixed);
  r=command(r,act('ana'),cmd('spy_guess',{text:r.imp.word.toUpperCase()}),1200,fixed);
  assert.equal(r.imp.outcome,'spy');assert.equal(r.scores.ana,10);
});
test('Telefone: expirou -> registra respostas ausentes e avança',()=>{
  let r=createGame('telefone',players,{seconds:20});r=command(r,host,cmd('start'),1000,fixed);
  r=command(r,act('ana'),cmd('submit',{text:'um pato na escola'}),1100,fixed);
  r=expire(r,22000);
  assert.equal(r.tel.step,1);assert.equal(r.tel.chains.davi[0].value,'[sem resposta]');
});
test('Fim de partida é controlado pelo anfitrião e não altera rodada antiga',()=>{
 let r=createGame('mimica',players,{rounds:1});r=command(r,host,cmd('start'),1000,fixed);
 r=command(r,act('ana'),cmd('skip'),1100,fixed);
 assert.throws(()=>command(r,act('davi'),cmd('next'),1200,fixed));
 r=command(r,host,cmd('next'),1300,fixed);
 assert.equal(r.phase,'finished');assert.equal(r.history.length,1);
});
