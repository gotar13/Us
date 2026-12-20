export const FIVE_LETTER_WORDS = [
  'HEART', 'COZY', 'SMILE', 'DREAM', 'SPARK', 'LIGHT', 'SWEET', 'HONEY', 'CLOUD', 'BEACH',
  'TRAIN', 'MUSIC', 'DANCE', 'LAUGH', 'PEACE', 'BLOOM', 'OCEAN', 'STARS', 'CABIN', 'MAPLE',
  'TOAST', 'LATTE', 'MOCHA', 'LEMON', 'BERRY', 'PEACH', 'GRAPE', 'OLIVE', 'SPICE', 'CREAM',
  'QUILT', 'FLAME', 'EMBER', 'CHARM', 'GRACE', 'TRUST', 'ADORE', 'BLISS', 'MAGIC', 'STORY',
  'WORLD', 'NIGHT', 'SUNNY', 'RAINY', 'BREEZ', 'FROST', 'RIVER', 'TRAIL', 'PIANO', 'VINYL',
].filter((w) => w.length === 5)

export const ANAGRAM_BANK: Array<{ word: string; clue: string }> = [
  { word: 'LANTERN', clue: 'A warm glowing light carried in the dark' },
  { word: 'BLANKET', clue: 'Essential couch movie-night armor' },
  { word: 'STARGAZE', clue: 'Looking up at constellations together' },
  { word: 'PANCAKE', clue: 'Lazy Sunday morning skillet flip' },
  { word: 'POSTCARD', clue: 'Handwritten note mailed from afar' },
  { word: 'SUNRISE', clue: 'Worth waking up early on a hilltop for' },
  { word: 'WHISPER', clue: 'Soft secret spoken right by your ear' },
  { word: 'CAMPFIRE', clue: 'Crackling logs and toasted marshmallows' },
  { word: 'JOURNEY', clue: 'Every mile traveled side by side' },
  { word: 'ESPRESSO', clue: 'Tiny cup of rich café energy' },
  { word: 'POLAROID', clue: 'Instant snapshot pinned to your wall' },
  { word: 'REUNION', clue: 'The best hug at the arrivals gate' },
  { word: 'COMPASS', clue: 'Always points you back home' },
  { word: 'HAMMOCK', clue: 'Swaying gently between two shade trees' },
  { word: 'PROMISE', clue: 'A quiet vow kept every day' },
  { word: 'FIREFLY', clue: 'Tiny blinking summer meadow lantern' },
  { word: 'PICNIC', clue: 'Checkered cloth and snacks on grass' },
  { word: 'SWEATER', clue: 'Oversized knit borrowed from your closet' },
  { word: 'MELODY', clue: 'A tune you catch yourself humming' },
  { word: 'RAINBOW', clue: 'Color arc after a passing sun-shower' },
  { word: 'BICYCLE', clue: 'Two wheels coasting down a quiet lane' },
  { word: 'BOOKSHOP', clue: 'Dusty shelves and paperbacks for rainy days' },
  { word: 'TREASURE', clue: 'Something rare worth keeping close' },
  { word: 'MIDNIGHT', clue: 'When New Year kisses and late talks happen' },
]

export interface TriviaQuestionItem {
  id: string
  category: string
  question: string
  options: [string, string, string, string]
  correctIndex: number
}

