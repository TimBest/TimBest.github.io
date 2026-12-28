import { nothingStudied, readStudied, type Studied } from './forks'
import type { TreeNode } from './types'

// Dates from published studies are in dated-tree.json, made by scripts/tree-of-life-ages.py.
// This table is for groups they don't cover.
//
// Approximate ages in millions of years, for a group: when its living members last shared an
// ancestor. Rounded from general knowledge of molecular clock and fossil studies and not checked
// one by one, so these place things on the axis; they are not measurements.
const TABLE = parse(`
Life 4200, Bacteria 3500, Archaea 3400, Protozoa 1600, Chromista 1600

Plantae 1500, Rhodophyta 1200, Chlorophyta 900, Charophyta 750
Bryophyta 420, Marchantiophyta 430, Anthocerotophyta 300, Polytrichopsida 260, Bryopsida 290, Sphagnopsida 200
Tracheophyta 430, Lycopodiopsida 390, Polypodiopsida 385, Equisetopsida 150, Pinopsida 310, Cycadopsida 200,
Gnetopsida 160, Polypodiales 190, Aspleniaceae 90, Thelypteridaceae 70, Onocleaceae 50, Dryopteridaceae 80,
Pinales 310, Pinaceae 185, Cupressales 240, Cupressaceae 200, Taxaceae 150, Lycopodiaceae 320, Selaginellaceae 320
Angiospermae 200, Magnoliopsida 170, Liliopsida 135, Nymphaeales 115, Nymphaeaceae 90, Magnoliales 115,
Magnoliaceae 50, Laurales 110, Lauraceae 90, Piperales 120, Aristolochiaceae 100, Ranunculales 115, Ranunculaceae 85,
Papaveraceae 100, Berberidaceae 80, Menispermaceae 90, Proteales 115, Proteaceae 85, Saxifragales 105,
Saxifragaceae 45, Crassulaceae 65, Haloragaceae 45, Hamamelidaceae 85, Vitales 90, Vitaceae 85, Fabales 90, Fabaceae 65,
Polygalaceae 60, Rosales 95, Rosaceae 85, Ulmaceae 60, Urticaceae 65, Moraceae 70, Cannabaceae 75, Rhamnaceae 80,
Elaeagnaceae 40, Fagales 95, Fagaceae 80, Betulaceae 70, Juglandaceae 75, Myricaceae 60, Cucurbitales 95,
Cucurbitaceae 65, Begoniaceae 45, Celastrales 90, Celastraceae 80, Oxalidales 90, Oxalidaceae 55, Malpighiales 100,
Euphorbiaceae 85, Salicaceae 60, Violaceae 60, Hypericaceae 60, Passifloraceae 65, Linaceae 60, Geraniales 90,
Geraniaceae 45, Myrtales 100, Myrtaceae 75, Onagraceae 70, Lythraceae 80, Melastomataceae 75, Brassicales 90,
Brassicaceae 35, Cleomaceae 30, Capparaceae 40, Malvales 90, Malvaceae 75, Cistaceae 25, Sapindales 95, Sapindaceae 80,
Anacardiaceae 75, Rutaceae 75, Meliaceae 65, Simaroubaceae 60, Santalales 100, Caryophyllales 105, Caryophyllaceae 60,
Amaranthaceae 65, Polygonaceae 80, Cactaceae 30, Portulacaceae 25, Montiaceae 40, Phytolaccaceae 45, Nyctaginaceae 45,
Molluginaceae 45, Aizoaceae 45, Droseraceae 60, Plumbaginaceae 50, Cornales 100, Cornaceae 75, Hydrangeaceae 70,
Ericales 105, Ericaceae 90, Primulaceae 75, Balsaminaceae 35, Polemoniaceae 55, Theaceae 60, Sapotaceae 75,
Sarraceniaceae 35, Gentianales 80, Rubiaceae 75, Apocynaceae 65, Gentianaceae 55, Boraginales 80, Boraginaceae 65,
Solanales 85, Solanaceae 55, Convolvulaceae 60, Lamiales 80, Lamiaceae 60, Plantaginaceae 55, Scrophulariaceae 55,
Verbenaceae 45, Orobanchaceae 50, Acanthaceae 60, Oleaceae 65, Bignoniaceae 50, Gesneriaceae 60, Aquifoliales 95,
Aquifoliaceae 45, Asterales 85, Asteraceae 75, Campanulaceae 65, Asteroideae 45, Cichorioideae 45, Astereae 25,
Heliantheae 20, Cichorieae 25, Dipsacales 85, Caprifoliaceae 70, Viburnaceae 65, Apiales 85, Apiaceae 60, Araliaceae 60,
Alismatales 125, Araceae 115, Alismataceae 70, Liliales 110, Liliaceae 65, Melanthiaceae 60, Smilacaceae 40,
Colchicaceae 60, Dioscoreales 110, Pandanales 100, Asparagales 115, Orchidaceae 85, Iridaceae 65, Asparagaceae 60,
Amaryllidaceae 60, Asphodelaceae 60, Arecales 85, Arecaceae 85, Commelinales 90, Commelinaceae 70, Pontederiaceae 45,
Zingiberales 85, Poales 110, Poaceae 90, Cyperaceae 75, Juncaceae 70, Typhaceae 70, Bromeliaceae 25,
Quercus 55, Acer 55, Carya 30, Rhus 45, Prunus 55, Rosa 25, Rubus 30, Helianthus 4, Symphyotrichum 6, Lactuca 10,
Persicaria 30, Veronica 25, Magnolia 45, Pinus 95, Trillium 25, Lilium 15, Iris 30

Fungi 1000, Chytridiomycota 700, Mucoromycota 650, Ascomycota 600, Basidiomycota 550, Agaricomycetes 290,
Agaricales 170, Polyporales 140, Hymenochaetales 170, Boletales 140, Russulales 170, Cantharellales 230,
Lecanoromycetes 300, Lecanorales 160, Parmeliaceae 105, Cladoniaceae 80, Agaricaceae 75, Strophariaceae 70, Pluteaceae 80,
Amanitaceae 90, Polyporaceae 90, Hymenochaetaceae 100, Sordariomycetes 300, Dothideomycetes 340, Pezizomycetes 280,
Leotiomycetes 250, Mycetozoa 900, Myxomycetes 550, Physarales 200

Animalia 750, Porifera 650, Cnidaria 640, Ctenophora 350, Scyphozoa 400, Anthozoa 540, Hydrozoa 500, Semaeostomeae 250,
Cyaneidae 120, Platyhelminthes 550, Annelida 520, Mollusca 545, Bryozoa 500, Brachiopoda 520, Nematoda 540,
Gastropoda 480, Bivalvia 500, Cephalopoda 420, Polyplacophora 330, Stylommatophora 150, Limacidae 40, Arionidae 40,
Helicidae 60, Echinodermata 520, Asteroidea 280, Echinoidea 270, Ophiuroidea 270, Holothuroidea 350, Crinoidea 250,
Valvatida 180, Asteropseidae 60
Arthropoda 540, Merostomata 135, Xiphosurida 135, Pycnogonida 450, Arachnida 460, Araneae 380, Araneomorphae 330,
Araneidae 110, Salticidae 70, Lycosidae 60, Thomisidae 75, Philodromidae 70, Theridiidae 100, Pisauridae 70,
Opiliones 400, Scorpiones 350, Ixodida 270, Chilopoda 430, Diplopoda 430, Spirostreptida 200, Malacostraca 450,
Decapoda 430, Isopoda 330, Maxillopoda 480, Hexanauplia 480, Branchiopoda 440
Insecta 440, Pterygota 400, Odonata 240, Libellulidae 80, Coenagrionidae 90, Aeshnidae 120, Ephemeroptera 250,
Plecoptera 250, Orthoptera 350, Ensifera 300, Tettigoniidae 160, Gryllidae 120, Acrididae 60, Mantodea 200, Mantidae 70,
Blattodea 230, Phasmida 120, Dermaptera 170, Hemiptera 350, Heteroptera 260, Auchenorrhyncha 300, Pentatomomorpha 210,
Pentatomidae 100, Coreidae 110, Reduviidae 175, Cicadellidae 140, Cicadidae 80, Fulgoridae 90, Aphididae 90,
Neuroptera 270, Coleoptera 330, Polyphaga 300, Cucujiformia 240, Scarabaeidae 130, Cerambycidae 150, Curculionidae 130,
Chrysomelidae 150, Coccinellidae 110, Tenebrionidae 150, Lycidae 120, Elateridae 160, Lampyridae 110, Carabidae 170,
Staphylinidae 200, Buprestidae 130, Trichoptera 270, Lepidoptera 300, Noctuoidea 80, Papilionoidea 100, Papilionidae 65,
Pieridae 75, Nymphalidae 80, Lycaenidae 75, Hesperiidae 80, Erebidae 70, Noctuidae 60, Geometridae 75, Bombycoidea 75, Sphingidae 60,
Saturniidae 65, Lasiocampidae 65, Pyralidae 75, Plutellidae 70, Tortricidae 80, Crambidae 75, Hymenoptera 280,
Apocrita 240, Aculeata 190, Formicidae 125, Formicinae 85, Apidae 95, Halictidae 95, Vespidae 145, Sphecidae 90,
Bembicidae 90, Diptera 260, Brachycera 210, Asilidae 120, Dolichopodidae 110, Syrphidae 100, Culicidae 180,
Tipulidae 130, Bombus 25, Apis 20

Chordata 590, Vertebrata 520, Tunicata 450, Elasmobranchii 290, Actinopterygii 380, Clupeiformes 125, Clupeidae 80,
Cypriniformes 130, Siluriformes 120, Salmonidae 55, Cyprinodontiformes 75, Fundulidae 25, Perciformes 100, Centrarchidae 30,
Amphibia 320, Caudata 170, Plethodontidae 70, Salamandridae 85, Ambystomatidae 25, Anura 200, Bufonidae 60, Hylidae 65,
Ranidae 50, Lithobates 35, Reptilia 280, Crocodylia 95, Testudines 200, Emydidae 45, Chelydridae 45, Testudinidae 55,
Squamata 195, Serpentes 120, Colubridae 50, Viperidae 45, Natricidae 35, Scincidae 100, Lacertidae 60, Phrynosomatidae 60,
Dactyloidae 50, Aves 95, Struthioniformes 20, Galliformes 60, Phasianidae 35, Anseriformes 55, Anatidae 30, Columbiformes 30,
Columbidae 28, Apodiformes 55, Trochilidae 22, Cuculiformes 45, Gruiformes 55, Rallidae 30, Charadriiformes 60,
Laridae 20, Scolopacidae 40, Charadriidae 35, Suliformes 50, Phalacrocoracidae 15, Pelecaniformes 60, Ardeidae 35,
Pelecanidae 20, Threskiornithidae 35, Procellariiformes 50, Sphenisciformes 15, Spheniscidae 15, Podicipediformes 25,
Ciconiiformes 20, Cathartiformes 14, Cathartidae 14, Accipitriformes 60, Accipitridae 45, Buteo 5, Strigiformes 50,
Strigidae 28, Coraciiformes 55, Alcedinidae 28, Piciformes 55, Picidae 28, Falconiformes 30, Falconidae 28,
Psittaciformes 50, Passeriformes 50, Tyrannidae 25, Corvidae 20, Corvus 10, Vireonidae 18, Paridae 14, Hirundinidae 18,
Sittidae 18, Certhiidae 15, Troglodytidae 15, Mimidae 14, Sturnidae 18, Turdidae 16, Muscicapidae 20, Passeridae 12,
Bombycillidae 5, Fringillidae 18, Passerellidae 11, Icteridae 10, Parulidae 8, Cardinalidae 11, Regulidae 12
Mammalia 180, Theria 160, Marsupialia 80, Didelphimorphia 30, Placentalia 95, Laurasiatheria 82, Euarchontoglires 82,
Carnivora 55, Felidae 12, Canidae 11, Ursidae 20, Procyonidae 25, Mustelidae 18, Mephitidae 20, Phocidae 18,
Artiodactyla 62, Cervidae 14, Bovidae 20, Perissodactyla 55, Cetacea 37, Chiroptera 62, Vespertilionidae 40,
Eulipotyphla 75, Primates 72, Hominidae 16, Lagomorpha 50, Leporidae 16, Rodentia 70, Sciuridae 36, Cricetidae 20,
Muridae 22, Castoridae 7.5, Proboscidea 7, Potyviridae 0.02
`)

