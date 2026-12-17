// Palavras/categorias dos jogos em grupo "de festa" (Desenhe e
// adivinhe + Impostor). [english, português]
export const PARTY_CATEGORIES=[
 {cat:'Animais 🐶',words:[['dog','cachorro'],['elephant','elefante'],['penguin','pinguim'],['butterfly','borboleta'],['horse','cavalo'],['fish','peixe'],['bird','pássaro'],['cat','gato']]},
 {cat:'Comida 🍕',words:[['pizza','pizza'],['banana','banana'],['coffee','café'],['cheese','queijo'],['apple','maçã'],['bread','pão'],['egg','ovo'],['cake','bolo']]},
 {cat:'Casa 🏠',words:[['house','casa'],['chair','cadeira'],['window','janela'],['door','porta'],['table','mesa'],['bed','cama'],['kitchen','cozinha'],['garden','jardim']]},
 {cat:'Natureza 🌳',words:[['beach','praia'],['rain','chuva'],['tree','árvore'],['flower','flor'],['sun','sol'],['moon','lua'],['rainbow','arco-íris'],['mountain','montanha']]},
 {cat:'Transporte 🚗',words:[['car','carro'],['airplane','avião'],['bicycle','bicicleta'],['boat','barco'],['train','trem'],['bus','ônibus'],['rocket','foguete'],['helicopter','helicóptero']]},
 {cat:'Objetos 🎒',words:[['book','livro'],['phone','telefone'],['computer','computador'],['umbrella','guarda-chuva'],['glasses','óculos'],['key','chave'],['clock','relógio'],['camera','câmera']]},
 {cat:'Profissões 👩‍⚕️',words:[['doctor','médico'],['teacher','professor'],['firefighter','bombeiro'],['chef','chef de cozinha'],['singer','cantor'],['pilot','piloto'],['farmer','fazendeiro'],['artist','artista']]},
 {cat:'Lugares 🌎',words:[['school','escola'],['hospital','hospital'],['airport','aeroporto'],['castle','castelo'],['island','ilha'],['city','cidade'],['market','mercado'],['hotel','hotel']]},
]
// Palavras desenháveis (objetos/animais/coisas concretas).
export const DRAW_WORDS=PARTY_CATEGORIES.flatMap(c=>c.words)
