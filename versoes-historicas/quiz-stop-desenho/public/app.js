const $ = selector => document.querySelector(selector);
const escapeHtml = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = value => String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLocaleLowerCase('pt-BR');
const params = new URLSearchParams(location.search);
let code = (params.get('room')||'').toUpperCase();
let hostToken = '', playerId='', playerToken='', state=null, source=null, renderingKey='', secretWord='', secretRound=0;
let draftTimer=null, localDraft={}, toastTimer=null, currentStroke=null, strokeQueue=Promise.resolve(), strokeTimer=0;
const config={quizCategory:'Todos',quizDifficulty:'Todos',stopCategories:['Nome','Animal','Cidade','Comida','Marca ou modelo de carro'],drawTheme:'Animais'};
const gameArea = $('#gameArea');
const medals=['🥇','🥈','🥉'];
let rankingExpanded=false, configView='', connection='connecting';
let displayMode=localStorage.getItem('familyDisplayMode')||'auto';
if(!['auto','mobile','tv'].includes(displayMode))displayMode='auto';

function toast(message){const el=$('#toast');el.textContent=message;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),3500);}
async function json(path,{method='GET',body,host=false,playerSecret=false}={}){
 const response=await fetch(path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(host?{'X-Host-Token':hostToken}:{}),...(playerSecret?{'X-Player-Token':playerToken}:{})},body:body?JSON.stringify(body):undefined});let payload={};try{payload=await response.json();}catch{}
 if(!response.ok)throw Error(payload.error||'Não foi possível executar a ação.');return payload;
}
async function sendAction(type,details={}){
 try{return await json(`/api/room/${code}/action`,{method:'POST',body:{type,playerId,...details},host:!!hostToken});}
 catch(e){toast(e.message);return null;}
}
function playerExists(){return !!state?.players?.some(p=>p.id===playerId);}
function isHost(){return !!hostToken;}
function playerDisplay(id){return state?.players.find(p=>p.id===id)?.name||'Jogador';}
function joinUrl(){return `${location.origin}/?room=${code}`;}
function setupDashboard(){
 $('#landing').classList.add('hidden');$('#dashboard').classList.remove('hidden');$('#roomLabel').textContent=code;
 $('#playerCount').textContent=state.players.length+' '+(state.players.length===1?'jogador':'jogadores');
 document.documentElement.dataset.game=state.game;
 $('.skip-link').href='#gameArea';$('.skip-link').textContent='Pular para o jogo';
 const names={quiz:'Quiz',stop:'STOP',drawing:'Desenho'};
 gameArea.setAttribute('aria-label',names[state.game]);gameArea.dataset.phase=state[state.game].phase;
 applyDisplayMode();
}
function applyDisplayMode(){
 const mode=displayMode==='auto'?(matchMedia('(min-width: 1500px)').matches?'tv':'auto'):displayMode;
 document.documentElement.dataset.display=mode;
 $('#displayMode').value=displayMode;
}
function setConnection(status){
 connection=status;const el=$('#connectionStatus');el.dataset.status=status;
 el.innerHTML='<span class="status-dot"></span> '+({connecting:'Conectando',online:'Ao vivo',offline:'Reconectando. Aguarde para jogar.'}[status]);
}
function focusKey(el){
 if(!el||el===document.body)return null;
 return {id:el.id,action:el.dataset?.action,choice:el.dataset?.choice,target:el.dataset?.target,category:el.dataset?.category,status:el.dataset?.status};
}
function restoreFocus(key){
 if(!key)return;
 const target=key.id?document.getElementById(key.id):key.action?$$('[data-action]').find(el=>el.dataset.action===key.action&&el.dataset.choice===key.choice&&el.dataset.target===key.target&&el.dataset.category===key.category&&el.dataset.status===key.status):null;
 if(target&&!target.disabled){target.focus({preventScroll:true});}
}
function showConfig(game){configView=game;render(true);}