// The same for finds with a long history of their own.
const SPLITS = parse(`
Homo sapiens 6.5, Ginkgo biloba 290, Amborella trichopoda 190, Welwitschia mirabilis 110,
Sphenodon punctatus 250, Ornithorhynchus anatinus 50, Pandion haliaetus 50, Limulus polyphemus 135,
Castor canadensis 7.5, Ursus americanus 5, Lynx rufus 3.2, Canis latrans 1, Odocoileus virginianus 2.5,
Anas platyrhynchos 1, Canis familiaris 0.03, Canis lupus 1, Felis catus 0.2, Bos taurus 0.8
`)

function parse(table: string) {
  const ages = new Map<string, number>()
  for (const [, name, age] of table.matchAll(/([A-Z][a-z ]+) ([\d.]+)/g))
    ages.set(name, Number(age))
  return ages
}

// How ages usually fall with rank: a genus is about a third as old as its family, and a
// species split about a third as old as its genus. Higher ranks sit closer together.
const depth = (lvl: number) => 10 ** ((lvl - 30) / (lvl > 30 ? 45 : 21.7))

// The tree works without these, only less exactly.
export const loadStudied = () =>
  import('./dated-tree.json')
    .then((tree) => readStudied(tree.default as unknown as string))
    .catch(() => nothingStudied)

