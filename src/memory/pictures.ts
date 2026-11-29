/**
 * Memory games: the pictures (emoji), their names (ro / en) and the sets built from them.
 * Own work (provenance OWN): emoji are Unicode characters, the names and the groupings are written for Ludiko.
 *
 * Rules for what is in here (docs/LEGAL_CONTENT_POLICY.md, owner's memory rules):
 *  - pictures only, never school questions or skills;
 *  - widely supported emoji: nothing newer than Unicode 13, no flags, no skin tones, no ZWJ sequences
 *    (they render as two glyphs on old Android);
 *  - a theme has at least 12 pictures, a partner set at least 6 pairs, every emoji at most once per set.
 */
import { MEMORY_EMOJIS } from '@/utils/constants';
import type { PartnerId, ThemeId } from './catalog';

/** "emoji|nume în română|name in English" */
const PICTURE_ROWS = [
  /* animals */
  '🐶|câine|dog', '🐱|pisică|cat', '🐭|șoarece|mouse', '🐰|iepure|rabbit', '🦊|vulpe|fox', '🐻|urs|bear',
  '🐼|panda|panda', '🐨|koala|koala', '🐯|tigru|tiger', '🦁|leu|lion', '🐮|vacă|cow', '🐷|porc|pig',
  '🐸|broască|frog', '🐵|maimuță|monkey', '🐔|găină|hen', '🐧|pinguin|penguin', '🐘|elefant|elephant',
  '🦒|girafă|giraffe', '🐴|cal|horse', '🐑|oaie|sheep', '🦜|papagal|parrot', '🦄|unicorn|unicorn',
  '🐒|maimuță|monkey', '🐿️|veveriță|squirrel', '🐄|vacă|cow', '🦆|rață|duck',
  /* fruits and vegetables */
  '🍎|măr|apple', '🍐|pară|pear', '🍊|portocală|orange', '🍋|lămâie|lemon', '🍌|banană|banana',
  '🍉|pepene verde|watermelon', '🍇|struguri|grapes', '🍓|căpșună|strawberry', '🍒|cireșe|cherries',
  '🍑|piersică|peach', '🍍|ananas|pineapple', '🥝|kiwi|kiwi', '🥥|nucă de cocos|coconut', '🍅|roșie|tomato',
  '🥕|morcov|carrot', '🌽|porumb|corn', '🥔|cartof|potato', '🥒|castravete|cucumber', '🥦|broccoli|broccoli',
  '🫐|afine|blueberries',
  /* vehicles */
  '🚗|mașină|car', '🚌|autobuz|bus', '🚓|mașină de poliție|police car', '🚑|ambulanță|ambulance',
  '🚒|mașină de pompieri|fire engine', '🚚|camion|truck', '🚜|tractor|tractor', '🚲|bicicletă|bicycle',
  '🛵|scuter|scooter', '🏍️|motocicletă|motorcycle', '🚂|locomotivă|steam train', '✈️|avion|airplane',
  '🚁|elicopter|helicopter', '🚀|rachetă|rocket', '🚢|vapor|ship', '⛵|barcă cu pânze|sailboat',
  '🚤|barcă cu motor|speedboat', '🛶|canoe|canoe',
  /* space */
  '🌍|Pământ|Earth', '🌙|Lună|moon', '🌞|Soare|sun', '⭐|stea|star', '🪐|planetă cu inele|ringed planet',
  '🛸|farfurie zburătoare|flying saucer', '👽|extraterestru|alien', '☄️|cometă|comet', '🌌|galaxie|galaxy',
  '🌠|stea căzătoare|shooting star', '🛰️|satelit|satellite', '🔭|telescop|telescope',
  /* sea */
  '🐟|pește|fish', '🐠|pește tropical|tropical fish', '🐡|pește-balon|pufferfish', '🐬|delfin|dolphin',
  '🐳|balenă|whale', '🦈|rechin|shark', '🐙|caracatiță|octopus', '🦑|calamar|squid', '🦀|crab|crab',
  '🦞|homar|lobster', '🦐|crevete|shrimp', '🐚|scoică|shell', '🐢|broască țestoasă|turtle', '🌊|val|wave',
  '⚓|ancoră|anchor',
  /* sport */
  '⚽|minge de fotbal|football', '🏀|baschet|basketball', '🏈|fotbal american|american football',
  '⚾|baseball|baseball', '🎾|tenis|tennis', '🏐|volei|volleyball', '🏓|ping-pong|table tennis',
  '🏸|badminton|badminton', '🥊|mănușă de box|boxing glove', '⛳|golf|golf', '🏒|hochei|hockey',
  '🎿|schi|skiing', '⛸️|patinaj|ice skating', '🛹|skateboard|skateboard', '🏹|tir cu arcul|archery',
  '🏆|trofeu|trophy', '🥇|medalie de aur|gold medal', '🎳|popice|bowling',
  /* food */
  '🍕|pizza|pizza', '🍔|hamburger|burger', '🍟|cartofi prăjiți|fries', '🌭|hot dog|hot dog',
  '🥪|sandviș|sandwich', '🌮|taco|taco', '🍝|spaghete|spaghetti', '🍞|pâine|bread', '🧀|brânză|cheese',
  '🥐|croissant|croissant', '🥞|clătite|pancakes', '🥚|ou|egg', '🍪|biscuit|cookie', '🍩|gogoașă|doughnut',
  '🎂|tort|cake', '🧁|brioșă|cupcake', '🍦|înghețată|ice cream', '🍫|ciocolată|chocolate',
  '🍬|bomboană|candy', '🍿|floricele|popcorn', '🥛|lapte|milk', '🍯|miere|honey',
  /* weather */
  '☀️|soare|sunny', '⛅|parțial înnorat|partly cloudy', '☁️|nor|cloud', '🌧️|ploaie|rain', '⛈️|furtună|storm',
  '⚡|fulger|lightning', '❄️|fulg de zăpadă|snowflake', '⛄|om de zăpadă|snowman', '🌈|curcubeu|rainbow',
  '☔|umbrelă|umbrella', '🌪️|tornadă|tornado', '🌫️|ceață|fog', '💨|vânt|wind', '🌡️|termometru|thermometer',
  /* music */
  '🎸|chitară|guitar', '🎹|pian|piano', '🥁|tobă|drum', '🎺|trompetă|trumpet', '🎷|saxofon|saxophone',
  '🎻|vioară|violin', '🪕|banjo|banjo', '🪗|acordeon|accordion', '🪘|tobă lungă|long drum',
  '🎤|microfon|microphone', '🔔|clopoțel|bell', '📯|goarnă|horn',
  /* clothes */
  '👕|tricou|t-shirt', '👖|blugi|jeans', '👗|rochie|dress', '🧥|jachetă|coat', '🧦|șosete|socks',
  '🧤|mănuși|gloves', '🧣|fular|scarf', '🎩|joben|top hat', '🧢|șapcă|cap', '👒|pălărie|sun hat',
  '👟|adidas|sneaker', '👢|cizmă|boot', '👠|pantof cu toc|high heel', '👡|sandală|sandal',
  '👔|cămașă cu cravată|shirt and tie',
  /* insects */
  '🐝|albină|bee', '🐞|buburuză|ladybug', '🦋|fluture|butterfly', '🐛|omidă|caterpillar', '🐜|furnică|ant',
  '🦗|greier|cricket', '🦟|țânțar|mosquito', '🪲|gândac|beetle', '🪰|muscă|fly', '🕷️|păianjen|spider',
  '🐌|melc|snail', '🦂|scorpion|scorpion',
  /* nature */
  '🌳|copac|tree', '🌲|brad|fir tree', '🌴|palmier|palm tree', '🌵|cactus|cactus', '🌻|floarea-soarelui|sunflower',
  '🌹|trandafir|rose', '🌷|lalea|tulip', '🌸|floare de cireș|cherry blossom', '🍀|trifoi|clover',
  '🍁|frunză de arțar|maple leaf', '🍂|frunze căzute|fallen leaves', '🍄|ciupercă|mushroom', '🌿|plantă|plant',
  '🌱|răsad|seedling', '🌋|vulcan|volcano',
  /* animal food, and the rest of the mixed pool */
  '🦴|os|bone', '🌰|castană|chestnut', '🌼|floare|blossom', '🌾|fân|hay', '🎋|bambus|bamboo',
  '🌟|stea strălucitoare|glowing star', '🎨|paletă de culori|paint palette', '🎵|notă muzicală|music note',
  '🎪|cort de circ|circus tent', '🏰|castel|castle', '🎯|țintă|target', '🎲|zar|dice', '🧩|piesă de puzzle|puzzle piece',
  '🎭|măști de teatru|theatre masks', '🔮|bilă de cristal|crystal ball', '💎|diamant|gem', '🎃|dovleac|pumpkin',
  '🎄|brad de Crăciun|Christmas tree', '🌺|hibiscus|hibiscus', '🏠|casă|house',
] as const;