function renderRanking(){
 const focused=focusKey(document.activeElement);
 const rank=state?.ranking||[], top=rank[0]?.score>0?rank[0]:null;
 const leader=top?escapeHtml(top.name):'A coroa está livre!';
 const summary=`<div class="champion" aria-label="${top?'Líder '+leader+', '+top.score+' pontos':'Aguardando o primeiro líder'}"><div class="crown" aria-hidden="true">👑</div><div class="champion-name">${leader}</div><div class="champion-points">${top?.score||0} <small>PTS</small></div><div class="champion-label">${top?'LÍDER GERAL':'QUEM VAI LEVAR A COROA?'}</div></div>`;
 $('#ranking').classList.toggle('expanded',rankingExpanded);
 $('#ranking').innerHTML=`<div class="ranking-header"><div><div class="section-kicker">VALE A COROA</div><h2>Placar da família</h2></div><div class="ranking-badge" aria-hidden="true">♛</div></div>
 ${summary}<button id="rankingToggle" class="ranking-toggle" aria-expanded="${rankingExpanded}" aria-controls="rankList">${rankingExpanded?'Fechar placar ↑':'Ver placar completo ↓'} · ${rank.length} ${rank.length===1?'jogador':'jogadores'}</button>
 <div class="rank-list" id="rankList">${rank.map((p,i)=>`<div class="rank-row"><span class="rank-medal">${medals[i]||`${i+1}º`}</span><span class="rank-name">${escapeHtml(p.name)}${p.id===playerId?' (você)':''}</span><span class="rank-points">${p.score}<span class="sr-only"> pontos</span></span></div>`).join('')||'<p class="muted">Convide a família para começar.</p>'}</div>
 <p class="ranking-footer">Quiz + STOP + Desenho.<br>Cada ponto conta para a coroa.</p>`;
 if(focused?.id==='rankingToggle')restoreFocus(focused);
}
function renderActivity(){const items=state?.history?.slice(0,4)||[];$('#activity').innerHTML=items.map(x=>`<span>${x.delta>0?'✨':'⚠️'} <strong>${escapeHtml(x.name)}</strong> ${x.delta>0?'+':''}${x.delta} · ${escapeHtml(x.game)}</span>`).join('')+(isHost()?`<span><button class="mini-btn" data-action="reset-scores">Zerar o ranking</button></span>`:'');}
function renderTabs(){$$('#gameTabs button').forEach(b=>{b.classList.toggle('active',b.dataset.game===state.game);b.setAttribute('aria-current',b.dataset.game===state.game?'page':'false');b.disabled=!isHost();b.title=!isHost()?'O responsável pela TV seleciona os jogos':'';});}
function $$(selector){return Array.from(document.querySelectorAll(selector));}
function gameIntro(emoji,name,subtitle){return `<div class="game-eyebrow">${emoji} ${name.toUpperCase()}</div><h1 class="game-title">${subtitle}</h1>`;}
function joinScreen(){
 gameArea.innerHTML=`${gameIntro('📱','Entrar na sala','Qual é o seu nome?')}<p class="game-subtitle">Entre com seu apelido. Seus pontos serão somados em todos os jogos e guardados nesta sala.</p><form id="nicknameForm" class="control-card"><label class="field-label" for="nickname">SEU APELIDO</label><input id="nickname" name="nickname" maxlength="24" minlength="2" autocomplete="nickname" required placeholder="Ex.: Maria, Davi, Pai" value="${escapeHtml(localStorage.getItem('familyNickname')||'')}" style="width:100%;margin-bottom:13px"><button type="submit" class="btn primary full">🎮 Entrar na brincadeira</button></form><p class="instructions">🏆 A pessoa com mais pontos aparece sempre com a coroa no placar da TV e do celular.</p>`;
 $('#nicknameForm').onsubmit=async event=>{event.preventDefault();const name=$('#nickname').value.trim();try{const answer=await json(`/api/room/${code}/join`,{method:'POST',body:{name,playerId}});playerId=answer.playerId;playerToken=answer.playerToken;localStorage.setItem(`playerId_${code}`,playerId);localStorage.setItem(`playerToken_${code}`,playerToken);localStorage.setItem('familyNickname',name);renderingKey='';render();toast(`Bem-vindo(a), ${name}!`);}catch(e){toast(e.message);}};
}
function quizConfigHtml(){return `${gameIntro('🧠','Jogo 1','Quiz em família')}<p class="game-subtitle">Acertou? Você ganha 100 pontos mais até 50 de bônus pela rapidez. Quem errar aparece no telão.</p>${isHost()?`<div class="control-card"><div class="form-grid"><label><span class="field-label">TEMA</span><select id="quizCategory">${['Todos',...(state.quizCategories||[])].map(c=>`<option ${config.quizCategory===c?'selected':''}>${escapeHtml(c)}</option>`).join('')}</select></label><label><span class="field-label">DIFICULDADE</span><select id="quizDifficulty">${['Todos','Fácil','Médio','Difícil'].map(c=>`<option ${config.quizDifficulty===c?'selected':''}>${escapeHtml(c)}</option>`).join('')}</select></label></div><div class="controls"><button class="btn primary" data-action="quiz-next">▶️ Começar Quiz</button></div></div>`:`<div class="empty-state"><div class="emoji">🧠</div><h3>Você está na partida!</h3><p>Acompanhe a TV. A primeira pergunta já vai chegar.</p></div>`}`;}
function quizHtml(){const q=state.quiz;if(q.phase==='idle')return quizConfigHtml();const responses=q.responses||{};const mine=responses[playerId];const end=q.phase==='revealed';const wrong=state.players.filter(p=>responses[p.id]&&!responses[p.id].correct);const right=state.players.filter(p=>responses[p.id]?.correct);
 return `${gameIntro('🧠','QUIZ · RODADA '+q.round,'Quem sabe, marca pontos!')}<div class="chip-list"><span class="pill">📚 ${escapeHtml(q.category)}</span><span class="pill">⚡ ${escapeHtml(q.difficulty)}</span><span class="pill">⏳ <b id="quizTimer">25s</b></span><span class="pill">👥 ${Object.keys(responses).length}/${state.players.length} responderam</span></div>
 <div class="timer-track"><div id="timerFill" class="timer-fill"></div></div><div class="quiz-question">${escapeHtml(q.question)}</div>
 <div class="quiz-options">${q.options.map((opt,i)=>{let className='option';if(end&&i===q.answer)className+=' correct';else if(end&&mine?.choice===i&&!mine.correct)className+=' wrong';else if(mine?.choice===i)className+=' mine';return `<button class="${className}" data-action="quiz-answer" data-choice="${i}" ${!playerExists()||!!mine||end?'disabled':''}><span class="letter">${'ABCD'[i]}</span><span class="option-label">${escapeHtml(opt)}</span>${end&&i===q.answer?' ✅':''}</button>`;}).join('')}</div>
 ${mine?`<div class="pill ${mine.correct?'correct':'wrong'}">${mine.correct?`✅ Você acertou! +${mine.earned} pontos`:'❌ Você errou esta questão.'}</div>`:end?'<p class="muted">Pergunta encerrada.</p>':!playerExists()?'<p class="answer-status">Responda pelo celular. O placar acompanha cada resposta.</p>':'<p class="answer-status">Escolha uma alternativa antes do tempo acabar!</p>'}
 <div class="answer-groups"><div class="answer-group wrong"><h3>❌ Quem errou (${wrong.length})</h3><div class="names">${wrong.length?wrong.map(p=>`<span class="name-chip">${escapeHtml(p.name)}</span>`).join(''):'<span class="muted">Ninguém errou ainda</span>'}</div></div><div class="answer-group correct"><h3>✅ Quem acertou (${right.length})</h3><div class="names">${right.length?right.map(p=>`<span class="name-chip">${escapeHtml(p.name)}</span>`).join(''):'<span class="muted">Aguardando respostas</span>'}</div></div></div>
 ${isHost()?`<div class="controls">${!end?'<button class="btn outline" data-action="quiz-reveal">👀 Revelar resposta</button>':''}<button class="btn primary" data-action="quiz-next">➡️ Próxima pergunta</button><button class="btn outline" data-action="quiz-config">⚙️ Temas</button></div>`:''}`;}
