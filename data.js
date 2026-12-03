// Insignias propias (colores característicos + nombre). No son logos oficiales.
export const STORES = [
  { id:'d1',         name:'D1',                 short:'D1',        bg:'#E10A17', fg:'#FFFFFF' },
  { id:'ara',        name:'Ara',                short:'ara',       bg:'#F26A1B', fg:'#FFFFFF', bd:'#C8102E' },
  { id:'exito',      name:'Éxito',              short:'éxito',     bg:'#FFDD00', fg:'#1D1D1B' },
  { id:'carulla',    name:'Carulla',            short:'Carulla',   bg:'#00573F', fg:'#F4E9C8' },
  { id:'pricesmart', name:'PriceSmart',         short:'PriceSmart',bg:'#0A4DA2', fg:'#FFFFFF' },
  { id:'olimpica',   name:'Olímpica',           short:'<i></i>Olímpica', bg:'#C8102E', fg:'#FFFFFF' },
  { id:'jumbo',      name:'Jumbo',              short:'Jumbo',     bg:'#00A04A', fg:'#FFFFFF' },
  { id:'grancolombia', name:'Gran Colombia',    short:'Gran Colombia', bg:'#467C45', fg:'#FFFFFF', bd:'#F5A800' }, // verde del sitio de La Gran Colombia (Cali/Jamundí) con filo amarillo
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


/* ---------- secciones del supermercado (orden de recorrido) ---------- */
export const SECTIONS = [
  { id:'frutas',      name:'Frutas y verduras' },
  { id:'carnes',      name:'Carnes' },
  { id:'pollo',       name:'Pollo y pescados' },
  { id:'lacteos',     name:'Lácteos y huevos' },
  { id:'panaderia',   name:'Panadería' },
  { id:'abarrotes',   name:'Abarrotes' },
  { id:'harinas',     name:'Harinas y granos' },
  { id:'endulzantes', name:'Endulzantes' },
  { id:'enlatados',   name:'Enlatados y conservas' },
  { id:'dulces',      name:'Dulces y mecato' },
  { id:'bebidas',     name:'Bebidas' },
  { id:'congelados',  name:'Congelados' },
  { id:'aseo',        name:'Aseo del hogar' },
  { id:'personal',    name:'Cuidado personal' },
  { id:'mascotas',    name:'Mascotas' },
  { id:'otros',       name:'Otros' },
];

// Reglas por palabras clave (sin servicios externos). Se prueban en orden: gana la primera que acierte.
// Se comparan contra el nombre sin tildes ni mayúsculas; cada palabra admite plural (s / es).
const RULES = [
  ['mascotas',    'comida (de |del |para )?(el |la )?(perro|gato|mascota)|arena (de |del |para )?(el |la )?gato|concentrado|purina|dog chow|cat chow|snack para (perro|gato)'],
  ['personal',    'jabon (de )?(bano|tocador|intimo|manos)|champu|shampoo|acondicionador|crema dental|pasta dental|cepillo (de )?dientes|enjuague bucal|desodorante|panales|panitos humedos|toalla sanitaria|toallas sanitarias|tampon|protector diario|afeitar|rasuradora|crema (corporal|de manos|facial)|locion|talco|cotonete|algodon|hilo dental'],
  ['aseo',        'jabon|lavaloza|lava loza|detergente|suavizante|limpido|blanqueador|cloro|desinfectante|limpiador|esponja|estropajo|bolsa(s)? (de |para )?(la )?basura|trapero|escoba|fabuloso|ambientador|insecticida|toalla(s)? de cocina|papel (de )?cocina|servilleta|papel higienico|papel de bano|higienico|guantes?|trapo|jabon de ropa|multiusos'],
  ['congelados',  'congelad|helado|hielo|nuggets|papas? (a la francesa|congeladas?)|pizza|hamburguesa'],
  ['enlatados',   'atun|sardina|conserva|enlatad|lata|champinon(es)? (en lata)?|maiz tierno|salchicha vienesa|pina en|durazno(s)? en|coctel de frutas|aceituna|alcaparra|pate|leche (condensada|evaporada)|garbanzos? (en lata|cocidos)|frijol(es)? (en lata|cocidos)'],
  ['endulzantes', 'panela|azucar|miel|stevia|endulzante|splenda|sacarina|melaza|jarabe|aguapanela'],
  ['abarrotes',   'caldo|sopa|consome|sazon|salsa|aderezo|mayonesa|mostaza|ketchup|catsup|vinagre|aceite|sal|pimienta|comino|color|achiote|oregano|laurel|curry|paprika|canela|clavos?|cafe|tinto|chocolate (de mesa|para taza|en taza)|cacao|aromatica|te (verde|negro|de manzanilla)|manzanilla|ajo en polvo|vainilla|polvo de hornear|levadura|bicarbonato|gelatina'],
  ['dulces',      'chocolatina|chocolate|bocadillo|galleta|dulce|caramelo|chicle|bombon|gomita|mecato|papas? (fritas|de paquete)|papitas|chitos|doritos|platanitos|maizitos|cheetos|detodito|manies?|mani|oblea|arequipe|brownie|ponque|torta|flan|natilla|mermelada|supercoco|masmelo|malvavisco|snack|tostacos|chocorramo|barquillo|wafer|nucita|nutella|crema de mani'],
  ['bebidas',     'gaseosa|jugo|agua|cerveza|vino|aguardiente|ron|whisky|coca ?cola|pepsi|postobon|colombiana|limonada|malta|energizante|gatorade|refresco|bebida|soda|hit|tampico|manzana postobon|pony malta'],
  ['harinas',     'arroz|frijol|lenteja|garbanzo|harina|pasta|espagueti|spaghetti|fideo|macarron|tallarin|avena|maiz|trigo|cebada|quinua|maicena|granos?|cereal|corn flakes|granola|mute|colada|bienestarina|arveja seca|alverja seca|polenta|sagu'],
  ['panaderia',   'pan|pan tajado|pan integral|mogolla|almojabana|pandebono|bunuelo|croissant|tostada|bizcocho|pastel|arepa|roscon|tortilla|pan de bono|pan de yuca|pan de queso|pan hamburguesa|pan perro|buñuelo'],
  ['lacteos',     'leche|queso|mantequilla|margarina|kumis|yogur|yogurt|cuajada|huevo|crema de leche|suero|kefir|requeson|mozzarella|parmesano|quesito|alpina|nata'],
  ['pollo',       'pollo|pechuga|muslo|contramuslo|alita|gallina|tilapia|pescado|trucha|mojarra|bagre|camaron|salmon|bocachico|calamar|marisco|filete de pescado'],
  ['carnes',      'carne|res|molida|costilla|chorizo|salchicha|jamon|tocino|chicharron|longaniza|morcilla|lomo|cerdo|chuleta|bistec|sobrebarriga|punta de anca|cadera|pernil|mortadela|salami|butifarra|higado|menudencia|bacon|lengua|rabo|panceta|posta|cuadril|bola de pierna|morrillo|mondongo'],
  ['frutas',      'banano|platano|papa|yuca|cebolla|tomate|ajo|cilantro|aguacate|limon|mandarina|naranja|mango|guayaba|lulo|maracuya|mora|zanahoria|habichuela|arveja|alverja|mazorca|ahuyama|auyama|fresa|papaya|pina|curuba|granadilla|lechuga|repollo|brocoli|coliflor|pepino|pimenton|apio|espinaca|remolacha|acelga|calabacin|berenjena|champinon|hierbabuena|perejil|tomillo|romero|manzana|pera|uva|sandia|melon|kiwi|durazno|ciruela|cereza|coco|breva|feijoa|pitaya|guanabana|chontaduro|name|arracacha|batata|hortaliza|verdura|fruta|vegetal|cebollin|aji|jengibre|uchuva|zapote|borojo|mamoncillo|lima|toronja|higo|guama|ensalada'],
];
const RULE_RE = RULES.map(([id, kws]) => [id, new RegExp('(?:^|[^a-z0-9])(?:' + kws + ')(?:e?s)?(?=$|[^a-z0-9])')]);
const normTxt = t => (t||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
export function classify(name){
  const t = normTxt(name); if (!t) return 'otros';
  for (const [id, re] of RULE_RE) if (re.test(t)) return id;
  return 'otros';
}
