import React, { useEffect, useRef, useState } from 'react';
import type { Command, Drawing, Point } from './engine';
import './family-mini-games.css';

/**
 * Componente embutível nas rotas existentes de sala/telão do Bora de Quiz.
 * bridge.get/send devem enviar cookies/tokens EXISTENTES (nunca usar o código como autenticação).
 */
export interface GameBridge {
  get: () => Promise<any>;
  send: (command: Command) => Promise<any>;
  subscribe?: (notify: () => void) => () => void; // conectar SSE atual: envie APENAS versão.
}
export interface FamilyMiniGamesProps {
  roomCode: string;
  bridge: GameBridge;
  playerId?: string;
  isHost?: boolean;
  isTV?: boolean;
}
const label:Record<string,string>={mimica:'Mímica Digital',impostor:'Descubra o Impostor',telefone:'Telefone sem Fio Desenhado'};
const phaseName:Record<string,string>={lobby:'Sala de espera',playing:'Rodada em andamento',clues:'Hora das pistas',voting:'Hora de votar',impostor_guess:'Última chance do impostor',result:'Resultado',reveal:'Revelação das histórias',finished:'Partida encerrada'};
function PlayerName({list,id}:{list:any[];id?:string|null}){return <>{list.find(p=>p.id===id)?.name||'Jogador'}</>}
function DrawingView({drawing}:{drawing:Drawing}){
  const ref=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const ctx=ref.current?.getContext('2d');if(!ctx)return;
    const w=600,h=360;ctx.clearRect(0,0,w,h);ctx.fillStyle='white';ctx.fillRect(0,0,w,h);
    ctx.strokeStyle='#24223d';ctx.lineCap='round';ctx.lineJoin='round';
    for(const stroke of drawing.strokes){ctx.lineWidth=stroke.width;ctx.beginPath();stroke.points.forEach((p,i)=>{if(i===0)ctx.moveTo(p[0]*w,p[1]*h);else ctx.lineTo(p[0]*w,p[1]*h)});ctx.stroke();}
  },[drawing]);
  return <canvas className="fg-drawing" width={600} height={360} ref={ref} aria-label="Desenho feito por um participante"/>;
}
function DrawPad({onChange}:{onChange:(drawing:Drawing)=>void}){
  const ref=useRef<HTMLCanvasElement>(null);const lines=useRef<Drawing['strokes']>([]);const working=useRef<Point[]|null>(null);
  const paint=()=>{const ctx=ref.current?.getContext('2d');if(!ctx)return;ctx.fillStyle='white';ctx.fillRect(0,0,600,360);ctx.strokeStyle='#24223d';ctx.lineJoin='round';ctx.lineCap='round';
    for(const stroke of lines.current){ctx.lineWidth=stroke.width;ctx.beginPath();stroke.points.forEach((p,i)=>i===0?ctx.moveTo(p[0]*600,p[1]*360):ctx.lineTo(p[0]*600,p[1]*360));ctx.stroke();}
  };
  useEffect(()=>paint(),[]);
  const position=(e:React.PointerEvent<HTMLCanvasElement>):Point=>{const box=e.currentTarget.getBoundingClientRect();return [Math.max(0,Math.min(1,(e.clientX-box.left)/box.width)),Math.max(0,Math.min(1,(e.clientY-box.top)/box.height))]};
  const down=(e:React.PointerEvent<HTMLCanvasElement>)=>{e.currentTarget.setPointerCapture(e.pointerId);const points=[position(e)];lines.current=[...lines.current,{points,width:4}];working.current=points;paint();};
  const move=(e:React.PointerEvent<HTMLCanvasElement>)=>{if(!working.current)return;const total=lines.current.reduce((n,s)=>n+s.points.length,0);if(total>=2450)return;working.current.push(position(e));paint();};
  const up=()=>{working.current=null;onChange({strokes:structuredClone(lines.current)});};
  const clear=()=>{lines.current=[];working.current=null;paint();onChange({strokes:[]});};
  return <div className="fg-draw-wrap"><canvas ref={ref} className="fg-drawing fg-edit" width={600} height={360} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-label="Área de desenho para desenhar com o dedo ou mouse"/><button type="button" onClick={clear}>Limpar desenho</button></div>
}
function DisplayEntry({entry}:{entry:any}){
  if(!entry)return <p className="fg-dim">Aguardando a etapa anterior…</p>;
  if(typeof entry.value==='string')return <p className="fg-entry">{entry.value}</p>;
  return <DrawingView drawing={entry.value}/>;
}
export function FamilyMiniGames({roomCode,bridge,playerId,isHost=false,isTV=false}:FamilyMiniGamesProps){
  const [view,setView]=useState<any>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[text,setText]=useState(''),[vote,setVote]=useState(''),[drawing,setDrawing]=useState<Drawing>({strokes:[]}),[seconds,setSeconds]=useState(0);
  const refresh=async()=>{try{const next=await bridge.get();setView((old:any)=>!old||next.version>=old.version?next:old);}catch(e){setError((e as Error).message)}};
  useEffect(()=>{void refresh();const t=setInterval(()=>void refresh(),1800);const clock=setInterval(()=>setSeconds(Date.now()),250);const unsub=bridge.subscribe?.(()=>void refresh());return()=>{clearInterval(t);clearInterval(clock);unsub?.()};},[bridge,roomCode]);
  useEffect(()=>{setText('');setVote('');setDrawing({strokes:[]})},[view?.game,view?.round,view?.telephone?.step]);
  async function send(type:string, data:Partial<Command>={}){
    if(busy)return;
    setBusy(true);setError('');
    try{const updated=await bridge.send({type,id:crypto.randomUUID(),...data});setView(updated);}catch(e){setError((e as Error).message)}finally{setBusy(false)}
  }
  if(!view)return <div className="fg-root"><p>Conectando à sala {roomCode}…</p>{error&&<p role="alert">{error}</p>}</div>;
  const p=view.players||[];const my=p.find((x:any)=>x.id===playerId);const time=Math.max(0,Math.ceil(((view.deadline||0)-seconds)/1000));
  const canPlay=Boolean(!isTV&&my);const tel=view.telephone||{};const imp=view.impostor||{};const mime=view.mime||{};
  const mineSent=tel.submitted?.includes(playerId),voted=imp.voted?.includes(playerId);
  return <main className={`fg-root ${isTV?'fg-tv':''}`}>
    <div className="fg-head"><div><div className="fg-overline">BORA DE QUIZ • {roomCode}</div><h1>{label[view.game]}</h1><p className="fg-dim">{phaseName[view.phase]} • Rodada {view.round||0}{view.game!=='telefone'?`/${view.config.rounds}`:''}</p></div><div className="fg-clock" aria-label="Tempo restante">{view.deadline!==null?`${time}s`:'★'}</div></div>
    {error&&<p className="fg-error" role="alert">{error}</p>}
    <section className="fg-main">
      {view.phase==='lobby'&&<div className="fg-panel"><h2>Preparem-se!</h2><p>Os celulares são os controles. A TV mostra o andamento e o resultado. {p.length} jogadores na sala.</p>{isHost&&<button className="fg-primary" disabled={busy} onClick={()=>send('start')}>Começar partida</button>}</div>}
      {view.game==='mimica'&&view.phase==='playing'&&<div className="fg-panel"><h2>É a vez de <PlayerName list={p} id={mime.actor}/></h2><p className="fg-dim">Tema: {mime.theme}</p>
        {playerId===mime.actor&&!isTV?<><div className="fg-secret">{mime.secret}</div><p>Faça a mímica sem falar. Não mostre o celular!</p></>:<><p>{isTV?'Os demais tentam adivinhar pelo celular.':'Qual é a palavra ou ação?'}</p>{canPlay&&<div className="fg-form"><input value={text} onChange={e=>setText(e.target.value)} placeholder="Digite sua resposta" maxLength={80}/><button disabled={!text.trim()||busy} className="fg-primary" onClick={()=>send('guess',{text})}>Responder</button></div>}</>}
        {(isHost||playerId===mime.actor)&&!isTV&&<button disabled={busy} onClick={()=>send('skip')}>Pular desafio</button>}
        <p className="fg-dim">Palpites enviados: {mime.guessesCount}</p>
      </div>}
      {view.game==='mimica'&&['result','finished'].includes(view.phase)&&<div className="fg-panel"><h2>{mime.winner?<><PlayerName list={p} id={mime.winner}/> acertou!</>:'Desafio encerrado'}</h2><div className="fg-secret">{mime.secret}</div><p>{mime.reason}</p></div>}
      {view.game==='impostor'&&['clues','voting','impostor_guess'].includes(view.phase)&&<div className="fg-panel">
        <h2>{view.phase==='clues'?'Dê uma pista':view.phase==='voting'?'Quem é o impostor?':'O impostor pode adivinhar!'}</h2>
        {canPlay&&<div className="fg-secret">Sua carta: <strong>{imp.card}</strong></div>}
        {view.phase==='clues'&&<><p>Escreva uma pista sem dizer a palavra secreta.</p>{canPlay&&!imp.clues?.[playerId!]&&<div className="fg-form"><input value={text} onChange={e=>setText(e.target.value)} maxLength={48} placeholder="Minha pista"/><button className="fg-primary" disabled={busy||!text.trim()} onClick={()=>send('clue',{text})}>Enviar pista</button></div>}{imp.clues?.[playerId!]&&<p>Você enviou sua pista.</p>}{isHost&&!isTV&&<button onClick={()=>send('begin_vote')} disabled={busy}>Abrir votação</button>}</>}
        {Object.keys(imp.clues||{}).length>0&&<div className="fg-clues">{Object.entries(imp.clues).map(([id,clue])=><p key={id}><b><PlayerName list={p} id={id}/>:</b> {clue as string}</p>)}</div>}
        {view.phase==='voting'&&canPlay&&!voted&&<div className="fg-form"><select value={vote} onChange={e=>setVote(e.target.value)}><option value="">Selecione o suspeito</option>{p.filter((x:any)=>x.id!==playerId).map((x:any)=><option key={x.id} value={x.id}>{x.name}</option>)}</select><button className="fg-primary" disabled={busy||!vote} onClick={()=>send('vote',{to:vote})}>Votar</button></div>}
        {view.phase==='voting'&&<p>{imp.voted?.length||0} de {p.length} votos recebidos.</p>}
        {view.phase==='voting'&&isHost&&!isTV&&<button disabled={busy} onClick={()=>send('close_vote')}>Encerrar votação</button>}
        {view.phase==='impostor_guess'&&<><p>O impostor foi identificado. Ele tem uma chance de descobrir a palavra secreta.</p>{canPlay&&imp.isSpy&&<div className="fg-form"><input value={text} onChange={e=>setText(e.target.value)} placeholder="A palavra era…" maxLength={80}/><button className="fg-primary" disabled={busy||!text.trim()} onClick={()=>send('spy_guess',{text})}>Arriscar</button></div>}</>}
      </div>}
      {view.game==='impostor'&&['result','finished'].includes(view.phase)&&<div className="fg-panel"><h2>{imp.outcome==='spy'?'O impostor venceu!':'O grupo descobriu!'}</h2><p>O impostor era <b><PlayerName list={p} id={imp.spy}/></b></p><div className="fg-secret">Palavra: {imp.word}</div>{imp.guess&&<p>Palpite final: {imp.guess}</p>}</div>}
      {view.game==='telefone'&&view.phase==='playing'&&<div className="fg-panel"><h2>{tel.step===0?'Invente uma frase':tel.kind==='drawing'?'Desenhe a cena':'Adivinhe o desenho'}</h2><p className="fg-dim">Etapa {tel.step+1} de {tel.totalSteps} • {tel.submitted?.length||0}/{p.length} respostas</p>
        {canPlay&&!mineSent&&<><DisplayEntry entry={tel.previous}/>{tel.kind==='drawing'?<><DrawPad key={`${view.round}-${tel.step}`} onChange={setDrawing}/><button className="fg-primary" disabled={busy||!drawing.strokes.length} onClick={()=>send('submit',{drawing})}>Enviar desenho</button></>:<div className="fg-form"><input value={text} onChange={e=>setText(e.target.value)} maxLength={110} placeholder={tel.step===0?'Escreva uma frase criativa':'O que você acha que é?'}/><button className="fg-primary" disabled={busy||!text.trim()} onClick={()=>send('submit',{text})}>Enviar resposta</button></div>}</>}
        {canPlay&&mineSent&&<p>Sua etapa foi enviada. Aguarde os demais jogadores!</p>}
        {isTV&&<p>Os participantes estão criando a história nos celulares. Ninguém pode ver as respostas dos outros.</p>}
        {isHost&&!isTV&&<button disabled={busy} onClick={()=>send('advance')}>Avançar etapa (preencher faltantes como vazios)</button>}
      </div>}
      {view.game==='telefone'&&['reveal','finished'].includes(view.phase)&&<div className="fg-panel"><h2>História de <PlayerName list={p} id={tel.chainOwner}/></h2><div className="fg-story">{(tel.chain||[]).map((entry:any,index:number)=><div className="fg-story-step" key={index}><small>{index+1}. <PlayerName list={p} id={entry.author}/> — {entry.kind==='drawing'?'desenhou':'escreveu'}</small><DisplayEntry entry={entry}/></div>)}</div>{isHost&&!isTV&&view.phase==='reveal'&&<><button disabled={busy||tel.revealIndex>=p.length-1} onClick={()=>send('reveal_next')}>Próxima história</button><button className="fg-primary" disabled={busy} onClick={()=>send('finish')}>Encerrar jogo</button></>}</div>}
      {view.game!=='telefone'&&['result','finished'].includes(view.phase)&&isHost&&!isTV&&view.phase==='result'&&<button className="fg-primary" disabled={busy} onClick={()=>send('next')}>{view.round>=view.config.rounds?'Ver resultado final':'Próxima rodada'}</button>}
      <aside className="fg-panel"><h2>{view.game==='telefone'?'Participantes':'Placar'}</h2><ol className="fg-scores">{[...p].sort((a:any,b:any)=>(view.scores[b.id]||0)-(view.scores[a.id]||0)).map((x:any)=><li key={x.id}><span>{x.name}</span>{view.game!=='telefone'&&<b>{view.scores[x.id]||0} pts</b>}</li>)}</ol></aside>
    </section>
  </main>
}
export default FamilyMiniGames;
