// GENÈSE — moteur d'événements procédural contextuel.
//
// Principe : aucun événement ne sort d'une banque générique. Chaque candidat
// n'existe que si ses conditions sont réunies dans LE monde joué (un marché
// construit, une loi en vigueur, une saison, une tension réelle), il met en
// scène des habitants nommés de cette partie (métier, âge, trait, famille,
// foi), et il laisse une trace en mémoire : réputations, rancunes,
// anniversaires et conséquences différées qui engendrent les événements
// suivants. Deux parties ne racontent donc pas la même histoire.
//
// Le moteur est pur et déterministe (il ne consomme que le RNG seedé de la
// simulation) : testable sous Node, sans DOM. Les effets sont des données
// sérialisables, jamais des fonctions, pour survivre à la sauvegarde.

const JOB_LABEL = {
  sans: 'habitante', cueilleur: 'cueilleuse', agriculteur: 'agricultrice',
  bucheron: 'bûcheronne', tailleur: 'tailleuse de pierre', pretre: 'prêtresse',
  enseignant: 'enseignante', soignant: 'soignante', marchand: 'marchande',
  artisan: 'artisane', garde: 'garde', magasinier: 'magasinière',
  ingenieur: 'ingénieure', savant: 'savante', ouvrier: 'ouvrière',
  enfant: 'enfant', retraite: 'aînée',
};
const JOB_LABEL_M = {
  sans: 'habitant', cueilleur: 'cueilleur', agriculteur: 'agriculteur',
  bucheron: 'bûcheron', tailleur: 'tailleur de pierre', pretre: 'prêtre',
  enseignant: 'enseignant', soignant: 'soignant', marchand: 'marchand',
  artisan: 'artisan', garde: 'garde', magasinier: 'magasinier',
  ingenieur: 'ingénieur', savant: 'savant', ouvrier: 'ouvrier',
  enfant: 'enfant', retraite: 'aîné',
};
const BUILDING_LABEL = {
  hutte: 'les huttes', maison: 'les maisons', immeuble: 'les immeubles',
  ferme: 'les fermes', bucheron: 'le camp de bûcherons', carriere: 'la carrière',
  temple: 'le temple', ecole: "l'école", clinique: 'la clinique', marche: 'le marché',
  atelier: "l'atelier", garde: 'le poste de garde', grenier: 'le grenier',
  aqueduc: "l'aqueduc", universite: "l'université", usine: "l'usine", spatioport: 'le spatioport',
};
const TRAIT_PHRASE = {
  travailleur: 'que rien ne rebute au travail', paresseux: 'qui ménage toujours ses efforts',
  pieux: 'dont la dévotion est connue de tous', sceptique: 'qui doute de tout, même des évidences',
  ambitieux: 'que l’ambition dévore', généreux: 'qui donne sans compter',
  rebelle: 'qui ne plie devant aucune autorité', sociable: 'que tout le monde connaît',
  solitaire: 'qui fuit la foule', inventif: 'toujours en train de bricoler quelque chose',
  prudent: 'qui pèse chaque risque', audacieux: 'qui fonce là où les autres hésitent',
};

export function createEventState() {
  return {
    chronicle: [],        // entrées archivées, plus récentes d'abord
    pending: null,        // dilemme en attente de décision du joueur
    modifiers: [],        // effets temporaires {kind:'mood'|'unrest', amount, until}
    nextEventId: 1,
    lastEventDay: -999,
    recentCrises: [], // jours des crises récentes (directeur dramatique)
    lastDilemmaDay: -999,
    memory: {
      reputations: {},    // agentId -> {score, label, day}
      grudges: [],        // {a, b, aName, bName, reason, day, intensity}
      scheduled: [],      // conséquences différées {day, title, text, kind, effects, actors}
      anniversaries: [],  // {day, title, text}
      lastFamily: {},     // famille -> jour du dernier événement de cette famille
      lastActor: {},      // agentId -> jour de sa dernière apparition
      familyCounts: {},
      signatures: [],     // textes déjà racontés (anti-répétition stricte)
    },
  };
}

// ---------- petits utilitaires ----------
const jobOf = a => (a.sex === 'f' ? JOB_LABEL : JOB_LABEL_M)[a.job] || 'habitant';
const pronoun = a => (a.sex === 'f' ? 'elle' : 'il');
const ageOf = a => Math.floor(a.age);
const surname = a => a.name.split(' ').slice(1).join(' ') || a.name;
const firstName = a => a.name.split(' ')[0];

function describe(sim, a, withTrait = false) {
  let s = `${a.name}, ${jobOf(a)} de ${ageOf(a)} ans`;
  if (withTrait && TRAIT_PHRASE[a.trait]) s += `, ${TRAIT_PHRASE[a.trait]}`;
  return s;
}
function familyNote(sim, a) {
  const notes = [];
  if (a.partner) {
    const p = sim.agents.find(x => x.id === a.partner);
    if (p) notes.push(`conjoint${a.sex === 'f' ? 'e' : ''} de ${p.name}`);
  }
  if (a.children > 0) notes.push(`parent de ${a.children} enfant${a.children > 1 ? 's' : ''}`);
  if (a.faith) notes.push(`fidèle de ${a.faith}`);
  return notes.length ? ` (${notes.join(', ')})` : '';
}

function weightedPick(sim, items) {
  const total = items.reduce((s, i) => s + Math.max(0, i.weight), 0);
  if (total <= 0) return null;
  let r = sim.rng() * total;
  for (const i of items) { r -= Math.max(0, i.weight); if (r <= 0) return i; }
  return items[items.length - 1];
}

// Choisit un acteur réel, en favorisant les figures notables et en évitant
// de remettre en scène quelqu'un vu récemment.
function pickActor(sim, filter = () => true, { notable = true } = {}) {
  const mem = sim.eventState.memory;
  const pool = sim.agents.filter(a => filter(a) && (sim.day - (mem.lastActor[a.id] ?? -9999)) > 540);
  const fallback = pool.length ? pool : sim.agents.filter(filter);
  if (!fallback.length) return null;
  if (!notable) return sim.pick(fallback);
  const items = fallback.map(a => ({
    a,
    weight: 1
      + Math.min(3, a.education * 0.35)
      + Math.min(2, a.wealth / 25)
      + (a.age > 55 ? 1.2 : 0)
      + (Math.abs(mem.reputations[a.id]?.score || 0) * 0.8),
  }));
  return weightedPick(sim, items).a;
}
function pickPair(sim, filter = () => true) {
  const a = pickActor(sim, filter);
  if (!a) return null;
  const b = pickActor(sim, x => x.id !== a.id && surname(x) !== surname(a) && filter(x));
  return b ? [a, b] : null;
}

const count = (sim, type) => sim.buildings.filter(b => b.type === type).length;
const hasB = (sim, type) => count(sim, type) > 0;
const scale = sim => Math.max(1, Math.sqrt(sim.pop)); // échelle des montants

// ---------- effets (données sérialisables) ----------
function applyEffects(sim, effects = [], ctx = {}) {
  const mem = sim.eventState.memory;
  for (const e of effects) {
    switch (e.type) {
      case 'res':
        sim.res[e.res] = Math.max(0, (sim.res[e.res] || 0) + e.amount);
        break;
      case 'mood': {
        const targets = e.filter === 'faithful' ? sim.agents.filter(a => a.faith)
          : e.filter === 'sceptics' ? sim.agents.filter(a => !a.faith)
          : e.filter === 'workers' ? sim.agents.filter(a => a.age >= 14 && a.age < 70)
          : sim.agents;
        for (const a of targets) a.mood = Math.max(2, Math.min(98, a.mood + e.amount));
        break;
      }
      case 'moodTemp':
      case 'unrestTemp':
        sim.eventState.modifiers.push({
          kind: e.type === 'moodTemp' ? 'mood' : 'unrest',
          amount: e.amount, until: sim.day + (e.days || 90),
        });
        break;
      case 'actor': {
        const a = sim.agents.find(x => x.id === e.id);
        if (a) {
          if (e.health) a.health = Math.max(1, Math.min(100, a.health + e.health));
          if (e.mood) a.mood = Math.max(2, Math.min(98, a.mood + e.mood));
          if (e.wealth) a.wealth = Math.max(0, a.wealth + e.wealth);
          if (e.education) a.education = Math.min(10, a.education + e.education);
          if (e.sick) a.sick = Math.max(a.sick, e.sick);
          if (e.convert && sim.faith) a.faith = sim.faith.name;
          if (e.apostat) a.faith = null;
        }
        break;
      }
      case 'reputation': {
        const cur = mem.reputations[e.id] || { score: 0, label: '', day: sim.day };
        cur.score = Math.max(-5, Math.min(5, cur.score + e.delta));
        cur.label = e.label || cur.label;
        cur.day = sim.day;
        mem.reputations[e.id] = cur;
        break;
      }
      case 'grudge': {
        const a = sim.agents.find(x => x.id === e.a);
        const b = sim.agents.find(x => x.id === e.b);
        if (a && b && !mem.grudges.some(g => (g.a === e.a && g.b === e.b) || (g.a === e.b && g.b === e.a))) {
          mem.grudges.push({
            a: e.a, b: e.b, aName: a.name, bName: b.name,
            reason: e.reason || 'une vieille querelle', day: sim.day, intensity: e.intensity || 1,
          });
        }
        break;
      }
      case 'healGrudge':
        mem.grudges = mem.grudges.filter(g => !((g.a === e.a && g.b === e.b) || (g.a === e.b && g.b === e.a)));
        break;
      case 'schedule':
        mem.scheduled.push({
          day: sim.day + e.inDays, title: e.title, text: e.text,
          kind: e.kind || 'info', effects: e.effects || [], actors: e.actors || [],
          major: !!e.major,
        });
        break;
      case 'law':
        if (e.delta !== undefined) sim.laws[e.key] = Math.max(0, Math.min(100, sim.laws[e.key] + e.delta));
        if (e.set !== undefined) sim.laws[e.key] = e.set;
        break;
      case 'drought': sim.drought = Math.max(sim.drought, e.days || 60); break;
      case 'epidemic': sim.epidemic = Math.max(sim.epidemic, e.days || 45); break;
      case 'removeBuilding': {
        const idx = sim.buildings.findIndex(b => b.type === e.building);
        if (idx >= 0) { sim.buildings.splice(idx, 1); sim._buildingVersion = (sim._buildingVersion || 0) + 1; }
        break;
      }
      case 'neighborRelation': {
        const n = (sim.neighbors || []).find(x => x.name === e.name);
        if (n) n.relation = Math.max(-100, Math.min(100, n.relation + e.delta));
        break;
      }
      case 'migrants': {
        const room = Math.max(0, sim.housing() - sim.pop);
        const n = Math.min(room, e.count || 1);
        for (let i = 0; i < n; i++) sim.spawn(Math.floor(sim.rand(16, 48)));
        sim.stats.migrants += n;
        break;
      }
    }
  }
}