function stopConfigHtml(){return `${gameIntro('✍️','Jogo 2','STOP / Adedonha')}<p class="game-subtitle">Uma letra para todo mundo. Quem pedir STOP aparece no telão. Se tiver uma resposta invalidada, perde <strong>20 pontos uma vez na rodada</strong>.</p>
 ${isHost()?`<div class="control-card"><p class="field-label">ESCOLHA AS CATEGORIAS</p><div class="categories">${(state.stopCategories||[]).map(c=>`<label class="checkbox-tile"><input type="checkbox" class="cat-choice" value="${escapeHtml(c)}" ${config.stopCategories.includes(c)?'checked':''}>${escapeHtml(c)}</label>`).join('')}</div><div class="controls"><button class="btn primary" data-action="stop-start">🎲 Sortear letra e começar</button></div></div>`:`<div class="empty-state"><div class="emoji">✍️</div><h3>Prepare as respostas!</h3><p>A televisão vai sortear a letra e os temas.</p></div>`}
 <p class="instructions">Válida e exclusiva: 10 pontos. Válida e repetida: 5 pontos. Inválida ou vazia: 0. Quem pediu STOP e tiver qualquer resposta invalidada: −20 pontos naquela rodada.</p>`;}
function stopCallout(s){return `<div class="stop-callout"><div class="emoji">🛑</div><div class="call-title">STOP!</div><div class="caller">${escapeHtml(s.callerName)} pediu STOP!</div><p>${s.phase==='scored'?'Rodada pontuada e encerrada.':'Respostas congeladas. Hora de conferir!'}</p></div>`;}
function stopPlayingHtml(s){const draft=localDraft[s.round]||{};return `${gameIntro('✍️','STOP · RODADA '+s.round,'Prepare seu raciocínio!')}<p class="game-subtitle">${playerExists()?'Responda com a letra sorteada. Seus campos são enviados automaticamente.':'A letra está na mesa. Os jogadores respondem pelo celular.'}</p><div class="huge-letter">${escapeHtml(s.letter)}</div><div class="chip-list">${s.categories.map(c=>`<span class="chip">${escapeHtml(c)}</span>`).join('')}</div>
 ${playerExists()?`<div class="control-card"><div id="stopInputs">${s.categories.map(c=>`<div class="stop-input-row"><label for="f-${s.categories.indexOf(c)}">${escapeHtml(c)}</label><input id="f-${s.categories.indexOf(c)}" class="stop-field" data-category="${escapeHtml(c)}" autocomplete="off" maxlength="65" placeholder="Letra ${escapeHtml(s.letter)}..." value="${escapeHtml(draft[c]||'')}"></div>`).join('')}</div><div class="controls stop-action"><button class="btn accent full" data-action="stop-call">🛑 PEDIR STOP!</button></div></div>`:'<div class="instructions">📱 Os jogadores digitam no celular. Quem pedir STOP primeiro encerra a rodada!</div>'}`;}
