// Banco de palavras dos jogos de inglês (embutido, sem custo de banco).
// [english, português, nível 1=iniciante 2=intermediário 3=avançado]
export const WORDS=[
['dog','cachorro',1],['cat','gato',1],['house','casa',1],['water','água',1],['book','livro',1],
['school','escola',1],['friend','amigo',1],['family','família',1],['sun','sol',1],['moon','lua',1],
['day','dia',1],['night','noite',1],['food','comida',1],['love','amor',1],['happy','feliz',1],
['big','grande',1],['small','pequeno',1],['good','bom',1],['bad','ruim',1],['new','novo',1],
['old','velho',1],['hot','quente',1],['cold','frio',1],['fast','rápido',1],['slow','lento',1],
['car','carro',1],['city','cidade',1],['money','dinheiro',1],['time','tempo',1],['work','trabalho',1],
['music','música',1],['movie','filme',1],['game','jogo',1],['phone','telefone',1],['computer','computador',1],
['table','mesa',1],['chair','cadeira',1],['door','porta',1],['window','janela',1],['street','rua',1],
['beach','praia',1],['rain','chuva',1],['snow','neve',1],['tree','árvore',1],['flower','flor',1],
['bird','pássaro',1],['fish','peixe',1],['horse','cavalo',1],['apple','maçã',1],['banana','banana',1],
['coffee','café',1],['milk','leite',1],['bread','pão',1],['cheese','queijo',1],['egg','ovo',1],
['red','vermelho',1],['blue','azul',1],['green','verde',1],['yellow','amarelo',1],['black','preto',1],
['white','branco',1],['morning','manhã',1],['today','hoje',1],['tomorrow','amanhã',1],['yesterday','ontem',1],
['travel','viajar',2],['journey','viagem/jornada',2],['ticket','ingresso/passagem',2],['airport','aeroporto',2],['hotel','hotel',2],
['weather','clima/tempo',2],['healthy','saudável',2],['exercise','exercício',2],['language','idioma',2],['question','pergunta',2],
['answer','resposta',2],['problem','problema',2],['idea','ideia',2],['story','história',2],['people','pessoas',2],
['country','país',2],['world','mundo',2],['voice','voz',2],['teacher','professor',2],['student','aluno',2],
['doctor','médico',2],['engineer','engenheiro',2],['kitchen','cozinha',2],['bathroom','banheiro',2],['bedroom','quarto',2],
['garden','jardim',2],['market','mercado',2],['price','preço',2],['cheap','barato',2],['expensive','caro',2],
['beautiful','bonito',2],['difficult','difícil',2],['easy','fácil',2],['important','importante',2],['different','diferente',2],
['always','sempre',2],['never','nunca',2],['sometimes','às vezes',2],['usually','geralmente',2],['already','já',2],
['because','porque',2],['however','entretanto',2],['although','embora',2],['between','entre',2],['through','através',2],
['knowledge','conhecimento',3],['experience','experiência',3],['environment','meio ambiente',3],['development','desenvolvimento',3],['government','governo',3],
['opportunity','oportunidade',3],['challenge','desafio',3],['achievement','conquista',3],['relationship','relacionamento',3],['responsibility','responsabilidade',3],
['confidence','confiança',3],['success','sucesso',3],['failure','fracasso',3],['decision','decisão',3],['behavior','comportamento',3],
['available','disponível',3],['necessary','necessário',3],['possible','possível',3],['especially','especialmente',3],['actually','na verdade',3],
['probably','provavelmente',3],['recently','recentemente',3],['immediately','imediatamente',3],['comfortable','confortável',3],['dangerous','perigoso',3],
['adventure','aventura',3],['mountain','montanha',3],['river','rio',2],['ocean','oceano',2],['island','ilha',2],
['bridge','ponte',2],['castle','castelo',2],['village','vila/aldeia',2],['neighbor','vizinho',2],['birthday','aniversário',2],
['holiday','feriado/férias',2],['weekend','fim de semana',1],['breakfast','café da manhã',2],['lunch','almoço',1],['dinner','jantar',1],
['butterfly','borboleta',2],['elephant','elefante',2],['penguin','pinguim',2],['rainbow','arco-íris',2],['thunder','trovão',3],
['whisper','sussurrar',3],['shadow','sombra',2],['mirror','espelho',2],['candle','vela',2],['pocket','bolso',2],
]
export const shuffle=a=>{const x=[...a];for(let i=x.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[x[i],x[j]]=[x[j],x[i]]}return x}
export const pickWords=(n,level=0)=>shuffle(WORDS.filter(w=>!level||w[2]<=level)).slice(0,n)
export const scrambleWord=w=>{let s=w,tries=0
  while(s===w&&tries++<20)s=shuffle(w.split('')).join('')
  return s.toUpperCase()}
export const norm=s=>(s||'').toLowerCase().trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
