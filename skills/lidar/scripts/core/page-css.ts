/**
 * The look of the page, and nothing else. It holds no value from outside.
 */

const LIGHT = `--bg:#f3f5fc;--ink:#15163a;--soft:#55587c;--line:#d3d7ea;--sheet:#fff;
--us:#2743dc;--on-us:#fff;--them:#ff7b3a;--on-them:#2b0f00;--mix:#6a2478;--on-mix:#fff;
--us-t:#dfe5ff;--them-t:#ffdfcf;--us-l:#2743dc;--them-l:#d9541a;--q:#e2e4ee;--on-q:#3b3e5c`
/** Only what differs from LIGHT */
const DARK = `--bg:#15163a;--ink:#eef0ff;--soft:#b3b7dc;--line:#353866;--sheet:#1d1f49;
--us:#3f5af0;--us-t:#26327e;--them-t:#5c2f22;--us-l:#8c9dff;--them-l:#ff9a66;--mix:#8b3a9b;--q:#363961;--on-q:#e3e5fb`

export const PAGE_CSS = `
:root{color-scheme:light dark;
${LIGHT};
--display:"Avenir Next Condensed",Bahnschrift,"Roboto Condensed","Nimbus Sans Narrow","Arial Narrow",sans-serif;
--text:system-ui,"Segoe UI",Roboto,"Helvetica Neue",sans-serif;--pad:clamp(18px,4.5vw,64px);--r:5px}
@media screen and (prefers-color-scheme:dark){:root{${DARK}}}
/* the reader's own choice, on screen only: paper is always light */
@media screen{:root:has([name=theme][value=light]:checked){color-scheme:light;${LIGHT}}
:root:has([name=theme][value=dark]:checked){color-scheme:dark;${DARK}}}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%;scroll-behavior:smooth}
body{margin:0;background:var(--bg);color:var(--ink);font:18px/1.5 var(--text);overflow-wrap:break-word;overflow-x:clip}
h1,h2,h3,h4,p,ul,ol,dl,dd{margin:0;padding:0}ul,ol{list-style:none}
h1,h2,.n{font-family:var(--display);font-weight:700;line-height:.98;letter-spacing:-.015em;text-wrap:balance}
h2{font-size:clamp(38px,5.2vw,68px)}h3{font-size:21px;line-height:1.3}h4{font-size:20px;line-height:1.25}
code{font-size:.9em;overflow-wrap:anywhere;direction:ltr;unicode-bidi:isolate}small{font-size:.85em}
a{color:inherit;text-underline-offset:.18em}
:focus-visible{outline:3px solid var(--them-l);outline-offset:2px}
.wrap{max-width:1440px;margin-inline:auto;padding-inline:var(--pad)}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
main>*{margin-block-start:clamp(72px,8vw,120px)}

/* the one mark: full has it, half a part, hollow does not */
.t{--c:var(--them);--e:var(--them-l);display:inline-grid;place-items:center;flex:none;width:24px;height:24px;border-radius:var(--r);border:2px solid var(--e);font:700 15px/1 var(--text)}
.t.us{--c:var(--us);--e:var(--us-l)}
.t.have{background:var(--c);border-color:var(--c)}
.t.part{background:linear-gradient(90deg,var(--c) 50%,transparent 50%)}
.t.unk{background:var(--q);color:var(--on-q);border:0}
.t.todo{border:2px dotted var(--soft)}
.t.out{border:0;width:12px;height:2px;border-radius:0;background:var(--soft)}

/* top */
.lead{display:grid;gap:18px;padding-top:clamp(28px,4vw,56px);padding-bottom:44px}
.bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px 32px}.bar .meta{flex:1 1 24ch}
/* without :has() a choice would do nothing, so there is none */
.th{display:none;margin:0;padding:3px;border:0;border-radius:var(--r);background:var(--sheet);box-shadow:inset 0 0 0 2px var(--line)}
@supports selector(:has(a)){.th{display:flex}}
.th label{position:relative;cursor:pointer;padding:5px 12px 6px;border-radius:3px;color:var(--soft);font-size:15px;line-height:1.3}
.th input{position:absolute;opacity:0}.th label:hover{color:var(--ink)}.th label:has(:checked){background:var(--ink);color:var(--bg);forced-color-adjust:none}
.th label:has(:focus-visible){outline:3px solid var(--them-l);outline-offset:2px}
.lead .meta{max-width:none;color:var(--soft)}.meta b{color:var(--ink)}
h1{font-size:clamp(40px,8.6vw,132px);line-height:1;letter-spacing:-.03em}h1 span{display:block}
.lead p{font-size:21px;max-width:72ch}.lead .go{margin-top:10px;font-weight:700}

/* two sheets that overlap */
.sheets{display:grid;grid-template-columns:minmax(0,2.1fr) minmax(0,1fr) minmax(0,1.05fr);grid-template-rows:auto auto auto;max-width:none;overflow-x:clip}
.s1{grid-area:1/1/3/3;background:var(--them)}.s2{grid-area:2/2/4/4;background:var(--us)}.s3{grid-area:2/2/3/3;background:var(--mix)}
.cap{font:700 30px/1.1 var(--display);padding-block:20px}
.c1{grid-area:1/1/2/3;color:var(--on-them);padding-inline-start:max(var(--pad),calc((100vw - 1440px)/2 + var(--pad)))}
.c2{grid-area:3/2/4/4;color:var(--on-us);padding-inline:32px max(var(--pad),calc((100vw - 1440px)/2 + var(--pad)));text-align:end;align-self:end}
.b{padding:28px 32px 36px;position:relative}
.b h2{font:700 23px/1.2 var(--text);letter-spacing:0}
.n{display:block;font-size:88px;line-height:.86;margin-bottom:12px}
.b li{padding:4px 0;line-height:1.3}.b>ul{margin-top:16px}
.b1{grid-area:2/1/3/2;color:var(--on-them);padding-inline-start:max(var(--pad),calc((100vw - 1440px)/2 + var(--pad)))}
.b1 h2{display:flex;align-items:end;gap:22px;font-size:32px}.b1 .n{font-size:176px;line-height:.76;letter-spacing:-.04em;margin:0}
.b2{grid-area:2/2/3/3;color:var(--on-mix)}
.b3{grid-area:2/3/3/4;color:var(--on-us);padding-inline-end:max(var(--pad),calc((100vw - 1440px)/2 + var(--pad)))}
.b4{grid-area:3/1/4/2;padding-block:24px;padding-inline:max(var(--pad),calc((100vw - 1440px)/2 + var(--pad))) 32px;display:grid;grid-template-columns:auto minmax(0,1fr);gap:18px;align-items:center}
.b4 .q{width:64px;height:64px;border-radius:var(--r);background:var(--q);color:var(--on-q);display:grid;place-items:center;font:700 40px/1 var(--display)}
.b4 h2{font:700 20px/1.3 var(--text);letter-spacing:0}.b4 p{color:var(--soft);font-size:17px}
.gs{margin-top:34px}.gs>div{display:grid;grid-template-columns:minmax(112px,auto) minmax(0,1fr);gap:4px 20px;padding:10px 0 12px;border-top:3px solid currentColor}
.gs h3{padding-top:3px;font-size:20px}.gs ul{columns:2;column-gap:28px}.gs li{break-inside:avoid}
@media screen and (prefers-reduced-motion:no-preference){.s1,.c1,.b1{animation:l .8s cubic-bezier(.2,.8,.2,1) both}.s2,.c2,.b3{animation:r .8s cubic-bezier(.2,.8,.2,1) both}.s3,.b2{animation:f .35s .6s both}
@supports (animation-timeline:view()){.ba2 div:last-of-type .t{animation:fill both;animation-timeline:view();animation-range:entry 100% cover 40%}
.ba .t,.bb .t{animation:grow both;animation-timeline:view();animation-range:entry 40% cover 35%}.ba{transform-origin:left}}
@keyframes fill{from{background-color:transparent;border-color:var(--e);background-size:100% 0}}@keyframes grow{from{transform:scaleY(.12);opacity:.25}}
@keyframes l{from{transform:translateX(-40%)}}@keyframes r{from{transform:translateX(40%)}}@keyframes f{from{opacity:0}}}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}}

/* changes */
.ch{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:36px 40px;margin-top:32px}
.ba2{display:flex;flex-wrap:wrap;align-items:flex-start;gap:0 12px;margin-bottom:18px}
.ba2 div{display:grid;gap:6px;justify-items:start;color:var(--soft);font-size:15px}
.ba2 .t:not(.out){width:64px;height:64px;border-width:3px}.ba2 .out{width:32px;height:4px;margin:30px 16px}
.ba2 strong{min-width:0;margin-top:20px;font-size:20px}.ba2 svg{flex:none;width:28px;height:16px;margin-top:28px;color:var(--soft)}
.ch h3{margin:2px 0 6px}.ch .k{font-weight:700;color:var(--soft)}

/* one competitor */
.rival header{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.25fr);gap:24px 64px;align-items:end;padding-top:28px;border-top:4px solid var(--ink)}
.rival h2 a{text-decoration:none}.rival h2 a:hover{text-decoration:underline;text-decoration-thickness:4px}
.rival header p{margin-top:12px;max-width:46ch}
.tug{display:grid;grid-template-columns:auto auto;justify-content:space-between;gap:10px 28px}
.rival .tug p{margin:0;line-height:1.2}.tug b{font:700 44px/1 var(--display)}
.tb{text-align:end}.ba,.bb{display:flex;flex-wrap:wrap;align-content:start;gap:4px}.bb{justify-content:flex-end}.tug .t{width:20px;height:28px}
.rival>h3{margin-top:36px}
.pt{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr) minmax(0,1fr);gap:12px;margin-top:14px}
.what{padding:14px 20px 14px 0}.what p{color:var(--soft);margin-top:4px}
.side{border-radius:var(--r);padding:14px 18px 16px;border:2px solid transparent}
.side b{display:flex;align-items:center;gap:10px;overflow-wrap:anywhere}.side bdi,.who bdi{min-width:0;overflow-wrap:anywhere}.side p{margin-top:6px}
.side.them.have,.side.them.part{background:var(--them-t)}.side.us.have,.side.us.part{background:var(--us-t)}
.side.none{border-color:var(--line)}

/* where the indirect competitors begin */
.grp{background:var(--them-t);padding-block:clamp(28px,3vw,44px)}.grp p{margin-top:10px}.grp+.rival{margin-block-start:56px}

/* every feature */
.fl{display:flex;flex-wrap:wrap;gap:8px;margin:26px 0 0;padding:0;border:0}
.fl label{position:relative;cursor:pointer;display:flex;align-items:center;gap:9px;padding:7px 16px 8px;border-radius:var(--r);background:var(--sheet);border:2px solid var(--line)}
.fl b{font:700 28px/1 var(--display)}.fl input{position:absolute;opacity:0}
.fl label:hover{border-color:var(--soft)}.fl label:has(:checked){background:var(--ink);color:var(--bg);border-color:var(--ink)}
.fl label:has(:focus-visible){outline:3px solid var(--them-l);outline-offset:2px}
.trust{margin-top:16px;max-width:80ch;color:var(--soft)}
.lg{display:flex;flex-wrap:wrap;gap:8px 24px;margin-top:20px;font-size:16px}.lg li{display:flex;align-items:center;gap:8px}
.tabs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 56px;align-items:start;margin-top:12px}
.hd,.row summary{display:grid;grid-template-columns:minmax(0,1fr) repeat(var(--k),var(--cw));align-items:center}
.tabs.one{grid-template-columns:minmax(0,1fr)}.tabs{--cw:66px}.area{margin-top:32px}
.hd{align-items:end;padding-bottom:8px;border-bottom:3px solid var(--ink)}.hd h3{font:700 28px/1 var(--display)}
.hd small{display:block;margin-top:5px;font:400 15px/1.2 var(--text);color:var(--soft)}.hd span{font-size:12.5px;text-align:center;color:var(--soft)}.hd .me{color:var(--us-l);font-weight:700;font-size:15px}
.row{border-bottom:1px solid var(--line)}.row summary{cursor:pointer;list-style:none;min-height:42px}
.row summary::-webkit-details-marker{display:none}.row summary:hover{background:var(--sheet)}
.fn{padding:7px 10px 7px 0;line-height:1.3;font-size:17px}
.lw{white-space:nowrap}.lw::after{content:"";display:inline-block;width:.4em;height:.4em;margin-inline-start:.55em;border:solid var(--soft);border-width:0 2px 2px 0;transform:translateY(-.18em) rotate(45deg)}
.row[open] .lw::after{transform:translateY(.05em) rotate(225deg)}
.c{display:grid;place-items:center}
.row dl{padding:4px 0 16px;font-size:16px}.row dl div{display:grid;grid-template-columns:96px minmax(0,1fr);gap:12px;padding:3px 0}.row dt{color:var(--soft)}
.list:has([value=gap]:checked) .row:not(.gap),.list:has([value=gap]:checked) .area:not(:has(.gap)),
.list:has([value=edge]:checked) .row:not(.edge),.list:has([value=edge]:checked) .area:not(:has(.edge)),
.list:has([value=unk]:checked) .row:not(.unk),.list:has([value=unk]:checked) .area:not(:has(.unk)),
.list:has([value=todo]:checked) .row:not(.todo),.list:has([value=todo]:checked) .area:not(:has(.todo)),
.list:has([value=unc]:checked) .row:not(.unc),.list:has([value=unc]:checked) .area:not(:has(.unc)){display:none}
/* two groups of competitors: a line between them, and their names above, where a word fits above one column */
.c.g2{align-self:stretch;border-inline-start:2px solid var(--soft)}.g{display:none}.ln i{width:2px;height:24px;background:var(--soft)}
@media print,(min-width:601px){.two .hd{grid-template-rows:auto auto;row-gap:4px}.two .hd h3{grid-row:1/3;grid-column:1}.two .hd span{grid-row:2}
.g{display:block;grid-row:1;font:700 13px/1.2 var(--text);text-align:center;hyphens:auto;overflow-wrap:anywhere}
.two .hd .g2{display:grid;align-self:stretch;align-items:end;justify-items:center;border-inline-start:2px solid var(--soft)}.lg .ln{display:none}}
/* many competitors: the name on a line of its own on a phone, and what still does not fit scrolls in here */
.wide{overflow-x:auto}
/* the names lie side by side here: columns that hold a name of nine letters or so, and, once even these do not fit and it scrolls anyway, wider ones (999 makes any lack of room reach the full width) */
@media screen and (min-width:601px){.wide{--cw:70px}
.wide .area{min-width:min(var(--k)*76px + 176px,max(0px,(var(--k)*var(--cw) + 176px - 100%)*999))}
.wide .hd,.wide .row summary{grid-template-columns:minmax(176px,1fr) repeat(var(--k),minmax(var(--cw),84px))}.wide .hd span{padding-inline:2px}}

/* advice */
.who{display:flex;flex-wrap:wrap;gap:6px 18px;margin:12px 0;font-size:16px}.who li{display:flex;align-items:center;gap:8px}.who .t{width:20px;height:20px;font-size:13px}
.no{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:36px 48px;margin-top:30px}
.do{background:var(--us);color:var(--on-us);padding-block:clamp(56px,6vw,88px)}
.do .open{margin-top:14px;max-width:62ch}
.yes{margin-top:44px;display:grid;gap:36px}
.yes>li{display:grid;grid-template-columns:110px minmax(0,1fr) minmax(0,1.3fr);gap:8px 32px;padding-top:26px;border-top:2px solid color-mix(in srgb,#fff 45%,transparent)}
.yes .n{font-size:120px;margin:0}.yes h3{font:700 34px/1.05 var(--display);text-wrap:balance}
.yes p+p{margin-top:10px}.do .them{--e:var(--them)}.do .todo{border-color:currentColor}.do .unk{background:#fff;color:#15163a}
main+footer{padding-block:32px 48px}footer p+p{margin-top:4px}

/* right to left: what logical properties do not turn, and letters that must stay joined */
[dir=rtl] .ba2 svg{transform:scaleX(-1)}
[dir=rtl] :is(h1,h2){line-height:1.3;letter-spacing:0}
[dir=rtl] :is(.s1,.c1,.b1){animation-name:r}[dir=rtl] :is(.s2,.c2,.b3){animation-name:l}

/* paper always takes these two: WebKit answers a width query there with the width of the window */
@media print,(max-width:1100px){.tabs{grid-template-columns:minmax(0,1fr)}.ch{grid-template-columns:repeat(2,minmax(0,1fr))}.b1 .n{font-size:132px}.gs ul{columns:1}}
@media print,(max-width:860px){
.rival header,.no{grid-template-columns:minmax(0,1fr)}
.pt{grid-template-columns:repeat(2,minmax(0,1fr))}.what{grid-column:1/-1;padding:10px 0 0}
.yes>li{grid-template-columns:64px minmax(0,1fr)}.yes .n{font-size:72px}.yes>li>:last-child{grid-column:2}
.sheets{grid-template-columns:26px minmax(0,1fr) 26px;grid-template-rows:repeat(6,auto)}
.s1{grid-area:1/1/4/3}.s2{grid-area:3/2/6/4}.s3{grid-area:3/2/4/3}
.c1{grid-area:1/1/2/3}.b1{grid-area:2/1/3/3;padding-inline-end:18px}.b2{grid-area:3/2/4/3;padding:26px 18px}.b3{grid-area:4/2/5/4;padding:26px 18px}.c2{grid-area:5/2/6/4;padding-inline:18px;text-align:start}.b4{grid-area:6/1/7/4;padding-inline:var(--pad)}}
@media screen and (max-width:600px){body{font-size:17px}.lead p{font-size:18px}.ch{grid-template-columns:minmax(0,1fr)}
.b1 .n{font-size:120px}.b1 h2{font-size:25px;gap:16px}.gs>div{grid-template-columns:minmax(0,1fr)}.gs ul{columns:1}.tabs{--cw:34px}.hd span{writing-mode:vertical-rl;transform:rotate(180deg);justify-self:center;font-size:13px;line-height:1.1;text-align:start}
.side{padding:12px 12px 14px}.tug .t{width:12px;height:22px}.tug b{font-size:36px}.tug{gap:10px 16px}
.wide{--cw:30px}.wide .area{min-width:calc(var(--k)*var(--cw))}.wide .hd,.wide .row summary{grid-template-columns:repeat(var(--k),minmax(var(--cw),1fr))}
.wide .hd h3,.wide .fn{grid-column:1/-1}.wide .hd h3{padding-bottom:10px}.wide .fn{padding-bottom:0}.wide .row summary{padding-bottom:9px}}

/* paper: no size from the window (vw), the colours that carry meaning even without "print backgrounds",
and plain blocks where a page may end, because WebKit cuts through the lines of a grid */
@media print{
:root{color-scheme:light;--bg:#fff;--pad:18px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
/* where every movement ends: WebKit goes on with one on paper, and only !important wins over it */
.c1,.c2,.b1,.b2,.b3,.t{transform:none!important;opacity:1!important}.ba2 .t{background-size:auto!important}
.ba2 .have{background-color:var(--c)!important;border-color:var(--c)!important}.ba2 .unk{background-color:var(--q)!important}
.ba2 .todo{border-color:var(--soft)!important}.ba2 .out{background-color:var(--soft)!important}
h1{font-size:64px}h2{font-size:42px;line-height:1.15}p,li{orphans:2;widows:2}
/* only with something after it: the heading of an empty sheet would tie the sheets together, and all of them would leave page 1 */
:is(h1,h2,h3,h4,.hd):not(:last-child){break-after:avoid}
/* WebKit passes over break-after, so a heading asks for the room of what follows it (Firefox takes neither) */
.wrap>h2,.rival h3{break-inside:avoid}.wrap>h2::after,.rival h3::after{content:"";display:block;height:140px;margin-block-end:-140px}
main>*{margin-block-start:56px}
/* a first margin that collapses out of its parent makes WebKit miscount where the page ends, and cut there */
main,.tabs>div{display:flow-root}
.lead,.sheets,.ch,.no,.yes,.tabs,.gs>div{display:block}
.lead{padding-block:0 32px}.lead>*+*{margin-top:16px}
.s1,.s2,.s3,.th{display:none}
.c1,.b1{background:var(--them);margin-inline-end:26px;padding-inline:var(--pad)}
.b2{border:solid;border-width:0 26px;border-inline-start-color:var(--them);border-inline-end-color:var(--us);background:var(--mix)}
.b3,.c2{background:var(--us);margin-inline-start:26px;padding-inline:var(--pad)}
.gs ul{margin-top:4px}
.ch>li+li,.no>li+li,.yes>li+li{margin-top:32px}
.b2,.b3,.c2,.b4,.b li,.ch>li,.no>li,.yes>li,.pt,.rival header,.hd,.row,.fl,.lg{break-inside:avoid}
.do{padding-block:40px}
/* room under the last line that does not fit would print as an empty page */
main+footer{padding-bottom:0}
.wide{overflow:visible}.wide .area{min-width:0}
.wide .hd,.wide .row summary{grid-template-columns:repeat(var(--k),minmax(0,1fr))}
.wide .hd h3,.wide .fn{grid-column:1/-1}.wide .hd h3{padding-bottom:10px}.wide .fn{padding-bottom:0}.wide .row summary{padding-bottom:9px}
.wide .hd span{writing-mode:vertical-rl;transform:rotate(180deg);justify-self:center;line-height:1.1;text-align:start}
/* the names stand upright here as on a phone, so the legend explains the line instead of words above it */
.wide .g{display:none}.wide.two .hd h3{grid-row:1;grid-column:1/-1}.wide.two .hd .g2{display:block;align-self:end;border:0}.lg:has(+.wide) .ln{display:flex}}
`.trim()