function stopReviewHtml(s){const scored=s.phase==='scored';const report=s.pointsBreakdown||{};let content=stopCallout(s);
 if(scored){content+=`<div class="big-result"><strong>🏁 Pontuação finalizada</strong><p>${s.penaltyApplied?`⚠️ ${escapeHtml(s.callerName)} perdeu 20 pontos por resposta invalidada.`:`✅ ${escapeHtml(s.callerName)} não recebeu penalidade.`}</p></div>`;}
 content+=`<div class="answer-list">${s.categories.map(category=>`<div class="answer-card"><div class="answer-head"><strong>🗂️ ${escapeHtml(category)}</strong><span class="pill">Letra ${escapeHtml(s.letter)}</span></div>${state.players.map(p=>{const answer=s.drafts[p.id]?.[category]||'';const override=s.statuses?.[p.id]?.[category];const automatic=norm(answer).startsWith(norm(s.letter));const status=report[p.id]?.[category]?.status||(!answer?'blank':override||(automatic?'valid':'invalid'));const pts=report[p.id]?.[category]?.points;return `<div class="answer-cell"><div class="cell-name">${p.id===s.callerId?'🛑 ':''}${escapeHtml(p.name)}</div><div class="cell-answer">${escapeHtml(answer)||'—'}</div><div class="cell-status"><span class="tag ${status}">${status==='valid'?'✅ Válida':status==='invalid'?'❌ Inválida':'— Em branco'}${scored?` · +${pts||0}`:''}</span>${!scored&&isHost()&&answer?`<button class="mini-btn ${status==='valid'?'selected-valid':''}" aria-label="Marcar como válida: ${escapeHtml(p.name)}, ${escapeHtml(category)}" data-action="stop-validate" data-target="${p.id}" data-category="${escapeHtml(category)}" data-status="valid">✓</button><button class="mini-btn ${status==='invalid'?'selected-invalid':''}" data-action="stop-validate" data-target="${p.id}" data-category="${escapeHtml(category)}" data-status="invalid" aria-label="Marcar como inválida: ${escapeHtml(p.name)}, ${escapeHtml(category)}">✕</button>`:''}</div></div>`;}).join('')}</div>`).join('')}</div>`;
 if(isHost())content+=`<div class="controls">${!scored?`<button class="btn primary" data-action="stop-score">🏆 Finalizar e somar pontos</button>`:''}<button class="btn outline" data-action="stop-start" ${!scored?'disabled title="Finalize a pontuação antes da próxima rodada"':''}>🎲 Nova rodada</button>${scored?'<button class="btn outline" data-action="stop-config">⚙️ Alterar temas</button>':''}</div>`;
 return content;
}
function stopHtml(){const s=state.stop;return s.phase==='idle'?stopConfigHtml():s.phase==='playing'?stopPlayingHtml(s):`${gameIntro('✍️','STOP · RODADA '+s.round,'Conferência das respostas')}${stopReviewHtml(s)}`;}
function drawingConfigHtml(){return `${gameIntro('🎨','Jogo 3','Desenhe e adivinhe')}<p class="game-subtitle">O artista desenha pelo celular. O tema aparece para todos na TV, mas a palavra fica secreta até alguém acertar.</p>${isHost()?`<div class="control-card"><div class="form-grid"><label><span class="field-label">TEMA</span><select id="drawTheme">${state.drawThemes.map(c=>`<option ${config.drawTheme===c?'selected':''}>${escapeHtml(c)}</option>`).join('')}</select></label><label><span class="field-label">QUEM VAI DESENHAR?</span><select id="drawerSelect">${state.players.map(p=>`<option value="${p.id}">${escapeHtml(p.name)}</option>`).join('')}</select></label></div><div class="controls"><button class="btn primary" data-action="drawing-start" ${state.players.length===0?'disabled':''}>✏️ Começar desenho</button></div></div>`:`<div class="empty-state"><div class="emoji">🎨</div><h3>O desenho está chegando!</h3><p>Aguardando o próximo artista.</p></div>`}<div class="instructions">🎯 Acertou a palavra? +100 pontos. Quem desenhou ganha +30 pontos quando alguém acerta.</div>`;}
function drawingHtml(){const d=state.drawing;if(d.phase==='idle')return drawingConfigHtml();const isDrawer=playerId===d.drawerId;return `${gameIntro('🎨','DESENHO · RODADA '+d.round,'Adivinhe o desenho!')}<div class="draw-top"><span class="pill">🎬 Tema: <strong>${escapeHtml(d.theme)}</strong></span><span class="pill">✏️ Desenhista: <strong>${escapeHtml(d.drawerName)}</strong></span></div>
 ${d.phase==='guessed'?`<div class="big-result"><strong>🎉 ${escapeHtml(d.winnerName)} acertou!</strong><p>A resposta era <b>${escapeHtml(d.word||'a palavra secreta')}</b>.</p></div>`:''}
 ${isDrawer&&d.phase==='drawing'?`<div class="word-hint" id="secretWord">🔐 Sua palavra: carregando...</div>`:''}
 <canvas id="drawingCanvas" class="draw-canvas ${isDrawer&&d.phase==='drawing'?'artist':''}" width="960" height="540" aria-label="Desenho compartilhado">O desenho é exibido aqui. Tema: ${escapeHtml(d.theme)}. Desenhista: ${escapeHtml(d.drawerName)}.</canvas>
 ${isDrawer&&d.phase==='drawing'?'<p class="instructions">🖊️ Desenhe com o dedo ou mouse. Cada traço aparece ao vivo na televisão.</p>':''}
 ${!isDrawer&&playerExists()&&d.phase==='drawing'?`<label class="guess-label" for="guessInput">SEU PALPITE</label><form id="guessForm" class="guess-form"><input id="guessInput" name="guess" maxlength="65" autocomplete="off" placeholder="Qual é a palavra?" required><button class="btn primary" type="submit">Enviar</button></form>`:''}
 <div class="guess-log" id="guessLog"></div>
 ${isHost()?`<div class="controls">${d.phase==='drawing'?'<button class="btn danger" data-action="drawing-clear">🧽 Limpar desenho</button>':''}<button class="btn outline" data-action="drawing-config">➡️ Próximo desenho</button></div>`:''}`;}