export const PICTURE_NAMES: Readonly<Record<string, { ro: string; en: string }>> = Object.fromEntries(
  PICTURE_ROWS.map((row) => {
    const [emoji, ro, en] = row.split('|');
    return [emoji, { ro, en }];
  }),
);

/** Name of a picture in the UI language ('en' or anything else = Romanian); the emoji itself when unknown */
export function pictureName(emoji: string, lang: string): string {
  const n = PICTURE_NAMES[emoji];
  return n ? (lang.startsWith('en') ? n.en : n.ro) : emoji;
}

const row = (text: string): string[] => text.split(' ');

/** Theme -> its pictures ("Amestecat" is the classic game's own pool) */
export const THEME_PICTURES: Readonly<Record<ThemeId, readonly string[]>> = {
  mixed: MEMORY_EMOJIS,
  animals: row('🐶 🐱 🐭 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔 🐧 🐘 🦒 🐴 🐑'),
  fruits: row('🍎 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🍒 🍑 🍍 🥝 🥥 🍅 🥕 🌽 🥔 🥒 🥦'),
  vehicles: row('🚗 🚌 🚓 🚑 🚒 🚚 🚜 🚲 🛵 🏍️ 🚂 ✈️ 🚁 🚀 🚢 ⛵ 🚤 🛶'),
  space: row('🌍 🌙 🌞 ⭐ 🪐 🚀 🛸 👽 ☄️ 🌌 🌠 🛰️ 🔭'),
  sea: row('🐟 🐠 🐡 🐬 🐳 🦈 🐙 🦑 🦀 🦞 🦐 🐚 🐢 🌊 ⚓ ⛵'),
  sport: row('⚽ 🏀 🏈 ⚾ 🎾 🏐 🏓 🏸 🥊 ⛳ 🏒 🎿 ⛸️ 🛹 🏹 🏆 🥇 🎳'),
  food: row('🍕 🍔 🍟 🌭 🥪 🌮 🍝 🍞 🧀 🥐 🥞 🥚 🍪 🍩 🎂 🧁 🍦 🍫 🍬 🍿 🥛 🍯'),
  weather: row('☀️ ⛅ ☁️ 🌧️ ⛈️ ⚡ ❄️ ⛄ 🌈 ☔ 🌪️ 🌫️ 💨 🌡️'),
  music: row('🎸 🎹 🥁 🎺 🎷 🎻 🪕 🪗 🪘 🎤 🔔 📯'),
  clothes: row('👕 👖 👗 🧥 🧦 🧤 🧣 🎩 🧢 👒 👟 👢 👠 👡 👔'),
  insects: row('🐝 🐞 🦋 🐛 🐜 🦗 🦟 🪲 🪰 🕷️ 🐌 🦂'),
  nature: row('🌳 🌲 🌴 🌵 🌻 🌹 🌷 🌸 🍀 🍁 🍂 🍄 🌿 🌱 🌋'),
};