export const TRIVIA_BANK: TriviaQuestionItem[] = [
  { id: 'tr-01', category: 'Animals', question: 'Which sea creatures hold hands while sleeping so they do not drift apart?', options: ['Sea otters', 'Puffins', 'Seahorses', 'Harbor seals'], correctIndex: 0 },
  { id: 'tr-02', category: 'Geography', question: 'Which European city is crossed by more than 150 canals and over 1,200 bridges?', options: ['Vienna', 'Amsterdam', 'Lisbon', 'Prague'], correctIndex: 1 },
  { id: 'tr-03', category: 'Food & Drink', question: 'What does the Italian dessert name "Tiramisu" literally translate to?', options: ['Sweet cloud', 'Coffee dream', 'Pick me up', 'Midnight layer'], correctIndex: 2 },
  { id: 'tr-04', category: 'Science', question: 'Roughly how long does sunlight take to travel from the Sun to Earth?', options: ['42 seconds', '8 minutes 20 seconds', '24 minutes', '1 hour 5 minutes'], correctIndex: 1 },
  { id: 'tr-05', category: 'Pop Culture', question: 'In Before Sunrise, in which city do Jesse and Celine step off the train together?', options: ['Paris', 'Prague', 'Vienna', 'Budapest'], correctIndex: 2 },
  { id: 'tr-06', category: 'Animals', question: 'What gift do Gentoo penguins famously search beaches to present to their partner?', options: ['A smooth pebble', 'A seashell', 'A piece of kelp', 'A shiny feather'], correctIndex: 0 },
  { id: 'tr-07', category: 'Food & Drink', question: 'Which spice comes from the dried stigmas of a crocus flower?', options: ['Cardamom', 'Turmeric', 'Saffron', 'Sumac'], correctIndex: 2 },
  { id: 'tr-08', category: 'Geography', question: 'Which country is home to Mount Fuji and the historic temples of Kyoto?', options: ['South Korea', 'Japan', 'Taiwan', 'Thailand'], correctIndex: 1 },
  { id: 'tr-09', category: 'Science', question: 'Which planet in our solar system rotates on its side at nearly a 98-degree tilt?', options: ['Neptune', 'Saturn', 'Uranus', 'Mercury'], correctIndex: 2 },
  { id: 'tr-10', category: 'Pop Culture', question: 'Which Studio Ghibli film takes place largely inside a spirit-world bathhouse?', options: ['Ponyo', 'Spirited Away', 'Porco Rosso', 'Whisper of the Heart'], correctIndex: 1 },
  { id: 'tr-11', category: 'Romance & History', question: 'Which gemstone was traditionally believed by ancient Greeks to represent crystallized tears of joy?', options: ['Pearl', 'Opal', 'Emerald', 'Sapphire'], correctIndex: 0 },
  { id: 'tr-12', category: 'Food & Drink', question: 'Croissants actually trace their flaky crescent-bread ancestor ("Kipferl") back to which city?', options: ['Lyon', 'Vienna', 'Brussels', 'Milan'], correctIndex: 1 },
  { id: 'tr-13', category: 'Animals', question: 'How many hearts does an octopus have?', options: ['One', 'Two', 'Three', 'Four'], correctIndex: 2 },
  { id: 'tr-14', category: 'Geography', question: 'Which island nation sits astride the Mid-Atlantic Ridge where you can walk between two tectonic plates?', options: ['New Zealand', 'Iceland', 'Ireland', 'Madagascar'], correctIndex: 1 },
  { id: 'tr-15', category: 'Pop Culture', question: 'In The Princess Bride, what does Westley really mean every time he says "As you wish"?', options: ['Trust my plan', 'I will return', 'I love you', 'Wait till dusk'], correctIndex: 2 },
  { id: 'tr-16', category: 'Science', question: 'What gives flamingos their pink feather color?', options: ['Genetic pigment', 'Carotenoids in shrimp & algae', 'Saltwater minerals', 'UV sunlight reaction'], correctIndex: 1 },
  { id: 'tr-17', category: 'Food & Drink', question: 'Which type of pasta name means "little ears" in Italian?', options: ['Orecchiette', 'Farfalle', 'Bucatini', 'Pappardelle'], correctIndex: 0 },
  { id: 'tr-18', category: 'Geography', question: 'The Atacama Desert—famous for some of Earth’s clearest stargazing skies—is primarily in which country?', options: ['Peru', 'Chile', 'Morocco', 'Namibia'], correctIndex: 1 },
  { id: 'tr-19', category: 'Animals', question: 'Which bird is capable of flying backward as well as upside down?', options: ['Kingfisher', 'Barn swallow', 'Hummingbird', 'Swift'], correctIndex: 2 },
  { id: 'tr-20', category: 'Pop Culture', question: 'What fruit marmalade does Paddington Bear always keep tucked under his hat for emergencies?', options: ['Strawberry', 'Seville orange', 'Raspberry', 'Apricot'], correctIndex: 1 },
  { id: 'tr-21', category: 'Romance & History', question: 'Why was the fourth finger of the left hand originally chosen for wedding rings in antiquity?', options: ['Closest to the palm', 'Belief in the "vena amoris" vein to the heart', 'Protected from sword grip', 'Astronomical lunar counting'], correctIndex: 1 },
  { id: 'tr-22', category: 'Science', question: 'On which moon of Saturn do liquid methane lakes and rainstorms exist?', options: ['Europa', 'Io', 'Titan', 'Enceladus'], correctIndex: 2 },
  { id: 'tr-23', category: 'Food & Drink', question: 'Matcha green tea powder is stone-ground from leaves grown under what condition before harvest?', options: ['High alpine snow', 'Bamboo shade cloth', 'Volcanic steam', 'Full desert sun'], correctIndex: 1 },
  { id: 'tr-24', category: 'Geography', question: 'Which river flows beneath Budapest’s historic Chain Bridge?', options: ['Rhine', 'Vltava', 'Danube', 'Seine'], correctIndex: 2 },
  { id: 'tr-25', category: 'Animals', question: 'Cows have been observed by researchers to form what social bond that lowers their heart rate?', options: ['Best friends', 'Singing trios', 'Midnight watch shifts', 'Synchronized swimming'], correctIndex: 0 },
  { id: 'tr-26', category: 'Pop Culture', question: 'Which song plays on repeat on Bill Murray’s alarm clock every morning in Groundhog Day?', options: ['Wouldn’t It Be Nice', 'I Got You Babe', 'Happy Together', 'Good Vibrations'], correctIndex: 1 },
  { id: 'tr-27', category: 'Science', question: 'What do bees perform inside the hive to tell hive-mates the exact direction and distance to flowers?', options: ['Wing buzz chords', 'The waggle dance', 'Antenna tapping code', 'Spiral flight loops'], correctIndex: 1 },
  { id: 'tr-28', category: 'Food & Drink', question: 'Vanilla pods are the fruit of which family of flowering plants?', options: ['Lilies', 'Orchids', 'Jasmines', 'Hibiscus'], correctIndex: 1 },
  { id: 'tr-29', category: 'Geography', question: 'In which city would you ride historic yellow Tram 28 up steep tiled hills?', options: ['Porto', 'Lisbon', 'Barcelona', 'Naples'], correctIndex: 1 },
  { id: 'tr-30', category: 'Romance & History', question: 'In Victorian flower language ("floriography"), what did handing someone red tulips signify?', options: ['Safe travels', 'A declaration of love', 'Keep a secret', 'Meet at midnight'], correctIndex: 1 },
  { id: 'tr-31', category: 'Pop Culture', question: 'In WALL·E, what cherished VHS musical teaches WALL·E about holding hands?', options: ['Singin’ in the Rain', 'Hello, Dolly!', 'Meet Me in St. Louis', 'My Fair Lady'], correctIndex: 1 },
  { id: 'tr-32', category: 'Animals', question: 'What is a group of owls officially called?', options: ['A parliament', 'A library', 'A council', 'A lantern'], correctIndex: 0 },
  { id: 'tr-33', category: 'Food & Drink', question: 'Which cheese is traditionally used alongside Pecorino Romano in classic Roman Carbonara?', options: ['None—just Pecorino/Parmigiano', 'Mozzarella', 'Gruyère', 'Ricotta salata'], correctIndex: 0 },
  { id: 'tr-34', category: 'Science', question: 'What phenomenon creates the green and violet curtains of the Aurora Borealis?', options: ['Moonlight refracting off ice', 'Solar particles meeting Earth’s magnetosphere', 'Bioluminescent upper clouds', 'Ocean salt evaporation'], correctIndex: 1 },
  { id: 'tr-35', category: 'Geography', question: 'Lake Como and the Dolomites sit in the northern region of which country?', options: ['Switzerland', 'Italy', 'Austria', 'Slovenia'], correctIndex: 1 },
  { id: 'tr-36', category: 'Pop Culture', question: 'In Ratatouille, what motto inspires Remy to cook across Paris?', options: ['Butter solves all', 'Anyone can cook', 'Follow your nose', 'Taste every spoon'], correctIndex: 1 },
]

