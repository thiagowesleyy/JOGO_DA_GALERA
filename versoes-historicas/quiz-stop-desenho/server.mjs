import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { resolve, join, extname, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

const BASE = dirname(fileURLToPath(import.meta.url));
const QUESTIONS = JSON.parse(readFileSync(join(BASE, 'questions.json'), 'utf8'));
const STOP_CATEGORIES = ['Nome', 'Animal', 'Cor', 'Cidade', 'País', 'Objeto', 'Comida', 'Profissão', 'Marca ou modelo de carro', 'Personagem bíblico', 'Filme', 'Esporte'];
const DRAW_WORDS = {
  Animais: ['elefante','gato','cachorro','girafa','borboleta','jacaré','pinguim','tartaruga','macaco','tubarão','canguru','abelha'],
  Objetos: ['cadeira','bicicleta','relógio','telefone','guarda-chuva','violão','lâmpada','avião','chave','escada','panela','livro'],
  Comidas: ['pizza','hambúrguer','banana','pipoca','melancia','cenoura','bolo','sorvete','morango','abacaxi','pastel','lasanha'],
  Cinema: ['batman','superman','shrek','avatar','godzilla','minions','barbie','hulk','thor','venom','sonic','pikachu']
};
const STOP_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const TTL = 25_000;
const roomCode = () => [...Array(5)].map(()=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[randomInt(32)]).join('');
const token = () => randomBytes(20).toString('hex');
const normalize = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLocaleLowerCase('pt-BR').replace(/\s+/g,' ');
const safeName = value => String(value ?? '').replace(/[\r\n\t<>]/g,'').trim().slice(0,24);
const trimText = value => String(value ?? '').replace(/[\r\n\t<>]/g,'').trim().slice(0,65);
function assert(ok, message, status=400){ if(!ok){let err = new Error(message); err.status=status; throw err;} }
function equalToken(a,b){ const x=Buffer.from(String(a??'')); const y=Buffer.from(String(b??'')); return x.length===y.length && timingSafeEqual(x,y); }
function playerName(room, playerId){return room.players.find(p=>p.id===playerId)?.name||'Jogador';}
function rankings(room){return [...room.players].map(p=>({id:p.id,name:p.name,score:room.points[p.id]||0})).sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name,'pt-BR'));}

