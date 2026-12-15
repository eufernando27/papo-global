import Peer from 'peerjs'

// ICE: STUN do Google + TURN público gratuito (OpenRelay/Metered).
// O TURN é um relay compartilhado e gratuito — ajuda quem está atrás
// de NAT de operadora móvel (4G/5G), onde só STUN muitas vezes falha.
// Não é infra própria: sem garantia de disponibilidade/banda. Se um
// dia houver receita, trocar por TURN próprio (coturn) ou pago.
export const PEER_OPTS={config:{iceServers:[
  {urls:'stun:stun.l.google.com:19302'},
  {urls:'stun:stun1.l.google.com:19302'},
  {urls:'turn:openrelay.metered.ca:80',username:'openrelayproject',credential:'openrelayproject'},
  {urls:'turn:openrelay.metered.ca:443',username:'openrelayproject',credential:'openrelayproject'},
  {urls:'turn:openrelay.metered.ca:443?transport=tcp',username:'openrelayproject',credential:'openrelayproject'},
]}}

// Peer resiliente: o erro "network" do PeerJS (socket com o servidor
// de sinalização cai — comum no iPhone ao trocar de rede/bloquear a
// tela) matava o áudio até sair e entrar de novo. Aqui ele se recupera
// sozinho:
//  - disconnected/erro de rede  -> peer.reconnect() com backoff
//  - peer destruído/sem volta   -> recria o Peer com o MESMO id
//    (unavailable-id: o servidor ainda guarda o registro antigo;
//     tenta de novo com backoff até liberar)
//  - onOpen dispara na 1ª conexão E em cada recuperação, p/ o dono
//    religar para todo mundo (re-call) — quem recebe atende de novo.
// onStatus('reconnecting'|null) p/ a UI mostrar "Reconectando áudio…".
export function resilientPeer({id,onCall,onOpen,onStatus,onPeerUnavailable}){
  let peer=null,dead=false,attempt=0,timer=null,gen=0,open=false
  const status=s=>{try{onStatus?.(s)}catch{}}
  const later=(fn,ms)=>{clearTimeout(timer);timer=setTimeout(fn,ms)}
  const backoff=()=>Math.min(15000,800*2**Math.min(attempt++,5))+Math.random()*500

  function make(){
    if(dead)return
    const g=++gen
    peer=id?new Peer(id,PEER_OPTS):new Peer(PEER_OPTS)
    const mine=()=>!dead&&g===gen&&peer
    peer.on('open',pid=>{if(!mine())return
      open=true;attempt=0;status(null);onOpen?.(pid)})
    peer.on('call',call=>{if(mine())onCall?.(call)})
    peer.on('disconnected',()=>{if(!mine())return
      open=false;status('reconnecting');scheduleReconnect(g)})
    peer.on('close',()=>{if(!mine())return
      // close sem destroy manual = peer morto: recria com o mesmo id
      open=false;status('reconnecting');later(()=>{if(mine())remake(g)},backoff())})
    peer.on('error',e=>{if(!mine())return
      const t=e?.type
      if(t==='peer-unavailable'){onPeerUnavailable?.(e);return} // outro lado fora: não derruba o meu peer
      if(['network','server-error','socket-error','socket-closed','disconnected'].includes(t)){
        open=false;status('reconnecting');scheduleReconnect(g);return}
      if(t==='unavailable-id'||t==='invalid-id'){
        // registro antigo ainda vivo no servidor: espera e recria
        open=false;status('reconnecting');later(()=>{if(mine())remake(g)},backoff());return}
      if(t==='browser-incompatible'||t==='ssl-unavailable'||t==='webrtc'){
        status(null);return} // sem recuperação possível; UI já avisa do mic/câmera
      // demais erros: tenta reconectar sem derrubar as chamadas atuais
      status('reconnecting');scheduleReconnect(g)})
  }
  function scheduleReconnect(g){
    later(()=>{if(dead||g!==gen||!peer)return
      if(peer.destroyed)return remake(g)
      if(peer.disconnected){try{peer.reconnect()}catch{return remake(g)}
        // se em 6s não voltou, recria do zero com o mesmo id
        later(()=>{if(!dead&&g===gen&&peer&&!open)remake(g)},6000)}
      else if(!open)remake(g)
    },backoff())
  }
  function remake(g){
    if(dead||g!==gen)return
    try{peer?.destroy()}catch{}
    peer=null;open=false;make()
  }
  make()
  return{
    get peer(){return peer},
    get open(){return open},
    call(remoteId,stream,opts){
      if(dead||!peer||peer.destroyed||peer.disconnected)return null
      try{return peer.call(remoteId,stream,opts)}catch{return null}},
    // Chamado ao voltar p/ a aba / rede voltar (iOS suspende o socket)
    kick(){if(dead)return
      if(!peer||peer.destroyed){attempt=0;remake(gen)}
      else if(peer.disconnected){status('reconnecting')
        try{peer.reconnect()}catch{remake(gen)}}},
    destroy(){dead=true;gen++;clearTimeout(timer)
      try{peer?.destroy()}catch{} peer=null},
  }
}