export const DRAW_PROMPTS = [
  'Two otters holding hands',
  'A cat wearing a tiny wizard hat',
  'Pancakes stacked to the ceiling',
  'Camping tent under a crescent moon',
  'An astronaut watering a flower',
  'Coffee mug hugging a croissant',
  'Penguin riding a skateboard',
  'Treehouse with a rope ladder',
  'Two umbrellas in a windstorm',
  'Dinosaur baking birthday cake',
  'Hot-air balloon shaped like a heart',
  'Sleepy sloth in a hammock',
  'Lighthouse in giant ocean waves',
  'Spaghetti shared Lady-and-the-Tramp style',
  'Ghost trying to read a book',
  'Frog sitting under a mushroom umbrella',
]

export const STORY_TWISTS = [
  'Work in a mysterious brass key.',
  'Include a suspiciously polite cat.',
  'Suddenly the lights flicker twice.',
  'Mention the smell of fresh cinnamon.',
  'Someone pulls a folded map from their boot.',
  'It starts snowing indoors for three seconds.',
  'A train whistle echoes in the distance.',
  'Bring the story to a cozy, unexpected ending!',
]

export const THIS_OR_THAT_DECK: Array<{ id: string; left: string; right: string }> = [
  { id: 'tot-01', left: 'Rainy cabin in the woods', right: 'Sunny balcony overlooking the sea' },
  { id: 'tot-02', left: 'Slow homemade Sunday brunch', right: 'Candlelit midnight pasta dinner' },
  { id: 'tot-03', left: 'Window seat on an overnight train', right: 'Convertible coastal road trip' },
  { id: 'tot-04', left: 'Early morning sunrise bakery run', right: '2 AM diner pie & stargazing' },
  { id: 'tot-05', left: 'Rewatching a beloved comfort movie', right: 'Gambling on a weird mystery thriller' },
  { id: 'tot-06', left: 'Crisp autumn sweater weather', right: 'Warm spring blossom evenings' },
  { id: 'tot-07', left: 'Wandering a quiet art museum', right: 'Getting lost in a bustling night market' },
  { id: 'tot-08', left: 'Big goofy belly-laugh comedy', right: 'Good cathartic happy-cry drama' },
  { id: 'tot-09', left: 'Fresh baked sourdough & salted butter', right: 'Warm gooey chocolate-chip cookies' },
  { id: 'tot-10', left: 'Spontaneous weekend suitcase pack', right: 'Dream trip planned months in advance' },
  { id: 'tot-11', left: 'Board games by fireplace crackle', right: 'Dancing barefoot to loud kitchen music' },
  { id: 'tot-12', left: 'Golden retriever energy', right: 'Cozy sunbeam cat energy' },
  { id: 'tot-13', left: 'Matcha or herbal tea ritual', right: 'Rich espresso / iced latte kick' },
  { id: 'tot-14', left: 'Tiny cobblestone European alley', right: 'Misty mountain national park trail' },
]

