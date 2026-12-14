import {useEffect,useState} from 'react'
import {Plus,Coffee as CoffeeIcon,Users} from 'lucide-react'
import {supabase,vipActive} from './lib/supabase'
import Auth from './components/Auth'
import Lobby from './components/Lobby'
import Room from './components/Room'
import Social from './components/Social'
import Avatar from './components/Avatar'
import {CreateRoom,Coffee,Profile} from './components/Modals'

export default function App(){
  const [session,setSession]=useState(undefined),[me,setMe]=useState(null),[room,setRoom]=useState(null),[modal,setModal]=useState(null),[social,setSocial]=useState(false),[online,setOnline]=useState([])
  useEffect(()=>{supabase.auth.getSession().then(({data})=>setSession(data.session));const {data:s}=supabase.auth.onAuthStateChange((_,x)=>setSession(x));return()=>s.subscription.unsubscribe()},[])
  const loadMe=async()=>{if(!session)return;const {data}=await supabase.from('profiles').select('*').eq('id',session.user.id).single();setMe(data)}
  useEffect(()=>{setMe(null);loadMe()},[session?.user?.id])
  useEffect(()=>{if(!me)return
    const ch=supabase.channel('online',{config:{presence:{key:me.id}}})
    ch.on('presence',{event:'sync'},()=>setOnline(Object.values(ch.presenceState()).map(a=>a[0])))
      .subscribe(s=>{if(s==='SUBSCRIBED')ch.track({id:me.id,display_name:me.display_name,avatar_url:me.avatar_url,is_vip:vipActive(me),vip_until:me.vip_until,nick_effect:me.nick_effect})})
    return()=>supabase.removeChannel(ch)},[me?.id,me?.display_name,me?.avatar_url,me?.is_vip,me?.vip_until,me?.nick_effect])

  if(session===undefined)return null
  if(!session)return <Auth/>
  if(!me)return <p className="p-8">Carregando perfil...</p>
  if(room)return <Room room={room} me={me} onLeave={()=>setRoom(null)}/>
  return <div className="min-h-screen">
    <header className="sticky top-0 z-30 glass px-4 py-3 flex items-center gap-3 flex-wrap">
      <span className="text-xl font-extrabold bg-gradient-to-r from-indigo-400 to-cyan-300 bg-clip-text text-transparent mr-auto">🌎 Papo Global</span>
      <button onClick={()=>setModal('create')} className="neon text-white rounded-xl px-4 py-2 text-sm font-bold flex gap-1 items-center"><Plus size={16}/>Criar Novo Grupo</button>
      <button onClick={()=>setModal('coffee')} className="gold rounded-xl px-4 py-2 text-sm font-bold flex gap-1 items-center"><CoffeeIcon size={16}/>Compre um Café (VIP)</button>
      <button onClick={()=>setSocial(!social)} className="bg-white/10 rounded-xl px-3 py-2 text-sm flex gap-1 items-center"><Users size={16}/>{online.length}</button>
      <button onClick={()=>setModal('profile')} className="flex items-center gap-2"><Avatar p={me} size={38}/></button></header>
    <Lobby me={me} onJoin={setRoom}/>
    {social&&<Social me={me} online={online} onClose={()=>setSocial(false)}/>}
    {modal==='create'&&<CreateRoom me={me} onClose={()=>setModal(null)} onCreated={r=>{setModal(null);setRoom(r)}}/>}
    {modal==='coffee'&&<Coffee me={me} onClose={()=>setModal(null)} onDone={loadMe}/>}
    {modal==='profile'&&<Profile me={me} onClose={()=>setModal(null)} onDone={loadMe} openCoffee={()=>setModal('coffee')}/>}
  </div>
}