function renderGuesses(){const target=$('#guessLog');const d=state?.drawing;if(!target||!d)return;target.innerHTML=(d.guesses||[]).slice(-8).reverse().map(g=>`<div>${g.correct?'✅':'💬'} <strong>${escapeHtml(g.name)}:</strong> ${escapeHtml(g.guess)}</div>`).join('');}
function drawCanvas(){const cv=$('#drawingCanvas');if(!cv)return;const ctx=cv.getContext('2d');ctx.clearRect(0,0,cv.width,cv.height);ctx.fillStyle='#fff';ctx.fillRect(0,0,cv.width,cv.height);ctx.strokeStyle='#222544';ctx.lineWidth=6;ctx.lineJoin='round';ctx.lineCap='round';for(const stroke of state.drawing.strokes||[]){const points=stroke.points;if(!points?.length)continue;ctx.beginPath();ctx.moveTo(points[0][0]*cv.width,points[0][1]*cv.height);if(points.length===1){ctx.lineTo(points[0][0]*cv.width+.2,points[0][1]*cv.height+.2);}else for(const p of points.slice(1))ctx.lineTo(p[0]*cv.width,p[1]*cv.height);ctx.stroke();}}
function loadSecret(){if(!playerExists()||state.drawing.drawerId!==playerId||state.drawing.phase!=='drawing')return;const round=state.drawing.round;if(round===secretRound&&secretWord){const word=$('#secretWord');if(word)word.textContent='🔐 Sua palavra: '+secretWord;return;}json(`/api/room/${code}/secret?playerId=${encodeURIComponent(playerId)}`,{playerSecret:true}).then(result=>{secretRound=round;secretWord=result.word;const el=$('#secretWord');if(el&&state.drawing.round===round)el.textContent='🔐 Sua palavra: '+result.word;}).catch(e=>toast(e.message));}
function enableArtistCanvas(){const cv=$('#drawingCanvas');if(!cv||playerId!==state.drawing.drawerId||state.drawing.phase!=='drawing')return;
 const point=e=>{const r=cv.getBoundingClientRect(),border=parseFloat(getComputedStyle(cv).borderLeftWidth)||0;const pX=(e.clientX-r.left-border)/Math.max(1,r.width-border*2),pY=(e.clientY-r.top-border)/Math.max(1,r.height-border*2);return [Math.max(0,Math.min(1,pX)),Math.max(0,Math.min(1,pY))];};
 function upload(stroke){const captured={strokeId:stroke.id,points:stroke.points.map(p=>p.slice())};strokeQueue=strokeQueue.then(async()=>{const response=await json(`/api/room/${code}/action`,{method:'POST',body:{type:'drawing:stroke',playerId,...captured}});return response;}).catch(e=>toast(e.message));}
 cv.addEventListener('pointerdown',e=>{e.preventDefault();cv.setPointerCapture(e.pointerId);currentStroke={id:'s'+Date.now().toString(36)+Math.random().toString(36).slice(2,9),points:[point(e)]};upload(currentStroke);});
 cv.addEventListener('pointermove',e=>{if(!currentStroke)return;e.preventDefault();currentStroke.points.push(point(e));const ctx=cv.getContext('2d');const n=currentStroke.points.length;ctx.lineWidth=6;ctx.strokeStyle='#222544';ctx.lineCap='round';ctx.beginPath();ctx.moveTo(currentStroke.points[n-2]?.[0]*cv.width||currentStroke.points[n-1][0]*cv.width,currentStroke.points[n-2]?.[1]*cv.height||currentStroke.points[n-1][1]*cv.height);ctx.lineTo(currentStroke.points[n-1][0]*cv.width,currentStroke.points[n-1][1]*cv.height);ctx.stroke();if(Date.now()-strokeTimer>90){strokeTimer=Date.now();upload(currentStroke);}if(currentStroke.points.length>1850){upload(currentStroke);currentStroke=null;}});
 const done=e=>{if(!currentStroke)return;currentStroke.points.push(point(e));upload(currentStroke);currentStroke=null;};cv.addEventListener('pointerup',done);cv.addEventListener('pointercancel',done);
}
function structureKey(){if(configView)return 'config:'+configView+(configView==='drawing'?':'+state.players.length:'');const q=state.quiz,s=state.stop,d=state.drawing;return [configView,state.game,state.game==='quiz'?`${q.phase}:${q.round}:${Object.keys(q.responses||{}).length}`:state.game==='stop'?`${s.phase}:${s.round}:${JSON.stringify(s.statuses||{})}`:`${d.phase}:${d.round}`,playerExists(),isHost()].join('|');}
function render(force=false){if(!state)return;setupDashboard();renderRanking();renderTabs();renderActivity();if(!playerExists()&&!isHost()){if(renderingKey!=='join'){joinScreen();renderingKey='join';}return;}
 const key=structureKey();
 if(!force&&renderingKey===key&&configView)return;
 const focused=focusKey(document.activeElement);
 if(!force&&renderingKey===key&&state.game==='quiz')return;
 if(!force&&renderingKey===key&&state.game==='stop'&&state.stop.phase==='playing')return;
 if(!force&&renderingKey===key&&state.game==='drawing'&&state.drawing.phase==='drawing'){renderGuesses();if(!(playerId===state.drawing.drawerId&&currentStroke))drawCanvas();return;}
 if(!force&&renderingKey===key&&state.game==='drawing'&&state.drawing.phase==='guessed'){renderGuesses();drawCanvas();return;}
 renderingKey=key; gameArea.innerHTML=configView?(configView==='quiz'?quizConfigHtml():configView==='stop'?stopConfigHtml():drawingConfigHtml())+(state[configView].phase!=='idle'?'<div class="controls"><button class="btn outline" data-action="resume-game">Voltar à rodada</button></div>':''):state.game==='quiz'?quizHtml():state.game==='stop'?stopHtml():drawingHtml();if(!configView&&state.game==='drawing'&&state.drawing.phase!=='idle'){drawCanvas();enableArtistCanvas();loadSecret();renderGuesses();}
 if(state.game==='stop'&&state.stop.phase==='playing'&&playerExists())bindDrafts();if($('#guessForm'))$('#guessForm').addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget;const input=form.elements.guess;const guess=input.value.trim();if(!guess)return;const result=await sendAction('drawing:guess',{guess});if(result&&input.isConnected)input.value='';});
 restoreFocus(focused);tick();
}
function tick(){const timer=$('#quizTimer'),fill=$('#timerFill');if(!timer||!state?.quiz?.startedAt)return;const q=state.quiz;const remaining=q.phase==='asking'?Math.max(0,q.durationMs-(Date.now()-q.startedAt)):0;timer.textContent=(remaining/1000).toFixed(0)+'s';if(fill)fill.style.width=`${Math.min(100,remaining/q.durationMs*100)}%`;}
function bindDrafts(){const s=state.stop;if(!localDraft[s.round])localDraft[s.round]={};$$('.stop-field').forEach(el=>el.addEventListener('input',()=>{localDraft[s.round][el.dataset.category]=el.value;clearTimeout(draftTimer);draftTimer=setTimeout(()=>saveDraft(),220);}));}
async function saveDraft(){clearTimeout(draftTimer);if(!state||state.stop.phase!=='playing'||!playerExists())return;const s=state.stop;const answers={};$$('.stop-field').forEach(el=>answers[el.dataset.category]=el.value);localDraft[s.round]=answers;return await sendAction('stop:draft',{answers});}
function connectEvents(){
 if(source)source.close();setConnection('connecting');source=new EventSource(`/api/room/${code}/events`);
 source.onopen=()=>setConnection('online');
 source.addEventListener('state',event=>{const previous=state;state=JSON.parse(event.data);if(previous?.stop?.round!==state.stop.round)localDraft={};if(previous?.game!==state.game)configView='';setConnection('online');render();});
 source.onerror=()=>setConnection('offline');
}