export const WOULD_YOU_RATHER_DECK: Array<{ id: string; optionA: string; optionB: string }> = [
  {
    id: 'wyr-01',
    optionA: 'Teleport instantly anywhere together for 2 hours every weekend',
    optionB: 'Take one full month-long dream trip anywhere every single year',
  },
  {
    id: 'wyr-02',
    optionA: 'Live in a cozy loft above a quiet independent bookshop',
    optionB: 'Live in a cottage with a garden overlooking ocean cliffs',
  },
  {
    id: 'wyr-03',
    optionA: 'Be able to replay any past memory together like a vivid 4K movie',
    optionB: 'Be able to peek 5 minutes into one happy day 10 years in our future',
  },
  {
    id: 'wyr-04',
    optionA: 'Have a personal chef cook every weeknight dinner forever',
    optionB: 'Never have to do laundry, dishes, or cleaning ever again',
  },
  {
    id: 'wyr-05',
    optionA: 'Speak every human language fluently wherever we travel',
    optionB: 'Play every musical instrument effortlessly for impromptu duets',
  },
  {
    id: 'wyr-06',
    optionA: 'Always hit every green traffic light and zero flight delays',
    optionB: 'Always get upgraded free to the best seat, room, or booth',
  },
  {
    id: 'wyr-07',
    optionA: 'Adopt a dog that understands full English sentences',
    optionB: 'Have a tiny pocket dragon that toasts marshmallows on command',
  },
  {
    id: 'wyr-08',
    optionA: 'Experience our very first meeting all over again with fresh butterflies',
    optionB: 'Keep every inside joke and skip straight to cozy ten-year telepathy',
  },
  {
    id: 'wyr-09',
    optionA: 'Own an endless pantry that restocks your exact current snack craving',
    optionB: 'Own a closet that conjures clean weather-perfect outfits daily',
  },
  {
    id: 'wyr-10',
    optionA: 'Snowed into a ski chalet with hot cocoa and zero Wi-Fi for 3 days',
    optionB: 'Sailing between warm Greek islands with zero schedule for 3 days',
  },
]