// ---------- archivage dans la chronique ----------
export function recordEvent(sim, spec) {
  const st = sim.eventState;
  if (st.memory.signatures.includes(spec.text)) {
    spec = { ...spec, text: `${spec.text} On en reparle encore, en ce ${sim.season().toLowerCase()} de l’an ${sim.year()}, comme d’un chapitre qui refuse de se fermer.` };
  }
  if (st.memory.signatures.includes(spec.text)) {
    spec = { ...spec, text: `${spec.text} (${sim.season()}, an ${sim.year()}.)` };
  }
  const entry = {
    id: st.nextEventId++,
    day: sim.day,
    year: sim.year(),
    season: sim.season(),
    title: spec.title,
    text: spec.text,
    kind: spec.kind || 'info',
    category: spec.category || 'monde',
    family: spec.family || 'divers',
    major: !!spec.major,
    actors: (spec.actors || []).map(a => (typeof a === 'object' ? a.name : a)),
    place: spec.place || null,
    context: spec.context || null, // instantané des conditions (audit anti-absurdité)
  };
  st.chronicle.unshift(entry);
  if (st.chronicle.length > 600) st.chronicle.pop();
  sim.pushLog(`${entry.title} — ${entry.text}`, entry.kind);
  const mem = st.memory;
  mem.lastFamily[entry.family] = sim.day;
  mem.familyCounts[entry.family] = (mem.familyCounts[entry.family] || 0) + 1;
  for (const a of spec.actors || []) if (typeof a === 'object') mem.lastActor[a.id] = sim.day;
  if (!mem.signatures.includes(entry.text)) mem.signatures.push(entry.text);
  if (entry.kind === 'alerte' && entry.major) st.recentCrises.push(sim.day);
  st.recentCrises = st.recentCrises.filter(d => sim.day - d < 240);
  if (mem.signatures.length > 900) mem.signatures.splice(0, mem.signatures.length - 900);
  st.lastEventDay = sim.day;
  // Les événements marquants reviennent en anniversaires, des années plus tard.
  const anniversaryWorthy = entry.major
    && !['decision', 'memoire', 'construction'].includes(entry.category)
    && !entry.family.startsWith('decouverte-')
    && st.memory.anniversaries.length < 12
    && sim.day - (st.memory.lastAnniversaryDay ?? -99999) > 1800; // un jalon commémoré par lustre, pas plus
  if (anniversaryWorthy) {
    st.memory.lastAnniversaryDay = sim.day;
    for (const years of [10]) {
      mem.anniversaries.push({
        day: sim.day + years * 360,
        title: `Il y a ${years} ans : ${entry.title.toLowerCase()}`,
        text: `On commémore les ${years} ans de l’événement qui a marqué ${sim.tier.name === 'Colonie' ? 'la colonie' : 'la cité'} : ${entry.text} Les anciens racontent, les enfants écoutent, et l’on trinque à ceux qui ont tenu bon.`,
      });
    }
  }
  return entry;
}

function contextOf(sim, extra = {}) {
  return {
    pop: sim.pop, season: sim.season(), tier: sim.tier.id,
    buildings: [...new Set(sim.buildings.map(b => b.type))],
    taxes: sim.laws.taxes, heuresTravail: sim.laws.heuresTravail,
    famine: !!sim.famine, unrest: Math.round(sim.unrest),
    faith: sim.faith ? sim.faith.name : null,
    ...extra,
  };
}