async function openRoom(){if(!/^[A-Z0-9]{5}$/.test(code)){toast('Esse código de sala não é válido.');return;}hostToken=new URLSearchParams(location.search).get('host')==='1'?(localStorage.getItem(`hostToken_${code}`)||''):'';playerId=hostToken?'':(localStorage.getItem(`playerId_${code}`)||'');playerToken=hostToken?'':(localStorage.getItem(`playerToken_${code}`)||'');try{state=await json(`/api/room/${code}/state`);render();connectEvents();}catch(e){toast(e.message);code='';if(source)source.close();$('#dashboard').classList.add('hidden');$('#landing').classList.remove('hidden');history.replaceState(null,'','/');}}
async function createRoom(){const button=$('#createRoom');button.disabled=true;try{const result=await json('/api/room',{method:'POST',body:{}});code=result.code;hostToken=result.hostToken;localStorage.setItem(`hostToken_${code}`,hostToken);history.pushState(null,'',`/?room=${code}&host=1`);await openRoom();toast('Sala criada! Compartilhe o código '+code);}catch(e){toast(e.message);}finally{button.disabled=false;}}
$('#createRoom').addEventListener('click',createRoom);
$('#joinRoomForm').addEventListener('submit',e=>{e.preventDefault();code=e.currentTarget.elements.room.value.toUpperCase().trim();history.pushState(null,'',`/?room=${encodeURIComponent(code)}`);openRoom();});
$('#shareRoom').addEventListener('click',async()=>{
 $('#invitePanel').classList.remove('hidden');$('#inviteLink').value=joinUrl();$('#inviteLink').focus();$('#inviteLink').select();
 try{await navigator.clipboard.writeText(joinUrl());toast('Convite copiado! Envie aos jogadores.');}catch{toast('Copie o endereço do convite ou use o código '+code);}
});
$('#closeInvite').addEventListener('click',()=>{$('#invitePanel').classList.add('hidden');$('#shareRoom').focus();});
$('#displayMode').addEventListener('change',e=>{displayMode=e.target.value;localStorage.setItem('familyDisplayMode',displayMode);applyDisplayMode();});
window.addEventListener('resize',applyDisplayMode);
$('#fullscreen').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{toast('Tela cheia indisponível neste navegador. Use o modo Televisão.');}});
document.addEventListener('fullscreenchange',()=>$('#fullscreen').setAttribute('aria-label',document.fullscreenElement?'Sair da tela cheia':'Ativar tela cheia'));
$('#ranking').addEventListener('click',e=>{if(!e.target.closest('#rankingToggle'))return;rankingExpanded=!rankingExpanded;renderRanking();});
window.addEventListener('offline',()=>setConnection('offline'));
window.addEventListener('online',()=>{if(code)connectEvents();});
applyDisplayMode();

