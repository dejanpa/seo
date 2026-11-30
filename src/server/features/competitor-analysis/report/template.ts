// The REA SEO report page. {{SLOT}}s are filled by renderReport. No external
// fonts or scripts: reports are served with a CSP that blocks both.
export const REPORT_TEMPLATE = String.raw`<!doctype html>
<html lang="sr-Latn">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{{TITLE}}</title>
<style>
/* Layout: verdict first, then the proof in the order a reader asks for it:
   who is ahead -> what Google shows -> map pack -> where the gaps are -> every check -> plan. */
:root{
  --bg:#0a0d10; --panel:#11161b; --panel2:#161d23; --line:#232c34; --line2:#2e3943;
  --ink:#e9eef2; --dim:#8b99a5; --faint:#56636e;
  --r:#ffb020; --r-soft:rgba(255,176,32,.13);   /* rivals / gaps */
  --y:#3ddcff; --y-soft:rgba(61,220,255,.13);   /* you / leads */
  --ok:#4fd18b; --bad:#ff6b5e;
  --mono:"JetBrains Mono",ui-monospace,Menlo,monospace;
  --sans:"Archivo","Helvetica Neue",Arial,sans-serif;
  color-scheme:dark; /* one deliberate dark look */
}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:400 17px/1.55 var(--sans);font-variant-numeric:tabular-nums;
  background-image:linear-gradient(rgba(255,255,255,.025) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.025) 1px,transparent 1px);
  background-size:40px 40px}
a{color:inherit}
h1,h2,h3,h4{text-wrap:balance}
.wrap{max-width:1240px;margin:0 auto;padding-left:max(28px,env(safe-area-inset-left,0px));padding-right:max(28px,env(safe-area-inset-right,0px))}
.bar{display:flex;flex-wrap:wrap;gap:10px 26px;align-items:center;padding:18px 0;border-bottom:1px solid var(--line);
  font:600 13px/1 var(--mono);letter-spacing:.06em;text-transform:uppercase;color:var(--dim)}
.brand{display:flex;align-items:center;gap:10px;color:var(--ink);font-weight:800;letter-spacing:.12em}
.brand i{width:12px;height:12px;background:var(--r);box-shadow:16px 0 0 var(--y)}
.brand b{margin-left:18px}
.bar .sp{flex:1}
/* hero */
.hero{padding:50px 0 26px}
.kicker{font:600 13px/1.4 var(--mono);letter-spacing:.14em;text-transform:uppercase;color:var(--dim);margin-bottom:16px}
.kicker b{color:var(--y)}
.headline{margin:0;max-width:24ch;font:800 clamp(30px,4.4vw,56px)/1.06 var(--sans);font-stretch:96%;letter-spacing:-.015em}
.dek{max-width:70ch;color:var(--dim);font-size:19px;margin:16px 0 0}
.tiles{display:grid;grid-template-columns:repeat(5,1fr);gap:10px;margin:32px 0 0}
.tile{border:1px solid var(--line2);background:var(--panel);padding:16px 16px 14px;min-width:0}
.tile b{display:block;font:900 34px/1 var(--sans);font-stretch:78%}
.tile span{display:block;margin-top:8px;font:400 13px/1.35 var(--sans);color:var(--dim);overflow-wrap:anywhere}
.tile:nth-child(3) b,.tile:nth-child(4) b{color:var(--r)} .tile:nth-child(2) b,.tile:nth-child(5) b{color:var(--y)}
/* sections */
.sec{padding:44px 0 6px}
.sec>h2{font:900 30px/1.05 var(--sans);font-stretch:110%;margin:0 0 6px;text-transform:uppercase;letter-spacing:.01em}
.sec p.s{color:var(--dim);margin:0 0 20px;max-width:80ch}
.note{margin:16px 0 0;padding:14px 16px;border-left:4px solid var(--y);background:var(--panel);color:var(--ink);font-size:16px;max-width:90ch}
.note:empty{display:none}
.badge{display:inline-grid;place-content:center;min-width:28px;height:28px;padding:0 6px;border:1px solid var(--r);color:var(--r);font:800 13px/1 var(--mono)}
.gy .badge{border-color:var(--y);color:var(--y)}
.two{display:grid;grid-template-columns:1fr 1fr;gap:18px}
.card{background:var(--panel);border:1px solid var(--line2);padding:22px;min-width:0}
.card h3{margin:0 0 4px;font:900 20px/1.1 var(--sans)}
.card .s{color:var(--dim);font-size:14px;margin:0 0 16px}
/* rivals */
.leads{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:18px}
.lead{display:grid;grid-template-columns:auto 1fr auto;gap:6px 12px;align-items:start;background:var(--panel);border:1px solid var(--line2);border-top:4px solid var(--r);padding:18px;min-width:0}
.lead h4{margin:0;font:800 18px/1.2 var(--sans);overflow-wrap:anywhere}
.lead .url{font:400 12px/1.4 var(--mono);color:var(--faint);overflow-wrap:anywhere}
.lead .big{font:900 40px/1 var(--sans);font-stretch:75%;color:var(--r);white-space:nowrap}
.lead .big small{font:600 13px var(--mono);color:var(--faint)}
.lead p{grid-column:1/-1;margin:6px 0 0;color:var(--dim);font-size:14px}
/* tables */
.scroll{overflow-x:auto}
.tbl{min-width:calc(250px + var(--n)*76px + 130px)}
.row{display:grid;grid-template-columns:minmax(200px,1fr) repeat(var(--n),minmax(64px,92px)) 132px;gap:10px;align-items:center;padding:10px 22px;border-bottom:1px solid var(--line);font-size:15px}
.row:last-child{border-bottom:0}
.row.head{padding:8px 22px;font:700 11px/1 var(--mono);letter-spacing:.14em;text-transform:uppercase;color:var(--dim)}
.val{font:600 15px/1.2 var(--mono);text-align:right;color:var(--ink)}
.v-y{color:var(--y)} .v-r{color:var(--r);font-weight:800} .dim{color:var(--faint)}
.st-all{background:linear-gradient(90deg,var(--r-soft),transparent 55%)}
.st-lead{background:linear-gradient(90deg,var(--y-soft),transparent 55%)}
.chip{justify-self:end;font:700 10.5px/1 var(--mono);letter-spacing:.06em;text-transform:uppercase;padding:6px 8px;border:1px solid var(--line2);color:var(--dim);white-space:nowrap}
.c-all{color:#0a0d10;background:var(--r);border-color:var(--r)} .c-most{color:var(--r);border-color:var(--r)}
.c-lead{color:var(--y);border-color:var(--y)}
.matrix{background:var(--panel);border:1px solid var(--line2)}
.matrix .tbl{min-width:calc(230px + var(--n)*76px)}
.matrix .row{grid-template-columns:minmax(190px,1fr) repeat(var(--n),minmax(64px,92px))}
.matrix .val.ahead{color:#0a0d10;background:var(--r);padding:5px 6px;font-weight:800;justify-self:end;min-width:38px;text-align:center}
.matrix .val.top{font-weight:800}
.prim{font:700 10px/1 var(--mono);font-style:normal;letter-spacing:.1em;text-transform:uppercase;color:var(--y);border:1px solid var(--y);padding:2px 5px;margin-left:8px}
.legend{display:flex;flex-wrap:wrap;gap:6px 18px;margin:14px 0 0;font:400 13px/1.4 var(--mono);color:var(--dim)}
.legend b{color:var(--r)} .legend .k{display:inline-block;width:12px;height:12px;background:var(--r);vertical-align:-1px;margin-right:6px}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
.chips span{font:400 13px/1 var(--mono);padding:7px 9px;border:1px solid var(--line2);color:var(--dim)}
.chips b{color:var(--ink)} .chips em{font-style:normal;color:var(--faint)}
.sub{margin:22px 0 0;font:700 12px/1 var(--mono);letter-spacing:.14em;text-transform:uppercase;color:var(--dim)}
/* SERP */
.strip{list-style:none;margin:0;padding:0;border:1px solid var(--line2);background:var(--panel)}
.strip li{display:grid;grid-template-columns:40px minmax(0,1fr) auto;gap:12px;align-items:center;padding:11px 18px;border-bottom:1px solid var(--line)}
.strip li:last-child{border-bottom:0}
.strip .pos{font:900 22px/1 var(--sans);color:var(--faint)}
.strip .dom{min-width:0} .strip .dom b{display:block;font:600 15px/1.25 var(--mono);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.strip .dom small{display:block;color:var(--faint);font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.strip .type{font:700 11px/1 var(--mono);letter-spacing:.06em;text-transform:uppercase;padding:6px 8px;border:1px solid var(--line2);color:var(--dim);white-space:nowrap}
.strip .m{font:600 15px var(--mono);text-align:right;white-space:nowrap} .strip em{font-style:normal;color:var(--faint);font-size:12px}
.strip .s-r{background:var(--r-soft)} .strip .s-r .pos,.strip .s-r .dom b{color:var(--r)}
.strip .s-y{background:var(--y-soft)} .strip .s-y .pos,.strip .s-y .dom b{color:var(--y)}
.bars{list-style:none;margin:0;padding:0}
.bars li{display:grid;grid-template-columns:minmax(120px,200px) 1fr 52px;gap:10px;align-items:center;padding:6px 0;font:400 14px var(--mono)}
.bars li span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bars li i{height:12px;background:var(--r);min-width:2px}
.bars li b{text-align:right}
.bars .s-y i{background:var(--y)} .bars .s-y span,.bars .s-y b{color:var(--y)}
.facts{margin:16px 0 0;padding-top:14px;border-top:1px solid var(--line);color:var(--dim);font-size:15px}
/* GBP */
.gbp{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-top:18px}
.gcard{background:var(--panel);border:1px solid var(--line2);border-top:4px solid var(--r);padding:18px;min-width:0}
.gcard.gy{border-top-color:var(--y)}
.gcard h4{margin:12px 0 10px;font:800 16px/1.25 var(--sans);overflow-wrap:anywhere}
.stars{font:900 44px/1 var(--sans);font-stretch:78%} .stars small{font-size:.5em;color:var(--r)}
.rev{font:600 14px var(--mono);margin:4px 0 10px}
.gcard p{margin:0;font-size:14px;color:var(--dim)} .gcard p.dim{color:var(--faint);margin-top:4px} .gcard p.none{color:var(--faint)}
/* evidence */
.ev{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;align-items:start}
.evc{background:var(--panel);border:1px solid var(--line2);min-width:0}
.evc header{padding:16px 18px;border-bottom:1px solid var(--line);display:flex;justify-content:space-between;gap:10px;align-items:baseline}
.evc h3{margin:0;font:900 18px/1.15 var(--sans)}
.evc header b{font:900 30px/1 var(--sans);font-stretch:75%}
.evc p{margin:0;padding:10px 18px 0;color:var(--dim);font-size:13.5px}
.evc ul{list-style:none;margin:0;padding:8px 18px 14px}
.evc li{padding:9px 0;border-bottom:1px dashed var(--line2)} .evc li:last-child{border-bottom:0}
.evc li b{display:block;font:700 15px/1.3 var(--sans)}
.evc li span{display:block;font:400 12.5px/1.5 var(--mono);color:var(--dim)}
.e-all{border-top:4px solid var(--r)} .e-all header b{color:var(--r)}
.e-most{border-top:4px solid var(--line2)} .e-lead{border-top:4px solid var(--y)} .e-lead header b{color:var(--y)}
/* areas */
.areas{display:grid;gap:14px}
.area{background:var(--panel);border:1px solid var(--line2);min-width:0}
.area header{display:flex;flex-wrap:wrap;gap:8px 16px;justify-content:space-between;align-items:flex-end;padding:18px 22px 12px;border-bottom:1px solid var(--line)}
.area h3{margin:0;font:900 21px/1.1 var(--sans);font-stretch:105%}
.area header p{margin:4px 0 0;color:var(--dim);font-size:14px}
.tally{font:600 12px/1 var(--mono);letter-spacing:.08em;text-transform:uppercase;color:var(--dim);white-space:nowrap}
.tally span{font:900 22px/1 var(--sans)} .tally em{font-style:normal;color:var(--faint);margin:0 4px}
.t-r{color:var(--r)} .t-y{color:var(--y)}
.big{font:900 64px/1 var(--sans);font-stretch:75%;color:var(--r)}
.gap{list-style:none;margin:14px 0 0;padding:0}
.gap li{display:flex;justify-content:space-between;gap:8px;padding:7px 0;border-bottom:1px dashed var(--line2);font:400 14px var(--mono)}
.gap em{color:var(--faint);font-style:normal}
.gpt{margin-top:16px;padding-top:14px;border-top:1px solid var(--line);font:400 13px/1.5 var(--mono);color:var(--dim)}
.topics{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}
.topics span{font:400 13px/1 var(--mono);padding:7px 9px;border:1px solid var(--r);color:var(--r);background:var(--r-soft)}
/* plan */
.plan{list-style:none;margin:0;padding:0;display:grid;gap:12px}
.mv{display:grid;grid-template-columns:70px minmax(0,1fr);gap:16px;background:var(--panel);border:1px solid var(--line2);padding:20px 22px;border-left:5px solid var(--y)}
.mv .n{font:900 40px/1 var(--sans);font-stretch:75%;color:var(--faint)}
.mv h4{margin:10px 0 6px;font:800 21px/1.25 var(--sans)}
.mv p{margin:0;color:var(--dim)}
.steps{list-style:none;margin:14px 0 0;padding:0;display:grid;gap:2px}
.steps label{display:grid;grid-template-columns:22px 1fr;gap:12px;align-items:start;padding:9px 10px;cursor:pointer;color:var(--ink);font-size:16px;border:1px solid transparent}
.steps label:hover{border-color:var(--line2);background:var(--panel2)}
.steps input{appearance:none;width:20px;height:20px;margin:2px 0 0;border:2px solid var(--faint);background:transparent;cursor:pointer;display:grid;place-content:center}
.steps input:focus-visible{outline:2px solid var(--y);outline-offset:2px}
.steps input:checked{background:var(--ok);border-color:var(--ok)}
.steps input:checked:after{content:"";width:10px;height:5px;border:solid #06130c;border-width:0 0 3px 3px;transform:rotate(-45deg) translate(1px,-1px)}
.steps input:checked+span{color:var(--faint);text-decoration:line-through}
.meta{margin-top:14px;padding-top:12px;border-top:1px solid var(--line);display:grid;gap:6px;font:400 13px/1.5 var(--mono);color:var(--dim)}
.meta b{display:inline-block;min-width:150px;color:var(--faint);font-weight:600;text-transform:uppercase;letter-spacing:.08em;font-size:11px}
.prog{display:flex;align-items:center;gap:16px;margin:0 0 18px;font:600 13px/1 var(--mono);letter-spacing:.08em;text-transform:uppercase;color:var(--dim)}
.prog .track{flex:1;height:8px;background:var(--line)} .prog .fill{height:100%;width:0;background:var(--ok);transition:width .25s}
.tag{font:700 11px/1 var(--mono);letter-spacing:.12em;text-transform:uppercase;padding:5px 8px;border:1px solid currentColor}
.t-week{border-left-color:var(--ok)} .t-week .tag{color:var(--ok)}
.t-time{border-left-color:var(--y)} .t-time .tag{color:var(--y)}
.t-dont{border-left-color:var(--bad)} .t-dont .tag{color:var(--bad)}
.t-keep{border-left-color:var(--dim)} .t-keep .tag{color:var(--dim)}
.limits{margin:54px 0 0;padding:28px 0 40px;border-top:1px solid var(--line);display:grid;grid-template-columns:1.2fr 1fr;gap:30px;color:var(--dim);font-size:15px}
.limits h3{color:var(--ink);margin:0 0 8px;font:800 16px/1.2 var(--sans);text-transform:uppercase;letter-spacing:.06em}
.limits ul{margin:0;padding-left:18px}

@media (max-width:980px){
  .tiles{grid-template-columns:repeat(3,1fr)} .two,.limits,.ev,.leads{grid-template-columns:1fr}
  .gbp{grid-template-columns:repeat(2,1fr)}
}
@media (max-width:620px){
  .wrap{padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px))}
  .tiles{grid-template-columns:repeat(2,1fr)} .row{padding:10px 14px} .row.head{padding:8px 14px}
  .mv{grid-template-columns:1fr;gap:6px} .strip .type{font-size:10px;padding:5px 6px}
  .bars li{grid-template-columns:110px 1fr 44px}
}
@media (prefers-reduced-motion:reduce){.prog .fill{transition:none}}
/* Print / Save as PDF: keep the dark design, don't split blocks, let wide tables show. */
@media print{
  *{-webkit-print-color-adjust:exact;print-color-adjust:exact}
  body{background-image:none}
  .scroll{overflow:visible}
  .sec>h2,.sec p.s,.sub{break-after:avoid}
  .tile,.lead,.card,.gcard,.evc,.evc li,.area,.area header,.row,.strip li,.bars li,.gap li,.mv,.steps li,.note,.limits{break-inside:avoid}
}
@page{margin:12mm}
</style>
</head>
<body>
<div class="wrap">
  <div class="bar">
    <div class="brand"><i></i><b>{{PRODUCT}}</b></div>
    <span>Zašto te konkurencija prestiže</span><span class="sp"></span>
    <span>{{LOC}}</span><span>{{DATE}}</span><span>{{COST}}</span>{{MISSING}}
  </div>

  <section class="hero">
    <div class="kicker">{{BRAND}} · <b>{{SITE}}</b> · ključnih reči: {{NK}} · konkurenata: {{NR}}</div>
    <h1 class="headline">{{HEAD}}</h1>
    <p class="dek">{{DEK}}</p>
    <div class="tiles">{{TILES}}</div>
  </section>

  <section class="sec">
    <h2>Ko je zaista ispred tebe</h2>
    <p class="s">Pozicije na {{NK}} komercijalnih ključnih reči, ne samo na jednoj. Firme koje se porede u ostatku izveštaja su označene sa A, B i C.</p>
    <div class="leads">{{LEADERS}}</div>
    <div class="matrix"><div class="scroll"><div class="tbl" style="--n:{{NCOL}}">{{MHEAD}}{{MATRIX}}</div></div></div>
    <div class="legend"><span><i class="k"></i>rangira se iznad tebe</span><span>– nije u prvih 100</span>{{LEGEND}}</div>
    <p class="note">{{RIVAL_NOTE}}</p>
    <div class="sub">Takođe ispred na ovim rečima, ali to nisu firme koje možeš da kopiraš</div>
    <div class="chips">{{OTHERS}}</div>
  </section>

  <section class="sec">
    <h2>Šta Google prikazuje za „{{KW}}”</h2>
    <p class="s">Vrsta stranica na prvoj strani pokazuje šta Google misli da tražilac želi. Stranica drugačije vrste se bori za manje mesta.</p>
    <div class="two">
      <ul class="strip">{{SERP_ROWS}}</ul>
      <div class="card">
        <h3>Vrste stranica na prvoj strani</h3><p class="s">Živi rezultati, {{LOC}}</p>
        <ul class="bars">{{TYPE_BARS}}</ul>
        <p class="facts">{{FACTS}}</p>
        <div class="sub">Još na stranici rezultata</div>
        <div class="chips">{{FEATURES}}</div>
      </div>
    </div>
    <p class="note">{{INTENT}}</p>
  </section>

  <section class="sec">
    <h2>Mapa i Google Business profil</h2>
    <p class="s">Rezultati na mapi stoje iznad organskih rezultata za ovu pretragu. Oni zavise od Business profila, ne od sajta.</p>
    <div class="two">
      <div class="card"><h3>Mapa trenutno</h3><p class="s">„{{KW}}”, {{LOC}}</p><ul class="strip" style="border:0;background:none">{{PACK}}</ul></div>
      <div class="card"><h3>Kako ovo čitati</h3><p class="s">Na mapu najviše utiču recenzije, ocena, kategorije i udaljenost od tražioca. Profili ispod su oni povezani sa svakim sajtom.</p>
        <p class="facts" style="margin:0 0 14px;border:0;padding:0;color:var(--ink)">{{PACK_FACT}}</p>
        <div class="legend" style="margin:0">{{LEGEND}}</div></div>
    </div>
    <div class="gbp">{{GBP}}</div>
  </section>

  <section class="sec">
    <h2>Gde su razlike</h2>
    <p class="s">Sve provere, poređane po tome koliko je konkurenata ispred. Razlika koju imaju svi konkurenti je jači dokaz od posebnosti jednog. Ovo su razlike, ne dokaz zašto Google neki sajt rangira više.</p>
    <div class="ev">
      <div class="evc e-all"><header><h3>Svi konkurenti su ispred</h3><b>{{N_ALL}}</b></header><p>Počni odavde.</p><ul>{{EV_ALL}}</ul></div>
      <div class="evc e-most"><header><h3>Većina konkurenata je ispred</h3><b>{{N_MOST}}</b></header><p>Vredi pogledati.</p><ul>{{EV_MOST}}</ul></div>
      <div class="evc e-lead"><header><h3>Ti si ispred svih</h3><b>{{N_LEAD}}</b></header><p>Razlika nije ovde. Ne troši vreme na ovo.</p><ul>{{EV_LEAD}}</ul></div>
    </div>
  </section>

  <section class="sec">
    <h2>Sve provere</h2>
    <p class="s">Ti naspram svakog konkurenta. Narandžaste vrednosti su bolje od tvojih.</p>
    <div class="legend" style="margin:0 0 16px">{{LEGEND}}</div>
    <div class="areas">{{AREAS}}</div>
  </section>

  <section class="sec">
    <h2>Linkovi i AI odgovori</h2>
    <p class="s">Sajtovi koji linkuju na sve konkurente, a ne na tebe, i koliko često Google AI odgovori pominju svaki sajt.</p>
    <div class="two">
      <div class="card">
        <h3>Zajednički linkovi koji ti nedostaju</h3><p class="s">Sajtovi koji linkuju na sve konkurente, a ne na tebe</p>
        <div class="big">{{GAP_TOTAL}}</div>
        <ul class="gap">{{GAP}}</ul>
      </div>
      <div class="card">
        <h3>Vidljivost u AI odgovorima</h3><p class="s">Google AI odgovori koji pominju svaki sajt</p>
        <ul class="bars">{{AIO}}</ul>
        <div class="gpt">{{GPT}}</div>
      </div>
    </div>
    <div class="card" style="margin-top:18px">
      <h3>Reči iz naslova koje koriste bar dva konkurenta, a ti ne</h3>
      <div class="topics">{{TOPICS}}</div>
    </div>
  </section>

  <section class="sec">
    <h2>Plan</h2>
    <p class="s">Poređano po tome šta će najverovatnije prvo dati rezultat. Preuzmi strategiju, nikad sadržaj.</p>
    <div class="prog"><span>{{NSTEPS}} koraka u planu</span></div>
    <ol class="plan">{{MOVES}}</ol>
  </section>

  <div class="limits">
    <div><h3>Šta {{PRODUCT}} ne vidi</h3><ul>
      <li>Googleove podatke o klikovima i ponašanju korisnika, najveći faktor rangiranja koji niko van Googlea ne može da izmeri.</li>
      <li>Koliko je svaka firma udaljena od tražioca, što je veoma važno za mapu.</li>
      <li>Celu mrežu internih linkova (proverava se samo stranica koja se rangira i naslovna).</li>
      <li>Pozicije ključnih reči su DataForSEO sačuvani nacionalni rezultati. Živi rezultati se menjaju po gradu i po danu.</li>
    </ul></div>
  </div>
</div>
</body>
</html>`;
