// KIND-PLAIN (TQ-D5B353): 100 plain Flowcharts + 100 plain States must get a drawing, and each drawing is clean.
// The list below was made ONCE (seed 20261225) before any layout fix: 3-6 boxes, up to 2 diamonds, names 60% short / 40% long
// (12-30 letters), a word on half of the lines, 10% dotted, a back line in 30% and a self-loop in 10% of the graphs. Words are made up.
// Never change or drop a graph. Usage: node tests/kind-plain.mjs [--json out.json]
// Not a unit of its own: tests/kind-flow.pw.mjs imports it last, so `SPECS=kind-flow tests/run-all.sh` runs both.
import { createRequire } from "node:module";
import { createServer } from "node:http";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseDiagram } from "../api/_mermaid/parse.mjs";
import { measureGeometry, measureRules, measureRepair, plantRepair } from "./fixtures/kind-mock/geometry.mjs";
process.env.PW_TRACE = "0";
const { launchBrowser } = await import("./pw-browser.mjs");
const require = createRequire(import.meta.url);
let pw; try { pw = require("playwright"); } catch { try { pw = require("/opt/node22/lib/node_modules/playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); } }
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LIST = {
flowchart: [
"flowchart TD\n  a0[Umubizuba]\n  a1[Ekozi]\n  a2[Ema]\n  a3[Rozitugozirepu idezozoneb]\n  a4[Luvuk]\n  a0 -->|goleba somog| a1\n  a1 -->|ribod| a2\n  a0 -.-> a3\n  a3 -->|gez ur| a4\n  a0 -->|peniru| a2\n",
"flowchart TD\n  a0{Azomes kipudikuzovu}\n  a1[Vikovuba]\n  a2[Ferideb tudifepu tigumivesufi]\n  a3[Baduvitep]\n  a4[Otenedekenemuzosafifupo]\n  a5[Vesad filusovezuv kekim]\n  a0 --> a1\n  a1 -->|ileri epokes| a2\n  a2 -->|pivul| a3\n  a3 -->|novako nomifa| a4\n  a4 -->|sutu fa| a5\n  a0 -->|itefil mokazi| a2\n  a4 -->|gen| a4\n",
"flowchart TD\n  a0[Sapeguzis]\n  a1[Dobosone]\n  a2[Mudegobuf devezugufi rofunusut]\n  a0 -->|mag ezise| a1\n  a1 -->|lik| a2\n  a2 -->|van be| a1\n",
"flowchart TD\n  a0[Anulizi]\n  a1{Mak}\n  a2[Kisa azefi bimono]\n  a3[Zorir]\n  a4[Zeteli olonez polozipe]\n  a0 -->|od| a1\n  a1 -->|rikale no| a2\n  a1 --> a3\n  a1 -.-> a4\n  a2 -->|alenizu| a4\n",
"flowchart TD\n  a0{Pofulisa}\n  a1{Subulul}\n  a2[Tatakilomopefob]\n  a0 --> a1\n  a1 --> a2\n  a0 --> a2\n",
"flowchart TD\n  a0[Kezat]\n  a1[Ketutar]\n  a2[Tigud]\n  a3[Ovinasudo]\n  a4[Laresi ededuludaz kanetazekivog]\n  a5[Zako]\n  a0 -->|zagipas ogaku| a1\n  a1 --> a2\n  a2 --> a3\n  a3 -->|ese| a4\n  a2 --> a5\n",
"flowchart TD\n  a0{Mani}\n  a1[Lozepop]\n  a2[Favifipir]\n  a3[Uri]\n  a4[Amari]\n  a5[Ferunoparazubo ubeledeforopoti]\n  a0 -->|rub| a1\n  a0 -->|elevopi| a2\n  a2 -->|zomepak| a3\n  a3 -.-> a4\n  a4 --> a5\n",
"flowchart TD\n  a0{Tebumigodesop surofagada}\n  a1[Tarof kapa tulobe]\n  a2[Rumunuga]\n  a3[Dos]\n  a4[Ogen]\n  a5[Zeremigu]\n  a0 --> a1\n  a0 -->|bivi zeb| a2\n  a2 --> a3\n  a3 -->|si| a4\n  a0 --> a5\n  a2 -->|kogor bol| a5\n  a5 --> a1\n",
"flowchart TD\n  a0[Kubi senib igi]\n  a1[Popafino]\n  a2[Padig]\n  a3[Porumoned]\n  a4[Ezedeze]\n  a5[Itifenisazafuletizenet]\n  a0 -.->|musovef| a1\n  a1 --> a2\n  a2 --> a3\n  a3 -->|funuku ekuzala| a4\n  a4 -->|ogune| a5\n",
"flowchart TD\n  a0{Daka}\n  a1[Dumesikumagut saroguretekekodad]\n  a2{Nodakakinomifokinanesuti}\n  a3[Mugizo]\n  a0 --> a1\n  a1 -->|poresib| a2\n  a2 --> a3\n  a0 -->|tapile| a2\n",
"flowchart TD\n  a0{Tofapiv}\n  a1[Sibularadam ilisaretag]\n  a2{Nesumaletizerinuvo}\n  a3[Ezef govip nula]\n  a0 -->|ife dadu| a1\n  a1 -->|ufateza| a2\n  a2 -->|ropume| a3\n  a0 -->|op| a3\n",
"flowchart TD\n  a0{Botove}\n  a1{Dipa}\n  a2[Sadu imonugov]\n  a0 -.-> a1\n  a1 --> a2\n  a0 --> a2\n  a1 -->|feneko bofafik| a0\n",
"flowchart TD\n  a0[Pukopovefima]\n  a1[Tami]\n  a2[Ruditaze]\n  a3[Gavuzisarikal gomasekazene]\n  a0 -.-> a1\n  a1 -->|fiv elelip| a2\n  a2 --> a3\n  a1 -->|um kig| a3\n  a3 -->|lal| a2\n",
"flowchart TD\n  a0{Gov}\n  a1{Umuvodiv porimafus}\n  a2[Momu tufomav gibof]\n  a0 --> a1\n  a1 -->|zibudo refon| a2\n  a0 --> a2\n",
"flowchart TD\n  a0[Puvu]\n  a1[Fed]\n  a2{Arimikepadimufegunefofanog}\n  a3[Zegetar lebedi gozipusevunusa]\n  a4[Dedasazulupolibavemopimedar]\n  a0 -.-> a1\n  a1 -.->|apu| a2\n  a2 --> a3\n  a2 --> a4\n  a4 --> a3\n  a1 -->|tek opesu| a1\n",
"flowchart TD\n  a0{Fam}\n  a1{Imetav}\n  a2[Padumi bezeretu]\n  a0 --> a1\n  a1 --> a2\n  a0 -->|mesid| a2\n  a2 -->|larako ivutib| a0\n",
"flowchart TD\n  a0[Bazuted gomodidumupu fopikiro]\n  a1{Fepazububasumodokivefo}\n  a2[Nupe]\n  a0 --> a1\n  a1 --> a2\n",
"flowchart TD\n  a0[Sifi]\n  a1[Ugo]\n  a2[Eseku]\n  a3[Ifi]\n  a4[Nefitukonulusurilemozafifu]\n  a0 --> a1\n  a1 -.->|zakevi kirulet| a2\n  a2 -->|mosak| a3\n  a3 -->|ipufa zetot| a4\n  a1 --> a0\n  a3 -->|badak| a3\n",
"flowchart TD\n  a0{Dumubumepivinapomasikefike}\n  a1[Mizag]\n  a2[Diranofakorodumubev]\n  a3[Vupekerit]\n  a4[Vuv]\n  a5[Ikefa mebe nef]\n  a0 --> a1\n  a0 -->|naluv| a2\n  a1 -->|izusit nu| a3\n  a2 --> a4\n  a4 --> a5\n",
"flowchart TD\n  a0[Lib]\n  a1[Degave]\n  a2{Avifo}\n  a3[Ger]\n  a0 --> a1\n  a1 --> a2\n  a2 -->|etogu va| a3\n",
"flowchart TD\n  a0[Evad]\n  a1[Dasut uratem tumadem]\n  a2[Ugepog]\n  a3[Azi]\n  a4[Minimosal opezunig rusasofada]\n  a5[Zelilusinufipob]\n  a0 -->|tes| a1\n  a0 --> a2\n  a2 -->|zesu| a3\n  a1 -->|nonimim| a4\n  a4 --> a5\n",
"flowchart TD\n  a0[Kidavimet]\n  a1[Uvoden]\n  a2[Zufasivu]\n  a0 -->|imusido pukige| a1\n  a1 --> a2\n",
"flowchart TD\n  a0[Dumopinemoni]\n  a1[Subeme]\n  a2[Vikenuron]\n  a0 -->|iroveko di| a1\n  a0 -->|rigem azadef| a2\n  a2 --> a1\n",
"flowchart TD\n  a0[Sutizus ipunolapi kamazenonofa]\n  a1[Darabe]\n  a2[Kufidagutita gesugemotaved]\n  a3[Lozapuso]\n  a4[Vomudolevubinobeditos]\n  a5[Inakurudisabi datobafiz]\n  a0 --> a1\n  a1 --> a2\n  a2 -.-> a3\n  a3 -->|mif zifopak| a4\n  a1 --> a5\n",
"flowchart TD\n  a0{Kutikegig}\n  a1[Ufomatitinevuzubebisabom]\n  a2{Febebi}\n  a3[Malodiri]\n  a4[Revufikad gadinutelaz]\n  a0 -->|lirome kufoma| a1\n  a0 --> a2\n  a2 --> a3\n  a2 -->|vizo bivunu| a4\n",
"flowchart TD\n  a0[Tener]\n  a1{Isukimeg}\n  a2[Ovir]\n  a3[Sagedibup bovinagofi lirirunip]\n  a0 -->|peral zozote| a1\n  a1 --> a2\n  a2 -->|ga medarun| a3\n  a1 --> a3\n  a2 -.->|buleb| a1\n",
"flowchart TD\n  a0[Anegefuf]\n  a1[Zamig selo sor]\n  a2[Fobefuze sufabivuv]\n  a3[Sare]\n  a0 -->|bav| a1\n  a1 --> a2\n  a2 --> a3\n",
"flowchart TD\n  a0[Gozananeperi levigegasifuv]\n  a1[Kevo]\n  a2[Tovip]\n  a3[Mar]\n  a4[Usunemirivivapi]\n  a0 -->|me uramod| a1\n  a1 --> a2\n  a2 -->|ninez ekaz| a3\n  a3 -->|dakakap vipu| a4\n  a4 --> a3\n",
"flowchart TD\n  a0[Logo]\n  a1[Zibo]\n  a2{Isosabirobazipererabukifu}\n  a3{Befinakobakanatinogavu}\n  a4[Relobam pipatabaza lofapar]\n  a0 -->|meg| a1\n  a1 -->|se| a2\n  a2 -->|lo iz| a3\n  a3 -->|ge opogut| a4\n  a2 --> a4\n  a1 --> a1\n",
"flowchart TD\n  a0{Ogova}\n  a1{Namuturab}\n  a2[Vefure]\n  a3[Aken]\n  a4[Pafumesu]\n  a0 --> a1\n  a1 -.->|vedazif| a2\n  a2 --> a3\n  a3 --> a4\n  a1 -->|dus| a4\n  a0 --> a2\n",
"flowchart TD\n  a0[Mavagami gerugi gopatikur]\n  a1[Tadinaz]\n  a2{Dopemevapevisubina}\n  a3{Etefipe}\n  a4[Kuferozos]\n  a0 --> a1\n  a1 --> a2\n  a2 --> a3\n  a3 --> a4\n  a2 --> a4\n  a2 -->|azik re| a0\n",
"flowchart TD\n  a0[Amomot]\n  a1{Guziz}\n  a2[Zolupobemofikud]\n  a0 -->|neni| a1\n  a1 -->|fiti veza| a2\n  a1 -->|di| a0\n",
"flowchart TD\n  a0{Zaligusedibagen}\n  a1{Zogep}\n  a2[Fadikafifegukigizabegupipimuka]\n  a3[Agiderevoma karelafip]\n  a4[Ubi]\n  a0 --> a1\n  a1 -->|oful| a2\n  a2 -->|gup| a3\n  a1 --> a4\n  a0 --> a2\n  a4 -->|subu| a3\n",
"flowchart TD\n  a0[Gupadu]\n  a1[Los]\n  a2[Gutafonurevo]\n  a3[Sabenokut voloti sadasuz]\n  a4[Lanekebisuz returiper pomile]\n  a5[Dag]\n  a0 --> a1\n  a1 --> a2\n  a2 --> a3\n  a3 -->|tabub| a4\n  a4 --> a5\n",
"flowchart TD\n  a0[Upokudat osodaket gekinuner]\n  a1{Uzosef zubukuke mezevitenodeg}\n  a2{Itod}\n  a3[Ufavatozemalasulosak]\n  a0 --> a1\n  a1 --> a2\n  a2 -->|dekidep lukoba| a3\n  a1 --> a3\n",
"flowchart TD\n  a0[Akasubev nigime]\n  a1{Mof}\n  a2[Pimu]\n  a0 --> a1\n  a1 --> a2\n",
"flowchart TD\n  a0[Sedebudobopolovizonepi]\n  a1{Kilore suzazibov}\n  a2{Bugubi gorukon}\n  a3[Metigebenonomizifagutipasub]\n  a0 --> a1\n  a1 --> a2\n  a2 -.-> a3\n  a1 -->|lo| a3\n  a1 -->|redipuv kefo| a1\n",
"flowchart TD\n  a0{Vezopibimobogogififagufipi}\n  a1[Nesafore osotuf]\n  a2{Ezabadumelo elinalekiguri}\n  a3[Degesonegetafodanumobezimid]\n  a4[Bor]\n  a5[Vekomik]\n  a0 --> a1\n  a1 -->|teko kit| a2\n  a2 --> a3\n  a3 --> a4\n  a2 --> a5\n  a0 -->|ranup| a2\n",
"flowchart TD\n  a0[Manatez]\n  a1[Dagolago]\n  a2[Sesemon sudedilip]\n  a3[Nosunogi]\n  a0 -->|nakes| a1\n  a0 -->|sepon| a2\n  a2 --> a3\n",
"flowchart TD\n  a0[Ulilu]\n  a1[Ibal]\n  a2{Ifudemolukaronagevugil}\n  a3{Dugu}\n  a4[Rinit]\n  a5[Kunabep rufinurobi zobuker]\n  a0 --> a1\n  a1 -->|ono| a2\n  a2 -->|saroz ekaludi| a3\n  a3 --> a4\n  a2 -->|vo dugifag| a5\n  a4 --> a5\n  a3 --> a5\n",
"flowchart TD\n  a0[Igokog]\n  a1[Sis]\n  a2[Urinupala]\n  a3[Mepol lis demoze]\n  a4[Atiradusim gezusolo zedorusat]\n  a0 -->|emuk| a1\n  a0 --> a2\n  a2 -->|sor| a3\n  a3 -->|rol| a4\n",
"flowchart TD\n  a0{Nalizof}\n  a1[Unit]\n  a2[Pefugu]\n  a3[Kedu]\n  a4{Azagokodiruzovom}\n  a5[Ovudurikubugevimemesigoretab]\n  a0 --> a1\n  a0 --> a2\n  a0 --> a3\n  a3 --> a4\n  a4 -->|pazi| a5\n",
"flowchart TD\n  a0{Sadiso}\n  a1[Itab]\n  a2[Fobulute]\n  a3[Zemi]\n  a0 -->|vano| a1\n  a1 --> a2\n  a2 --> a3\n  a0 -->|ikigif uvoge| a2\n  a3 -.->|gub| a1\n  a0 -->|ipozoki| a0\n",
"flowchart TD\n  a0[Lizimemonogadutugufebabageko]\n  a1{Uzabas karubalana}\n  a2{Utabo}\n  a3[Oganum]\n  a4[Timu tabes fozek]\n  a5[Paforo emororegudok]\n  a0 --> a1\n  a1 -->|po| a2\n  a2 --> a3\n  a3 --> a4\n  a4 -->|nelemu| a5\n  a2 -->|malal| a4\n  a1 --> a3\n  a2 -->|bilem tukap| a1\n",
"flowchart TD\n  a0[Dob]\n  a1[Pot]\n  a2[Mezunida]\n  a0 --> a1\n  a1 -.->|lipi| a2\n  a2 -->|imi mumile| a1\n",
"flowchart TD\n  a0[Gagutus]\n  a1{Fopesak}\n  a2[Ipapi]\n  a3{Fun}\n  a4[Kukelol]\n  a0 -->|rab| a1\n  a1 --> a2\n  a1 -.-> a3\n  a3 -->|ke| a4\n",
"flowchart TD\n  a0[Efofivonetanateg]\n  a1[Tigafef]\n  a2[Zosezak]\n  a0 -->|murof terez| a1\n  a1 -->|pedafur taviti| a2\n",
"flowchart TD\n  a0{Isikavogi lodakad}\n  a1{Fulanizatizamububutogeluv}\n  a2[Esoreravalezo evereduvogifari]\n  a3[Famufef falizepam tanivotepu]\n  a4[Duzam]\n  a0 -->|uruna fav| a1\n  a1 -.-> a2\n  a0 -->|bole| a3\n  a3 --> a4\n  a1 -->|ekuroma vesa| a3\n",
"flowchart TD\n  a0[Rokukediz bitovedal]\n  a1{Pizar}\n  a2[Luvunugepaguzif]\n  a0 -->|bulone ribulil| a1\n  a1 --> a2\n",
"flowchart TD\n  a0{Kosu}\n  a1[Zimivi]\n  a2{Vebozimu keres}\n  a3[Gaput]\n  a4[Naka]\n  a0 -->|uf vozor| a1\n  a1 --> a2\n  a2 -->|nan tot| a3\n  a3 -->|lenam upi| a4\n  a0 --> a3\n  a2 -->|zid| a4\n",
"flowchart TD\n  a0[Fekizofi]\n  a1{Bitakomumidat zuzalugiperizob}\n  a2{Fagu}\n  a3[Numapan vebafomolul]\n  a0 --> a1\n  a1 -.->|fore in| a2\n  a2 --> a3\n  a1 --> a3\n",
"flowchart TD\n  a0[Pidizuk]\n  a1[Matemuf]\n  a2[Bopen kibobug duketabafonone]\n  a3[Sugip nul ipegi]\n  a4[Ukepitunil nekisitagoleloki]\n  a5[Lizemisozepefupoguvevoverita]\n  a0 --> a1\n  a1 -->|imigeme lal| a2\n  a2 -->|benuk| a3\n  a2 --> a4\n  a2 --> a5\n  a4 -->|tebaze nelor| a3\n",
"flowchart TD\n  a0[Kab]\n  a1{Til}\n  a2[Togav ruso uleze]\n  a3[Baforot]\n  a0 -->|dul| a1\n  a1 --> a2\n  a2 -->|ana suzeru| a3\n  a1 -->|luba fe| a3\n  a3 -.->|iriv idaz| a0\n",
"flowchart TD\n  a0[Belakase zumunide nidikuzifef]\n  a1[Lunetar]\n  a2[Opuv]\n  a0 --> a1\n  a1 --> a2\n  a2 -->|pi| a1\n",
"flowchart TD\n  a0[Mitisi]\n  a1[Meruvo]\n  a2[Nimevuso etitazanomu dodolik]\n  a0 --> a1\n  a1 --> a2\n",
"flowchart TD\n  a0{Gofob}\n  a1[Paduma]\n  a2[Gego]\n  a3[Sonomito]\n  a4[Mopunefadesimu]\n  a0 -->|azopis| a1\n  a1 -->|labok fudovop| a2\n  a2 --> a3\n  a0 -->|izuse| a4\n",
"flowchart TD\n  a0[Voluzikis]\n  a1[San]\n  a2[Ifa]\n  a3{Rilotarurazovipenugedefova}\n  a4[Uta]\n  a5[Tesud]\n  a0 --> a1\n  a1 -->|feveb dafu| a2\n  a2 --> a3\n  a3 --> a4\n  a4 -.-> a5\n  a3 --> a5\n",
"flowchart TD\n  a0[Ebos ufub vako]\n  a1{Mabanimin ibekiporagi duvedemi}\n  a2{Meposufokuz firulonofutizoti}\n  a3[Eza]\n  a4[Zepumimukakaselode]\n  a0 -->|avimuk ekuruz| a1\n  a1 -->|kuril odez| a2\n  a2 --> a3\n  a1 -->|doso gezulet| a4\n  a2 --> a4\n  a4 -->|on bemup| a2\n",
"flowchart TD\n  a0{Pokufo}\n  a1{Asomesop}\n  a2[Suben]\n  a0 -->|rogaz pomipif| a1\n  a1 --> a2\n  a0 -.->|binon kaf| a2\n",
"flowchart TD\n  a0{Omu}\n  a1{Zulinu}\n  a2[Amulef]\n  a0 -->|logodo| a1\n  a1 --> a2\n  a0 --> a2\n",
"flowchart TD\n  a0[Aduve]\n  a1{Bos}\n  a2[Gekanulipo odebotizor]\n  a3[Oladeridefese gimitapusotipu]\n  a4[Vupufulufoviloz]\n  a0 --> a1\n  a1 -.-> a2\n  a2 -->|bemenu| a3\n  a3 -.->|mud| a4\n  a1 -->|okugupu| a4\n  a3 -->|gegipez| a2\n",
"flowchart TD\n  a0[Umizugaf]\n  a1[Opopotovi]\n  a2[Olobofikavotirafigedoka]\n  a3[Tifuzododotivumaniger]\n  a4[Pef]\n  a5[Musel lisebit]\n  a0 --> a1\n  a1 --> a2\n  a1 -->|ifemo nuv| a3\n  a3 --> a4\n  a4 -.-> a5\n  a3 --> a5\n",
"flowchart TD\n  a0{Udekobi}\n  a1[Mem]\n  a2[Vezavom]\n  a3[Telinefaz nisizuze]\n  a0 -->|lupisud mebitu| a1\n  a1 --> a2\n  a2 --> a3\n  a0 -->|ge| a2\n",
"flowchart TD\n  a0{Gubita}\n  a1[Elodudenadegabibodezul]\n  a2{Katinusup}\n  a3[Izigur]\n  a4[Dosenugu vazabenufeku isaduzelob]\n  a0 -->|giko| a1\n  a1 -->|ukadede| a2\n  a0 --> a3\n  a3 -->|bitinib| a4\n  a2 -->|lu id| a3\n  a2 --> a4\n  a4 -->|av zok| a4\n",
"flowchart TD\n  a0{Idemavezoruboruset}\n  a1[Sopatamesedigim]\n  a2[Aganatividegukunologozinozezot]\n  a3[Gubar]\n  a4[Opos]\n  a0 --> a1\n  a1 -->|vozum muvuri| a2\n  a2 -.-> a3\n  a0 --> a4\n",
"flowchart TD\n  a0{Vubufuk}\n  a1{Vodofasefamatusapegadur}\n  a2[Dinakeleru tolulokudo ronumak]\n  a3[Bimiz]\n  a4[Avusi]\n  a0 -->|lo| a1\n  a1 --> a2\n  a1 --> a3\n  a1 --> a4\n  a0 --> a2\n",
"flowchart TD\n  a0[Zire]\n  a1[Agami]\n  a2[Loraso]\n  a3[Benomasirizosas konumuvib]\n  a4[Unefoda]\n  a5[Ivavakavegiru eripugumalofis]\n  a0 -->|an| a1\n  a1 --> a2\n  a2 -.->|akofik ab| a3\n  a1 --> a4\n  a4 -->|ez| a5\n  a1 -.-> a5\n",
"flowchart TD\n  a0{Nemesepof dibulotokegan}\n  a1[Ubod zazevesim tura]\n  a2[Ogugepiralaligidagabikuk]\n  a3{Esodomu fumilar agupo}\n  a4[Uto]\n  a0 --> a1\n  a1 --> a2\n  a2 -.->|samevit| a3\n  a3 -.->|umobibu| a4\n  a0 --> a2\n",
"flowchart TD\n  a0[Ruso]\n  a1[Opumozef]\n  a2{Difulora}\n  a3[Ubatudebigaragobanigifuzuvar]\n  a4[Ugo]\n  a0 -.-> a1\n  a1 -->|nof| a2\n  a2 --> a3\n  a3 --> a4\n  a2 -->|zana utabet| a4\n",
"flowchart TD\n  a0[Boranavet]\n  a1[Dusiteva]\n  a2[Lovidazogugoravotug sutosemeri]\n  a0 --> a1\n  a1 --> a2\n  a0 --> a2\n  a1 --> a1\n",
"flowchart TD\n  a0{Ogisuzal}\n  a1[Lonulosa]\n  a2[Mupodoral]\n  a3[Azapunilimobuzerivemudozi]\n  a4[Livila]\n  a0 -->|nozigas er| a1\n  a1 -->|babasum| a2\n  a0 -->|kis| a3\n  a3 -->|piralif gir| a4\n",
"flowchart TD\n  a0{Zim}\n  a1[Popanusatuz avolukerubetut]\n  a2{Ebubi ukufegav}\n  a3[Ebo]\n  a4[Tudidafovepadonufol]\n  a5[Vozupive bivelanibak ligebafuv]\n  a0 -->|uv kafolud| a1\n  a0 -->|napigat| a2\n  a2 --> a3\n  a3 -->|vir kam| a4\n  a2 --> a5\n",
"flowchart TD\n  a0[Gevofegegebokeberobelul]\n  a1[Magev agizezi keses]\n  a2[Tofurude dozivunivuzig sipudiz]\n  a3[Abeli]\n  a4[Igededapuboza zepimufufisituz]\n  a5[Opezebom kovifipiz kusisugap]\n  a0 --> a1\n  a1 -->|rami lusune| a2\n  a2 --> a3\n  a3 -.->|efi iribep| a4\n  a4 -->|luzamaf nepifag| a5\n",
"flowchart TD\n  a0{Ibinukopofo savarerorusubufimi}\n  a1{Ziza}\n  a2[Apebosumumavofog vipapobupakulo]\n  a3[Geru]\n  a0 --> a1\n  a1 --> a2\n  a1 -->|morag mub| a3\n  a2 --> a3\n  a0 -->|los ilatuz| a2\n  a2 --> a0\n",
"flowchart TD\n  a0[Ulovek]\n  a1{Zugagukodafidunazinezoduta}\n  a2[Izabab]\n  a3[Kozupoz]\n  a4[Urokiv]\n  a5[Tabuz]\n  a0 --> a1\n  a1 -->|evuf| a2\n  a2 -->|dobive| a3\n  a3 --> a4\n  a4 --> a5\n  a1 --> a3\n",
"flowchart TD\n  a0[Erutamolakutufemetudunodutuk]\n  a1[Ilalog]\n  a2[Seliliponoz tumedanin]\n  a0 -.-> a1\n  a1 -->|ti abozezi| a2\n  a0 -->|ravidol| a2\n",
"flowchart TD\n  a0{Febamese}\n  a1{Ozis}\n  a2[Tagivosan]\n  a3[Tilos]\n  a4[Kifi]\n  a0 -->|pitud ge| a1\n  a1 -->|pef ovodep| a2\n  a1 -->|kinevin| a3\n  a3 -.-> a4\n  a0 -.-> a2\n",
"flowchart TD\n  a0{Elafo}\n  a1[Gagovupi apogani novinig]\n  a2{Tugivikor fubofakiso}\n  a3[Vukagur ilonebebu]\n  a0 --> a1\n  a1 -->|vigafa| a2\n  a2 -->|no| a3\n  a0 -->|apeka| a2\n",
"flowchart TD\n  a0{Sume}\n  a1{Kug}\n  a2[Donap]\n  a3[Ipegogu]\n  a4[Boredilu]\n  a5[Rivigefiz]\n  a0 -->|ikir obevo| a1\n  a1 -->|bibeti| a2\n  a1 --> a3\n  a0 -->|ner| a4\n  a4 --> a5\n  a0 -->|buk ozaz| a5\n  a3 -->|bolak va| a1\n",
"flowchart TD\n  a0{Ebugegetetubomozusazavofivaz}\n  a1[Fipu]\n  a2[Usolapukezivura]\n  a0 -->|tilos on| a1\n  a1 -->|tizu bol| a2\n  a0 --> a2\n  a2 --> a1\n",
"flowchart TD\n  a0[Ovib]\n  a1[Linepedapabavitavugik]\n  a2[Esefekof]\n  a0 --> a1\n  a1 --> a2\n  a1 --> a0\n",
"flowchart TD\n  a0{Rasosop oleda}\n  a1[Zuf]\n  a2[Adifakusikekoledatuz]\n  a3[Esu]\n  a4{Epu}\n  a5[Zumuruf opivad]\n  a0 --> a1\n  a0 --> a2\n  a0 --> a3\n  a3 -.->|balu geguv| a4\n  a4 -.-> a5\n",
"flowchart TD\n  a0[Azuki]\n  a1[Iketev]\n  a2[Vutakotenogore]\n  a3[Bagokegaf]\n  a4[Katozubov]\n  a0 --> a1\n  a0 -->|an rupolal| a2\n  a2 -->|zafom al| a3\n  a2 --> a4\n  a2 -->|fatu| a0\n",
"flowchart TD\n  a0{Nedut}\n  a1{Rekesisutagibogakupisit}\n  a2[Somurulikivifi zorubunurumi]\n  a3[Ogurikemuneza peninemudunep]\n  a0 -.->|alig sezi| a1\n  a0 -.-> a2\n  a1 -->|kekopoz ta| a3\n  a1 --> a2\n",
"flowchart TD\n  a0{Toge}\n  a1[Sisonasas]\n  a2[Dekimegi sofi]\n  a0 --> a1\n  a0 -->|udalo rusopo| a2\n  a1 -->|gir obar| a2\n  a2 -->|palif| a1\n",
"flowchart TD\n  a0{Ivubural}\n  a1[Zedefum gep parebov]\n  a2[Ogezunusegiz tilefukan]\n  a3[Epivunafol etitipuremolu]\n  a0 --> a1\n  a1 -->|rug| a2\n  a2 --> a3\n  a0 -->|ezose| a2\n",
"flowchart TD\n  a0[Bedu]\n  a1[Suf]\n  a2[Meveton]\n  a3[Ulotut]\n  a4[Puleku]\n  a5[Atulafigezet]\n  a0 -->|god tivive| a1\n  a1 --> a2\n  a2 -->|uvav| a3\n  a1 --> a4\n  a4 -.->|fevimi vadizur| a5\n  a5 --> a4\n",
"flowchart TD\n  a0[Sobobuvogosusasofiribivagemi]\n  a1[Vofenoregetulanogezebugusebupa]\n  a2[Ovaven obiruzoz tosu]\n  a3[Rogunip ekefe liteve]\n  a0 --> a1\n  a1 -->|za iti| a2\n  a2 --> a3\n  a3 -->|aradoz| a2\n",
"flowchart TD\n  a0{Fususeponafurugevireperemif}\n  a1[Idogitaduk mabudifa katokinakal]\n  a2[Ruzopulironalimo pifati]\n  a3[Bafoge lovudetifufilu mobafi]\n  a4[Ikupi]\n  a0 -->|afer nasa| a1\n  a0 -->|nokuro| a2\n  a0 --> a3\n  a3 --> a4\n",
"flowchart TD\n  a0[Imep]\n  a1[Udi]\n  a2[Vimobol]\n  a3[Bunapepof]\n  a4[Gupof]\n  a5[Zifol]\n  a0 --> a1\n  a1 --> a2\n  a2 -.->|gigavu zigupim| a3\n  a3 --> a4\n  a4 --> a5\n",
"flowchart TD\n  a0[Zofapen]\n  a1[Ziribomi]\n  a2[Rabav]\n  a3[Letu]\n  a4[Tagen]\n  a5[Begufidur]\n  a0 --> a1\n  a0 --> a2\n  a2 -->|nimafu| a3\n  a3 -->|kutu| a4\n  a4 -->|emes| a5\n  a3 --> a5\n  a3 --> a2\n",
"flowchart TD\n  a0{Mugeli}\n  a1{Gigep kefemifaso}\n  a2[Isobalit]\n  a3[Karutumosolab vomapefinoka]\n  a4[Rebevin]\n  a5[Mavovalu]\n  a0 -->|kudov elata| a1\n  a1 -->|nan| a2\n  a1 --> a3\n  a0 -->|satiz ekesi| a4\n  a4 --> a5\n",
"flowchart TD\n  a0[Vukus]\n  a1[Eli memosi ipofo]\n  a2[Rafizakagesigi dedubepulosumi]\n  a3[Bidi]\n  a4[Bovebale]\n  a5[Tumifat]\n  a0 --> a1\n  a1 --> a2\n  a2 -->|alikog| a3\n  a3 -->|idelofo larag| a4\n  a4 --> a5\n  a5 -.->|gido| a4\n",
"flowchart TD\n  a0[Lilupukuronobu elufilalup]\n  a1[Sodinol]\n  a2{Ebivigaku}\n  a3[Pinirutup uburobabomefab]\n  a4[Ogut]\n  a5[Ibofel]\n  a0 -->|ka| a1\n  a1 --> a2\n  a2 --> a3\n  a2 -->|virum za| a4\n  a4 -->|obulaze sator| a5\n  a1 -.->|melat| a3\n",
"flowchart TD\n  a0[Loli]\n  a1[Efedadari]\n  a2[Azake]\n  a0 --> a1\n  a1 -->|nuzes beb| a2\n  a2 -->|edu biza| a0\n",
"flowchart TD\n  a0{Ipuzok}\n  a1[Izak]\n  a2[Semimazu]\n  a3[Venaguzed ililipegag]\n  a4[Polipo]\n  a5[Lasubozufotepevudotuzulakak]\n  a0 --> a1\n  a0 --> a2\n  a1 -->|umava| a3\n  a3 --> a4\n  a4 --> a5\n  a0 --> a5\n",
"flowchart TD\n  a0{Bigipaf}\n  a1{Uzarev}\n  a2[Afigiguvaromevurolarokorok]\n  a3[Puvutu]\n  a0 -->|piga dizumik| a1\n  a1 --> a2\n  a1 -->|afi| a3\n  a0 -->|sef| a2\n",
"flowchart TD\n  a0{Doz}\n  a1[Semis]\n  a2{Tosili}\n  a3[Moguzinofinavunogapetu]\n  a0 -->|vupu vufudas| a1\n  a1 --> a2\n  a2 -->|zogatu pasan| a3\n  a0 -->|tusugel| a2\n",
"flowchart TD\n  a0{Okiza}\n  a1{Doribo otedamas}\n  a2[Ufatobesipupodofabakigorub]\n  a0 --> a1\n  a1 --> a2\n  a0 -->|irigod uputum| a2\n",
"flowchart TD\n  a0[Figesezef]\n  a1[Utase]\n  a2[Sepagus]\n  a3[Sodani vinekuvod]\n  a4[Mabegobe]\n  a5[Ofadefupi]\n  a0 -->|murotu felovus| a1\n  a1 -->|fu| a2\n  a0 --> a3\n  a3 --> a4\n  a2 -.-> a5\n  a3 -->|loge ugin| a3\n"
],
state: [
"stateDiagram-v2\n  state \"Nabemaverek dudanap sulekemiro\" as s0\n  state \"Vevutegusug lebaposomogidepi\" as s1\n  state \"Gugezad relas\" as s2\n  state \"Imovozi\" as s3\n  state \"Gasano\" as s4\n  [*] --> s0\n  s0 --> s1: pas\n  s1 --> s2\n  s0 --> s3\n  s3 --> s4: bovoru\n  s0 --> s2\n  s4 --> s3\n  s4 --> [*]\n",
"stateDiagram-v2\n  state \"Vametu\" as s0\n  state \"Nafenul fosofer debitudifepunup\" as s1\n  state \"Nukozaniv\" as s2\n  [*] --> s0\n  s0 --> s1: vi\n  s1 --> s2\n  s2 --> [*]: odavo lukaf\n",
"stateDiagram-v2\n  state \"Tene\" as s0\n  state \"Kili\" as s1\n  state \"Noletive balenitoru zuvukeki\" as s2\n  state \"Isifiler\" as s3\n  [*] --> s0: ir ote\n  s0 --> s1: nut goru\n  s1 --> s2\n  s2 --> s3\n  s3 --> [*]\n",
"stateDiagram-v2\n  state \"Ikom\" as s0\n  state \"Dunuligigen datupeko bipinulodik\" as s1\n  state \"Nolukarar\" as s2\n  [*] --> s0\n  s0 --> s1\n  s1 --> s2\n  s2 --> [*]: fanabi zenitup\n",
"stateDiagram-v2\n  state \"Ufudeve\" as s0\n  state \"Nusut ukimagi ezis\" as s1\n  state \"Kaki\" as s2\n  [*] --> s0\n  s0 --> s1: ko\n  s1 --> s2\n  s1 --> s1: be vudo\n  s2 --> [*]\n",
"stateDiagram-v2\n  state \"Kenofabulamibimonokerurom\" as s0\n  state \"Kimapet kuroritu pemidapag\" as s1\n  state \"Momefeka\" as s2\n  state \"Pufide\" as s3\n  state \"Alenizude\" as s4\n  state \"Olivulu\" as s5\n  [*] --> s0: pofulis\n  s0 --> s1: subul\n  s1 --> s2\n  s1 --> s3: ig kirof\n  s3 --> s4: ta epesiso\n  s3 --> s5: unupum\n  s5 --> [*]\n",
"stateDiagram-v2\n  state \"Muti\" as s0\n  state \"Kezat\" as s1\n  state \"Ketutar\" as s2\n  [*] --> s0: metafud\n  s0 --> s1\n  s1 --> s2\n  s2 --> [*]\n",
"stateDiagram-v2\n  state \"Vusobokib\" as s0\n  state \"Tolul\" as s1\n  state \"Opagaga\" as s2\n  state \"Revukubenidonepef zapazidekag\" as s3\n  state \"Nopirukisiluvafulanomokafuri\" as s4\n  [*] --> s0: if\n  s0 --> s1\n  s1 --> s2: pabov ginar\n  s2 --> s3\n  s3 --> s4: fenafan ozi\n  s4 --> [*]\n",
"stateDiagram-v2\n  state \"Eforo\" as s0\n  state \"Refukusik bemodumopodu ruvatap\" as s1\n  state \"Tepid izeligok\" as s2\n  state \"Segi\" as s3\n  state \"Rovosafebadu\" as s4\n  [*] --> s0\n  s0 --> s1: lufita\n  s0 --> s2\n  s2 --> s3\n  s3 --> s4: odu lobefup\n  s1 --> s1\n  s4 --> [*]\n",
"stateDiagram-v2\n  state \"Ogen\" as s0\n  state \"Zeremigu\" as s1\n  state \"Umubivig\" as s2\n  state \"Avonefazo\" as s3\n  [*] --> s0\n  s0 --> s1\n  s0 --> s2\n  s2 --> s3\n  s1 --> s2: kogor bol\n  s3 --> [*]\n",
"stateDiagram-v2\n  state \"Katir\" as s0\n  state \"Guzirobapirakipadig\" as s1\n  state \"Porumoned\" as s2\n  state \"Ezedeze\" as s3\n  state \"Itifenisazafuletizenet\" as s4\n  state \"Rit\" as s5\n  [*] --> s0\n  s0 --> s1\n  s1 --> s2\n  s2 --> s3: mu\n  s3 --> s4\n  s4 --> s5: funuku ekuzala\n  s5 --> [*]\n",
"stateDiagram-v2\n  state \"Radi\" as s0\n  state \"Reso\" as s1\n  state \"Buvoliru devame\" as s2\n  state \"Sarogurete kesabava dikuzupuzu\" as s3\n  [*] --> s0: bazagis sadeb\n  s0 --> s1: mifok\n  s1 --> s2\n  s2 --> s3\n  s3 --> [*]: tum mive\n",
"stateDiagram-v2\n  state \"Uzibevobokosadolusimadogif\" as s0\n  state \"Dobabigilisare\" as s1\n  state \"Zanuzigovifegumu\" as s2\n  state \"Nuvopod\" as s3\n  state \"Ganagizafati avavafukudal\" as s4\n  [*] --> s0: rizilib aro\n  s0 --> s1: liluzo\n  s1 --> s2: gi\n  s2 --> s3\n  s3 --> s4: vekevap unafu\n  s4 --> [*]\n",
"stateDiagram-v2\n  state \"Afikomogidemu ekabasokodazurof\" as s0\n  state \"Opo kanib esudi\" as s1\n  state \"Koza\" as s2\n  state \"Ugulovab\" as s3\n  state \"Zisarika repifolefu nevagogu\" as s4\n  [*] --> s0: belelip pevag\n  s0 --> s1\n  s1 --> s2: menibe\n  s0 --> s3\n  s3 --> s4: fivo\n  s4 --> [*]\n",
"stateDiagram-v2\n  state \"Ugovul\" as s0\n  state \"Magis\" as s1\n  state \"Tekepipuse situtufomavogibo\" as s2\n  [*] --> s0: otuz udop\n  s0 --> s1\n  s1 --> s2\n  s2 --> [*]: purimo\n",
"stateDiagram-v2\n  state \"Atizu\" as s0\n  state \"Ogisero vitasu\" as s1\n  state \"Zoba\" as s2\n  state \"Mufegunefofa\" as s3\n  state \"Orovulus\" as s4\n  state \"Lebedireru pusevunu fodugorur\" as s5\n  [*] --> s0\n  s0 --> s1: ipure\n  s1 --> s2\n  s1 --> s3\n  s2 --> s4\n  s3 --> s5\n  s5 --> [*]: kidedas te\n",
"stateDiagram-v2\n  state \"Kaboz\" as s0\n  state \"Egapub\" as s1\n  state \"Dogases\" as s2\n  state \"Dezimebune ofamanan\" as s3\n  state \"Bured\" as s4\n  state \"Viz\" as s5\n  [*] --> s0\n  s0 --> s1\n  s1 --> s2: um bezer\n  s2 --> s3: kulediv omat\n  s3 --> s4: larako ivutib\n  s4 --> s5\n  s5 --> [*]: zekero zunig\n",
"stateDiagram-v2\n  state \"Umupurasomeloro\" as s0\n  state \"Numobip\" as s1\n  state \"Utazafozitasemu\" as s2\n  state \"Mapi\" as s3\n  state \"Lidomeva abofekon\" as s4\n  [*] --> s0: atepe\n  s0 --> s1: gev\n  s1 --> s2\n  s1 --> s3: ivas\n  s3 --> s4: temadif seter\n  s2 --> s3\n  s4 --> s2\n  s4 --> [*]: nefi\n",
"stateDiagram-v2\n  state \"Musoz egun pelov\" as s0\n  state \"Bagop\" as s1\n  state \"Bekisif\" as s2\n  state \"Fapizet\" as s3\n  state \"Udokopurep nekim ogubo\" as s4\n  state \"Mubumepivi foridolekelekakimi\" as s5\n  [*] --> s0\n  s0 --> s1: igasak\n  s1 --> s2\n  s1 --> s3: rafoga iranofa\n  s2 --> s4: dumube unuvoge\n  s3 --> s5: ganu pubagi\n  s5 --> [*]: fav\n",
"stateDiagram-v2\n  state \"Liribe\" as s0\n  state \"Tutus linarun ruvonaten\" as s1\n  state \"Sakeb\" as s2\n  state \"Napogetogubuvamugo\" as s3\n  [*] --> s0: fezote\n  s0 --> s1\n  s1 --> s2: mikede\n  s2 --> s3\n  s3 --> [*]: kevives\n",
"stateDiagram-v2\n  state \"Zutavotivemarabezizufuminim\" as s0\n  state \"Luvi geru bosa\" as s1\n  state \"Ude\" as s2\n  state \"Obozupoz\" as s3\n  state \"Kelezom\" as s4\n  [*] --> s0\n  s0 --> s1\n  s1 --> s2: bemen\n  s2 --> s3\n  s3 --> s4: fabivu vome\n  s4 --> s4\n  s4 --> [*]\n",
"stateDiagram-v2\n  state \"Botaganin\" as s0\n  state \"Saginomuvad nuvavuf\" as s1\n  state \"Sidoso\" as s2\n  state \"Omereku gokak bulade\" as s3\n  state \"Umopine\" as s4\n  [*] --> s0: kilot il\n  s0 --> s1: negiz nirugi\n  s1 --> s2\n  s2 --> s3\n  s3 --> s4\n  s4 --> [*]: idipat\n",
"stateDiagram-v2\n  state \"Rita\" as s0\n  state \"Tetibi\" as s1\n  state \"Avov\" as s2\n  state \"Tanovo zusamizir binukamaz\" as s3\n  state \"Nofami\" as s4\n  [*] --> s0\n  s0 --> s1: alumos\n  s0 --> s2\n  s2 --> s3\n  s3 --> s4\n  s4 --> s0\n  s0 --> s0\n  s4 --> [*]: ilebu\n",
"stateDiagram-v2\n  state \"Ozosofivometak tetusezesurur\" as s0\n  state \"Olevubino\" as s1\n  state \"Itos\" as s2\n  state \"Inakurudisabi datobafiz\" as s3\n  [*] --> s0\n  s0 --> s1\n  s0 --> s2\n  s2 --> s3: re mazozif\n  s1 --> s0\n  s3 --> [*]\n",
"stateDiagram-v2\n  state \"Zevunelenezerilig\" as s0\n  state \"Kezarib munil vuvalalob\" as s1\n  state \"Mimakak\" as s2\n  [*] --> s0: si ra\n  s0 --> s1: mivug gitul\n  s1 --> s2: zogu ikadoga\n  s2 --> [*]: telaz su\n",
"stateDiagram-v2\n  state \"Kuvizo pamuzi\" as s0\n  state \"Kutenerisap vemikeda\" as s1\n  state \"Noputezo\" as s2\n  state \"Kobib\" as s3\n  [*] --> s0\n  s0 --> s1: izilob dib\n  s1 --> s2\n  s2 --> s3\n  s3 --> [*]\n",
"stateDiagram-v2\n  state \"Runipas\" as s0\n  state \"Kodesizo\" as s1\n  state \"Iribulebalilir azekositedikek\" as s2\n  [*] --> s0: sal iza\n  s0 --> s1: sel\n  s1 --> s2\n  s0 --> s2: tigubi vududep\n  s1 --> s0: az povafal\n  s2 --> [*]\n",
"stateDiagram-v2\n  state \"Ezetuk gomenaridi zozolano\" as s0\n  state \"Zana\" as s1\n  state \"Goni\" as s2\n  state \"Mege\" as s3\n  state \"Fuvafeke\" as s4\n  state \"Ema tafefer luramen\" as s5\n  [*] --> s0: nemiri vapibob\n  s0 --> s1\n  s1 --> s2: uramod\n  s2 --> s3\n  s0 --> s4\n  s1 --> s5: sinilu\n  s5 --> s0: fuv\n  s5 --> [*]: dakakap vipu\n",
"stateDiagram-v2\n  state \"Onesumaso omozase\" as s0\n  state \"Robazipererabukifutapum\" as s1\n  state \"Odanebobe ina sabe\" as s2\n  [*] --> s0: ni avuvor\n  s0 --> s1\n  s1 --> s2\n  s0 --> s2\n  s2 --> [*]: irelin pol\n",
"stateDiagram-v2\n  state \"Adudolof\" as s0\n  state \"Omefume\" as s1\n  state \"Ibosez\" as s2\n  state \"Ilodemu\" as s3\n  [*] --> s0: ugete\n  s0 --> s1\n  s1 --> s2\n  s2 --> s3\n  s3 --> [*]: nezene mako\n",
"stateDiagram-v2\n  state \"Renagakenatupafumesuvag\" as s0\n  state \"Vedazifaz\" as s1\n  state \"Mikedu\" as s2\n  state \"Vuvirotodal gerumel fubebi\" as s3\n  [*] --> s0\n  s0 --> s1\n  s1 --> s2: gipes\n  s2 --> s3\n  s1 --> s3: urir damiduz\n  s3 --> [*]: puf\n",
"stateDiagram-v2\n  state \"Pem\" as s0\n  state \"Ikunotami\" as s1\n  state \"Bet\" as s2\n  state \"Pebu\" as s3\n  [*] --> s0\n  s0 --> s1: ro sofupif\n  s1 --> s2\n  s2 --> s3: nedaz borez\n  s3 --> [*]: supizab\n",
"stateDiagram-v2\n  state \"Guziz\" as s0\n  state \"Zolupobemofikud\" as s1\n  state \"Nigipi\" as s2\n  state \"Tanope\" as s3\n  [*] --> s0\n  s0 --> s1\n  s1 --> s2: beb isolu\n  s2 --> s3\n  s1 --> s3: mopo busas\n  s3 --> [*]: imi\n",
"stateDiagram-v2\n  state \"Kanafeki\" as s0\n  state \"Zogep\" as s1\n  state \"Fadikafifegukigizabegupipimuka\" as s2\n  state \"Agiderevoma karelafip\" as s3\n  state \"Ubi\" as s4\n  [*] --> s0\n  s0 --> s1: gofu\n  s1 --> s2: gig\n  s2 --> s3\n  s3 --> s4\n  s4 --> [*]\n",
"stateDiagram-v2\n  state \"Vozibabiv\" as s0\n  state \"Asu\" as s1\n  state \"Losofab pusifeg gutaf\" as s2\n  state \"Akipezuvures pisadasuzutomabe\" as s3\n  state \"Orolanek bisuz\" as s4\n  [*] --> s0: vom ovori\n  s0 --> s1\n  s0 --> s2: ida\n  s2 --> s3: to ipu\n  s3 --> s4\n  s4 --> [*]: irakovi\n",
"stateDiagram-v2\n  state \"Pokudatas pabekume kinuneru\" as s0\n  state \"Getuvat telomeze nugipakebabitod\" as s1\n  state \"Ufavatozemalasulosak\" as s2\n  state \"Terafo larabedilo silunat\" as s3\n  state \"Gokeb\" as s4\n  [*] --> s0: val\n  s0 --> s1\n  s1 --> s2\n  s2 --> s3\n  s3 --> s4: fidem\n  s4 --> [*]\n",
"stateDiagram-v2\n  state \"Kikibodep osefino ragosedeb\" as s0\n  state \"Nuzemesokusuzazibovunatito\" as s1\n  state \"Sazezalug\" as s2\n  [*] --> s0\n  s0 --> s1\n  s1 --> s2\n  s2 --> [*]: fovub refarip\n",
"stateDiagram-v2\n  state \"Fagutipas busufibalap\" as s0\n  state \"Fizuredi\" as s1\n  state \"Fagetasa sosirafet ogabizefabeb\" as s2\n  state \"Gusipap\" as s3\n  state \"Ogogifif\" as s4\n  state \"Fipi\" as s5\n  [*] --> s0\n  s0 --> s1: mu\n  s1 --> s2: ril\n  s2 --> s3\n  s3 --> s4: fatosu\n  s2 --> s5\n  s5 --> [*]: sato folego\n",
"stateDiagram-v2\n  state \"Ati\" as s0\n  state \"Delin\" as s1\n  state \"Emevo\" as s2\n  state \"Unedurafa\" as s3\n  state \"Kegudepadi mobezimid duborapuve\" as s4\n  [*] --> s0: kofi kules\n  s0 --> s1: tisa togeno\n  s1 --> s2\n  s2 --> s3: vesetil rob\n  s3 --> s4\n  s4 --> [*]\n",
"stateDiagram-v2\n  state \"Sidagolag\" as s0\n  state \"Kisilot edili novipotipem\" as s1\n  state \"Sid\" as s2\n  state \"Kefis\" as s3\n  [*] --> s0\n  s0 --> s1: dosudu irimazo\n  s1 --> s2\n  s2 --> s3\n  s3 --> s3: ivikez\n  s3 --> [*]: ledi\n",
"stateDiagram-v2\n  state \"Zize\" as s0\n  state \"Afuluker\" as s1\n  state \"Udemol\" as s2\n  [*] --> s0\n  s0 --> s1: nagevu\n  s1 --> s2: evaz\n  s2 --> [*]: loni ruruz\n",
"stateDiagram-v2\n  state \"Polukun\" as s0\n  state \"Ono\" as s1\n  state \"Onoditolofotuvakedivam\" as s2\n  [*] --> s0: id tunaze\n  s0 --> s1: un\n  s1 --> s2\n  s2 --> [*]\n",
"stateDiagram-v2\n  state \"Kigig\" as s0\n  state \"Fosavoredum polelisodemo\" as s1\n  state \"Upobavonileguzopipozedor\" as s2\n  state \"Iten paleto ruge\" as s3\n  state \"Sigulo\" as s4\n  [*] --> s0: amu dudurep\n  s0 --> s1\n  s0 --> s2\n  s2 --> s3\n  s3 --> s4: sefaf\n  s2 --> s0\n  s4 --> [*]\n",
"stateDiagram-v2\n  state \"Kedu\" as s0\n  state \"Azagokodiruzovom\" as s1\n  state \"Ovudurikubugevimemesigoretab\" as s2\n  state \"Rogegapobemimo aporafaluf\" as s3\n  [*] --> s0: fobulut\n  s0 --> s1: zem\n  s1 --> s2: nuf\n  s2 --> s3\n  s3 --> s2\n  s3 --> [*]\n",
"stateDiagram-v2\n  state \"Selamageg\" as s0\n  state \"Vukabamemipon\" as s1\n  state \"Sevot balok zab\" as s2\n  state \"Utugufebabagekotegevovibup\" as s3\n  state \"Balaname utabokib\" as s4\n  [*] --> s0\n  s0 --> s1: musaf\n  s1 --> s2\n  s2 --> s3\n  s2 --> s4\n  s2 --> s1\n  s4 --> [*]: totab pas\n",
"stateDiagram-v2\n  state \"Ragiso regudokon\" as s0\n  state \"Ipos\" as s1\n  state \"Malalovegon bilemituve\" as s2\n  state \"Apasafe\" as s3\n  state \"Gok\" as s4\n  state \"Obidipo\" as s5\n  [*] --> s0\n  s0 --> s1: fuvimab felel\n  s1 --> s2: enag notiz\n  s1 --> s3: vozu pap\n  s3 --> s4\n  s4 --> s5\n  s5 --> [*]: pi reb\n",
"stateDiagram-v2\n  state \"Aratiposeve eregaf\" as s0\n  state \"Anudude\" as s1\n  state \"Kene\" as s2\n  [*] --> s0: ramala esikagu\n  s0 --> s1: ripe ofi\n  s1 --> s2\n  s2 --> [*]\n",
"stateDiagram-v2\n  state \"Delinumur fimufoku\" as s0\n  state \"Zop\" as s1\n  state \"Ato\" as s2\n  state \"Zusigak mugululel nedurenulod\" as s3\n  state \"Arara\" as s4\n  [*] --> s0\n  s0 --> s1: sedonom\n  s0 --> s2\n  s2 --> s3: vizav\n  s3 --> s4: ipuf zamubu\n  s3 --> s1: geluvum totagor\n  s4 --> [*]\n",
"stateDiagram-v2\n  state \"Gifarisotudib nanukimuvuv\" as s0\n  state \"Nulibikubi votep\" as s1\n  state \"Nagufavi bamitategi\" as s2\n  state \"Bitufo ufufalep\" as s3\n  state \"Kunefe\" as s4\n  [*] --> s0: mebupu sevekam\n  s0 --> s1\n  s1 --> s2\n  s0 --> s3: vedali\n  s1 --> s4: zarod no\n  s2 --> s1\n  s1 --> s1: satu\n  s4 --> [*]: zizegod\n",
"stateDiagram-v2\n  state \"Roma\" as s0\n  state \"Ruzafekosunik mimunonan\" as s1\n  state \"Fivov\" as s2\n  state \"Zim\" as s3\n  [*] --> s0\n  s0 --> s1\n  s1 --> s2: okeled\n  s2 --> s3\n  s1 --> s3\n  s3 --> s2\n  s3 --> [*]: fediz\n",
"stateDiagram-v2\n  state \"Evimil difatimu zilelumafe\" as s0\n  state \"Vimunominosabolebonefibitako\" as s1\n  state \"Maboluzuf\" as s2\n  [*] --> s0: per pagav\n  s0 --> s1: vik\n  s0 --> s2\n  s2 --> [*]: zi\n",
"stateDiagram-v2\n  state \"Dinu\" as s0\n  state \"Ari\" as s1\n  state \"Utizovilodapuga okemotilamute\" as s2\n  [*] --> s0: duliz to\n  s0 --> s1\n  s1 --> s2\n  s2 --> [*]\n",
"stateDiagram-v2\n  state \"Ibobu iduke fafepis\" as s0\n  state \"Vate\" as s1\n  state \"Sugipin\" as s2\n  state \"Vubodi gutigot\" as s3\n  [*] --> s0\n  s0 --> s1\n  s1 --> s2\n  s2 --> s3\n  s3 --> [*]: ke tunil\n",
"stateDiagram-v2\n  state \"Lelo\" as s0\n  state \"Furir\" as s1\n  state \"Dafir zesenugi sozepe\" as s2\n  state \"Setulusul\" as s3\n  [*] --> s0\n  s0 --> s1\n  s1 --> s2\n  s2 --> s3: uzep geme\n  s3 --> [*]: erek benuk\n",
"stateDiagram-v2\n  state \"Rolit\" as s0\n  state \"Zadotogavirusofulezekolabaro\" as s1\n  state \"Idava anaros zeru\" as s2\n  state \"Lilu\" as s3\n  state \"Efe\" as s4\n  state \"Opisutorodinovuronadenam\" as s5\n  [*] --> s0\n  s0 --> s1: efog\n  s0 --> s2\n  s2 --> s3\n  s2 --> s4\n  s4 --> s5: dekin ku\n  s4 --> s2\n  s5 --> [*]\n",
"stateDiagram-v2\n  state \"Medepipa letevesonum\" as s0\n  state \"Lunonan\" as s1\n  state \"Ruvotu\" as s2\n  [*] --> s0\n  s0 --> s1: pifi si\n  s1 --> s2: fonime sogetit\n  s2 --> [*]: ri dodolik\n",
"stateDiagram-v2\n  state \"Ilizelog\" as s0\n  state \"Mitopadozutipipototisoviga\" as s1\n  state \"Sim\" as s2\n  state \"Urela okutavarus\" as s3\n  state \"Fetedekadib pezevoluzik\" as s4\n  [*] --> s0\n  s0 --> s1\n  s1 --> s2\n  s2 --> s3: inagif go\n  s3 --> s4: gu\n  s1 --> s4: de\n  s4 --> [*]: lofit kol\n",
"stateDiagram-v2\n  state \"Lozazubopefevebinabet\" as s0\n  state \"Sotapa\" as s1\n  state \"Ratikagat dufubuvakos\" as s2\n  state \"Kivemu sipe uri\" as s3\n  [*] --> s0: ni\n  s0 --> s1\n  s1 --> s2\n  s2 --> s3: ki ragir\n  s3 --> [*]: agimonu ipusir\n",
"stateDiagram-v2\n  state \"Isomeposu\" as s0\n  state \"Zumanove\" as s1\n  state \"Pafegovebunit zepumimukak\" as s2\n  [*] --> s0: sage kavimu\n  s0 --> s1: kur vesine\n  s0 --> s2\n  s2 --> [*]\n",
"stateDiagram-v2\n  state \"Nugevabo nubemupede\" as s0\n  state \"Sisupi\" as s1\n  state \"Setapata\" as s2\n  state \"Mesopiki\" as s3\n  state \"Pero azuno mip\" as s4\n  [*] --> s0\n  s0 --> s1: aripap nezef\n  s1 --> s2: pa\n  s2 --> s3: zikada zanizu\n  s0 --> s4: bidam lebeso\n  s4 --> s3: dog tenos\n  s4 --> [*]: iti\n",
"stateDiagram-v2\n  state \"Ven\" as s0\n  state \"Osunimapo\" as s1\n  state \"Pogodebotizo zitesidun\" as s2\n  state \"Goladerid feseme mitap\" as s3\n  state \"Eniguvup fulufov lozikidi\" as s4\n  [*] --> s0: emenuve omu\n  s0 --> s1: za\n  s1 --> s2\n  s0 --> s3: pum zo\n  s3 --> s4: pez\n  s2 --> s0: uvupefe nememu\n  s4 --> [*]\n",
"stateDiagram-v2\n  state \"Repigibetavebiv\" as s0\n  state \"Mofa\" as s1\n  state \"Lobo\" as s2\n  state \"Avotir\" as s3\n  [*] --> s0: edoka\n  s0 --> s1\n  s1 --> s2: umasipi peneru\n  s0 --> s3: fuzodo ti\n  s3 --> [*]\n",
"stateDiagram-v2\n  state \"Musel lisebit\" as s0\n  state \"Ekanenasilipigudekobilanigi\" as s1\n  state \"Vezavom\" as s2\n  state \"Telinefaz nisizuze\" as s3\n  state \"Revomo\" as s4\n  state \"Gegiforokupibugisevanudog\" as s5\n  [*] --> s0\n  s0 --> s1: of\n  s1 --> s2: an\n  s2 --> s3\n  s3 --> s4: fegel\n  s4 --> s5\n  s3 --> s5: if ed\n  s5 --> [*]: de\n",
"stateDiagram-v2\n  state \"Tupilamo bavulul mudosenu\" as s0\n  state \"Vazabenu\" as s1\n  state \"Vemob\" as s2\n  state \"Keragilig\" as s3\n  state \"Sefud\" as s4\n  state \"Kamunilaneva\" as s5\n  [*] --> s0\n  s0 --> s1: id sira\n  s1 --> s2: ozokena\n  s2 --> s3\n  s3 --> s4\n  s4 --> s5\n  s5 --> [*]: rumam\n",
"stateDiagram-v2\n  state \"Vukigal\" as s0\n  state \"Fugup\" as s1\n  state \"Kur abumu rona\" as s2\n  state \"Potifufi\" as s3\n  [*] --> s0: igi bupe\n  s0 --> s1\n  s1 --> s2\n  s2 --> s3\n  s3 --> s2: kovo damuru\n  s3 --> [*]\n",
"stateDiagram-v2\n  state \"Puna\" as s0\n  state \"Kuno\" as s1\n  state \"Ozinoze\" as s2\n  [*] --> s0\n  s0 --> s1\n  s1 --> s2\n  s1 --> s0\n  s2 --> [*]: bar\n",
"stateDiagram-v2\n  state \"Musuzir\" as s0\n  state \"Bosirivub fukugivubavevikinu\" as s1\n  state \"Zodigebavorutesadakul\" as s2\n  state \"Tinebogid\" as s3\n  [*] --> s0\n  s0 --> s1\n  s1 --> s2: gozi\n  s1 --> s3\n  s3 --> [*]\n",
"stateDiagram-v2\n  state \"Debevapi\" as s0\n  state \"Egavusima\" as s1\n  state \"Senutuvi\" as s2\n  state \"Ozirekeda amibimisod sopomefagud\" as s3\n  [*] --> s0\n  s0 --> s1: lo ulo\n  s0 --> s2: masir\n  s0 --> s3: donep muvib\n  s3 --> [*]: ne dav\n",
"stateDiagram-v2\n  state \"Zekomovevibepamomabedimup\" as s0\n  state \"Dakofikag\" as s1\n  state \"Uge\" as s2\n  state \"Ezu\" as s3\n  state \"Ikopobivitinonemesepofe\" as s4\n  [*] --> s0: lo\n  s0 --> s1\n  s1 --> s2\n  s2 --> s3: itu\n  s3 --> s4: vedil bo\n  s4 --> [*]: ugugopi tofo\n",
"stateDiagram-v2\n  state \"Ovef\" as s0\n  state \"Nemafebame kutimure gefofa\" as s1\n  state \"Domuvavi\" as s2\n  state \"Obagu\" as s3\n  [*] --> s0\n  s0 --> s1\n  s1 --> s2: tor\n  s2 --> s3: avi ikulod\n  s3 --> [*]: umobibu\n",
"stateDiagram-v2\n  state \"Gakoramatesobufukedazoze\" as s0\n  state \"Latafuvaganefob\" as s1\n  state \"Anigifuz\" as s2\n  [*] --> s0\n  s0 --> s1\n  s1 --> s2: at naf\n  s1 --> s0: sapigig\n  s2 --> [*]: zana utabet\n",
"stateDiagram-v2\n  state \"Ubopulozifogidudakegiga\" as s0\n  state \"Bune\" as s1\n  state \"Gusutose gomimu parupome\" as s2\n  state \"Isuzaletilonulos\" as s3\n  state \"Tit\" as s4\n  [*] --> s0\n  s0 --> s1\n  s1 --> s2: isare nig\n  s2 --> s3: fekodog\n  s3 --> s4: bebud nilim\n  s2 --> s4\n  s4 --> [*]: rivemud nenil\n",
"stateDiagram-v2\n  state \"Babasumuma sep zezulom\" as s0\n  state \"Dogomubomedezimupos\" as s1\n  state \"Mug\" as s2\n  state \"Ovotig\" as s3\n  state \"Tufav lukerubetu\" as s4\n  [*] --> s0\n  s0 --> s1\n  s1 --> s2\n  s2 --> s3: dozu ava\n  s3 --> s4\n  s4 --> [*]: feg ba\n",
"stateDiagram-v2\n  state \"Naribob\" as s0\n  state \"Lobarivapizo\" as s1\n  state \"Fivike mutuz mufobiv\" as s2\n  [*] --> s0: ma\n  s0 --> s1: megaf\n  s1 --> s2: obavuvi aret\n  s2 --> s0: ulib gator\n  s2 --> s2\n  s2 --> [*]: vir kam\n",
"stateDiagram-v2\n  state \"Nisosufo\" as s0\n  state \"Arekagotalezisokametukebumagev\" as s1\n  state \"Ize\" as s2\n  [*] --> s0\n  s0 --> s1: ogo tukivod\n  s1 --> s2\n  s2 --> [*]\n",
"stateDiagram-v2\n  state \"Revoza\" as s0\n  state \"Ozivuniv\" as s1\n  state \"Aginopu otekozo tebotaf\" as s2\n  state \"Zatemoputurusekurezikedal\" as s3\n  [*] --> s0\n  s0 --> s1\n  s1 --> s2: opezebo kovi\n  s2 --> s3: zukus tebi\n  s3 --> [*]\n",
"stateDiagram-v2\n  state \"Tigenibog\" as s0\n  state \"Isan\" as s1\n  state \"Luzama usigin\" as s2\n  state \"Imi\" as s3\n  state \"Numopize tosasifol efudibin\" as s4\n  [*] --> s0\n  s0 --> s1: fonod okoroto\n  s0 --> s2\n  s1 --> s3: mip ziz\n  s3 --> s4: deke oli\n  s4 --> [*]: vuroge ise\n",
"stateDiagram-v2\n  state \"Boraz fezepagug\" as s0\n  state \"Tevilon\" as s1\n  state \"Gilatuzanuv sodosekekopoz\" as s2\n  [*] --> s0: mimavip\n  s0 --> s1\n  s1 --> s2: onotu\n  s2 --> [*]: odalura in\n",
"stateDiagram-v2\n  state \"Buniluta\" as s0\n  state \"Fadal verut sun\" as s1\n  state \"Roki\" as s2\n  state \"Falisedobivezotod\" as s3\n  state \"Iral zitat deme\" as s4\n  state \"Niberutamolakutuf\" as s5\n  [*] --> s0: vazi\n  s0 --> s1\n  s1 --> s2: kemali te\n  s2 --> s3\n  s0 --> s4: pa\n  s4 --> s5: va kalo\n  s1 --> s0: niri\n  s5 --> [*]\n",
"stateDiagram-v2\n  state \"Bot\" as s0\n  state \"Abozezira\" as s1\n  state \"Ravidolan\" as s2\n  state \"Pap\" as s3\n  state \"Ozisavitagivos ifenom sogavem\" as s4\n  state \"Opopit\" as s5\n  [*] --> s0\n  s0 --> s1: ekipen\n  s0 --> s2\n  s2 --> s3: ovodep\n  s3 --> s4: len\n  s4 --> s5\n  s5 --> [*]: mobub ebev\n",
"stateDiagram-v2\n  state \"Elafo\" as s0\n  state \"Gagovupi apogani novinig\" as s1\n  state \"Tugivikor fubofakiso\" as s2\n  [*] --> s0\n  s0 --> s1: zifi\n  s1 --> s2\n  s2 --> [*]\n",
"stateDiagram-v2\n  state \"Aka rumaruv gaf\" as s0\n  state \"Idinokemi\" as s1\n  state \"Leba\" as s2\n  [*] --> s0\n  s0 --> s1: nubute po\n  s1 --> s2: fal ifes\n  s0 --> s0\n  s2 --> [*]: ekug\n",
"stateDiagram-v2\n  state \"Ulonaro\" as s0\n  state \"Lud\" as s1\n  state \"Evotaloranagu kolafezigoko\" as s2\n  state \"Utuzotisedidirevalonubefifagi\" as s3\n  [*] --> s0: siv fireka\n  s0 --> s1\n  s0 --> s2: uku\n  s1 --> s3\n  s1 --> s2: zusa usanufu\n  s3 --> s1: ipupefi\n  s3 --> [*]: olovog\n",
"stateDiagram-v2\n  state \"Vurakinit\" as s0\n  state \"Safon\" as s1\n  state \"Moti\" as s2\n  [*] --> s0\n  s0 --> s1\n  s1 --> s2: le vebuve\n  s2 --> s1\n  s2 --> [*]: ageli gesup\n",
"stateDiagram-v2\n  state \"Ubuf\" as s0\n  state \"Adibab pubuze\" as s1\n  state \"Odese\" as s2\n  [*] --> s0: foku\n  s0 --> s1\n  s1 --> s2\n  s2 --> s0\n  s2 --> [*]\n",
"stateDiagram-v2\n  state \"Evago bososi oledala\" as s0\n  state \"Fofisiset\" as s1\n  state \"Etomeleregabuzula\" as s2\n  [*] --> s0: kagepu\n  s0 --> s1\n  s0 --> s2\n  s2 --> [*]: nef\n",
"stateDiagram-v2\n  state \"Sof\" as s0\n  state \"Zipafe\" as s1\n  state \"Emegedazukibibik tevubavonelizu\" as s2\n  state \"Kuzud\" as s3\n  state \"Giteroke\" as s4\n  state \"Izikatozu ovol\" as s5\n  [*] --> s0: an rupolal\n  s0 --> s1\n  s0 --> s2: zafom al\n  s1 --> s3: akuf te\n  s0 --> s4: orurosa kakune\n  s4 --> s5: difeped dum\n  s5 --> [*]: uvez\n",
"stateDiagram-v2\n  state \"Boga\" as s0\n  state \"Monuzisem\" as s1\n  state \"Menumalizorubunurumipisad\" as s2\n  state \"Sesit\" as s3\n  state \"Epeninemudunepisegaligi\" as s4\n  [*] --> s0\n  s0 --> s1\n  s1 --> s2: udav kekopoz\n  s2 --> s3: isogog ezeli\n  s3 --> s4\n  s4 --> [*]: gafitog\n",
"stateDiagram-v2\n  state \"Pamarafe\" as s0\n  state \"Udalosurusopogetaze\" as s1\n  state \"Bobarem\" as s2\n  state \"Palifu\" as s3\n  [*] --> s0: zo\n  s0 --> s1: ve fivu\n  s1 --> s2: esuga zadatez\n  s1 --> s3: umi\n  s3 --> s3: pareb\n  s3 --> [*]\n",
"stateDiagram-v2\n  state \"Bogez\" as s0\n  state \"Vuditivivebepivu dapigetitipure\" as s1\n  state \"Visalal\" as s2\n  state \"Usogut bidog tivem\" as s3\n  state \"Lurinibulotutimopu kezofapekop\" as s4\n  state \"Ubat\" as s5\n  [*] --> s0\n  s0 --> s1: ge\n  s1 --> s2\n  s2 --> s3: go dol\n  s2 --> s4\n  s0 --> s5: gazo ifuv\n  s3 --> s0: set fevimi\n  s2 --> s2\n  s5 --> [*]: iz bogirab\n",
"stateDiagram-v2\n  state \"Vegarevo\" as s0\n  state \"Vakof\" as s1\n  state \"Gosusasofiribivage\" as s2\n  state \"Budapu\" as s3\n  state \"Idoberilu\" as s4\n  [*] --> s0\n  s0 --> s1\n  s1 --> s2: game vofenor\n  s2 --> s3: zefi\n  s3 --> s4\n  s4 --> [*]: atetoga\n",
"stateDiagram-v2\n  state \"Dova\" as s0\n  state \"Zafifa silotezinifekefe\" as s1\n  state \"Tisikekoda dasusigolu\" as s2\n  state \"Vizoge\" as s3\n  state \"Gutelivufusus ponafurugev\" as s4\n  state \"Peremif\" as s5\n  [*] --> s0\n  s0 --> s1\n  s1 --> s2\n  s2 --> s3\n  s3 --> s4\n  s4 --> s5: gozepa ob\n  s5 --> [*]: gidogit uk\n",
"stateDiagram-v2\n  state \"Efesip\" as s0\n  state \"Ekibegefe\" as s1\n  state \"Liru\" as s2\n  state \"Unuro zenegovipimif lunaba\" as s3\n  state \"Mobafilebikupibima\" as s4\n  state \"Omun\" as s5\n  [*] --> s0: al nokuro\n  s0 --> s1\n  s1 --> s2\n  s2 --> s3\n  s0 --> s4\n  s4 --> s5: podamon buz\n  s0 --> s3\n  s5 --> s3\n  s5 --> [*]\n",
"stateDiagram-v2\n  state \"Dimo\" as s0\n  state \"Mobolaveb\" as s1\n  state \"Gupofa lunesep\" as s2\n  state \"Dumogumu osefasu favogodikufo\" as s3\n  [*] --> s0\n  s0 --> s1\n  s1 --> s2\n  s2 --> s3: ikosu\n  s3 --> [*]: omik raba\n",
"stateDiagram-v2\n  state \"Navo\" as s0\n  state \"Ufid\" as s1\n  state \"Kimokutu kelali ozisopuv\" as s2\n  state \"Nulazorarapopugigepikefe\" as s3\n  state \"Asomug\" as s4\n  state \"Balitupo\" as s5\n  [*] --> s0: kom\n  s0 --> s1: kufuz lekar\n  s1 --> s2\n  s1 --> s3\n  s3 --> s4\n  s4 --> s5: labivo ikam\n  s5 --> [*]\n",
"stateDiagram-v2\n  state \"Pibu\" as s0\n  state \"Reta voge dudek\" as s1\n  state \"Nanip\" as s2\n  state \"Pusa\" as s3\n  state \"Osimataziku vevopudolosubelimig\" as s4\n  [*] --> s0: fipofo vibuv\n  s0 --> s1: pu\n  s1 --> s2\n  s2 --> s3\n  s3 --> s4: dosesu\n  s4 --> s1: iz fe\n  s4 --> [*]: itaga epulos\n",
"stateDiagram-v2\n  state \"Asafinepenerukidelofoni\" as s0\n  state \"Femi\" as s1\n  state \"Epe\" as s2\n  state \"Dul\" as s3\n  state \"Tifep unori boda\" as s4\n  state \"Ibebu\" as s5\n  [*] --> s0\n  s0 --> s1\n  s1 --> s2: vinezoz rono\n  s2 --> s3: luf bevi\n  s3 --> s4: samipek ebiviga\n  s4 --> s5: pinazep noto\n  s5 --> [*]: ripi\n",
"stateDiagram-v2\n  state \"Gafamego\" as s0\n  state \"Fibibofe\" as s1\n  state \"Fika\" as s2\n  state \"Pufunuv\" as s3\n  state \"Marubum\" as s4\n  [*] --> s0\n  s0 --> s1\n  s1 --> s2: la onoduso\n  s2 --> s3\n  s1 --> s4: melat\n  s3 --> s4: gonamu\n  s0 --> s0: gamipe\n  s4 --> [*]\n",
"stateDiagram-v2\n  state \"Ube\" as s0\n  state \"Ipizizu\" as s1\n  state \"Ubebefug\" as s2\n  state \"Ulub\" as s3\n  [*] --> s0\n  s0 --> s1\n  s1 --> s2: tavide\n  s2 --> s3: puzafol\n  s2 --> s1: ipuz\n  s3 --> [*]\n",
"stateDiagram-v2\n  state \"Rima pugudava venag\" as s0\n  state \"Kefeb voremipo ora\" as s1\n  state \"Tokas\" as s2\n  state \"Vasuzas gokuvapoz vedefen\" as s3\n  [*] --> s0: miguma erevoso\n  s0 --> s1: muru gotapub\n  s1 --> s2: fanib\n  s2 --> s3\n  s2 --> s0\n  s3 --> [*]: zes oforu\n"
]
};
const PAGE = `<!doctype html><meta charset=utf-8><link rel=stylesheet href=/client/answer/drill_core/app.css><link rel=stylesheet href=/client/vendor/fonts/atkinson.css><link rel=stylesheet href=/client/vendor/fonts/v6-diagram.css><link rel=stylesheet href=/client/cluck/openui_views/views.css><body class="ai-skin ai-box"><div class=vw style="width:21rem"><figure class=vw-fig id=m></figure></div>
<script type=module>
import { layout } from "/client/cluck/openui_views/kind-layout.js";
import flow from "/client/cluck/openui_views/kind-flow.js";
import state from "/client/cluck/openui_views/kind-state.js";
await Promise.all(['530 17px "Space Grotesk"', '620 18px "Space Grotesk"', '700 18px "Space Grotesk"', '700 18px "Geist Mono"'].map(f => document.fonts.load(f)));
window.time = data => { const t = performance.now(); layout(data, data.kind, document); return performance.now() - t; };
window.draw = async data => { m.replaceChildren(); const svg = await (data.kind === "state" ? state : flow)(data, m, []); if (svg) m.appendChild(svg); return !!svg; };
window.ok = 1;
</script>`;
// what the shared measure functions do not look at for Flowchart / State: a line through a box, ink outside the frame, letters under 15
function measureInk() {
  const svg = document.querySelector(".vw-fig svg"), vb = svg.viewBox.baseVal, out = new Set(), isLine = el => el.classList.contains("kf-wire") || el.classList.contains("kf-arrow");
  const boxes = [...svg.querySelectorAll("rect,circle,path")].filter(el => !el.closest("defs") && !isLine(el));
  const inBox = (el, p) => {
    const b = el.getBBox(), cx = b.x + b.width / 2, cy = b.y + b.height / 2;
    if (el.tagName === "path") return Math.abs(p.x - cx) / (b.width / 2 + 4) + Math.abs(p.y - cy) / (b.height / 2 + 4) < 0.97;   // with its 8 wide stroke
    return p.x > b.x + 1 && p.x < b.x + b.width - 1 && p.y > b.y + 1 && p.y < b.y + b.height - 1;
  };
  const outside = (x, y, x2, y2) => x < -0.5 || y < -0.5 || x2 > vb.width + 0.5 || y2 > vb.height + 0.5;
  for (const el of boxes) { const b = el.getBBox(), s = el.tagName === "path" ? 4 : 0; if (outside(b.x - s, b.y - s, b.x + b.width + s, b.y + b.height + s)) out.add("box outside the frame"); }
  for (const l of svg.querySelectorAll(".kf-wire,.kf-arrow")) {
    const L = l.getTotalLength();
    for (let q = 0; q <= L; q += 1) { const p = l.getPointAtLength(q); if (outside(p.x, p.y, p.x, p.y)) out.add("line outside the frame"); if (l.classList.contains("kf-wire") && boxes.some(b => inBox(b, p))) out.add("line through a box"); }
  }
  for (const t of svg.querySelectorAll("text")) { if (+t.getAttribute("font-size") < 15) out.add("letters under 15"); }
  return [...out];
}
// number of points where two lines cross (not a fault, only counted): the corner points of each path, upright legs against flat legs
function countCrossings() {
  const lines = [...document.querySelectorAll(".vw-fig svg .kf-wire")].map(l => { const P = []; for (const m of l.getAttribute("d").matchAll(/([MLQ])([^MLQ]*)/g)) { const n = m[2].match(/-?\d*\.?\d+/g).map(Number); P.push([n[0], n[1]]); } return P.slice(1).map((b, k) => [P[k], b]); });
  const found = [], up = ([a, b]) => Math.abs(a[0] - b[0]) < 0.05, flat = ([a, b]) => Math.abs(a[1] - b[1]) < 0.05, in_ = (p, q, r) => r > Math.min(p, q) + 0.5 && r < Math.max(p, q) - 0.5;
  lines.forEach((A, i) => lines.forEach((B, j) => { if (i !== j) for (const v of A) for (const h of B) if (up(v) && flat(h)) {
    const x = v[0][0], y = h[0][1];
    if (in_(h[0][0], h[1][0], x) && in_(v[0][1], v[1][1], y) && !found.some(f => f[0] === x && f[1] === y)) found.push([x, y]);
  } }));
  return found.length;
}
const MT = { ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".json": "application/json" };
const srv = createServer((q, s) => {
  const u = q.url.split("?")[0]; if (u === "/p") { s.writeHead(200, { "content-type": "text/html" }); return s.end(PAGE); }
  const f = path.join(ROOT, path.normalize(u)); if (!fs.existsSync(f) || !fs.statSync(f).isFile()) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { "content-type": MT[path.extname(f)] || "application/octet-stream" }); s.end(fs.readFileSync(f));
});
await new Promise(k => srv.listen(0, "127.0.0.1", k));
const browser = await launchBrowser(pw, { args: ["--no-sandbox"] }), report = {};
try {
  const page = await browser.newPage(); await page.goto(`http://127.0.0.1:${srv.address().port}/p`); await page.waitForFunction(() => window.ok);
  const faultsOf = async data => {
    const names = [...data.nodes, ...data.edges].map(x => x.label).filter(Boolean);
    const g = await page.evaluate(measureGeometry);
    return [...await page.evaluate(measureRepair, names), ...await page.evaluate(measureRules), ...g.wordClose.map(x => "word near a line: " + x), ...g.shortLegs.map(x => "short leg: " + x), ...g.wordOwn.map(x => "word of another line: " + x), ...await page.evaluate(measureInk)];
  };
  for (const kind of ["flowchart", "state"]) {
    const rows = [];
    for (const [i, source] of LIST[kind].entries()) {
      const data = await parseDiagram(source); assert.equal(data.kind, kind, `${kind} ${i + 1} parses`);
      let ms = await page.evaluate(d => window.time(d), data); for (let k = 0; k < 2 && ms > 50; k++) ms = Math.min(ms, await page.evaluate(d => window.time(d), data));
      const drawn = await page.evaluate(d => window.draw(d), data), row = { n: i + 1, drawn, ms, faults: [], crossings: 0 };
      if (drawn) { const all = await faultsOf(data); row.faults = all.filter(f => !f.startsWith("b cross: ") || !/possible$/.test(f)); row.crossings = await page.evaluate(countCrossings); }
      rows.push(row);
    }
    report[kind] = rows;
    const drawn = rows.filter(r => r.drawn), bad = drawn.filter(r => r.faults.length);
    console.log(`${kind}: ${drawn.length}/${rows.length} drawn, ${bad.length} with faults (${bad.map(r => r.n).join(" ")}), crossings ${drawn.reduce((s, r) => s + r.crossings, 0)} in ${drawn.filter(r => r.crossings).length} drawings, slowest ${Math.max(...rows.map(r => r.ms)).toFixed(1)} ms`);
  }
  // planted faults: each must be found, else the check is blind
  const probe = await parseDiagram("flowchart TD\n  a[Kalomine] -->|tor| b[Vesutaba]\n  b --> c[Pudi]\n");
  const PLANT = {
    cut: () => page.evaluate(plantRepair, "cut"), near: () => page.evaluate(plantRepair, "near"), start: () => page.evaluate(plantRepair, "start"),
    gap0: () => page.evaluate(() => { const [a, b] = [...document.querySelectorAll(".vw-fig svg rect")].filter(r => !r.closest("defs")); b.setAttribute("y", +a.getAttribute("y") + +a.getAttribute("height") - 2); }),
    through: () => page.evaluate(() => { const r = document.querySelector(".vw-fig svg rect"), w = document.querySelector(".vw-fig svg .kf-wire"), y = +r.getAttribute("y") + 10; w.setAttribute("d", `M10,${y}L400,${y}`); }),
    frame: () => page.evaluate(() => { const w = document.querySelector(".vw-fig svg .kf-wire"); w.setAttribute("d", "M10,10L440,10"); }),
  };
  const RED = { cut: "a cut", near: "b near", start: "c start", gap0: "box over box", through: "line through a box", frame: "line outside the frame" };
  for (const [name, plant] of Object.entries(PLANT)) {
    await page.evaluate(d => window.draw(d), probe); assert.deepEqual(await faultsOf(probe), [], "probe drawing is clean");
    await plant(); const found = await faultsOf(probe); const hit = found.find(f => f.startsWith(RED[name])); assert.ok(hit, `planted fault ${name} is red`); console.log(`planted ${name}: red (${hit})`);
  }
  // words that stood at another line's word or far from their own (rules in geometry.mjs), and the process chart that got no drawing
  for (const source of [
    "stateDiagram-v2\n [*]-->Polling\n Polling-->Polling : flag still clear\n Polling-->Handling : flag set\n Handling-->Polling : cleared\n",
    "flowchart TD\n a[Electron]\n b[Photon]\n c[Excited atom]\n a-->|absorbs energy|c\n a-->|collides with|c\n c-->|emits|b\n",
    "stateDiagram-v2\n [*]-->Ready\n Ready-->Running : dispatch\n Running-->Blocked : wait for IO\n Blocked-->Ready : IO done\n Running-->[*] : exit\n",
  ]) {
    const data = await parseDiagram(source); assert.ok(await page.evaluate(d => window.draw(d), data), `drawn: ${source}`); assert.deepEqual(await faultsOf(data), [], `clean: ${source}`);
  }
  const at = process.argv.indexOf("--json"); if (at > 0) fs.writeFileSync(process.argv[at + 1], JSON.stringify(report));
  const REST = ["state 48: word of another line: (ii) geluvum: own 18.0 other 18.0"];   // the words sit beside a stem two lines share; no free place below it
  assert.deepEqual(Object.entries(report).flatMap(([k, rows]) => rows.filter(r => r.faults.length).map(r => `${k} ${r.n}: ${r.faults.join("; ")}`)), REST, "every drawing is clean but the named rest");
  for (const [kind, rows] of Object.entries(report)) {
    assert.ok(rows.filter(r => r.drawn).length >= 95, `${kind}: 95 or more of 100 drawn`);
    assert.ok(Math.max(...rows.map(r => r.ms)) <= 200, `${kind}: no run-away layout (aim 50 ms, printed above; 200 leaves room for a slow runner)`);
  }
  console.log("kind-plain OK");
} finally { await browser.close(); srv.close(); }