$('#gameTabs').addEventListener('click',async e=>{const b=e.target.closest('button[data-game]');if(!b||!isHost())return;configView='';await sendAction('game:select',{game:b.dataset.game});});

document.addEventListener('click',async event=>{
 const btn=event.target.closest('[data-action]');if(!btn)return;const act=btn.dataset.action;
 if(act==='resume-game'){configView='';render(true);}
 else if(act==='quiz-answer'){if(btn.disabled)return;btn.disabled=true;const result=await sendAction('quiz:answer',{choice:Number(btn.dataset.choice)});if(!result&&btn.isConnected)btn.disabled=false;}
 else if(act==='quiz-next'){configView='';config.quizCategory=$('#quizCategory')?.value||config.quizCategory;config.quizDifficulty=$('#quizDifficulty')?.value||config.quizDifficulty;await sendAction(state.quiz.phase==='idle'?'quiz:start':'quiz:next',{category:config.quizCategory,difficulty:config.quizDifficulty});}
 else if(act==='quiz-reveal')await sendAction('quiz:reveal');
 else if(act==='quiz-config')showConfig('quiz');
 else if(act==='stop-start'){
  configView='';
  const choices=$$('.cat-choice').filter(x=>x.checked).map(x=>x.value);if(choices.length)config.stopCategories=choices;
  const categories=choices.length?choices:config.stopCategories;
  await sendAction('stop:start',{categories});
 }
 else if(act==='stop-config')showConfig('stop');
 else if(act==='stop-call'){btn.disabled=true;const saved=await saveDraft();if(!saved){btn.disabled=false;return;}const result=await sendAction('stop:call');if(!result)btn.disabled=false;}
 else if(act==='stop-validate')await sendAction('stop:validate',{targetPlayerId:btn.dataset.target,category:btn.dataset.category,status:btn.dataset.status});
 else if(act==='stop-score')await sendAction('stop:score');
 else if(act==='drawing-start'){
  configView='';
  config.drawTheme=$('#drawTheme')?.value||config.drawTheme;const drawerId=$('#drawerSelect')?.value;
  if(!drawerId){toast('Peça para alguém entrar na sala.');return;}await sendAction('drawing:start',{theme:config.drawTheme,drawerId});}
 else if(act==='drawing-config')showConfig('drawing');
 else if(act==='drawing-clear')await sendAction('drawing:clear');
 else if(act==='reset-scores'){if(confirm('Zerar todos os pontos da sala? Essa ação não poderá ser desfeita.'))await sendAction('room:reset-scores');}
});
setInterval(tick,250);
if(code)openRoom();