// Younger than this, a split is usually within what iNaturalist calls one species.
const YOUNGEST = 0.1

// Gives every node an age. What has no date gets one from the nearest group that does.
export function dateTree(root: TreeNode, { at, parent, age }: Studied) {
  const group = (name: string) => age[at.get(name) ?? -1]
  const species = (name: string) => {
    const split = age[parent[at.get(name) ?? -1]]
    return split && split >= YOUNGEST ? split : undefined
  }
  const known = (name: string) => group(name) ?? TABLE.get(name)
  const date = (n: TreeNode, within: { name: string; lvl: number }[]) => {
    const studied = n.leaf ? species(n.name) : group(n.name)
    const own = studied ?? (n.leaf ? SPLITS : TABLE).get(n.name)
    n.basis = undefined
    if (own !== undefined) {
      n.age = own
      n.dated = studied === undefined ? 'table' : 'study'
      return
    }
    const near = [...within, { name: n.name, lvl: n.lvl }]
      .reverse()
      .find((a) => known(a.name)) || { name: 'Life', lvl: 100 }
    // A find known only to its family still stands for one species of it.
    const lvl = n.leaf ? Math.min(10, n.lvl) : n.lvl
    n.age = (known(near.name)! * depth(lvl)) / depth(near.lvl)
    n.dated = 'estimate'
    n.basis = near.name
  }
  const lineage = (n: TreeNode): NonNullable<TreeNode['lin']> =>
    n.leaf ? n.lin! : lineage(n.kids[0])
  const circles = (n: TreeNode): TreeNode[] =>
    n.kids.flatMap((k) => (k.fork ? circles(k) : [k]))
  ;(function visit(n: TreeNode) {
    date(
      n,
      lineage(n).filter((a) => a.lvl > n.lvl)
    )
    const kids = circles(n)
    kids.forEach(visit)
    if (n.leaf) return
    // Dates come from different studies: a group is never younger than what is in it.
    const oldest = Math.max(...kids.map((k) => k.age))
    if (n.age < oldest * 1.02) {
      n.age = oldest * 1.02
      n.dated = 'fitted'
    }
  })(root)
  // The dates aren't good to more than a million years, so none claims to be.
  ;(function round(n: TreeNode) {
    n.age = Math.max(1, Math.round(n.age))
    n.kids.forEach(round)
  })(root)
}