// ---------- catalogue de candidats contextuels ----------
// Chaque candidat : {family, cooldown, weight(sim), when(sim), build(sim)}
// `when` est la garde anti-absurdité : sans ses conditions, l'événement
// n'existe tout simplement pas dans ce monde.
function candidates(sim) {
  const L = sim.laws;
  const season = sim.season();
  const pop = sim.pop;
  const foodDays = pop > 0 ? sim.res.nourriture / (pop * 0.62) : 999;
  const housingShort = sim.housing() < pop;
  const adults = a => a.age >= 16 && a.age < 70;
  const list = [];
  const add = (family, cooldown, weight, when, build) => list.push({ family, cooldown, weight, when, build });

  // ----- climat et terre -----
  add('secheresse', 1800, () => 1.1, () => (season === 'Été' || season === 'Printemps') && hasB(sim, 'ferme') && sim.drought === 0, () => {
    const a = pickActor(sim, x => x.job === 'agriculteur');
    const who = a ? `${describe(sim, a)}${familyNote(sim, a)}, a été ${a.sex === 'f' ? 'la première' : 'le premier'} à le dire : la terre se craquelle entre les sillons.` : 'La terre se craquelle entre les sillons.';
    return {
      title: 'La terre a soif', category: 'climat', kind: 'alerte', major: pop >= 100,
      text: `${who} Pas une pluie depuis des semaines, la rivière baisse, et les récoltes de ${season.toLowerCase()} s’annoncent maigres. On puise dans les réserves et on regarde le ciel.`,
      actors: a ? [a] : [], place: 'les fermes',
      effects: [{ type: 'drought', days: 60 }, { type: 'moodTemp', amount: -2, days: 60 }],
    };
  });
  add('crue', 1800, () => 1.6, () => season === 'Printemps' && (hasB(sim, 'ferme') || hasB(sim, 'hutte')), () => {
    const a = pickActor(sim, adults);
    const loss = Math.round(sim.rand(15, 45) * scale(sim) * 0.4);
    return {
      title: 'La rivière déborde', category: 'climat', kind: 'alerte', major: pop >= 150,
      text: `La fonte des neiges a gonflé la rivière au-delà de ses berges. ${a ? `${describe(sim, a)}, a organisé la chaîne de seaux toute la nuit` : 'On a fait la chaîne de seaux toute la nuit'}, mais l’eau a emporté une partie des réserves et inondé les terres basses.`,
      actors: a ? [a] : [], place: 'la rivière',
      effects: [
        { type: 'res', res: 'nourriture', amount: -loss },
        ...(a ? [{ type: 'reputation', id: a.id, delta: 1, label: 'héros de la crue' }] : []),
      ],
    };
  });
  add('incendie-foret', 2200, () => sim.drought > 0 ? 1.6 : 0.45, () => (season === 'Été' || season === 'Automne') && hasB(sim, 'bucheron'), () => {
    const a = pickActor(sim, x => x.job === 'bucheron' || adults(x));
    return {
      title: 'Feu dans la forêt', category: 'climat', kind: 'alerte', major: pop >= 200,
      text: `Une étincelle, un vent sec, et la forêt s’embrase près du camp de bûcherons. ${a ? `${describe(sim, a, true)}, a mené la lutte contre les flammes` : 'Toute la communauté a lutté contre les flammes'} jusqu’à l’aube. Le bois brûlé manquera cet hiver, mais personne n’a péri.`,
      actors: a ? [a] : [], place: 'la forêt',
      effects: [
        { type: 'res', res: 'bois', amount: -Math.round(sim.rand(20, 60) * scale(sim) * 0.35) },
        { type: 'mood', amount: -2 },
        ...(a ? [{ type: 'reputation', id: a.id, delta: 1, label: 'a tenu tête aux flammes' }, { type: 'actor', id: a.id, health: -6 }] : []),
      ],
    };
  });
  add('hiver-rude', 1800, () => 1.8, () => season === 'Hiver' && pop >= 12, () => {
    const a = pickActor(sim, x => x.age >= 60);
    return {
      title: 'L’hiver le plus rude de mémoire', category: 'climat', kind: 'alerte',
      text: `Le gel mord les murs et la neige bloque les sentiers. ${a ? `${describe(sim, a)} jure n’avoir jamais vu un tel froid` : 'Les anciens jurent n’avoir jamais vu un tel froid'}. On brûle plus de bois, on se serre les uns contre les autres, et l’on compte les jours jusqu’au dégel.`,
      actors: a ? [a] : [], place: null,
      effects: [
        { type: 'res', res: 'bois', amount: -Math.round(sim.rand(10, 30) * scale(sim) * 0.3) },
        { type: 'moodTemp', amount: -2.5, days: 70 },
      ],
    };
  });
  add('recolte-record', 1200, () => 2, () => season === 'Automne' && hasB(sim, 'ferme') && sim.drought === 0 && !sim.famine, () => {
    const a = pickActor(sim, x => x.job === 'agriculteur');
    const gain = Math.round(pop * sim.rand(0.7, 1.4));
    return {
      title: 'Une récolte dont on parlera longtemps', category: 'climat', kind: 'joie',
      text: `Les champs ont donné au-delà de toute attente. ${a ? `${describe(sim, a)}${familyNote(sim, a)}, rit en montrant des épis hauts comme un enfant` : 'Les épis sont hauts comme des enfants'}. ${hasB(sim, 'grenier') ? 'Le grenier déborde' : 'On entasse la nourriture où l’on peut'}, et la table de la fête d’automne sera pleine.`,
      actors: a ? [a] : [], place: 'les fermes',
      effects: [{ type: 'res', res: 'nourriture', amount: gain }, { type: 'mood', amount: 3 }],
    };
  });
  add('migration-animale', 800, () => 1, () => pop >= 8, () => {
    const a = pickActor(sim, x => x.job === 'cueilleur' || adults(x));
    const what = sim.pick(['un troupeau de cerfs', 'une volée d’oies sauvages', 'un banc de poissons argentés dans la rivière', 'une meute de loups au loin, heureusement loin']);
    return {
      title: 'La nature passe', category: 'climat', kind: 'joie',
      text: `${a ? `${describe(sim, a)}, a donné l’alerte au petit matin` : 'Au petit matin'}, ${what} traverse le territoire. Les enfants courent regarder, les chasseurs prennent des notes, et la journée entière semble plus légère.`,
      actors: a ? [a] : [], place: 'la rivière',
      effects: [{ type: 'res', res: 'nourriture', amount: Math.round(pop * 0.25) }, { type: 'mood', amount: 1.5 }],
    };
  });

  // ----- santé -----
  add('epidemie', 1700, () => 0.85 + (housingShort ? 1 : 0) + (hasB(sim, 'aqueduc') ? -0.7 : 0.4),
    () => pop > 60 && sim.epidemic === 0, () => {
      const a = pickActor(sim, x => x.job === 'soignant') || pickActor(sim, adults);
      const dense = housingShort ? ' Le surpeuplement des logements n’aide en rien.' : '';
      const care = hasB(sim, 'clinique') ? ' La clinique ne désemplit pas, mais elle tient.' : ' Sans clinique, on soigne comme on peut, à la maison.';
      const disease = sim.pick(['la fièvre des marais', 'la toux grise', 'le mal des greniers', 'la fièvre des quais', 'le frisson d’hiver', 'la peste des rats']);
      sim.epidemicName = disease;
      return {
        title: `${disease[0].toUpperCase() + disease.slice(1)} se répand`, category: 'sante', kind: 'alerte', major: true,
        text: `On l’appelle ${disease}, et elle passe de maison en maison.${dense}${care} ${a ? `${describe(sim, a)}${familyNote(sim, a)}, ne dort presque plus` : 'On ne dort presque plus'}, entre les malades et les bien-portants qu’il faut rassurer.`,
        actors: a ? [a] : [], place: hasB(sim, 'clinique') ? 'la clinique' : 'les maisons',
        effects: [{ type: 'epidemic', days: 45 }, { type: 'moodTemp', amount: -3, days: 45 },
          ...(a ? [{ type: 'reputation', id: a.id, delta: 1, label: 'pilier pendant l’épidémie' }] : [])],
      };
    });
  add('remede', 700, () => 1.6, () => hasB(sim, 'clinique') || hasB(sim, 'universite'), () => {
    const a = pickActor(sim, x => x.job === 'soignant' || x.job === 'savant' || x.trait === 'inventif');
    if (!a) return null;
    const plant = sim.pick(['une écorce amère', 'une racine des marais', 'des feuilles séchées au soleil', 'une résine de conifère']);
    return {
      title: 'Un remède qui marche', category: 'sante', kind: 'joie',
      text: `${describe(sim, a, true)} a mis au point une préparation à base de ${plant} qui fait baisser les fièvres en une nuit. Les malades se relèvent, et le nom de ${firstName(a)} circule de bouche en bouche.`,
      actors: [a], place: hasB(sim, 'clinique') ? 'la clinique' : "l'université",
      effects: [
        { type: 'reputation', id: a.id, delta: 1.5, label: 'guérisseur reconnu' },
        { type: 'res', res: 'savoir', amount: Math.round(6 * scale(sim) * 0.3) },
        { type: 'mood', amount: 1.5 },
      ],
    };
  });
  add('accident-travail', 750, () => 1 + Math.max(0, L.heuresTravail - 9) * 0.5,
    () => sim.buildings.some(b => ['carriere', 'bucheron', 'usine', 'atelier'].includes(b.type)), () => {
      const a = pickActor(sim, x => ['tailleur', 'bucheron', 'ouvrier', 'artisan'].includes(x.job));
      if (!a) return null;
      const place = BUILDING_LABEL[sim.buildings.find(b => ['carriere', 'bucheron', 'usine', 'atelier'].includes(b.type)).type];
      const cause = L.heuresTravail > 10
        ? ` On murmure que les journées de ${L.heuresTravail} heures finissent par coûter plus cher qu’elles ne rapportent.`
        : ' Un moment d’inattention, rien de plus, mais les conséquences sont réelles.';
      return {
        title: 'Accident au travail', category: 'travail', kind: 'alerte',
        text: `${describe(sim, a)}${familyNote(sim, a)}, s’est blessé${a.sex === 'f' ? 'e' : ''} grièvement près de ${place}.${cause} ${pronoun(a) === 'elle' ? 'Elle' : 'Il'} devra se reposer des semaines, et sa famille serre les dents.`,
        actors: [a], place,
        effects: [
          { type: 'actor', id: a.id, health: -22, mood: -6 },
          { type: 'schedule', inDays: Math.round(sim.rand(40, 90)), kind: 'joie',
            title: `${firstName(a)} se relève`,
            text: `${a.name} marche de nouveau sans aide après son accident. La communauté avait cotisé pour sa famille ; ${pronoun(a)} n’oubliera pas, et le dit à qui veut l’entendre.`,
            actors: [a.name], effects: [{ type: 'actor', id: a.id, health: 12, mood: 8 }] },
        ],
      };
    });

  // ----- économie et métiers -----
  add('caravane', 600, () => 1.8, () => hasB(sim, 'marche') && sim.has('monnaie'), () => {
    const a = pickActor(sim, x => x.job === 'marchand');
    const gain = Math.round(sim.rand(25, 70) * scale(sim) * 0.35);
    const goods = sim.pick(['des étoffes teintes', 'du sel et des épices', 'des outils en métal fin', 'des graines inconnues', 'des livres reliés de cuir']);
    return {
      title: 'Une caravane au marché', category: 'economie', kind: 'joie',
      text: `Des marchands venus de loin ont dressé leurs étals au marché avec ${goods}. ${a ? `${describe(sim, a)}, a négocié ferme` : 'On a négocié ferme'}, la place a bourdonné trois jours, et le trésor s’en ressent.`,
      actors: a ? [a] : [], place: 'le marché',
      effects: [{ type: 'res', res: 'pieces', amount: gain }, { type: 'mood', amount: 1.5 }],
    };
  });
  add('invention-atelier', 650, () => 1.7, () => hasB(sim, 'atelier') || hasB(sim, 'universite'), () => {
    const a = pickActor(sim, x => (x.job === 'artisan' || x.job === 'savant' || x.job === 'ingenieur') && (x.trait === 'inventif' || x.education >= 4))
      || pickActor(sim, x => x.job === 'artisan' || x.job === 'savant');
    if (!a) return null;
    const thing = sim.pick(['un moulin à bras deux fois plus rapide', 'une charrue qui retourne la terre lourde', 'un métier à tisser ingénieux', 'une pompe qui monte l’eau de la rivière', 'un four qui cuit avec moitié moins de bois']);
    return {
      title: 'Les mains qui inventent', category: 'economie', kind: 'tech',
      text: `${describe(sim, a, true)} a présenté ${thing}. Les sceptiques ont essayé, puis se sont tus. Le savoir-faire de ${firstName(a)} va circuler dans tous les ateliers.`,
      actors: [a], place: hasB(sim, 'atelier') ? "l'atelier" : "l'université",
      effects: [
        { type: 'res', res: 'savoir', amount: Math.round(sim.rand(10, 24) * scale(sim) * 0.3) },
        { type: 'reputation', id: a.id, delta: 1.5, label: 'inventeur célébré' },
        { type: 'actor', id: a.id, wealth: 6 },
      ],
    };
  });
  add('prix-marche', 550, () => 1.3, () => hasB(sim, 'marche') && L.proprietePrivee, () => {
    const pair = pickPair(sim, x => x.job === 'marchand' || adults(x));
    if (!pair) return null;
    const [a, b] = pair;
    const good = sim.pick(['le grain', 'le bois de chauffage', 'la viande salée', 'les poteries', 'le poisson séché']);
    return {
      title: 'Querelle de prix au marché', category: 'economie', kind: 'alerte',
      text: `${describe(sim, a)}, accuse ${b.name} de faire grimper le prix de ${good} en gardant ses stocks. ${b.name} répond que les taxes de ${L.taxes} % ne se paient pas toutes seules. La foule prend parti, et les deux familles ne se parlent plus.`,
      actors: [a, b], place: 'le marché',
      effects: [
        { type: 'grudge', a: a.id, b: b.id, reason: `la querelle du prix de ${good}`, intensity: 1 },
        { type: 'mood', amount: -1 },
      ],
    };
  });
  add('grenier-pestes', 700, () => 1.2, () => hasB(sim, 'grenier') && sim.res.nourriture > pop * 4, () => {
    const a = pickActor(sim, x => x.job === 'magasinier') || pickActor(sim, adults);
    const loss = Math.round(sim.res.nourriture * sim.rand(0.04, 0.1));
    return {
      title: 'Les rats dans le grenier', category: 'economie', kind: 'alerte',
      text: `${a ? `${describe(sim, a)}, a découvert le désastre en ouvrant le grenier` : 'On a découvert le désastre en ouvrant le grenier'} : les rats ont festoyé des semaines dans les réserves. On colmate, on piège, on adopte des chats — et on jure de vérifier plus souvent.`,
      actors: a ? [a] : [], place: 'le grenier',
      effects: [{ type: 'res', res: 'nourriture', amount: -loss }],
    };
  });
  add('bois-environnement', 650, () => 1.4, () => hasB(sim, 'bucheron') && L.environnement >= 55, () => {
    const a = pickActor(sim, x => x.job === 'bucheron');
    if (!a) return null;
    return {
      title: 'La forêt qu’on épargne', category: 'economie', kind: 'info',
      text: `Avec des règles de protection à ${L.environnement} %, les bûcherons coupent moins et replantent. ${describe(sim, a)} râle contre la lenteur, puis admet que les jeunes pousses de l’an dernier tiennent bon. Le bois coûtera plus cher, la forêt durera.`,
      actors: [a], place: 'la forêt',
      effects: [{ type: 'mood', amount: 1 }],
    };
  });
  add('pollution-usine', 600, () => 1 + sim.pollution, () => hasB(sim, 'usine') && sim.pollution > 0.6, () => {
    const a = pickActor(sim, x => x.job === 'ouvrier' || adults(x));
    return {
      title: 'La fumée qui pique les yeux', category: 'economie', kind: 'alerte',
      text: `Les cheminées de l’usine noircissent le linge et font tousser les enfants des rues voisines. ${a ? `${describe(sim, a)}${familyNote(sim, a)}, a porté la plainte au conseil` : 'Une plainte a été portée au conseil'} : la prospérité, oui, mais pas à ce prix-là.`,
      actors: a ? [a] : [], place: "l'usine",
      effects: [{ type: 'moodTemp', amount: -2, days: 90 }, { type: 'unrestTemp', amount: 4, days: 90 }],
    };
  });

  // ----- gouvernance et lois -----
  add('petition-taxes', 700, () => 1 + Math.max(0, L.taxes - 28) * 0.12, () => L.taxes >= 30 && pop >= 25, () => {
    const a = pickActor(sim, x => adults(x) && (x.trait === 'rebelle' || x.trait === 'ambitieux')) || pickActor(sim, adults);
    if (!a) return null;
    return {
      title: 'Une pétition contre les taxes', category: 'gouvernance', kind: 'alerte', major: L.taxes >= 42,
      text: `${describe(sim, a, true)}${familyNote(sim, a)}, a fait circuler une pétition signée par des centaines de mains : à ${L.taxes} %, disent-ils, on travaille pour le trésor, plus pour sa famille. Le ton reste poli. Pour l’instant.`,
      actors: [a], place: null,
      dilemma: true,
      choices: [
        { id: 'baisser', label: 'Baisser les taxes de 7 points', hint: 'Le trésor maigrit, le peuple respire.',
          outcome: `L’annonce est acclamée. ${a.name} devient, pour un temps, la voix qui a fait plier le pouvoir sans violence.`,
          effects: [{ type: 'law', key: 'taxes', delta: -7 }, { type: 'mood', amount: 3 },
            { type: 'reputation', id: a.id, delta: 1, label: 'voix des mécontents' },
            { type: 'unrestTemp', amount: -5, days: 200 }] },
        { id: 'promettre', label: 'Promettre une révision l’an prochain', hint: 'On gagne du temps ; la promesse, elle, a une date.',
          outcome: `La délégation repart avec une promesse datée. Si elle n’est pas tenue, la prochaine pétition ne sera pas polie.`,
          effects: [{ type: 'unrestTemp', amount: 2, days: 120 },
            { type: 'schedule', inDays: 360, kind: 'alerte',
              title: 'La promesse arrive à échéance',
              text: `Un an après la pétition portée par ${a.name}, les signataires reviennent demander des comptes. Les promesses en politique ont une mémoire d’éléphant.`,
              actors: [a.name], effects: [{ type: 'unrestTemp', amount: 5, days: 120 }] }] },
        { id: 'refuser', label: 'Refuser : le trésor d’abord', hint: 'L’autorité tient ; la colère monte.',
          outcome: `Refus net. La pétition est rangée, mais ses signataires, eux, ne rangent rien. On murmure des mots plus durs que « pétition ».`,
          effects: [{ type: 'mood', amount: -3 }, { type: 'unrestTemp', amount: 8, days: 240 },
            { type: 'reputation', id: a.id, delta: 1, label: 'voix des mécontents' }] },
      ],
      effects: [],
    };
  });
  add('journees-longues', 700, () => 1.4, () => L.heuresTravail >= 11 && pop >= 30, () => {
    const a = pickActor(sim, x => adults(x) && x.children > 0) || pickActor(sim, adults);
    if (!a) return null;
    return {
      title: 'Des journées qui n’en finissent pas', category: 'gouvernance', kind: 'alerte',
      text: `${describe(sim, a)}${familyNote(sim, a)}, rentre quand les enfants dorment déjà, ${L.heuresTravail} heures après être parti${a.sex === 'f' ? 'e' : ''}. Autour des tables, on parle de plus en plus fort de ce que vaut une vie passée entière au travail.`,
      actors: [a], place: null,
      effects: [{ type: 'moodTemp', amount: -2.5, days: 100 }, { type: 'unrestTemp', amount: 4, days: 100 }],
    };
  });
  add('recensement', 1400, () => 1.1, () => sim.has('ecriture') && pop >= 120, () => {
    const a = pickActor(sim, x => x.education >= 3 || x.job === 'enseignant' || x.job === 'savant');
    return {
      title: 'Le grand recensement', category: 'gouvernance', kind: 'info',
      text: `${a ? `${describe(sim, a)}, a dirigé le premier recensement complet` : 'On a mené le premier recensement complet'} : ${pop} âmes comptées une à une, métiers, âges, foyers. Pour la première fois, la cité se voit elle-même en chiffres — et découvre ses vieillards, ses orphelins, ses bras manquants.`,
      actors: a ? [a] : [], place: null,
      effects: [{ type: 'res', res: 'savoir', amount: Math.round(8 * scale(sim) * 0.3) }],
    };
  });
  add('corruption', 800, () => 1.2, () => pop >= 150 && sim.res.pieces > 180 && count(sim, 'garde') * 60 < pop, () => {
    const a = pickActor(sim, adults);
    if (!a) return null;
    const loss = Math.round(Math.min(sim.res.pieces * 0.08, sim.rand(30, 90) * scale(sim) * 0.3));
    return {
      title: 'L’argent qui s’évapore', category: 'gouvernance', kind: 'alerte',
      text: `Les comptes ne balancent plus : ${loss} pièces ont disparu des coffres, par petites sommes, sur des mois. ${describe(sim, a)}, a sonné l’alerte. Sans garde suffisante ni registres serrés, le trésor attire les mains longues.`,
      actors: [a], place: null,
      effects: [
        { type: 'res', res: 'pieces', amount: -loss },
        { type: 'reputation', id: a.id, delta: 1, label: 'a dénoncé les détournements' },
        { type: 'unrestTemp', amount: 3, days: 80 },
      ],
    };
  });
  add('refugies', 750, () => 1.3, () => L.immigration >= 25 && pop >= 60, () => {
    const n = Math.max(2, Math.round(sim.rand(2, 6) * scale(sim) * 0.25));
    const room = sim.housing() - pop;
    const canHost = room >= n && foodDays > 12;
    return {
      title: 'Des familles à la porte', category: 'gouvernance', kind: canHost ? 'joie' : 'alerte', major: !canHost,
      text: canHost
        ? `${n} voyageurs épuisés, fuyant une vallée voisine ravagée, demandent asile. Il y a des toits libres et du pain en réserve : on les accueille, et leurs bras et leurs savoirs rejoignent la communauté.`
        : `${n} voyageurs épuisés demandent asile, mais les logements manquent et les réserves sont justes. Les accueillir serrera tout le monde ; les refuser laissera une tache sur la conscience collective.`,
      actors: [], place: null,
      dilemma: !canHost,
      choices: canHost ? null : [
        { id: 'accueillir', label: 'Les accueillir malgré tout', hint: 'Logements serrés, moral des anciens en baisse, mais de nouveaux bras.',
          outcome: 'On serre les rangs, on partage les toits et le pain. Les nouveaux venus travaillent d’arrache-pied pour mériter leur place, et la cité grandit d’autant.',
          effects: [{ type: 'migrants', count: n }, { type: 'mood', amount: -2 }, { type: 'moodTemp', amount: 1.5, days: 180 }] },
        { id: 'refuser', label: 'Les refuser, faute de place', hint: 'Les réserves sont protégées ; la réputation d’accueil en prend un coup.',
          outcome: 'On leur donne du pain pour la route et on referme la porte. Certains habitants ne l’oublieront pas, et la nouvelle voyagera plus vite que les réfugiés.',
          effects: [{ type: 'mood', amount: -3 }, { type: 'unrestTemp', amount: 3, days: 120 }] },
        { id: 'camp', label: 'Installer un camp et partager les rations', hint: 'Coûte de la nourriture et des pièces, préserve l’honneur et les bras.',
          outcome: 'Un camp de fortune s’élève près de la rivière, rationné mais digne. En quelques saisons, les tentes deviennent des maisons.',
          effects: [
            { type: 'res', res: 'nourriture', amount: -Math.round(pop * 0.5) },
            { type: 'res', res: 'pieces', amount: -Math.round(15 * scale(sim) * 0.4) },
            { type: 'migrants', count: Math.ceil(n / 2) }, { type: 'mood', amount: 1 },
          ] },
      ],
      effects: canHost ? [{ type: 'migrants', count: n }, { type: 'mood', amount: 1.5 }] : [],
    };
  });
  add('surpeuplement', 700, () => 1.5, () => housingShort && pop >= 50, () => {
    const a = pickActor(sim, x => adults(x) && x.children >= 2) || pickActor(sim, adults);
    if (!a) return null;
    return {
      title: 'Trop de monde sous les toits', category: 'gouvernance', kind: 'alerte',
      text: `${describe(sim, a)}${familyNote(sim, a)}, partage un logement prévu pour moitié moins de monde. ${pop} habitants pour ${sim.housing()} places : les nuits sont bruyantes, les maladies circulent, et les jeunes couples attendent un toit pour fonder leur foyer.`,
      actors: [a], place: 'les maisons',
      effects: [{ type: 'moodTemp', amount: -2, days: 90 }],
    };
  });

  // ----- foi -----
  add('charite-foi', 600, () => 1.6, () => !!sim.faith && sim.faith.doctrine.compassion >= 0.55 && (sim.famine || foodDays < 18) && hasB(sim, 'temple'), () => {
    const a = pickActor(sim, x => x.job === 'pretre' && x.faith) || pickActor(sim, x => !!x.faith);
    if (!a) return null;
    return {
      title: 'Les tables de la compassion', category: 'foi', kind: 'joie',
      text: `Devant le temple de ${sim.faith.name}, ${describe(sim, a)} fait servir des repas chauds à quiconque a faim, croyant ou non. La doctrine de compassion n’est pas qu’un mot : en période de disette, elle nourrit.`,
      actors: [a], place: 'le temple',
      effects: [
        { type: 'res', res: 'nourriture', amount: Math.round(pop * 0.35) },
        { type: 'mood', amount: 3 },
        { type: 'reputation', id: a.id, delta: 1.5, label: 'main tendue des affamés' },
      ],
    };
  });
  add('schisme', 1000, () => 1.2, () => !!sim.faith && sim.faith.doctrine.rigueur >= 0.6 && pop >= 120
    && sim.agents.some(a => a.trait === 'sceptique' && a.age >= 18), () => {
      const a = pickActor(sim, x => x.trait === 'sceptique' && x.age >= 18);
      const p = pickActor(sim, x => x.job === 'pretre');
      if (!a) return null;
      return {
        title: 'La foi se fissure', category: 'foi', kind: 'alerte', major: true,
        text: `${describe(sim, a, true)} , conteste publiquement la rigueur des prêtres de ${sim.faith.name} : « Une foi qui punit plus qu’elle ne console a perdu son chemin. » ${p ? `${p.name} répond du haut des marches du temple` : 'Le temple répond par le silence, puis par des sermons plus durs'}. Des familles se déchirent à table.`,
        actors: p ? [a, p] : [a], place: hasB(sim, 'temple') ? 'le temple' : null,
        dilemma: true,
        choices: [
          { id: 'tolerer', label: 'Laisser le débat vivre', hint: 'La foi perd des fidèles, la liberté gagne des partisans.',
            outcome: 'Le débat fait rage des mois, puis s’apaise. Certains quittent la foi, d’autres y reviennent par conviction plutôt que par peur.',
            effects: [{ type: 'mood', amount: 1 }, { type: 'actor', id: a.id, mood: 6 },
              { type: 'reputation', id: a.id, delta: 1, label: 'voix du débat' }] },
          { id: 'soutenir-temple', label: 'Soutenir le temple', hint: 'Cohésion des fidèles, amertume des sceptiques.',
            outcome: 'L’autorité tranche pour le temple. Les fidèles se resserrent, les sceptiques se taisent — en public, du moins. Les rancunes, elles, ne se taisent pas.',
            effects: [{ type: 'mood', filter: 'faithful', amount: 3 }, { type: 'mood', filter: 'sceptics', amount: -5 },
              ...(p ? [{ type: 'grudge', a: a.id, b: p.id, reason: 'le schisme étouffé', intensity: 2 }] : [])] },
          { id: 'mediation', label: 'Convoquer une médiation publique', hint: 'Coûte du temps et des pièces ; peut réconcilier.',
            outcome: 'Trois jours de discussions sous le grand arbre. On ne s’accorde pas sur tout, mais on se reparle, et la rigueur des sermons s’adoucit.',
            effects: [{ type: 'res', res: 'pieces', amount: -Math.round(12 * scale(sim) * 0.4) },
              { type: 'mood', amount: 2.5 }] },
        ],
        effects: [],
      };
    });
  add('sermon', 520, () => 1.2, () => !!sim.faith && hasB(sim, 'temple') && (sim.faithShare || 0) > 0.25, () => {
    const a = pickActor(sim, x => x.job === 'pretre');
    if (!a) return null;
    const theme = sim.faith.doctrine.compassion >= 0.6 ? 'le pardon et le partage'
      : sim.faith.doctrine.rigueur >= 0.6 ? 'la discipline et le devoir' : 'la gratitude envers la terre';
    return {
      title: 'Un sermon dont on reparle', category: 'foi', kind: 'foi',
      text: `${describe(sim, a)}, a prêché sur ${theme} devant un temple comble. Même des non-croyants sont restés écouter au fond. Pendant des jours, les conversations commencent par « comme disait ${firstName(a)}… ».`,
      actors: [a], place: 'le temple',
      effects: [{ type: 'mood', filter: 'faithful', amount: 2.5 }, { type: 'res', res: 'foi', amount: Math.round(8 * scale(sim) * 0.3) }],
    };
  });
  add('fete-foi', 720, () => 1.3, () => !!sim.faith && pop >= 60 && (sim.faithShare || 0) > 0.3, () => {
    const a = pickActor(sim, x => !!x.faith && adults(x));
    return {
      title: `La grande fête de ${sim.faith.name}`, category: 'foi', kind: 'joie',
      text: `Lanternes, chants et tables dressées dans les rues : la fête de ${sim.faith.name} a rassemblé ${Math.round((sim.faithShare || 0) * 100)} % de la population — et bien des curieux. ${a ? `${describe(sim, a)}, a dansé jusqu’à l’aube` : 'On a dansé jusqu’à l’aube'}.`,
      actors: a ? [a] : [], place: hasB(sim, 'temple') ? 'le temple' : 'les rues',
      effects: [{ type: 'mood', amount: 4 }, { type: 'res', res: 'nourriture', amount: -Math.round(pop * 0.3) }],
    };
  });

  // ----- éducation et savoir -----
  add('enfant-prodige', 700, () => 1.4, () => hasB(sim, 'ecole') && sim.agents.some(a => a.age >= 7 && a.age < 15 && a.education >= 2), () => {
    const a = pickActor(sim, x => x.age >= 7 && x.age < 15 && x.education >= 2);
    if (!a) return null;
    const talent = sim.pick(['résout de tête des calculs qui font pâlir les marchands', 'dessine des cartes d’une précision troublante', 'récite des généalogies entières sans une erreur', 'a construit un petit moulin qui fonctionne vraiment']);
    return {
      title: 'L’enfant dont tout le monde parle', category: 'savoir', kind: 'joie',
      text: `${describe(sim, a)}${familyNote(sim, a)}, ${talent}. L’enseignant${sim.agents.some(x => x.job === 'enseignant') ? '' : ' de fortune'} demande qu’on lui donne des livres, du temps, et surtout qu’on ne l’envoie pas aux champs trop tôt.`,
      actors: [a], place: "l'école",
      effects: [
        { type: 'actor', id: a.id, education: 1.5 },
        { type: 'reputation', id: a.id, delta: 1, label: 'enfant prodige' },
        { type: 'schedule', inDays: 360 * 6, kind: 'joie',
          title: `${firstName(a)} a grandi`,
          text: `L’enfant prodige d’il y a six ans, ${a.name}, est devenu un pilier du savoir local. Ceux qui avaient cru en ${pronoun(a) === 'elle' ? 'elle' : 'lui'} racontent l’histoire avec fierté.`,
          actors: [a.name], effects: [{ type: 'res', res: 'savoir', amount: Math.round(20 * scale(sim) * 0.4) }] },
      ],
    };
  });
  add('pamphlet', 800, () => 1.2, () => sim.has('imprimerie') && pop >= 200, () => {
    const a = pickActor(sim, x => x.education >= 4 || x.trait === 'rebelle');
    if (!a) return null;
    const target = L.taxes >= 25 ? `les taxes de ${L.taxes} %` : L.heuresTravail >= 10 ? `les journées de ${L.heuresTravail} heures` : 'les privilèges des notables';
    return {
      title: 'Des feuilles volantes dans les rues', category: 'savoir', kind: 'alerte',
      text: `Un pamphlet imprimé en secret circule de main en main : il dénonce ${target} avec une verve qui fait rire et réfléchir. On soupçonne ${describe(sim, a)}, qui nie en souriant. L’imprimerie a donné des ailes aux idées.`,
      actors: [a], place: 'les rues',
      effects: [{ type: 'unrestTemp', amount: 4, days: 100 }, { type: 'reputation', id: a.id, delta: 1, label: 'plume redoutée' }],
    };
  });
  add('etoiles', 800, () => 1.1, () => hasB(sim, 'universite'), () => {
    const a = pickActor(sim, x => x.job === 'savant');
    if (!a) return null;
    return {
      title: 'Les yeux levés vers le ciel', category: 'savoir', kind: 'tech',
      text: `${describe(sim, a, true)} a passé la saison à cartographier les étoiles depuis le toit de l’université. Ses tables permettront de semer et de naviguer au meilleur moment — et font rêver les enfants qui l’écoutent.`,
      actors: [a], place: "l'université",
      effects: [{ type: 'res', res: 'savoir', amount: Math.round(sim.rand(15, 35) * scale(sim) * 0.35) }, { type: 'mood', amount: 1 }],
    };
  });
  add('voyageur-erudit', 700, () => 1.1, () => pop >= 30 && L.immigration >= 15 && (hasB(sim, 'marche') || hasB(sim, 'ecole')), () => {
    const a = pickActor(sim, adults);
    const subject = sim.pick(['les plantes médicinales des montagnes', 'l’art de bâtir des ponts', 'les langues des peuples lointains', 'la conservation des grains']);
    return {
      title: 'Un voyageur qui sait des choses', category: 'savoir', kind: 'tech',
      text: `Un érudit de passage a été hébergé ${a ? `chez ${describe(sim, a)}` : 'chez l’habitant'} tout un mois, en échange de leçons sur ${subject}. Il est reparti un matin, laissant des notes précieuses et des enfants qui posent trop de questions.`,
      actors: a ? [a] : [], place: null,
      effects: [{ type: 'res', res: 'savoir', amount: Math.round(sim.rand(10, 22) * scale(sim) * 0.3) }],
    };
  });

  // ----- vie des habitants -----
  add('sagesse-ancien', 600, () => 1.3, () => sim.agents.some(a => a.age >= 68), () => {
    const a = pickActor(sim, x => x.age >= 68);
    if (!a) return null;
    const memory = sim.year() > 8
      ? `« Quand nous n’étions que ${Math.max(3, Math.round(pop / 12))} âmes ici… » commence-${pronoun(a)}, et tout le monde se tait.`
      : `« Cette terre nous a tout donné, si on la respecte », dit-${pronoun(a)}.`;
    return {
      title: 'La mémoire vivante', category: 'peuple', kind: 'joie',
      text: `${describe(sim, a)}${familyNote(sim, a)}, raconte le passé aux jeunes rassemblés. ${memory} Les histoires des anciens sont le ciment invisible de la communauté.`,
      actors: [a], place: null,
      effects: [{ type: 'mood', amount: 1.5 }, { type: 'reputation', id: a.id, delta: 0.5, label: 'mémoire du peuple' }],
    };
  });
  add('querelle-familles', 520, () => 1.3, () => pop >= 35, () => {
    const pair = pickPair(sim, adults);
    if (!pair) return null;
    const [a, b] = pair;
    const cause = sim.pick(['une clôture déplacée de quelques pas', 'un héritage contesté', 'des bêtes entrées dans le potager', 'une promesse de mariage rompue', 'un outil prêté jamais rendu']);
    return {
      title: 'Deux familles qui ne se parlent plus', category: 'peuple', kind: 'alerte',
      text: `Tout est parti de ${cause}. ${describe(sim, a)} et ${describe(sim, b)} se sont dit des mots qu’on ne reprend pas, devant témoins. Les ${surname(a)} et les ${surname(b)} évitent désormais le même côté de la rue.`,
      actors: [a, b], place: null,
      effects: [{ type: 'grudge', a: a.id, b: b.id, reason: cause, intensity: 1 }, { type: 'mood', amount: -1 }],
    };
  });
  add('generosite', 560, () => 1.3, () => sim.agents.some(a => a.trait === 'généreux' && a.wealth >= 12), () => {
    const a = pickActor(sim, x => x.trait === 'généreux' && x.wealth >= 12);
    if (!a) return null;
    const gift = Math.round(Math.min(a.wealth * 0.5, sim.rand(8, 25)));
    return {
      title: 'Un don qui fait des vagues', category: 'peuple', kind: 'joie',
      text: `${describe(sim, a, true)}${familyNote(sim, a)}, a donné une part de sa fortune pour ${sim.famine || foodDays < 15 ? 'nourrir les familles les plus touchées' : 'réparer le toit des voisins les plus pauvres'}. Le geste a été imité par d’autres, plus modestement, mais le cœur y était.`,
      actors: [a], place: null,
      effects: [
        { type: 'actor', id: a.id, wealth: -gift, mood: 5 },
        { type: 'mood', amount: 2 },
        { type: 'reputation', id: a.id, delta: 1.5, label: 'cœur généreux' },
      ],
    };
  });
  add('mariage-remarque', 650, () => 1.1, () => sim.agents.some(a => a.partner && a.age >= 18 && a.age <= 40), () => {
    const a = pickActor(sim, x => x.partner && x.age >= 18 && x.age <= 40);
    if (!a) return null;
    const p = sim.agents.find(x => x.id === a.partner);
    if (!p) return null;
    const faithNote = sim.faith && a.faith && !p.faith
      ? ` Elle unit une fidèle de ${sim.faith.name} et un sceptique, ce qui fait jaser — puis réfléchir.`
      : sim.faith && a.faith && p.faith ? ` La cérémonie, sous les auspices de ${sim.faith.name}, a ému même les plus endurcis.` : '';
    return {
      title: 'Un mariage dont on se souviendra', category: 'peuple', kind: 'joie',
      text: `${a.name} et ${p.name} se sont mariés devant toute la communauté.${faithNote} On a mangé, dansé, et pleuré un peu. Ces unions-là tissent le tissu social plus sûrement que les lois.`,
      actors: [a, p], place: hasB(sim, 'temple') && a.faith ? 'le temple' : 'la place commune',
      effects: [{ type: 'mood', amount: 2 }, { type: 'actor', id: a.id, mood: 10 }, { type: 'actor', id: p.id, mood: 10 }],
    };
  });
  add('crime-organise', 750, () => 0.8 + sim.unrest / 40, () => pop >= 80 && sim.unrest >= 20, () => {
    const a = pickActor(sim, x => x.job === 'garde') || pickActor(sim, adults);
    const loss = Math.round(Math.min(sim.res.pieces * 0.06 + 10, sim.rand(25, 80) * scale(sim) * 0.3));
    return {
      title: 'Des vols trop bien organisés', category: 'peuple', kind: 'alerte', major: true,
      text: `Ce ne sont plus des vols d’occasion : une bande connaît les rondes, les serrures et les jours de paie. ${a ? `${describe(sim, a)} mène l’enquête` : 'L’enquête piétine'}, mais ${count(sim, 'garde') === 0 ? 'sans poste de garde, la cité est une proie facile' : 'la garde est débordée'}. L’agitation de ${Math.round(sim.unrest)} % nourrit les ombres.`,
      actors: a ? [a] : [], place: 'les rues',
      dilemma: true,
      choices: [
        { id: 'renforcer', label: 'Financer une garde renforcée', hint: 'Coûte des pièces, rassure durablement.',
          outcome: 'Patrouilles doublées, lanternes aux carrefours, registres des receleurs. En quelques mois, la bande se disperse et les rues redeviennent sûres.',
          effects: [{ type: 'res', res: 'pieces', amount: -Math.round(40 * scale(sim) * 0.5) },
            { type: 'unrestTemp', amount: -6, days: 240 }, { type: 'mood', amount: 2 }] },
        { id: 'amnistie', label: 'Amnistie contre dénonciations', hint: 'Peu coûteux, moralement inconfortable.',
          outcome: 'Les petits poissons parlent, les gros tombent. La méthode fait grincer des dents, mais les vols cessent presque du jour au lendemain.',
          effects: [{ type: 'unrestTemp', amount: -3, days: 180 }, { type: 'mood', amount: -1 }] },
        { id: 'laisser', label: 'Laisser faire, le trésor d’abord', hint: 'Aucun coût immédiat ; les vols continueront.',
          outcome: 'On économise, et les vols continuent. Les marchands engagent leurs propres gardes, les pauvres subissent, et la confiance s’effrite.',
          effects: [{ type: 'res', res: 'pieces', amount: -loss }, { type: 'unrestTemp', amount: 6, days: 200 },
            { type: 'mood', amount: -2.5 }] },
      ],
      effects: [],
    };
  });
  add('heros-quotidien', 600, () => 1.1, () => pop >= 25, () => {
    const a = pickActor(sim, x => adults(x) && (x.trait === 'audacieux' || x.trait === 'généreux')) || pickActor(sim, adults);
    if (!a) return null;
    const deed = sim.pick([
      'a plongé dans la rivière pour tirer un enfant des rapides',
      'a porté un voisin blessé sur son dos jusqu’à la maison, de nuit, sous la pluie',
      's’est interposé entre deux hommes armés de couteaux et les a désarmés par la parole',
      'a partagé ses propres réserves avec trois familles sans rien demander',
    ]);
    return {
      title: 'Un geste qu’on racontera', category: 'peuple', kind: 'joie',
      text: `${describe(sim, a, true)}${familyNote(sim, a)}, ${deed}. Pas de médaille ici, mais le respect de tous — ce qui, dans une communauté, vaut plus cher.`,
      actors: [a], place: null,
      effects: [
        { type: 'reputation', id: a.id, delta: 2, label: 'héros du quotidien' },
        { type: 'mood', amount: 2 },
        { type: 'schedule', inDays: 360 * 3, kind: 'joie',
          title: `On n’a pas oublié ${firstName(a)}`,
          text: `Trois ans après son geste, ${a.name} est toujours salué avec un respect particulier. Les enfants demandent qu’on leur raconte encore l’histoire.`,
          actors: [a.name], effects: [{ type: 'mood', amount: 1 }] },
      ],
    };
  });

  // ----- dilemmes de ressources -----
  add('dilemme-disette', 900, () => 1.6, () => (sim.famine || foodDays < 10) && pop >= 20, () => {
    const a = pickActor(sim, x => x.job === 'agriculteur' || x.job === 'magasinier') || pickActor(sim, adults);
    return {
      title: 'Les réserves fondent', category: 'gouvernance', kind: 'alerte', major: true,
      text: `Il reste à peine ${Math.max(1, Math.round(foodDays))} jours de nourriture pour ${pop} habitants. ${a ? `${describe(sim, a)}, a fait les comptes devant le conseil` : 'Les comptes sont sans appel'} : il faut décider maintenant, avant que la faim ne décide à votre place.`,
      actors: a ? [a] : [], place: hasB(sim, 'grenier') ? 'le grenier' : null,
      dilemma: true,
      choices: [
        { id: 'rationner', label: 'Rationner strictement', hint: 'Active le rationnement ; moral en baisse, réserves épargnées.',
          outcome: 'Les rations sont comptées au gramme près. On a faim, mais on tient jusqu’à la récolte, et personne ne meurt de faim.',
          effects: [{ type: 'law', key: 'rationnement', set: true }, { type: 'mood', amount: -3 }] },
        { id: 'acheter', label: 'Acheter du grain à prix d’or', hint: 'Vide une partie du trésor, nourrit tout le monde.',
          outcome: 'Des charrettes de grain arrivent des vallées voisines, payées au prix fort. Les ventres se remplissent ; le trésor, lui, tousse.',
          effects: [
            { type: 'res', res: 'pieces', amount: -Math.round(Math.min(sim.res.pieces, 60 * scale(sim) * 0.6)) },
            { type: 'res', res: 'nourriture', amount: Math.round(pop * 2.2) }, { type: 'mood', amount: 1 },
          ] },
        { id: 'chasse', label: 'Envoyer des expéditions de chasse et de pêche', hint: 'Risqué, mais peut rapporter gros.',
          outcome: 'Les expéditions reviennent chargées de poisson et de gibier. La disette recule, et les chasseurs deviennent des héros de table.',
          effects: [
            { type: 'res', res: 'nourriture', amount: Math.round(pop * sim.rand(0.9, 1.8)) },
            { type: 'mood', amount: 1.5 },
          ] },
      ],
      effects: [],
    };
  });
  add('dilemme-tresor', 1100, () => 1.1, () => sim.res.pieces > 260 && pop >= 150, () => {
    const a = pickActor(sim, x => x.education >= 4 || x.job === 'marchand') || pickActor(sim, adults);
    return {
      title: 'Un trésor qui dort', category: 'gouvernance', kind: 'info', major: true,
      text: `Le trésor déborde : ${Math.floor(sim.res.pieces)} pièces dorment dans les coffres. ${a ? `${describe(sim, a)} pose la question au conseil` : 'La question est posée au conseil'} : à quoi sert l’or d’une cité, sinon à ses habitants ?`,
      actors: a ? [a] : [], place: null,
      dilemma: true,
      choices: [
        { id: 'travaux', label: 'Grands travaux publics', hint: 'Coûte cher, embellit et emploie.',
          outcome: 'Rues pavées, fontaines, halles couvertes : la cité change de visage en une saison, et des centaines de bras ont travaillé.',
          effects: [{ type: 'res', res: 'pieces', amount: -Math.round(sim.res.pieces * 0.35) },
            { type: 'mood', amount: 4 }, { type: 'moodTemp', amount: 2, days: 360 }] },
        { id: 'baisse-taxes', label: 'Baisser les taxes de 8 points', hint: 'Le peuple respire, le trésor se remplit moins vite.',
          outcome: 'L’annonce est acclamée sur la place. Les familles respirent, les ateliers embauchent, et l’on reparle de l’avenir avec le sourire.',
          effects: [{ type: 'law', key: 'taxes', delta: -8 }, { type: 'mood', amount: 4 },
            { type: 'unrestTemp', amount: -6, days: 240 }] },
        { id: 'reserve', label: 'Garder la réserve pour les mauvais jours', hint: 'Prudent ; certains crieront à l’avarice.',
          outcome: 'On garde l’or au coffre, au cas où. Les prudents approuvent, les impatients grognent. L’avenir dira qui avait raison.',
          effects: [{ type: 'mood', amount: -1 }] },
      ],
      effects: [],
    };
  });
  add('dilemme-foret', 1000, () => 1.1, () => hasB(sim, 'bucheron') && sim.res.bois < 40 && L.environnement >= 35, () => {
    const a = pickActor(sim, x => x.job === 'bucheron');
    if (!a) return null;
    return {
      title: 'Le bois manque, la forêt regarde', category: 'gouvernance', kind: 'alerte',
      text: `Les chantiers réclament du bois, les réserves sont basses, et la vieille forêt — protégée à ${L.environnement} % — est là, tentante. ${describe(sim, a)}, attend les ordres, hache à l’épaule.`,
      actors: [a], place: 'la forêt',
      dilemma: true,
      choices: [
        { id: 'couper', label: 'Ouvrir la vieille forêt à la coupe', hint: 'Bois rapide, protection environnementale réduite.',
          outcome: 'Les troncs centenaires tombent en quelques semaines. Les chantiers repartent, mais les anciens détournent les yeux en passant.',
          effects: [{ type: 'res', res: 'bois', amount: Math.round(120 * scale(sim) * 0.5) },
            { type: 'law', key: 'environnement', delta: -20 }, { type: 'mood', amount: -1.5 }] },
        { id: 'tenir', label: 'Tenir la protection, rationner le bois', hint: 'Constructions ralenties, forêt intacte.',
          outcome: 'On fait durer chaque planche, on répare au lieu de bâtir. La forêt reste debout, et les enfants y joueront encore.',
          effects: [{ type: 'mood', amount: 1.5 }, { type: 'moodTemp', amount: -1, days: 120 }] },
        { id: 'acheter-bois', label: 'Acheter du bois aux voisins', hint: 'Coûte des pièces, épargne la forêt.',
          outcome: 'Des trains de bois descendent la rivière. C’est cher, mais la vieille forêt demeure, et le commerce crée des liens.',
          effects: [{ type: 'res', res: 'pieces', amount: -Math.round(Math.min(sim.res.pieces, 45 * scale(sim) * 0.5)) },
            { type: 'res', res: 'bois', amount: Math.round(90 * scale(sim) * 0.5) }] },
      ],
      effects: [],
    };
  });



  add('demande-groupe', 900, () => 1.5, () => pop >= 80 && sim.factions().some(f => f.sat < 34), () => {
    const f = sim.factions().filter(x => x.sat < 34).sort((a, b) => a.sat - b.sat)[0];
    const a = pickActor(sim, adults);
    const demands = {
      paysans: { ask: 'une baisse des taxes et des journées plus courtes', fix: [{ type: 'law', key: 'taxes', delta: -6 }, { type: 'law', key: 'heuresTravail', delta: -1 }] },
      marchands: { ask: 'une baisse des taxes et la garantie de la propriété privée', fix: [{ type: 'law', key: 'taxes', delta: -7 }, { type: 'law', key: 'proprietePrivee', set: true }] },
      clerge: { ask: 'plus d’honneur et de moyens pour la foi', fix: [{ type: 'res', res: 'pieces', amount: -Math.round(30 * scale(sim) * 0.5) }, { type: 'mood', filter: 'faithful', amount: 4 }] },
      savants: { ask: 'des écoles et la liberté de pensée', fix: [{ type: 'law', key: 'ecoleObligatoire', set: true }, { type: 'law', key: 'liberteCulte', set: true }] },
      garde: { ask: 'un budget et une autorité renforcés', fix: [{ type: 'res', res: 'pieces', amount: -Math.round(35 * scale(sim) * 0.5) }, { type: 'unrestTemp', amount: -6, days: 200 }] },
      libres: { ask: 'la liberté de culte et la fin des privilèges', fix: [{ type: 'law', key: 'liberteCulte', set: true }, { type: 'law', key: 'religionEtat', set: false }] },
    };
    const d = demands[f.id] || demands.paysans;
    return {
      title: `${f.name} : la délégation`, category: 'gouvernance', kind: 'alerte', major: true,
      text: `Les ${f.name.toLowerCase()} (${f.members} membres, satisfaction ${f.sat} %) ont envoyé une délégation${a ? ` menée par ${describe(sim, a)}` : ''} : ils demandent ${d.ask}. Le ton est ferme, les arguments chiffrés. Derrière eux, tout un camp attend ta réponse.`,
      actors: a ? [a] : [], place: null,
      dilemma: true,
      choices: [
        { id: 'ceder', label: 'Accéder à leur demande', hint: 'Le camp s’apaise ; d’autres peuvent s’enhardir.',
          outcome: `La délégation repart satisfaite. Les ${f.name.toLowerCase()} racontent partout que le pouvoir écoute — ce qui, en politique, est une monnaie précieuse.`,
          effects: [...d.fix, { type: 'mood', amount: 2 }, { type: 'unrestTemp', amount: -5, days: 200 }] },
        { id: 'compromis', label: 'Compromis et promesses datées', hint: 'Moitié des concessions, moitié de la colère.',
          outcome: `On négocie jusqu’à la nuit. Personne n’obtient tout, tout le monde repart avec quelque chose. La colère retombe d’un cran.`,
          effects: [{ type: 'mood', amount: 0.5 }, { type: 'unrestTemp', amount: -2, days: 140 }] },
        { id: 'refuser', label: 'Refuser net', hint: 'L’autorité tient ; la rancœur grandit.',
          outcome: `La délégation repart les mains vides et le cœur dur. Dans les ateliers et les champs, on répète la scène en serrant les dents.`,
          effects: [{ type: 'mood', amount: -2.5 }, { type: 'unrestTemp', amount: 7, days: 240 }] },
      ],
      effects: [],
    };
  });

  // ----- voisins et diplomatie -----
  const neighbors = sim.neighbors || [];
  add('caravane-voisin', 800, () => 1.5, () => neighbors.length && hasB(sim, 'marche') && sim.has('monnaie'), () => {
    const n = sim.pick(neighbors);
    const a = pickActor(sim, x => x.job === 'marchand') || pickActor(sim, adults);
    const gain = Math.round(sim.rand(18, 55) * scale(sim) * 0.35 * (n.tradeDeal ? 1.6 : 1));
    return {
      title: `Les marchands de ${n.name}`, category: 'diplomatie', kind: 'joie',
      text: `Une caravane de ${n.name}, ${n.distance} jour${n.distance > 1 ? 's' : ''} de route, a déballé son ${n.specialty} au marché. ${a ? `${describe(sim, a)}, a mené les négociations` : 'Les négociations ont duré deux jours'}, entre compliments et marchandage serré. ${n.tradeDeal ? 'L’accord commercial porte ses fruits.' : 'On parle déjà d’un accord plus durable.'}`,
      actors: a ? [a] : [], place: 'le marché',
      effects: [{ type: 'res', res: 'pieces', amount: gain }, { type: 'mood', amount: 1 }],
    };
  });
  add('dispute-frontiere', 1000, () => 1.2, () => neighbors.some(n => n.relation < 0) && pop >= 80, () => {
    const n = sim.pick(neighbors.filter(x => x.relation < 0));
    const a = pickActor(sim, x => x.job === 'garde' || adults(x));
    return {
      title: `Tension avec ${n.name}`, category: 'diplomatie', kind: 'alerte', major: true,
      text: `Des bûcherons de ${n.name} ont coupé dans la forêt que vos habitants considèrent comme leur. ${a ? `${describe(sim, a)}, a été envoyé parlementer` : 'Un émissaire a été envoyé'} ; le ton de ${n.name}, peuple ${n.temperament}, est resté froid. La frontière n’est qu’une ligne dans les têtes — jusqu’au jour où elle saigne.`,
      actors: a ? [a] : [], place: 'la forêt',
      dilemma: true,
      choices: [
        { id: 'partager', label: 'Partager la forêt par accord écrit', hint: 'Moins de bois, relations apaisées durablement.',
          outcome: `L’accord est signé sous un grand chêne. Chacun coupe son versant, et les deux peuples trinquent à la paix des forêts.`,
          effects: [{ type: 'res', res: 'bois', amount: -Math.round(30 * scale(sim) * 0.4) }, { type: 'mood', amount: 1.5 }, { type: 'neighborRelation', name: n.name, delta: 14 }] },
        { id: 'tenir', label: 'Tenir la frontière, garde à l’appui', hint: 'Coûte des pièces, relations glaciales.',
          outcome: `Des patrouilles gardent désormais la lisière. ${n.name} recule, mais n’oubliera pas l’humiliation.`,
          effects: [{ type: 'res', res: 'pieces', amount: -Math.round(35 * scale(sim) * 0.5) }, { type: 'unrestTemp', amount: 2, days: 120 }, { type: 'neighborRelation', name: n.name, delta: -16 }] },
        { id: 'don', label: 'Offrir un don généreux', hint: 'Le trésor paie, l’amitié peut naître.',
          outcome: `Le don surprend ${n.name}, qui répond par un festin. D’une dispute de bûcherons naît peut-être une alliance.`,
          effects: [{ type: 'res', res: 'pieces', amount: -Math.round(Math.min(sim.res.pieces, 50 * scale(sim) * 0.5)) }, { type: 'mood', amount: 2 }, { type: 'neighborRelation', name: n.name, delta: 20 }] },
      ],
      effects: [],
    };
  });
  add('fete-voisins', 900, () => 1.2, () => neighbors.some(n => n.relation >= 35) && pop >= 60, () => {
    const n = sim.pick(neighbors.filter(x => x.relation >= 35));
    const a = pickActor(sim, adults);
    return {
      title: `${n.name} vient à la fête`, category: 'diplomatie', kind: 'joie',
      text: `Une délégation de ${n.name} est venue partager la fête de saison, apportant son ${n.specialty} et ses chansons. ${a ? `${describe(sim, a)}, a dansé avec leurs anciens` : 'On a dansé jusqu’à tard'}. Deux peuples qui fêtent ensemble se font rarement la guerre.`,
      actors: a ? [a] : [], place: null,
      effects: [{ type: 'mood', amount: 3 }, { type: 'res', res: 'nourriture', amount: Math.round(pop * 0.2) }],
    };
  });

  // ----- mémoire : rancunes et réputations -----
  const mem = sim.eventState.memory;
  add('rancune-escalade', 500, () => 1.5, () => mem.grudges.some(g => sim.day - g.day > 120
    && sim.agents.some(a => a.id === g.a) && sim.agents.some(a => a.id === g.b)), () => {
      const g = sim.pick(mem.grudges.filter(x => sim.day - x.day > 120));
      const a = sim.agents.find(x => x.id === g.a);
      const b = sim.agents.find(x => x.id === g.b);
      if (!a || !b) return null;
      const years = Math.max(1, Math.round((sim.day - g.day) / 360));
      return {
        title: 'Une vieille rancune refait surface', category: 'peuple', kind: 'alerte',
        text: `${years} an${years > 1 ? 's' : ''} après ${g.reason}, ${a.name} et ${b.name} se sont croisés au ${hasB(sim, 'marche') ? 'marché' : 'puits'} — et les mots ont volé plus vite que la raison. Les voisins ont dû s’interposer. Certaines blessures ne cicatrisent pas toutes seules.`,
        actors: [a, b], place: hasB(sim, 'marche') ? 'le marché' : null,
        dilemma: true,
        choices: [
          { id: 'mediation', label: 'Imposer une médiation', hint: 'Peut éteindre la rancune pour de bon.',
            outcome: `Assis face à face devant témoins, ${firstName(a)} et ${firstName(b)} ont fini par se serrer la main. Ce n’est pas l’amitié, mais c’est la paix.`,
            effects: [{ type: 'healGrudge', a: a.id, b: b.id }, { type: 'mood', amount: 1.5 }] },
          { id: 'amende', label: 'Amender les deux familles', hint: 'Le trésor gagne, les cœurs se ferment.',
            outcome: 'Les amendes sont payées en silence. La rue est calme, mais les deux familles se haïssent maintenant aussi à cause de vous.',
            effects: [{ type: 'res', res: 'pieces', amount: Math.round(18 * scale(sim) * 0.4) },
              { type: 'actor', id: a.id, mood: -6 }, { type: 'actor', id: b.id, mood: -6 }] },
          { id: 'ignorer', label: 'Laisser les familles régler ça', hint: 'Aucun coût ; la rancune couvera.',
            outcome: 'On détourne le regard. La rancune continue de couver, comme une braise sous la cendre.',
            effects: [{ type: 'unrestTemp', amount: 2, days: 120 }] },
        ],
        effects: [],
      };
    });
  add('reconciliation', 700, () => 1, () => mem.grudges.some(g => sim.day - g.day > 360
    && sim.agents.some(a => a.id === g.a) && sim.agents.some(a => a.id === g.b)), () => {
      const g = sim.pick(mem.grudges.filter(x => sim.day - x.day > 360));
      const a = sim.agents.find(x => x.id === g.a);
      const b = sim.agents.find(x => x.id === g.b);
      if (!a || !b) return null;
      const bridge = sim.faith && a.faith && b.faith
        ? ` C’est un sermon sur le pardon, au temple de ${sim.faith.name}, qui a fait fondre la glace.`
        : ' Un deuil partagé, un enfant malade veillé ensemble, et la glace a fondu.';
      return {
        title: 'La paix entre deux maisons', category: 'peuple', kind: 'joie',
        text: `Contre toute attente, ${a.name} et ${b.name} se sont réconciliés, des années après ${g.reason}.${bridge} Les ${surname(a)} et les ${surname(b)} ont partagé un repas, et tout le quartier a soufflé.`,
        actors: [a, b], place: null,
        effects: [{ type: 'healGrudge', a: a.id, b: b.id }, { type: 'mood', amount: 2 }],
      };
    });
  add('reputation-echo', 650, () => 1, () => Object.entries(mem.reputations)
    .some(([id, r]) => Math.abs(r.score) >= 2 && sim.day - r.day > 300 && sim.agents.some(a => a.id === +id)), () => {
      const entries = Object.entries(mem.reputations)
        .filter(([id, r]) => Math.abs(r.score) >= 2 && sim.day - r.day > 300 && sim.agents.some(a => a.id === +id));
      const [id, rep] = sim.pick(entries);
      const a = sim.agents.find(x => x.id === +id);
      if (!a) return null;
      const good = rep.score > 0;
      return {
        title: good ? 'Une réputation qui ouvre les portes' : 'Une réputation qui colle à la peau',
        category: 'peuple', kind: good ? 'joie' : 'alerte',
        text: good
          ? `${describe(sim, a)}, ${rep.label}, voit sa réputation le précéder partout : on lui confie les tâches délicates, on écoute son avis au conseil. La confiance, ici, est une monnaie qui ne se dévalue pas.`
          : `${describe(sim, a)} traîne sa réputation — ${rep.label} — comme un boulet. Même ses bonnes actions sont regardées de travers. Reconquérir un nom prend plus de temps que le perdre.`,
        actors: [a], place: null,
        effects: [{ type: 'actor', id: a.id, mood: good ? 6 : -6, wealth: good ? 5 : -3 }],
      };
    });


  add('arc-figure', 1400, () => 1.3, () => Object.entries(mem.reputations)
    .some(([id, r]) => Math.abs(r.score) >= 2.5 && sim.day - r.day > 500
      && sim.agents.some(a => a.id === +id && a.age >= 18 && a.age < 68)), () => {
      const entries = Object.entries(mem.reputations)
        .filter(([id, r]) => Math.abs(r.score) >= 2.5 && sim.day - r.day > 500
          && sim.agents.some(a => a.id === +id && a.age >= 18 && a.age < 68));
      const [id, rep] = sim.pick(entries);
      const a = sim.agents.find(x => x.id === +id);
      if (!a) return null;
      if (rep.score > 0) {
        return {
          title: `${firstName(a)} devient une figure de la cité`, category: 'peuple', kind: 'joie', major: true,
          text: `${describe(sim, a)}${familyNote(sim, a)}, ${rep.label}, est devenu${a.sex === 'f' ? 'e' : ''} bien plus qu’un habitant : on vient le${a.sex === 'f' ? 'a' : ''} consulter avant les grandes décisions, les jeunes veulent lui ressembler. Certaines vies portent une communauté entière.`,
          actors: [a], place: null,
          effects: [
            { type: 'mood', amount: 2.5 },
            { type: 'actor', id: a.id, mood: 8, wealth: 10 },
            { type: 'schedule', inDays: 360 * 8, kind: 'joie', major: true,
              title: `L’héritage de ${firstName(a)}`,
              text: `Huit ans après son ascension, ${a.name} forme encore des disciples. Quoi qu’il arrive, son nom restera attaché à cette époque de la cité.`,
              actors: [a.name], effects: [{ type: 'mood', amount: 1.5 }] },
          ],
        };
      }
      return {
        title: `Le sort de ${firstName(a)}`, category: 'peuple', kind: 'alerte', major: true,
        text: `${describe(sim, a)}, ${rep.label}, cristallise les mécontentements. Les uns réclament son exil, les autres rappellent qu’une cité qui chasse ses enfants difficiles se mutile elle-même. Il faut trancher.`,
        actors: [a], place: null,
        dilemma: true,
        choices: [
          { id: 'pardonner', label: 'Pardonner publiquement', hint: 'La clémence peut transformer un homme.',
            outcome: `Le pardon public désarme la colère. ${firstName(a)} se tient tranquille des mois, puis se met à aider là où on ne l’attendait plus.`,
            effects: [{ type: 'reputation', id: a.id, delta: 2, label: 'pardonné, en rédemption' },
              { type: 'actor', id: a.id, mood: 10 }, { type: 'mood', amount: 1.5 }] },
          { id: 'exiler', label: 'Exiler', hint: 'La rue se calme ; une famille pleure.',
            outcome: `${a.name} part un matin, sans se retourner. La cité respire, mais certains soirs, on se demande ce qu’il${a.sex === 'f' ? 'le' : ''} est devenu${a.sex === 'f' ? 'e' : ''}.`,
            effects: [{ type: 'actor', id: a.id, mood: -20 }, { type: 'unrestTemp', amount: -4, days: 200 },
              { type: 'mood', amount: -1 }] },
          { id: 'surveiller', label: 'Surveiller sans punir', hint: 'Prudent, coûteux en attention.',
            outcome: `La garde garde un œil discret. Rien ne se passe, ce qui est exactement le but.`,
            effects: [{ type: 'res', res: 'pieces', amount: -Math.round(15 * scale(sim) * 0.4) },
              { type: 'unrestTemp', amount: -2, days: 160 }] },
        ],
        effects: [],
      };
    });

  return list;
}

