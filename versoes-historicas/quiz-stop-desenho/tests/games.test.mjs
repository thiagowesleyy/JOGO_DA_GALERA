import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createApp} from '../server.mjs';

function makeFixture(){const dir=mkdtempSync(join(tmpdir(),'games-family-'));const app=createApp({file:join(dir,'rooms.json'),port:0});return {dir,app};}
async function request(base,path,{method='GET',body,token,playerToken}={}){const res=await fetch(base+path,{method,headers:{...(body?{'content-type':'application/json'}:{}),...(token?{'x-host-token':token}:{}),...(playerToken?{'x-player-token':playerToken}:{})},body:body?JSON.stringify(body):undefined});const data=await res.json();return {status:res.status,data};}

async function setup(){const fixture=makeFixture();const addr=await fixture.app.listen('127.0.0.1');const base=`http://127.0.0.1:${addr.port}`;const room=(await request(base,'/api/room',{method:'POST',body:{}})).data;const joinOne=(await request(base,`/api/room/${room.code}/join`,{method:'POST',body:{name:'Davi'}})).data;const joinTwo=(await request(base,`/api/room/${room.code}/join`,{method:'POST',body:{name:'Maria'}})).data;const path=`/api/room/${room.code}`;const act=async(body,host=false)=>request(base,path+'/action',{method:'POST',body,token:host?room.hostToken:undefined});const current=async()=> (await request(base,path+'/state')).data;return {...fixture,base,room,path,davi:joinOne.playerId,maria:joinTwo.playerId,daviToken:joinOne.playerToken,mariaToken:joinTwo.playerToken,act,current,stop:async()=>{await fixture.app.close();rmSync(fixture.dir,{recursive:true,force:true});}};}

test('Quiz: names of wrong responders are retained, score points only for correct answers and global leaderboard moves',async t=>{
 const f=await setup();t.after(f.stop);
 const unauthorized=await f.act({type:'quiz:start',category:'Todos'});assert.equal(unauthorized.status,403);
 const start=await f.act({type:'quiz:start',category:'Geografia',difficulty:'Fácil'},true);assert.equal(start.status,200);
 const snapshot=await f.current();assert.equal(snapshot.quiz.phase,'asking');assert.equal(snapshot.quiz.answer,undefined);
 const answer=f.app.store.get(f.room.code).quiz.answer;
 const wrong=await f.act({type:'quiz:answer',playerId:f.davi,choice:(answer+1)%4});assert.equal(wrong.status,200);
 const right=await f.act({type:'quiz:answer',playerId:f.maria,choice:answer});assert.equal(right.status,200);
 const now=await f.current();assert.equal(now.quiz.responses[f.davi].correct,false);assert.equal(now.quiz.responses[f.maria].correct,true);
 assert.equal(now.ranking[0].name,'Maria');assert.ok(now.ranking[0].score>=100);assert.equal(now.ranking[1].score,0);
 const duplicate=await f.act({type:'quiz:answer',playerId:f.maria,choice:answer});assert.equal(duplicate.status,400);
 await f.act({type:'quiz:reveal'},true);assert.equal((await f.current()).quiz.answer,answer);
});

