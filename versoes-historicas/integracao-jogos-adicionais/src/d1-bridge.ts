/** Adaptador D1. Ligue à autenticação de sala EXISTENTE no Bora de Quiz. */
import { command, createGame, expire, publicView, type Actor, type Command, type Config, type GameId, type GameRoom, type Player } from './engine.js';
export interface Statement {
  bind(...values: unknown[]): Statement;
  first<T = unknown>(): Promise<T | null>;
  run(): Promise<{meta?: {changes?: number}}>;
}
export interface D1Database { prepare(sql:string):Statement }
export interface VerifiedIdentity { id?: string; host: boolean; tv: boolean }
export type OnChange = (roomCode:string, version:number)=>Promise<void>|void;
type Row = { room_code: string; game_type: string; state_json: string; version: number };
const safeCode=(code:string)=>{if(!/^[A-Za-z0-9-]{4,24}$/.test(code))throw new Error('Código inválido');return code.toUpperCase();};
const parseRow=(row:Row)=>JSON.parse(row.state_json) as GameRoom;
const viewerView=(state:GameRoom, identity:VerifiedIdentity, version:number)=>({version,...publicView(state,{id:identity.id,host:identity.host,tv:identity.tv})});
async function fetchRow(db:D1Database, code:string){return db.prepare('SELECT room_code,game_type,state_json,version FROM family_game_extensions WHERE room_code = ?').bind(code).first<Row>();}
async function writeCAS(db:D1Database,code:string,prior:number,state:GameRoom){
  const output=await db.prepare('UPDATE family_game_extensions SET state_json = ?, version = version + 1, updated_at = ? WHERE room_code = ? AND version = ?')
    .bind(JSON.stringify(state),Date.now(),code,prior).run();
  return (output.meta?.changes??0)===1;
}
/** Só o anfitrião autenticado pode inicializar; o roomCode deve existir no sistema legado. */
export async function initializeExtension(db:D1Database,code:string,game:GameId,players:Player[],config:Config,who:VerifiedIdentity){
  const c=safeCode(code);
  if(!who.host||!who.id||!players.some(p=>p.id===who.id))throw new Error('Anfitrião não autorizado');
  const state=createGame(game,players,config);
  const result=await db.prepare('INSERT OR IGNORE INTO family_game_extensions(room_code,game_type,state_json,version,created_at,updated_at) VALUES(?,?,?,1,?,?)')
    .bind(c,game,JSON.stringify(state),Date.now(),Date.now()).run();
  if((result.meta?.changes??0)!==1)throw new Error('Esta sala já tem uma partida de extensão');
  return viewerView(state,who,1);
}
/** GET: avança estado vencido sem depender de nenhum celular/TV estar conectado. */
export async function readExtension(db:D1Database,code:string,who:VerifiedIdentity,onChange?:OnChange){
  const c=safeCode(code);
  for(let i=0;i<8;i++){
    const row=await fetchRow(db,c);if(!row)throw new Error('Sala não encontrada');
    const old=parseRow(row);const fresh=expire(old,Date.now());
    if(fresh===old)return viewerView(old,who,row.version);
    if(await writeCAS(db,c,row.version,fresh)){
      await onChange?.(c,row.version+1);return viewerView(fresh,who,row.version+1);
    }
  }
  throw new Error('A sala está muito movimentada; tente novamente');
}
/** POST: o token é verificado ANTES desta função pela autenticação existente. */
export async function executeExtension(db:D1Database,code:string,who:VerifiedIdentity,action:Command,onChange?:OnChange){
  const c=safeCode(code);
  if(who.tv || !who.id)throw new Error('Telão não pode executar comandos');
  const actor:Actor={id:who.id,host:who.host};
  for(let i=0;i<8;i++){
    const row=await fetchRow(db,c);if(!row)throw new Error('Sala não encontrada');
    const old=parseRow(row);
    const fresh=command(old,actor,action,Date.now());
    if(fresh===old)return viewerView(old,who,row.version);
    if(await writeCAS(db,c,row.version,fresh)){
      await onChange?.(c,row.version+1);return viewerView(fresh,who,row.version+1);
    }
  }
  throw new Error('Muitas ações simultâneas; tente novamente');
}
