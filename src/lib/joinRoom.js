import {supabase,sha256,freshParticipant} from './supabase'

// Entrada numa sala, compartilhada pelo lobby e pelo perfil da pessoa
// ("Entrar na sala" onde ela está): confere ban/kick, lotação e senha.
// Sala pública entra direto; privada pede a senha e só entra se acertar.
// Retorna true se pode entrar (quem chama troca a tela para a sala).
export async function attemptJoinRoom(me,room){
  if(!me||!room)return false
  if(room.owner_id!==me.id){
    const {data:b}=await supabase.from('room_bans')
      .select('*').eq('room_id',room.id).eq('user_id',me.id).maybeSingle()
    if(b?.type==='ban'){alert('🚫 Você foi banido desta sala pelo dono.');return false}
    if(b?.type==='kick'&&b.until&&new Date(b.until)>new Date()){
      alert(`⏳ Você foi removido desta sala. Tente novamente em ${Math.max(1,Math.ceil((new Date(b.until)-Date.now())/60000))} min.`)
      return false}}
  const {data:ps}=await supabase.from('room_participants')
    .select('user_id,last_seen').eq('room_id',room.id)
  const present=(ps||[]).filter(freshParticipant)
  if(room.max_participants&&present.length>=room.max_participants
      &&!present.some(p=>p.user_id===me.id)){
    alert('😕 Esta sala está lotada agora.');return false}
  if(room.password_hash&&room.owner_id!==me.id){
    const pw=prompt('🔒 Sala privada. Digite a senha:');if(pw==null)return false
    if(await sha256(pw)!==room.password_hash){alert('Senha incorreta.');return false}}
  return true
}