export function createStore(file=join(BASE,'data','rooms.json')) {
  let rooms = {};
  const persisted=file!==':memory:';
  if(persisted){try {rooms=JSON.parse(readFileSync(file,'utf8'));} catch (e){if(e.code!=='ENOENT') throw e;}}
  let writer=null;
  const subscribers=new Map();
  function save(){if(!persisted)return;mkdirSync(dirname(file),{recursive:true});const tmp=file+'.tmp';writeFileSync(tmp,JSON.stringify(rooms,null,2));renameSync(tmp,file);}
  function saveSoon(){if(writer) clearTimeout(writer); writer=setTimeout(()=>{writer=null;save();},350);writer.unref?.();}
  function get(code){ const room=rooms[String(code||'').toUpperCase()]; assert(room,'Sala não encontrada.',404);return room; }
  function notify(room,immediate=false){if(immediate) save();else saveSoon();const str=`event: state\ndata: ${JSON.stringify(publicState(room))}\n\n`;for(const res of subscribers.get(room.code)||[]){try{res.write(str);}catch{}}}
  function push(room,game,playerId,delta,reason){if(!delta)return;room.points[playerId]=(room.points[playerId]||0)+delta;room.history.unshift({at:Date.now(),game,name:playerName(room,playerId),playerId,delta,reason});room.history=room.history.slice(0,200);}
  function authHost(room, auth){assert(equalToken(auth,room.hostToken),'Somente quem criou a sala pode executar esta ação.',403);}
  function authPlayer(room,playerId){assert(room.players.some(p=>p.id===playerId),'Entre na sala como jogador.',403);}
  function create(){let code; do{code=roomCode();}while(rooms[code]);const room={code,hostToken:token(),createdAt:Date.now(),players:[],playerSecrets:{},points:{},history:[],game:'quiz',quiz:{phase:'idle',used:[],responses:{}},stop:{phase:'idle',round:0,drafts:{},statuses:{}},drawing:{phase:'idle',strokes:[],guesses:[]}};rooms[code]=room;notify(room,true);return {code,hostToken:room.hostToken};}
  function joinPlayer(room,{name,playerId}){name=safeName(name); assert(name.length>=2,'Digite um apelido com pelo menos 2 caracteres.');const normalized=normalize(name);let player=room.players.find(p=>p.id===playerId)||room.players.find(p=>normalize(p.name)===normalized);if(player){const collision=room.players.some(p=>p.id!==player.id&&normalize(p.name)===normalized);assert(!collision,'Este nome já está sendo utilizado.');player.name=name;}else{assert(room.players.length<50,'Esta sala atingiu o limite de jogadores.');player={id:token().slice(0,18),name,joinedAt:Date.now()};room.players.push(player);room.points[player.id]=0;}room.playerSecrets??={};room.playerSecrets[player.id]??=token();notify(room,true);return {playerId:player.id,playerToken:room.playerSecrets[player.id],code:room.code};}
  function publicState(room){
    let quiz={...room.quiz};
    if(quiz.phase==='asking') delete quiz.answer;
    let stop={...room.stop};
    if(stop.phase==='playing'){stop={...stop,drafts:{},statuses:{}};}
    let drawing={...room.drawing}; if(drawing.phase==='drawing')delete drawing.word;
    return {code:room.code,createdAt:room.createdAt,players:room.players,ranking:rankings(room),history:room.history.slice(0,15),game:room.game,quiz,stop,drawing,stopCategories:STOP_CATEGORIES,drawThemes:Object.keys(DRAW_WORDS),quizCategories:[...new Set(QUESTIONS.map(q=>q.category))]};
  }
  function chooseQuestion(category,difficulty,used){let pool=QUESTIONS.filter(q=>(!category||category==='Todos'||q.category===category)&&(!difficulty||difficulty==='Todos'||q.difficulty===difficulty));assert(pool.length>0,'Não há perguntas para essa combinação de tema e dificuldade.');const remaining=pool.filter(q=>!used.includes(q.id));if(remaining.length)pool=remaining;return pool[randomInt(pool.length)];}
  function revealQuiz(room){const q=room.quiz;if(q.phase!=='asking')return;q.phase='revealed';q.revealedAt=Date.now();notify(room,true);}
  const quizTimers=new Map();
  function scheduleQuiz(room){clearTimeout(quizTimers.get(room.code));const remaining=Math.max(0,room.quiz.startedAt+TTL-Date.now());const timer=setTimeout(()=>revealQuiz(room),remaining);timer.unref?.();quizTimers.set(room.code,timer);}
  for(const room of Object.values(rooms)){if(room.quiz?.phase==='asking')scheduleQuiz(room);}
  function command(room,body,auth){let {type,playerId}=body;const hostTypes=['quiz:start','quiz:next','quiz:reveal','stop:start','stop:validate','stop:score','drawing:start','drawing:clear','room:reset-scores'];if(hostTypes.includes(type))authHost(room,auth);
    switch(type){
      case 'game:select': {authHost(room,auth);assert(['quiz','stop','drawing'].includes(body.game),'Jogo inválido.');room.game=body.game;break;}
      case 'quiz:start':case 'quiz:next': {
        assert(room.players.length>0,'Peça para alguém entrar na sala antes de começar.');
        const category=String(body.category||room.quiz.category||'Todos');const difficulty=String(body.difficulty||room.quiz.difficulty||'Todos');const question=chooseQuestion(category,difficulty,room.quiz.used||[]);
        const used=[...(room.quiz.used||[]),question.id];const round=(room.quiz.round||0)+1;
        room.quiz={phase:'asking',round,used,category,difficulty,question:question.question,options:question.options,answer:question.answer,responses:{},startedAt:Date.now(),durationMs:TTL};room.game='quiz';scheduleQuiz(room);break;
      }
      case 'quiz:answer': {
        authPlayer(room,playerId);const q=room.quiz;assert(q.phase==='asking','Essa pergunta já terminou.');assert(Date.now()-q.startedAt<TTL,'O tempo acabou.');assert(q.responses[playerId]===undefined,'Você já respondeu essa pergunta.');const choice=Number(body.choice);assert(Number.isInteger(choice)&&choice>=0&&choice<4,'Alternativa inválida.');const correct=choice===q.answer;
        const timeMs=Date.now()-q.startedAt;
        const earned=correct?100+Math.max(0,Math.floor((TTL-timeMs)/TTL*50)):0;
        q.responses[playerId]={choice,correct,earned,answeredAt:Date.now()};if(earned)push(room,'Quiz',playerId,earned,'Resposta correta');break;
      }
      case 'quiz:reveal': revealQuiz(room);return publicState(room);
      case 'stop:start': {
        assert(room.stop.phase!=='stopped','Finalize e pontue a rodada antes de iniciar outra.');
        const cat=Array.isArray(body.categories)?body.categories.filter(c=>STOP_CATEGORIES.includes(c)):[];assert(cat.length>=1,'Selecione pelo menos uma categoria.');const letter=STOP_LETTERS[randomInt(STOP_LETTERS.length)];room.stop={phase:'playing',round:(room.stop.round||0)+1,letter,categories:[...new Set(cat)],startedAt:Date.now(),drafts:{},statuses:{},callerId:null,callerName:null,pointsBreakdown:{},penaltyApplied:false};room.game='stop';break;
      }
      case 'stop:draft': {
        authPlayer(room,playerId);const s=room.stop;assert(s.phase==='playing','A rodada do STOP não está em andamento.');assert(body.answers&&typeof body.answers==='object'&&!Array.isArray(body.answers),'Respostas inválidas.');const answers={};for(const c of s.categories)answers[c]=trimText(body.answers[c]||'');s.drafts[playerId]=answers;notify(room,false);return publicState(room);
      }
      case 'stop:call': {
        authPlayer(room,playerId);const s=room.stop;assert(s.phase==='playing','O STOP já foi anunciado.');assert(Object.values(s.drafts[playerId]||{}).some(x=>x),'Preencha pelo menos uma resposta antes de pedir STOP.');s.phase='stopped';s.callerId=playerId;s.callerName=playerName(room,playerId);s.stoppedAt=Date.now();break;
      }
      case 'stop:validate': {
        const s=room.stop;assert(s.phase==='stopped','A avaliação de respostas não está aberta.');authPlayer(room,body.targetPlayerId);assert(s.categories.includes(body.category),'Categoria inválida.');assert(['valid','invalid','auto'].includes(body.status),'Validação inválida.');if(!s.statuses[body.targetPlayerId])s.statuses[body.targetPlayerId]={};if(body.status==='auto')delete s.statuses[body.targetPlayerId][body.category];else s.statuses[body.targetPlayerId][body.category]=body.status;break;
      }
      case 'stop:score': {
        const s=room.stop;assert(s.phase==='stopped','Essa rodada já foi pontuada.');const report={};let callerInvalid=false;
        for(const p of room.players){const pid=p.id;let subtotal=0;report[pid]={};for(const category of s.categories){const answer=trimText(s.drafts[pid]?.[category]||'');if(!answer){report[pid][category]={answer:'',status:'blank',points:0};continue;}
          const autoValid=normalize(answer).startsWith(normalize(s.letter));const status=s.statuses[pid]?.[category]||(autoValid?'valid':'invalid');
          if(status==='invalid'){report[pid][category]={answer,status,points:0};if(pid===s.callerId)callerInvalid=true;continue;}
          const repeated=room.players.some(other=>other.id!==pid&&trimText(s.drafts[other.id]?.[category]||'')&&normalize(s.drafts[other.id][category])===normalize(answer)&&(s.statuses[other.id]?.[category]||((normalize(answer).startsWith(normalize(s.letter)))?'valid':'invalid'))==='valid');const points=repeated?5:10;
          report[pid][category]={answer,status,points};subtotal+=points;
        }
        push(room,'STOP',pid,subtotal,'Respostas válidas');}
        if(callerInvalid){push(room,'STOP',s.callerId,-20,'Pediu STOP com resposta invalidada');}
        s.phase='scored';s.scoredAt=Date.now();s.penaltyApplied=callerInvalid;s.pointsBreakdown=report;break;
      }
      case 'drawing:start': {
        authPlayer(room,body.drawerId);const theme=String(body.theme||'Animais');assert(DRAW_WORDS[theme],'Tema inválido.');const pool=DRAW_WORDS[theme];const word=pool[randomInt(pool.length)];room.drawing={phase:'drawing',round:(room.drawing.round||0)+1,theme,word,drawerId:body.drawerId,drawerName:playerName(room,body.drawerId),startedAt:Date.now(),strokes:[],guesses:[],winnerId:null,winnerName:null};room.game='drawing';break;
      }
      case 'drawing:stroke': {
        authPlayer(room,playerId);const d=room.drawing;assert(d.phase==='drawing'&&d.drawerId===playerId,'Somente o desenhista pode desenhar.');const points=body.points;assert(Array.isArray(points)&&points.length>=1&&points.length<=2000,'Traçado inválido.');const safePoints=points.map(p=>{assert(Array.isArray(p)&&p.length===2&&p.every(n=>Number.isFinite(n)&&n>=0&&n<=1),'Ponto inválido.');return [Math.round(p[0]*10000)/10000,Math.round(p[1]*10000)/10000];});const strokeId=String(body.strokeId||'').slice(0,40);assert(/^[a-zA-Z0-9_-]{6,40}$/.test(strokeId),'Identificador do traço inválido.');const index=d.strokes.findIndex(x=>x.id===strokeId);const stroke={id:strokeId,points:safePoints};if(index>=0)d.strokes[index]=stroke;else{assert(d.strokes.length<250,'Limite de traços atingido.');d.strokes.push(stroke);}notify(room,false);return publicState(room);
      }
      case 'drawing:clear': {const d=room.drawing;assert(d.phase==='drawing','Não há desenho em andamento.');d.strokes=[];break;}
      case 'drawing:guess': {
        authPlayer(room,playerId);const d=room.drawing;assert(d.phase==='drawing','Esta rodada acabou.');assert(d.drawerId!==playerId,'Quem desenha não pode adivinhar.');const guess=trimText(body.guess);assert(guess.length>=1,'Digite seu palpite.');const correct=normalize(guess)===normalize(d.word);d.guesses.push({playerId,name:playerName(room,playerId),guess,correct,at:Date.now()});d.guesses=d.guesses.slice(-40);if(correct){d.phase='guessed';d.winnerId=playerId;d.winnerName=playerName(room,playerId);d.finishedAt=Date.now();push(room,'Desenho',playerId,100,'Acertou o desenho');push(room,'Desenho',d.drawerId,30,'Desenho adivinhado');}break;
      }
      case 'room:reset-scores': {for(const p of room.players)room.points[p.id]=0;room.history=[];break;}
      default: assert(false,'Ação desconhecida.');
    }
    notify(room,true);return publicState(room);
  }
  return {get,create,joinPlayer,publicState,command,subscribe(code,res){const room=get(code);if(!subscribers.has(code))subscribers.set(code,new Set());subscribers.get(code).add(res);res.write(`event: state\ndata: ${JSON.stringify(publicState(room))}\n\n`);return ()=>subscribers.get(code)?.delete(res);},secret(room,playerId,providedToken){authPlayer(room,playerId);assert(equalToken(providedToken,room.playerSecrets?.[playerId]),'Credencial do desenhista inválida.',403);assert(room.drawing.drawerId===playerId&&room.drawing.phase==='drawing','A palavra está reservada ao desenhista.',403);return {word:room.drawing.word,theme:room.drawing.theme};},close(){if(writer)clearTimeout(writer);save();for(const timer of quizTimers.values())clearTimeout(timer);}};
}

