/**
 * Bora de Quiz — extensão de três jogos. Motor puro e determinístico, sem acesso ao DOM.
 * O estado COMPLETO contém segredos; SOMENTE publicView() pode atravessar a API.
 */
export type GameId = 'mimica' | 'impostor' | 'telefone';
export type Phase = 'lobby' | 'playing' | 'clues' | 'voting' | 'impostor_guess' | 'result' | 'reveal' | 'finished';
export type Player = { id: string; name: string };
export type Point = [number, number];
export type Drawing = { strokes: { points: Point[]; width: number }[] };
export type Entry = { author: string; kind: 'phrase'|'drawing'|'guess'; value: string|Drawing };
export type Config = { rounds?: number; seconds?: number; theme?: string };
export type Mime = { actor: string; secret: string; promptTheme: string; guesses: { by: string; text: string }[]; winner?: string; reason?: string };
export type Impostor = { spy: string; word: string; clues: Record<string,string>; votes: Record<string,string>; accused?: string|null; outcome?: 'spy'|'group'; guess?: string };
export type Telephone = { step: number; chains: Record<string,Entry[]>; submissions: Record<string,Entry>; revealIndex: number };
export type GameRoom = {
  game: GameId; phase: Phase; players: Player[]; config: Required<Config>; round: number;
  scores: Record<string,number>; deadline: number|null; mime?: Mime; imp?: Impostor; tel?: Telephone;
  processed: string[]; history: { round: number; message: string; scores: Record<string,number> }[];
};
export type Actor = { id: string; host: boolean } | { id: '__system'; host: false };
export type Command = { id: string; type: string; text?: string; to?: string; drawing?: Drawing; index?: number };
export type Random = (max: number) => number;
export const officialRandom: Random = max => {
  if (!Number.isInteger(max) || max <= 0) throw new Error('Faixa inválida');
  const ceiling = 0x100000000 - (0x100000000 % max);
  const buffer = new Uint32Array(1);
  do { crypto.getRandomValues(buffer); } while (buffer[0] >= ceiling);
  return buffer[0] % max;
};
const initialBank: Record<GameId,Record<string,string[]>> = {
  mimica: {
    'Ações': ['Escovar os dentes','Andar de bicicleta','Tomar banho','Dirigir um carro','Fazer pipoca','Pescar','Lavar louça','Jogar futebol','Dormir em pé','Cortar cabelo','Plantar uma árvore','Dançar balé','Andar de skate','Jogar boliche','Trocar um pneu','Pintar uma parede','Subir escadas','Remar um barco','Tocar violão','Assoprar velas'],
    'Animais': ['Canguru','Pinguim','Macaco','Elefante','Jacaré','Girafa','Gato','Cachorro','Sapo','Galinha','Tubarão','Caranguejo','Tartaruga','Borboleta','Cobra','Polvo','Cavalo','Leão','Pato','Coelho'],
    'Profissões': ['Bombeiro','Médico','Cozinheiro','Piloto','Dentista','Professor','Policial','Jardineiro','Fotógrafo','Pintor','Mecânico','Carteiro','Mágico','Astronauta','Pescador','Barbeiro','Pedreiro','Atleta','Garçom','Músico'],
    'Filmes e personagens': ['Homem-Aranha','Batman','Superman','Shrek','Elsa','Harry Potter','Hulk','Minions','Mickey Mouse','Woody','Buzz Lightyear','Mário','Sonic','Capitão América','Wandinha','Moana','Darth Vader','Homem de Ferro','Cinderela','Pinóquio']
  }, impostor:{ 'Geral': ['Pipoca','Banana','Cinema','Avião','Escola','Praia','Geladeira','Violão','Cachorro','Bicicleta','Pizza','Montanha','Piscina','Natal','Chuva','Parque','Chocolate','Futebol','Computador','Sorvete','Lâmpada','Carro','Teatro','Hospital','Aniversário','Biblioteca','Telefone','Travesseiro','Floresta','Navio','Cachoeira','Relógio','Café','Sapato','Elevador','Farmácia','Guarda-chuva','Sorveteria','Metrô','Universo'] },telefone:{}
};
export const themes = (game: GameId) => Object.keys(initialBank[game]);
const clean = (text: string) => text.trim().slice(0,160);
const key = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').replace(/[^a-z0-9]/g,'');
const ensure = (ok: unknown, message: string) => { if (!ok) throw new Error(message); };
const clone = (room: GameRoom): GameRoom => structuredClone(room);
const hasPlayer = (room: GameRoom, id: string) => room.players.some(p => p.id===id);
const secureText = (s: unknown, limit: number) => typeof s==='string' && s.trim().length>0 && s.length<=limit;
function validateDrawing(d: Drawing | undefined): Drawing {
  ensure(d && Array.isArray(d.strokes) && d.strokes.length <= 120, 'Desenho inválido');
  let count=0;
  const strokes=d!.strokes.map(s=>{
    ensure(s && Array.isArray(s.points) && s.points.length <= 300 && Number.isFinite(s.width) && s.width>=1 && s.width<=12, 'Traço inválido');
    count+=s.points.length;
    const points = s.points.map(p=>{
      ensure(Array.isArray(p) && p.length===2 && p.every(n=>typeof n==='number' && Number.isFinite(n) && n>=0 && n<=1), 'Coordenada inválida');
      return [p[0],p[1]] as Point;
    });
    return { points, width:s.width };
  });
  ensure(count<=2500 && count>0, 'O desenho precisa conter até 2.500 pontos');
  return {strokes};
}
function pick(room: GameRoom, random: Random): {word:string;theme:string} {
  const choices=room.config.theme && initialBank[room.game][room.config.theme] ? [room.config.theme] : Object.keys(initialBank[room.game]);
  const theme=choices[random(choices.length)]; const list=initialBank[room.game][theme];
  const previous=room.history.map(h=>h.message.replace(/^.*?\|/,'')).filter(Boolean);
  const available=list.filter(w=>!previous.includes(w));
  const options=available.length?available:list;
  return {word:options[random(options.length)],theme};
}
export function createGame(game: GameId, players: Player[], config: Config={}) : GameRoom {
  ensure(['mimica','impostor','telefone'].includes(game), 'Jogo desconhecido');
  ensure(Array.isArray(players) && players.length>=2 && players.length<=12,'Permita de 2 a 12 pessoas');
  ensure(new Set(players.map(p=>p.id)).size===players.length && players.every(p=>p.id.length>0 && p.name.trim().length>0 && p.name.length<=32),'Participantes inválidos');
  const rounds=Math.min(15,Math.max(1,Math.trunc(config.rounds||5)));
  const seconds=Math.min(300,Math.max(20,Math.trunc(config.seconds||90)));
  return {game,phase:'lobby',players:structuredClone(players),config:{rounds,seconds,theme:config.theme||''},round:0,scores:Object.fromEntries(players.map(p=>[p.id,0])),deadline:null,processed:[],history:[]};
}
function startRound(room:GameRoom, now:number, rng:Random){
  room.round+=1;
  if(room.game==='mimica'){
    const actor=room.players[(room.round-1)%room.players.length].id;
    const pickResult=pick(room,rng);
    room.mime={actor,secret:pickResult.word,promptTheme:pickResult.theme,guesses:[]};
    room.phase='playing';room.deadline=now+room.config.seconds*1000;
  }else if(room.game==='impostor'){
    ensure(room.players.length>=3,'O Impostor precisa de no mínimo 3 jogadores');
    const spy=room.players[rng(room.players.length)].id;
    const p=pick(room,rng);room.imp={spy,word:p.word,clues:{},votes:{}};
    room.phase='clues';room.deadline=now+room.config.seconds*1000;
  }else{
    ensure(room.players.length>=3,'Telefone sem Fio precisa de no mínimo 3 jogadores');
    const chains=Object.fromEntries(room.players.map(p=>[p.id,[]])) as Record<string,Entry[]>;
    room.tel={step:0,chains,submissions:{},revealIndex:0};
    room.phase='playing';room.deadline=now+room.config.seconds*1000;
  }
}
const remember=(room:GameRoom,message:string)=>room.history.push({round:room.round,message,scores:{...room.scores}});
function endMime(r:GameRoom,reason:string,winner?:string){
  const m=r.mime!;m.reason=reason;m.winner=winner;
  if(winner){r.scores[winner]=(r.scores[winner]||0)+10;r.scores[m.actor]=(r.scores[m.actor]||0)+5;}
  remember(r,`Mímica: ${reason} |${m.secret}`);r.phase='result';r.deadline=null;
}
function closeVote(r:GameRoom){
  const v=r.imp!;const votes=Object.values(v.votes);const counts=Object.fromEntries(r.players.map(p=>[p.id,0]));
  for(const id of votes)counts[id]=(counts[id]||0)+1;
  const top=Math.max(...Object.values(counts));const topIds=Object.keys(counts).filter(id=>counts[id]===top);
  v.accused=top>0 && topIds.length===1 ? topIds[0] : null;
  if(v.accused===v.spy){r.phase='impostor_guess';r.deadline=null;}
  else finishImpostor(r,'spy');
}
function finishImpostor(r:GameRoom,outcome:'spy'|'group'){
  r.imp!.outcome=outcome;
  if(outcome==='spy')r.scores[r.imp!.spy]=(r.scores[r.imp!.spy]||0)+10;
  else r.players.filter(p=>p.id!==r.imp!.spy).forEach(p=>r.scores[p.id]=(r.scores[p.id]||0)+5);
  remember(r,`Impostor: ${outcome==='spy'?'impostor venceu':'grupo venceu'} |${r.imp!.word}`);
  r.phase='result';r.deadline=null;
}
function chainId(r:GameRoom,playerId:string,step:number){
  const players=r.players.map(p=>p.id);const idx=players.indexOf(playerId);
  ensure(idx!==-1,'Jogador fora da sala');return players[(idx-step+players.length)%players.length];
}
function entryKind(step:number): Entry['kind'] {return step===0?'phrase':step%2===1?'drawing':'guess';}
function advanceTelephone(r:GameRoom, now:number){
  const t=r.tel!;
  for(const p of r.players){
    const id=chainId(r,p.id,t.step); const item=t.submissions[p.id];
    const missing:Entry={author:p.id,kind:entryKind(t.step),value: '[sem resposta]'};
    t.chains[id].push(item||missing);
  }
  t.submissions={};t.step++;
  if(t.step>=r.players.length){r.phase='reveal';r.deadline=null;remember(r,'Telefone sem Fio: histórias prontas');}
  else{r.phase='playing';r.deadline=now+r.config.seconds*1000;}
}
/** Expiração automática deve ser chamada pelo servidor ao ler/receber ações. */
export function expire(room: GameRoom, now: number): GameRoom {
  if(room.deadline===null || now < room.deadline)return room;
  const r=clone(room);
  if(r.game==='mimica' && r.phase==='playing')endMime(r,'tempo esgotado');
  else if(r.game==='impostor'){
    if(r.phase==='clues'){r.phase='voting';r.deadline=now+60_000;}
    else if(r.phase==='voting'){
      // Usa o instante do servidor, nunca do dispositivo.
      closeVoteAt(r,now);
    }
    else if(r.phase==='impostor_guess')finishImpostor(r,'group');
  }else if(r.game==='telefone' && r.phase==='playing')advanceTelephone(r,now);
  return r;
}
function closeVoteAt(r:GameRoom, now:number){
  closeVote(r);
  if(r.phase==='impostor_guess')r.deadline=now+30_000;
}
/** Cada comando carrega ID estável para repetir requisições sem duplicar pontos. */
export function command(room:GameRoom, actor:Actor, c:Command, now:number, rng:Random=officialRandom):GameRoom {
  ensure(typeof c.id==='string' && c.id.length>=8 && c.id.length<=100,'ID de comando inválido');
  if(room.processed.includes(c.id))return room;
  const r=expire(room,now); const x=clone(r);
  if(actor.id!=='__system')ensure(hasPlayer(x,actor.id),'Apenas integrantes da sala');
  if(c.type==='start'){
    ensure(actor.host && x.phase==='lobby','Somente o anfitrião pode começar');startRound(x,now,rng);
  }else if(c.type==='next'){
    ensure(actor.host && x.phase==='result','Só o anfitrião pode avançar');
    if(x.round>=x.config.rounds){x.phase='finished';x.deadline=null;}
    else startRound(x,now,rng);
  }else if(c.type==='guess' && x.game==='mimica'){
    ensure(x.phase==='playing' && now < (x.deadline||0),'Rodada encerrada');
    ensure(actor.id!==x.mime!.actor,'Quem faz mímica não pode responder');
    ensure(secureText(c.text,80),'Palpite inválido');
    x.mime!.guesses.push({by:actor.id,text:clean(c.text!)});
    if(x.mime!.guesses.length>100) x.mime!.guesses.shift();
    if(key(c.text!)===key(x.mime!.secret))endMime(x,'resposta correta',actor.id);
  }else if(c.type==='skip' && x.game==='mimica'){
    ensure(x.phase==='playing' && (actor.host||actor.id===x.mime!.actor),'Sem permissão');endMime(x,'pulou');
  }else if(c.type==='clue' && x.game==='impostor'){
    ensure(x.phase==='clues' && now<(x.deadline||0),'Pistas encerradas');
    ensure(!x.imp!.clues[actor.id] && secureText(c.text,48),'Pista inválida ou repetida');
    x.imp!.clues[actor.id]=clean(c.text!);
    if(Object.keys(x.imp!.clues).length===x.players.length){x.phase='voting';x.deadline=now+60_000;}
  }else if(c.type==='begin_vote' && x.game==='impostor'){
    ensure(actor.host && x.phase==='clues','Somente anfitrião pode abrir votação');x.phase='voting';x.deadline=now+60_000;
  }else if(c.type==='vote' && x.game==='impostor'){
    ensure(x.phase==='voting' && now<(x.deadline||0),'Votação encerrada');
    ensure(c.to && c.to!==actor.id && hasPlayer(x,c.to),'Voto inválido');
    ensure(!x.imp!.votes[actor.id],'Você já votou');x.imp!.votes[actor.id]=c.to!;
    if(Object.keys(x.imp!.votes).length===x.players.length)closeVoteAt(x,now);
  }else if(c.type==='close_vote' && x.game==='impostor'){
    ensure(actor.host && x.phase==='voting','Somente anfitrião pode encerrar votação');closeVoteAt(x,now);
  }else if(c.type==='spy_guess' && x.game==='impostor'){
    ensure(x.phase==='impostor_guess' && actor.id===x.imp!.spy && now<(x.deadline||0),'Palpite não permitido');
    ensure(secureText(c.text,80),'Palavra inválida');x.imp!.guess=clean(c.text!);
    finishImpostor(x,key(c.text!)===key(x.imp!.word)?'spy':'group');
  }else if(c.type==='submit' && x.game==='telefone'){
    ensure(x.phase==='playing' && now<(x.deadline||0),'Etapa encerrada');
    ensure(!x.tel!.submissions[actor.id],'Você já enviou esta etapa');
    const kind=entryKind(x.tel!.step);
    let value:string|Drawing;
    if(kind==='drawing')value=validateDrawing(c.drawing);
    else {ensure(secureText(c.text,110),'Digite uma frase de até 110 caracteres');value=clean(c.text!);}
    x.tel!.submissions[actor.id]={author:actor.id,kind,value};
    if(Object.keys(x.tel!.submissions).length===x.players.length)advanceTelephone(x,now);
  }else if(c.type==='advance' && x.game==='telefone'){
    ensure(actor.host && x.phase==='playing','Somente anfitrião pode avançar');advanceTelephone(x,now);
  }else if(c.type==='reveal_next' && x.game==='telefone'){
    ensure(actor.host && x.phase==='reveal','Somente anfitrião pode controlar a revelação');
    x.tel!.revealIndex=Math.min(x.players.length-1,x.tel!.revealIndex+1);
  }else if(c.type==='finish' && x.game==='telefone'){
    ensure(actor.host && x.phase==='reveal','Somente anfitrião pode terminar');x.phase='finished';
  }else throw new Error('Comando incompatível com o estado do jogo');
  x.processed.push(c.id);if(x.processed.length>300)x.processed.shift();
  return x;
}
/** Projeção por papel — TV nunca recebe palavra secreta ou desenho em andamento. */
export function publicView(r:GameRoom,viewer:{id?:string;host?:boolean;tv?:boolean}){
  const id=viewer.tv?'':(viewer.id||'');
  const core:any={game:r.game,phase:r.phase,round:r.round,config:r.config,players:r.players,scores:r.scores,deadline:r.deadline,history:r.history};
  if(r.game==='mimica'&&r.mime){
    const m=r.mime;core.mime={actor:m.actor,theme:m.promptTheme,guessesCount:m.guesses.length};
    if(r.phase==='result'||r.phase==='finished')Object.assign(core.mime,{secret:m.secret,winner:m.winner,reason:m.reason});
    else if(id===m.actor)core.mime.secret=m.secret;
  }
  if(r.game==='impostor'&&r.imp){
    const v=r.imp;core.impostor={clues:v.clues,voted:Object.keys(v.votes),clueCount:Object.keys(v.clues).length};
    if(r.phase==='result'||r.phase==='finished')Object.assign(core.impostor,{word:v.word,spy:v.spy,votes:v.votes,accused:v.accused,outcome:v.outcome,guess:v.guess});
    else if(id){
      core.impostor.card=id===v.spy?'IMPOSTOR':v.word;
      if(r.phase==='impostor_guess')core.impostor.isSpy=id===v.spy;
    }
  }
  if(r.game==='telefone'&&r.tel){
    const t=r.tel;const kind=entryKind(t.step);core.telephone={step:t.step,totalSteps:r.players.length,kind,submitted:Object.keys(t.submissions),revealIndex:t.revealIndex};
    if(r.phase==='playing'&&id){
      const chain=t.chains[chainId(r,id,t.step)];
      // Só o item imediatamente anterior é exposto, não todo o histórico.
      core.telephone.previous=t.step>0?chain[chain.length-1]:null;
      core.telephone.mine=t.submissions[id]||null;
    }
    if(r.phase==='reveal'||r.phase==='finished'){
      const chainOwner=r.players[t.revealIndex]?.id;
      core.telephone.chainOwner=chainOwner;
      core.telephone.chain=chainOwner?t.chains[chainOwner]:[];
    }
  }
  return core;
}