test('STOP: caller name, auto and manual validation, one penalty of -20 despite multiple invalid answers, no duplicated scoring',async t=>{
 const f=await setup();t.after(f.stop);
 await f.act({type:'stop:start',categories:['Nome','Animal','Cidade']},true);
 const letter=(await f.current()).stop.letter;
 const valid=letter+'na',invalid=letter==='Z'?'aaaaaa':'zzzzzz';
 await f.act({type:'stop:draft',playerId:f.davi,answers:{Nome:invalid,Animal:invalid,Cidade:valid}});
 await f.act({type:'stop:draft',playerId:f.maria,answers:{Nome:valid,Animal:valid,Cidade:valid}});
 const call=await f.act({type:'stop:call',playerId:f.davi});assert.equal(call.status,200);
 const before=await f.current();assert.equal(before.stop.callerName,'Davi');assert.equal(before.stop.phase,'stopped');
 assert.equal((await f.act({type:'stop:call',playerId:f.maria})).status,400);
 assert.equal((await f.act({type:'stop:start',categories:['Nome']},true)).status,400);
 assert.equal((await f.act({type:'stop:draft',playerId:f.davi,answers:{Nome:valid}})).status,400);
 assert.equal((await f.act({type:'stop:score'},true)).status,200);
 const after=await f.current();assert.equal(after.stop.penaltyApplied,true);
 assert.equal(after.stop.pointsBreakdown[f.davi].Nome.status,'invalid');
 assert.equal(after.stop.pointsBreakdown[f.davi].Animal.status,'invalid');
 assert.equal(after.ranking.find(p=>p.name==='Davi').score,-15); // 5 duplicated city, -20 exactly once
 assert.equal((await f.act({type:'stop:score'},true)).status,400);
 assert.equal((await f.current()).ranking.find(p=>p.name==='Davi').score,-15);
 await f.act({type:'stop:start',categories:['Nome']},true);
 const next=(await f.current()).stop;assert.equal(next.round,2);assert.equal(next.callerName,null);
});

test('Drawing: private artist word, theme visible, correct guess moves global ranking and persistence survives restart',async t=>{
 const f=await setup();t.after(f.stop);
 const start=await f.act({type:'drawing:start',theme:'Cinema',drawerId:f.davi},true);assert.equal(start.status,200);
 const publicState=await f.current();assert.equal(publicState.drawing.word,undefined);assert.equal(publicState.drawing.theme,'Cinema');assert.equal(publicState.drawing.drawerName,'Davi');
 const secret=await request(f.base,f.path+'/secret?playerId='+f.davi,{playerToken:f.daviToken});assert.equal(secret.status,200);assert.ok(secret.data.word);
 assert.equal((await request(f.base,f.path+'/secret?playerId='+f.maria,{playerToken:f.mariaToken})).status,403);
 assert.equal((await request(f.base,f.path+'/secret?playerId='+f.davi)).status,403);
 const stroke=await f.act({type:'drawing:stroke',playerId:f.davi,strokeId:'linha-1234',points:[[0.1,0.2],[0.4,0.7]]});assert.equal(stroke.status,200);
 assert.equal((await f.current()).drawing.strokes.length,1);
 await f.act({type:'drawing:guess',playerId:f.maria,guess:'invalido'});
 const win=await f.act({type:'drawing:guess',playerId:f.maria,guess:secret.data.word.toUpperCase()});assert.equal(win.status,200);
 const final=await f.current();assert.equal(final.drawing.phase,'guessed');assert.equal(final.drawing.word,secret.data.word);
 assert.equal(final.ranking.find(p=>p.name==='Maria').score,100);assert.equal(final.ranking.find(p=>p.name==='Davi').score,30);
 assert.equal((await f.act({type:'drawing:guess',playerId:f.maria,guess:secret.data.word})).status,400);
 const location=join(f.dir,'rooms.json');const raw=JSON.parse(readFileSync(location,'utf8'));assert.equal(raw[f.room.code].points[f.maria],100);
 const second=createApp({file:location,port:0});assert.equal(second.store.get(f.room.code).points[f.davi],30);second.store.close();
});

test('STOP: Manual invalidation triggers -20 for caller even with initial letter correct; others have no penalty',async t=>{
 const f=await setup();t.after(f.stop);
 await f.act({type:'stop:start',categories:['Nome']},true);const letter=(await f.current()).stop.letter;
 await f.act({type:'stop:draft',playerId:f.davi,answers:{Nome:letter+'alva'}});
 await f.act({type:'stop:draft',playerId:f.maria,answers:{Nome:letter+'irio'}});
 await f.act({type:'stop:call',playerId:f.davi});
 const review=await f.act({type:'stop:validate',targetPlayerId:f.davi,category:'Nome',status:'invalid'},true);assert.equal(review.status,200);
 await f.act({type:'stop:score'},true);
 const state=await f.current();assert.equal(state.ranking.find(p=>p.name==='Davi').score,-20);assert.equal(state.ranking.find(p=>p.name==='Maria').score,10);
});