const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon'};
function send(res,status,json){res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store'});res.end(JSON.stringify(json));}
async function bodyJson(req){let chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;assert(size<160_000,'Requisição grande demais.',413);chunks.push(chunk);}let data={};try{data=JSON.parse(Buffer.concat(chunks).toString()||'{}');}catch{assert(false,'JSON inválido.');}return data;}
export function createApp({file,port=3000}={}){
 const store=createStore(file);
 const handler=async(req,res)=>{
  try{
   const url=new URL(req.url,'http://localhost');const pathname=url.pathname;
   if(pathname==='/api/room'&&req.method==='POST'){send(res,201,store.create());return;}
   let match=pathname.match(/^\/api\/room\/([A-Za-z0-9]{5})(?:\/(state|join|events|action|secret))?$/);
   if(match){const code=match[1].toUpperCase();const room=store.get(code);const op=match[2];
    if((op==='state'||!op)&&req.method==='GET'){send(res,200,store.publicState(room));return;}
    if(op==='secret'&&req.method==='GET'){send(res,200,store.secret(room,url.searchParams.get('playerId'),req.headers['x-player-token']));return;}
    if(op==='join'&&req.method==='POST'){send(res,200,store.joinPlayer(room,await bodyJson(req)));return;}
    if(op==='action'&&req.method==='POST'){send(res,200,store.command(room,await bodyJson(req),req.headers['x-host-token']));return;}
    if(op==='events'&&req.method==='GET'){
      res.writeHead(200,{'content-type':'text/event-stream; charset=utf-8','cache-control':'no-cache, no-transform','connection':'keep-alive','x-accel-buffering':'no'});
      const unsubscribe=store.subscribe(code,res);const ping=setInterval(()=>{try{res.write(': keep-alive\n\n');}catch{}},15_000);req.on('close',()=>{clearInterval(ping);unsubscribe();});return;
    }
    assert(false,'Método ou rota não disponível.',404);
   }
   assert(req.method==='GET','Método não permitido.',405);
   let assetPath=pathname==='/'?'/index.html':pathname;
   assert(!assetPath.includes('..')&&!assetPath.includes('\\'),'Arquivo inválido.',400);
   const publicDir=resolve(join(BASE,'public'));
   const full=resolve(join(publicDir,'.'+assetPath));
   assert(full===publicDir||full.startsWith(publicDir+sep),'Arquivo inválido.',400);
   assert(existsSync(full),'Página não encontrada.',404);
   const ext=extname(full);res.writeHead(200,{'content-type':MIME[ext]||'application/octet-stream','cache-control':'no-cache'});res.end(readFileSync(full));
  }catch(e){if(!res.headersSent)send(res,e.status||500,{error:e.message||'Erro interno'});else res.end();}
 };
 const server=createServer(handler);
 return {server,store,handler,listen:(host='0.0.0.0')=>new Promise(resolve=>server.listen(port,host,()=>resolve(server.address()))),close:()=>new Promise(resolve=>server.close(()=>{store.close();resolve();}))};
}
const isMainRun=process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url);
const needsBoot=isMainRun||!!process.env.VERCEL;
const bootApp=needsBoot?createApp({file:process.env.VERCEL?':memory:':undefined,port:(function(){const f=process.argv.indexOf('--port');return (f>=0?Number(process.argv[f+1]):0)||Number(process.env.PORT)||3000;})()}):null;
if(bootApp&&!process.env.VERCEL){const h=process.argv.indexOf('--host');bootApp.listen(h>=0?process.argv[h+1]:'0.0.0.0').then(address=>{console.log(`
🎮 Jogos Família pronto!
   TV:      http://localhost:${address.port}
   Celular: http://IP-DO-COMPUTADOR:${address.port}

Abra a URL do computador na TV e use o endereço de rede nos celulares.
`);});}
export default bootApp?bootApp.handler:undefined;

