const BG='#0b0f14', P='#ff4fa3', V='#a685ff', T='#f2f5f8';
const defs = id => `<defs>
<linearGradient id="g${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${P}"/><stop offset="1" stop-color="${V}"/></linearGradient>
<radialGradient id="glow${id}" cx="0.5" cy="0.45" r="0.6"><stop offset="0" stop-color="${V}" stop-opacity="0.28"/><stop offset="1" stop-color="${V}" stop-opacity="0"/></radialGradient>
</defs>`;
const darkBg = id => `<rect width="1024" height="1024" fill="${BG}"/><rect width="1024" height="1024" fill="url(#glow${id})"/>`;
const Y = (x1,y1,cx,cy,sy,w,col) => `<path d="M${x1} ${y1} L${cx} ${cy} L${1024-x1} ${y1} M${cx} ${cy} L${cx} ${sy}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
// Each icon: {bg, fg} so adaptive layers can be split. fg must sit inside central 66%.

const Yb=(a,col,w,bar=true,top=330,mid=520,bot=700,half=150)=>`<path d="M${512-half} ${top} L512 ${mid} L${512+half} ${top} M512 ${mid} L512 ${bot}${bar?` M${512-a} ${bot-80} L${512+a} ${bot-80}`:''}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
module.exports={
1:{name:'Moneda calada',desc:'Moneda rosa-violeta con la Y calada y una sola barra: pista de moneda sin ser el yen (que lleva dos).',
 bg:id=>darkBg(id),
 fg:(id,m)=>{const f=m?'#000':`url(#g${id})`;return `<mask id="m${id}"><rect width="1024" height="1024" fill="#fff"/><circle cx="512" cy="512" r="282" fill="none" stroke="#000" stroke-width="12"/>${Yb(70,'#000',70)}</mask><circle cx="512" cy="512" r="330" fill="${f}" mask="url(#m${id})"/>`}},
2:{name:'Y en aro',desc:'Y con degradado dentro de un aro fino de moneda sobre fondo oscuro. Sobria y se lee bien chica.',
 bg:id=>darkBg(id),
 fg:(id,m)=>{const f=m?'#000':`url(#g${id})`;return `<circle cx="512" cy="512" r="322" fill="none" stroke="${f}" stroke-width="30"/>${Yb(72,f,78,true,350,530,690,138)}`}},
3:{name:'Moneda con relieve',desc:'Moneda de borde grueso con una Y blanca y una barra: más "moneda física", con brillo violeta.',
 bg:id=>darkBg(id),
 fg:(id,m)=>{const f=m?'#000':`url(#g${id})`,w=m?'#fff':T;return `<circle cx="512" cy="512" r="330" fill="${f}"/><circle cx="512" cy="512" r="276" fill="${m?'#000':BG}" fill-opacity="${m?0:0.9}" ${m?'stroke="#fff" stroke-width="10"':''}/>${Yb(66,m?'#fff':w,72,true,360,530,680,130)}`}},
4:{name:'Y degradada',desc:'Fondo rosa a violeta, Y blanca con barra dentro de un aro fino. Es la más vistosa en el celu.',
 bg:id=>`<rect width="1024" height="1024" fill="url(#g${id})"/>`,
 fg:(id,m)=>{const w=m?'#000':T;return `<circle cx="512" cy="512" r="322" fill="none" stroke="${w}" stroke-width="26" stroke-opacity="${m?1:0.9}"/>${Yb(72,w,78,true,350,530,690,138)}`}},
defs,BG,P,V,T};
