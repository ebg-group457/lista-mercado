// Insignias propias (colores característicos + nombre). No son logos oficiales.
export const STORES = [
  { id:'d1',         name:'D1',                 short:'D1',        bg:'#E10A17', fg:'#FFFFFF' },
  { id:'ara',        name:'Ara',                short:'ara',       bg:'#F26A1B', fg:'#FFFFFF', bd:'#C8102E' },
  { id:'exito',      name:'Éxito',              short:'éxito',     bg:'#FFDD00', fg:'#1D1D1B' },
  { id:'carulla',    name:'Carulla',            short:'Carulla',   bg:'#00573F', fg:'#F4E9C8' },
  { id:'pricesmart', name:'PriceSmart',         short:'PriceSmart',bg:'#0A4DA2', fg:'#FFFFFF' },
  { id:'olimpica',   name:'Olímpica',           short:'<i></i>Olímpica', bg:'#C8102E', fg:'#FFFFFF' },
  { id:'jumbo',      name:'Jumbo',              short:'Jumbo',     bg:'#00A04A', fg:'#FFFFFF' },
  { id:'makro',      name:'Makro',              short:'makro',     bg:'#FFD200', fg:'#D7141A', bd:'#D7141A' },
  { id:'isimo',      name:'Isimo',              short:'isimo',     bg:'#1C8C87', fg:'#FFFFFF' },
  { id:'barrio',     name:'Tienda de barrio',   short:'barrio',    bg:'#8B5A2B', fg:'#FBEFD9' },
  { id:'plaza',      name:'Plaza de mercado',   short:'plaza',     bg:'#5E7D2A', fg:'#FFF4D6' },
  { id:'cualquiera', name:'Donde sea',          short:'donde sea', bg:'transparent', fg:'#6B5A45', bd:'#8B7355' },
];


// Unidades de medida. id se guarda en el ítem; aliases sirven para entender lo escrito.
export const UNITS = [
  { id:'',        short:'medida',  label:'Sin unidad' },
  { id:'und',     short:'und',     label:'Unidades',     alias:'und unidad unidades un unds' },
  { id:'kg',      short:'kg',      label:'Kilos (kg)',   alias:'kg kilo kilos kgs' },
  { id:'g',       short:'g',       label:'Gramos (g)',   alias:'g gr gramo gramos grs' },
  { id:'lb',      short:'lb',      label:'Libras (lb)',  alias:'lb lbs libra libras' },
  { id:'L',       short:'L',       label:'Litros (L)',   alias:'l lt lts litro litros' },
  { id:'ml',      short:'ml',      label:'Mililitros (ml)', alias:'ml mililitro mililitros' },
  { id:'docena',  short:'docena',  plural:'docenas', label:'Docena',  alias:'docena docenas doc' },
  { id:'paquete', short:'paquete', plural:'paquetes',label:'Paquete', alias:'paquete paquetes paq' },
  { id:'bolsa',   short:'bolsa',   plural:'bolsas',  label:'Bolsa',   alias:'bolsa bolsas' },
  { id:'caja',    short:'caja',    plural:'cajas',   label:'Caja',    alias:'caja cajas' },
  { id:'mano',    short:'mano',    plural:'manos',   label:'Mano / manojo', alias:'mano manos manojo manojos' },
  { id:'atado',   short:'atado',   plural:'atados',  label:'Atado',   alias:'atado atados' },
  // v4. «buscar» son palabras extra para el mini buscador (no para el parser).
  { id:'kit',      short:'kit',      plural:'kits',      label:'Kits',            alias:'kit kits',                 buscar:'kit kits combo' },
  { id:'sixpack',  short:'sixpack',  plural:'sixpacks',  label:'Sixpack',         alias:'sixpack sixpacks',         buscar:'six pack six-pack sixpack pack' },
  { id:'panal',    short:'panal',    plural:'panales',   label:'Panal (huevos)',  alias:'panal panales',            buscar:'huevo huevos' },
  { id:'frasco',   short:'frasco',   plural:'frascos',   label:'Frasco / tarro',  alias:'frasco frascos tarro tarros', buscar:'frasco tarro' },
  { id:'sobre',    short:'sobre',    plural:'sobres',    label:'Sobre',           alias:'sobre sobres' },
];

export const PALETTE = [
  ['#7A2E8E','#FFFFFF'],['#D35400','#FFFFFF'],['#1B4F72','#FFFFFF'],['#B03A2E','#FFF4D6'],
  ['#117A65','#FFFFFF'],['#F4D03F','#3B2F0B'],['#5D4037','#FBEFD9'],['#212F3D','#F7DC6F'],
];

// Productos comunes en hogares colombianos, con la tienda típica sugerida.
const P = (names, store) => names.split('|').map(n => [n, store]);
export const COMMON = [
  ...P('bananos|plátano maduro|plátano verde|papa pastusa|papa criolla|yuca|cebolla cabezona|cebolla larga|tomate|ajo|cilantro|aguacate|limones|mandarinas|naranjas|mango|guayabas|lulo|maracuyá|mora|tomate de árbol|zanahoria|habichuela|arveja|mazorca|ahuyama|fresas|papaya|piña|curuba|granadilla', 'plaza'),
  ...P('pan|pan tajado|arepas|huevos|leche|gaseosa|chocolatina|bocadillo|mogollas|almojábanas|pandebonos', 'barrio'),
  ...P('arroz|frijol|lentejas|garbanzos|panela|azúcar|sal|aceite|café|chocolate de mesa|harina PAN|harina de trigo|pasta|atún|sardinas|avena|galletas|maní|salsa de tomate|mayonesa|mostaza|caldo de gallina|color|comino|vinagre|queso campesino|queso doble crema|mantequilla|kumis|yogur|cuajada|jamón|salchichas|chorizos|pollo|carne molida|carne de res|costilla|pechuga|tilapia|jugo de caja|agua|cerveza|papel higiénico|jabón de loza|detergente|suavizante|límpido|esponjas|bolsas de basura|jabón de baño|champú|crema dental|desodorante|toallas de cocina|servilletas|pañales|comida del perro|arena del gato|velas|fósforos|pilas', 'cualquiera'),
];

export const WORDS = ['guayaba','tinto','arepa','panela','mango','lulo','bocadillo','aguacate','maracuya','buñuelo','natilla','chocolo','almojabana','pandebono','cuajada','sancocho','mazamorra','obleas','arequipe','platano','tamal','changua','ajiaco','bandeja','patacon','empanada','chontaduro','pitaya','guanabana','curuba','feijoa','granadilla','corozo','tomate','cafe','cacao','yuca','mora','papaya','achira'];