/** "Mâncarea animalelor": [animal, its food] (a pair is found when both cards are turned up) */
export const ANIMAL_FOOD_PAIRS: readonly (readonly [string, string])[] = [
  ['🐰', '🥕'], ['🐒', '🍌'], ['🐼', '🎋'], ['🐶', '🦴'], ['🐱', '🐟'], ['🐿️', '🌰'],
  ['🐝', '🌼'], ['🐄', '🌾'], ['🐻', '🍯'], ['🐭', '🧀'], ['🐴', '🍎'], ['🐔', '🌽'],
];

/**
 * "Umbre": each picture is paired with its own black silhouette (the same emoji drawn with
 * CSS `filter: brightness(0)`). Only pictures with a clear outline.
 */
export const SHADOW_PICTURES: readonly string[] = row(
  '🐘 🦒 🐢 🐧 🦋 🐝 🐞 🦀 🐙 🐳 🐟 🐔 🐴 🐌 🚗 ✈️ 🚀 🚲 ⛵ 🎸 🍎 🍌 🌳 🏠',
);

/** Pairs a partner set offers (as many as the board can have at most) */
export const PARTNER_PAIR_COUNT: Readonly<Record<PartnerId, number>> = {
  animalfood: ANIMAL_FOOD_PAIRS.length,
  shadows: SHADOW_PICTURES.length,
};