// Directional keyboard navigation for a TV remote. Native form widgets retain their keys.
document.addEventListener('keydown',event=>{
 if(event.key==='Escape'){
  if(!$('#invitePanel').classList.contains('hidden')){$('#closeInvite').click();event.preventDefault();}
  else if(configView){configView='';render(true);event.preventDefault();}
  else if(rankingExpanded){rankingExpanded=false;renderRanking();}
  return;
 }
 if(document.documentElement.dataset.display!=='tv'||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key))return;
 const active=document.activeElement;
 if(active?.matches('input,select,textarea'))return;
 const candidates=$$('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),summary').filter(el=>{
  const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(el).visibility!=='hidden'&&!el.closest('.hidden');
 });
 if(!candidates.length)return;
 if(!candidates.includes(active)){(isHost()?$('#gameTabs button.active'):candidates[0])?.focus();event.preventDefault();return;}
 const rect=active.getBoundingClientRect(),cx=rect.x+rect.width/2,cy=rect.y+rect.height/2;
 const vertical=['ArrowUp','ArrowDown'].includes(event.key),forward=['ArrowDown','ArrowRight'].includes(event.key);
 let next=null,best=Infinity;
 for(const el of candidates){if(el===active)continue;const r=el.getBoundingClientRect(),dx=r.x+r.width/2-cx,dy=r.y+r.height/2-cy;const primary=vertical?dy:dx,secondary=Math.abs(vertical?dx:dy);if((forward?primary:-primary)<5)continue;const score=Math.abs(primary)+secondary*2.5;if(score<best){best=score;next=el;}}
 if(next){event.preventDefault();next.focus();next.scrollIntoView({block:'nearest',inline:'nearest'});}
 else if(vertical){event.preventDefault();window.scrollBy({top:forward?200:-200,behavior:'instant'});}
});
