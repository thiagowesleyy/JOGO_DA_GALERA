import type { GameBridge } from './FamilyMiniGames';
import type { Command } from './engine';
/** Exemplo de cliente para a rota de API que será encaixada no projeto atual. */
export function createFetchBridge(code:string, existingSseUrl?:string):GameBridge {
  const endpoint=`/api/extra-games/${encodeURIComponent(code)}`;
  async function response(res:Response){
    const data=await res.json().catch(()=>({error:'Resposta inválida'}));
    if(!res.ok)throw new Error(data.error||`Erro HTTP ${res.status}`);
    return data;
  }
  return {
    get:()=>fetch(endpoint,{credentials:'include',cache:'no-store'}).then(response),
    send:(cmd:Command)=>fetch(endpoint,{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify(cmd)}).then(response),
    subscribe:existingSseUrl ? (notify)=>{
      const source=new EventSource(existingSseUrl,{withCredentials:true});
      source.addEventListener('extra-game-changed',notify);return ()=>source.close();
    }:undefined
  };
}