// ---------- résolution d'un dilemme ----------
export function resolvePendingEvent(sim, choiceId) {
  const st = sim.eventState;
  const pending = st.pending;
  if (!pending) return false;
  const choice = pending.choices.find(c => c.id === choiceId) || pending.choices[0];
  st.pending = null;
  applyEffects(sim, choice.effects || []);
  recordEvent(sim, {
    family: pending.family + '-decision',
    category: pending.category,
    kind: 'decision',
    title: `Décision : ${choice.label.toLowerCase()}`,
    text: choice.outcome,
    actors: pending.actorNames || [],
    place: pending.place,
    major: pending.major,
    context: contextOf(sim, { decisionOf: pending.title }),
  });
  return true;
}

// ---------- point d'entrée quotidien ----------
export function tickEvents(sim) {
  const st = sim.eventState;
  const mem = st.memory;
  if (sim.drought > 0) sim.drought--;
  if (sim.epidemic > 0) sim.epidemic--;
  st.modifiers = st.modifiers.filter(m => m.until > sim.day);

  // 1. Conséquences différées arrivées à échéance.
  const due = mem.scheduled.filter(s => s.day <= sim.day);
  mem.scheduled = mem.scheduled.filter(s => s.day > sim.day);
  for (const s of due) {
    applyEffects(sim, s.effects);
    recordEvent(sim, {
      family: 'consequence', category: 'memoire', kind: s.kind,
      title: s.title, text: s.text, actors: s.actors, major: s.major,
      context: contextOf(sim),
    });
  }
  // 2. Anniversaires des événements marquants.
  const anniv = mem.anniversaries.filter(a => a.day <= sim.day);
  mem.anniversaries = mem.anniversaries.filter(a => a.day > sim.day);
  for (const a of anniv) {
    recordEvent(sim, {
      family: 'anniversaire', category: 'memoire', kind: 'joie',
      title: a.title, text: a.text, actors: [], context: contextOf(sim),
    });
    for (const ag of sim.agents) ag.mood = Math.min(98, ag.mood + 1.5);
  }
  if (due.length || anniv.length) return; // un récit à la fois

  // 3. Un dilemme non résolu expire après 120 jours (le monde n'attend pas).
  if (st.pending && sim.day - st.pending.day > 120) {
    const pending = st.pending;
    st.pending = null;
    recordEvent(sim, {
      family: pending.family + '-expire', category: pending.category, kind: 'alerte',
      title: 'Sans réponse',
      text: `Faute de décision, « ${pending.title.toLowerCase()} » s’est réglé tout seul — rarement de la meilleure façon. Gouverner, c’est aussi répondre à temps.`,
      actors: pending.actorNames || [], place: pending.place,
      effects: undefined, context: contextOf(sim),
    });
    applyEffects(sim, [{ type: 'mood', amount: -2 }, { type: 'unrestTemp', amount: 3, days: 90 }]);
    return;
  }
  if (st.pending) return;

  // 4. Rythme : environ 2 à 3 événements racontés par an, jamais en rafale.
  if (sim.day - st.lastEventDay < 14) return;
  const p = 0.0075 * (sim.pop < 25 ? 0.4 : sim.pop < 100 ? 0.75 : 1) * (sim.storyteller || 1);
  if (sim.rng() > p) return;

  // 5. Candidats dont les conditions existent dans ce monde, hors cooldown.
  const dilemmaAllowed = sim.day - st.lastDilemmaDay > 240;
  // Pitié du directeur : après deux crises rapprochées, le destin souffle.
  const pity = (st.recentCrises || []).length >= 2;
  const pool = candidates(sim).filter(c => {
    if (sim.day - (mem.lastFamily[c.family] ?? -99999) < c.cooldown) return false;
    try { return c.when(); } catch { return false; }
  }).map(c => ({ ...c, weight: Math.max(0.01, c.weight()) }));
  if (pity) {
    const gentle = ['recolte-record', 'migration-animale', 'generosite', 'heros-quotidien', 'mariage-remarque', 'sagesse-ancien', 'fete-foi', 'caravane', 'caravane-voisin', 'remede', 'invention-atelier'];
    for (const c of pool) c.weight *= gentle.includes(c.family) ? 6 : 0.12;
  }
  if (!pool.length) return;

  // Essais successifs : un candidat peut renoncer (acteur introuvable) ou
  // produire un texte déjà raconté ; on passe alors au suivant.
  for (let attempt = 0; attempt < 4 && pool.length; attempt++) {
    const chosen = weightedPick(sim, pool);
    pool.splice(pool.indexOf(chosen), 1);
    let spec;
    try { spec = chosen.build(); } catch { spec = null; }
    if (!spec) continue;
    if (spec.dilemma && !dilemmaAllowed) continue;
    if (mem.signatures.includes(spec.text)) continue; // jamais deux fois la même histoire
    spec.family = chosen.family;
    spec.context = contextOf(sim);
    if (spec.dilemma && spec.choices) {
      st.pending = {
        id: st.nextEventId, day: sim.day, family: chosen.family,
        category: spec.category, title: spec.title, text: spec.text,
        choices: spec.choices, place: spec.place || null, major: !!spec.major,
        actorNames: (spec.actors || []).map(a => a.name),
      };
      st.lastDilemmaDay = sim.day;
      recordEvent(sim, spec);
    } else {
      applyEffects(sim, spec.effects || []);
      recordEvent(sim, spec);
    }
    return;
  }
}

// Modificateurs temporaires lus par la simulation (moral, agitation).
export function eventModifier(sim, kind) {
  if (!sim.eventState) return 0;
  return sim.eventState.modifiers
    .filter(m => m.kind === kind && m.until > sim.day)
    .reduce((s, m) => s + m.amount, 0);
}
