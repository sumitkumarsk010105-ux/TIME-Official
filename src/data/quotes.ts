export interface CuratedQuote {
  text: string;
  author: string;
  theme: 'discipline' | 'growth' | 'health' | 'productivity';
}

/**
 * Curated offline collection of short quotes on
 * anti-procrastination, discipline, growth, mental/physical health, and productivity.
 */
const PREVIOUS_QUOTES: CuratedQuote[] = [
  // Anti-Procrastination & Harsh Discipline
  {
    text: 'How long are you going to wait before you demand the best for yourself?',
    author: 'Epictetus',
    theme: 'discipline',
  },
  {
    text: 'Waste no more time arguing about what a good man should be. Be one.',
    author: 'Marcus Aurelius',
    theme: 'discipline',
  },
  {
    text: 'It is not that we have a short time to live, but that we waste a lot of it.',
    author: 'Seneca',
    theme: 'discipline',
  },
  {
    text: 'You may delay, but time will not.',
    author: 'Benjamin Franklin',
    theme: 'discipline',
  },
  {
    text: 'Lost time is never found again.',
    author: 'Benjamin Franklin',
    theme: 'discipline',
  },
  {
    text: 'Procrastination is the thief of time.',
    author: 'Edward Young',
    theme: 'discipline',
  },
  {
    text: "Procrastination is opportunity's assassin.",
    author: 'Victor Kiam',
    theme: 'discipline',
  },
  {
    text: 'You cannot escape the responsibility of tomorrow by evading it today.',
    author: 'Abraham Lincoln',
    theme: 'discipline',
  },
  {
    text: 'We must all suffer one of two things: the pain of discipline or the pain of regret.',
    author: 'Jim Rohn',
    theme: 'discipline',
  },
  {
    text: 'Either you run the day, or the day runs you.',
    author: 'Jim Rohn',
    theme: 'discipline',
  },
  {
    text: 'Discipline equals freedom.',
    author: 'Jocko Willink',
    theme: 'discipline',
  },
  {
    text: 'Hard choices, easy life. Easy choices, hard life.',
    author: 'Jerzy Gregorek',
    theme: 'discipline',
  },
  {
    text: "Don't stop when you're tired. Stop when you're done.",
    author: 'David Goggins',
    theme: 'discipline',
  },
  {
    text: 'Nobody cares what you did yesterday. What have you done today to better yourself?',
    author: 'David Goggins',
    theme: 'discipline',
  },
  {
    text: 'You are in danger of living a life so comfortable and soft, that you will die without ever realizing your true potential.',
    author: 'David Goggins',
    theme: 'discipline',
  },
  {
    text: 'Suffering is the true test of life.',
    author: 'David Goggins',
    theme: 'discipline',
  },
  {
    text: 'A man who dares to waste one hour of time has not discovered the value of life.',
    author: 'Charles Darwin',
    theme: 'discipline',
  },
  {
    text: 'While we wait for life, life passes.',
    author: 'Seneca',
    theme: 'discipline',
  },
  {
    text: 'Begin at once to live, and count each separate day as a separate life.',
    author: 'Seneca',
    theme: 'discipline',
  },
  {
    text: 'No man is free who is not master of himself.',
    author: 'Epictetus',
    theme: 'discipline',
  },
  {
    text: 'First say to yourself what you would be; and then do what you have to do.',
    author: 'Epictetus',
    theme: 'discipline',
  },
  {
    text: 'Knowing is not enough, we must apply. Willing is not enough, we must do.',
    author: 'Johann Wolfgang von Goethe',
    theme: 'discipline',
  },
  {
    text: 'Only the disciplined ones in life are free.',
    author: 'Eliud Kipchoge',
    theme: 'discipline',
  },
  {
    text: 'Nothing is so fatiguing as the eternal hanging on of an uncompleted task.',
    author: 'William James',
    theme: 'discipline',
  },
  {
    text: 'We must use time as a tool, not as a couch.',
    author: 'John F. Kennedy',
    theme: 'discipline',
  },
  {
    text: 'Obsession is going to beat talent every time.',
    author: 'Tim Grover',
    theme: 'discipline',
  },
  {
    text: "Do not wait: the time will never be 'just right'.",
    author: 'Napoleon Hill',
    theme: 'discipline',
  },
  {
    text: 'Lack of direction, not lack of time, is the problem. We all have twenty-four hour days.',
    author: 'Zig Ziglar',
    theme: 'discipline',
  },
  {
    text: "You don't have to be great to start, but you have to start to be great.",
    author: 'Zig Ziglar',
    theme: 'discipline',
  },
  {
    text: "You don't get what you wish for. You get what you work for.",
    author: 'Daniel Milstein',
    theme: 'discipline',
  },

  // Productivity & Execution
  {
    text: 'You do not rise to the level of your goals. You fall to the level of your systems.',
    author: 'James Clear',
    theme: 'productivity',
  },
  {
    text: 'Every action you take is a vote for the type of person you wish to become.',
    author: 'James Clear',
    theme: 'productivity',
  },
  {
    text: 'Amateurs sit and wait for inspiration, the rest of us just get up and go to work.',
    author: 'Stephen King',
    theme: 'productivity',
  },
  {
    text: 'Inspiration exists, but it has to find you working.',
    author: 'Pablo Picasso',
    theme: 'productivity',
  },
  {
    text: 'Action is the foundational key to all success.',
    author: 'Pablo Picasso',
    theme: 'productivity',
  },
  {
    text: 'Efficiency is doing things right; effectiveness is doing the right things.',
    author: 'Peter Drucker',
    theme: 'productivity',
  },
  {
    text: 'What gets measured gets managed.',
    author: 'Peter Drucker',
    theme: 'productivity',
  },
  {
    text: 'The best way to predict the future is to create it.',
    author: 'Peter Drucker',
    theme: 'productivity',
  },
  {
    text: 'Focus on being productive instead of busy.',
    author: 'Tim Ferriss',
    theme: 'productivity',
  },
  {
    text: 'The way to get started is to quit talking and begin doing.',
    author: 'Walt Disney',
    theme: 'productivity',
  },
  {
    text: 'The secret of getting ahead is getting started.',
    author: 'Mark Twain',
    theme: 'productivity',
  },
  {
    text: 'Continuous improvement is better than delayed perfection.',
    author: 'Mark Twain',
    theme: 'productivity',
  },
  {
    text: 'Well done is better than well said.',
    author: 'Benjamin Franklin',
    theme: 'productivity',
  },
  {
    text: 'Energy and persistence conquer all things.',
    author: 'Benjamin Franklin',
    theme: 'productivity',
  },
  {
    text: 'Small deeds done are better than great deeds planned.',
    author: 'Peter Marshall',
    theme: 'productivity',
  },
  {
    text: 'To do two things at once is to do neither.',
    author: 'Publilius Syrus',
    theme: 'productivity',
  },
  {
    text: 'Never confuse motion with action.',
    author: 'Ernest Hemingway',
    theme: 'productivity',
  },
  {
    text: "If you don't prioritize your life, someone else will.",
    author: 'Greg McKeown',
    theme: 'productivity',
  },
  {
    text: 'Less, but better.',
    author: 'Dieter Rams',
    theme: 'productivity',
  },
  {
    text: 'If you spend too much time thinking about a thing, you will never get it done.',
    author: 'Bruce Lee',
    theme: 'productivity',
  },
  {
    text: 'Long-term consistency trumps short-term intensity.',
    author: 'Bruce Lee',
    theme: 'productivity',
  },
  {
    text: 'I fear not the man who has practiced 10,000 kicks once, but I fear the man who has practiced one kick 10,000 times.',
    author: 'Bruce Lee',
    theme: 'productivity',
  },
  {
    text: 'Success is the sum of small efforts, repeated day in and day out.',
    author: 'Robert Collier',
    theme: 'productivity',
  },
  {
    text: 'How we spend our days is, of course, how we spend our lives.',
    author: 'Annie Dillard',
    theme: 'productivity',
  },
  {
    text: 'We are what we repeatedly do. Excellence, then, is not an act, but a habit.',
    author: 'Will Durant',
    theme: 'productivity',
  },
  {
    text: 'Nothing will work unless you do.',
    author: 'Maya Angelou',
    theme: 'productivity',
  },
  {
    text: 'Genius is one percent inspiration and ninety-nine percent perspiration.',
    author: 'Thomas Edison',
    theme: 'productivity',
  },
  {
    text: 'A year from now you may wish you had started today.',
    author: 'Karen Lamb',
    theme: 'productivity',
  },
  {
    text: 'Work gives you meaning and purpose and life is empty without it.',
    author: 'Stephen Hawking',
    theme: 'productivity',
  },
  {
    text: 'Impatience with actions, patience with results.',
    author: 'Naval Ravikant',
    theme: 'productivity',
  },

  // Mental & Physical Health / Resilience
  {
    text: "Take care of your body. It's the only place you have to live.",
    author: 'Jim Rohn',
    theme: 'health',
  },
  {
    text: 'Physical fitness is the first requisite of happiness.',
    author: 'Joseph Pilates',
    theme: 'health',
  },
  {
    text: "Walking is man's best medicine.",
    author: 'Hippocrates',
    theme: 'health',
  },
  {
    text: 'If you are in a bad mood go for a walk. If you are still in a bad mood go for another walk.',
    author: 'Hippocrates',
    theme: 'health',
  },
  {
    text: 'Lack of activity destroys the good condition of every human being.',
    author: 'Plato',
    theme: 'health',
  },
  {
    text: 'The part can never be well unless the whole is well.',
    author: 'Plato',
    theme: 'health',
  },
  {
    text: 'Health is a state of complete harmony of the body, mind and spirit.',
    author: 'B.K.S. Iyengar',
    theme: 'health',
  },
  {
    text: 'Difficulties strengthen the mind, as labor does the body.',
    author: 'Seneca',
    theme: 'health',
  },
  {
    text: 'We suffer more often in imagination than in reality.',
    author: 'Seneca',
    theme: 'health',
  },
  {
    text: 'You have power over your mind—not outside events. Realize this, and you will find strength.',
    author: 'Marcus Aurelius',
    theme: 'health',
  },
  {
    text: 'The soul becomes dyed with the color of its thoughts.',
    author: 'Marcus Aurelius',
    theme: 'health',
  },
  {
    text: "It's not what happens to you, but how you react to it that matters.",
    author: 'Epictetus',
    theme: 'health',
  },
  {
    text: 'A fit body, a calm mind, a house full of love. These things cannot be bought—they must be earned.',
    author: 'Naval Ravikant',
    theme: 'health',
  },
  {
    text: 'Pain is inevitable. Suffering is optional.',
    author: 'Haruki Murakami',
    theme: 'health',
  },
  {
    text: 'Sleep is the golden chain that ties health and our bodies together.',
    author: 'Thomas Dekker',
    theme: 'health',
  },
  {
    text: 'Think in the morning. Act in the noon. Eat in the evening. Sleep in the night.',
    author: 'William Blake',
    theme: 'health',
  },
  {
    text: 'A healthy outside starts from the inside.',
    author: 'Robert Urich',
    theme: 'health',
  },
  {
    text: 'Rest is not idleness.',
    author: 'John Lubbock',
    theme: 'health',
  },
  {
    text: 'Between stimulus and response there is a space. In that space is our power to choose our response.',
    author: 'Viktor Frankl',
    theme: 'health',
  },
  {
    text: 'Your calm mind is the ultimate weapon against your challenges.',
    author: 'Bryant McGill',
    theme: 'health',
  },
  {
    text: "All of humanity's problems stem from man's inability to sit quietly in a room alone.",
    author: 'Blaise Pascal',
    theme: 'health',
  },
  {
    text: 'The fight is won or lost far away from witnesses—behind the lines, in the gym, and out there on the road.',
    author: 'Muhammad Ali',
    theme: 'health',
  },
  {
    text: "I hated every minute of training, but I said, 'Don't quit. Suffer now and live the rest of your life as a champion.'",
    author: 'Muhammad Ali',
    theme: 'health',
  },
  {
    text: 'Fatigue makes cowards of us all.',
    author: 'Vince Lombardi',
    theme: 'health',
  },
  {
    text: 'Pain is temporary. Quitting lasts forever.',
    author: 'Lance Armstrong',
    theme: 'health',
  },

  // Growth & Long-Term Mastery
  {
    text: 'The impediment to action advances action. What stands in the way becomes the way.',
    author: 'Marcus Aurelius',
    theme: 'growth',
  },
  {
    text: 'Strength does not come from winning. Your struggles develop your strengths.',
    author: 'Arnold Schwarzenegger',
    theme: 'growth',
  },
  {
    text: 'There is nothing noble in being superior to your fellow man; true nobility is being superior to your former self.',
    author: 'Ernest Hemingway',
    theme: 'growth',
  },
  {
    text: 'The world breaks everyone, and afterward, some are strong at the broken places.',
    author: 'Ernest Hemingway',
    theme: 'growth',
  },
  {
    text: 'It does not matter how slowly you go as long as you do not stop.',
    author: 'Confucius',
    theme: 'growth',
  },
  {
    text: 'The man who moves a mountain begins by carrying away small stones.',
    author: 'Confucius',
    theme: 'growth',
  },
  {
    text: 'He who conquers himself is the mightiest warrior.',
    author: 'Confucius',
    theme: 'growth',
  },
  {
    text: 'A journey of a thousand miles begins with a single step.',
    author: 'Lao Tzu',
    theme: 'growth',
  },
  {
    text: 'Mastering others is strength; mastering yourself is true power.',
    author: 'Lao Tzu',
    theme: 'growth',
  },
  {
    text: 'Do not pray for an easy life, pray for the strength to endure a difficult one.',
    author: 'Bruce Lee',
    theme: 'growth',
  },
  {
    text: 'Absorb what is useful, discard what is useless, and add what is uniquely your own.',
    author: 'Bruce Lee',
    theme: 'growth',
  },
  {
    text: 'Do the thing you fear and the death of fear is certain.',
    author: 'Ralph Waldo Emerson',
    theme: 'growth',
  },
  {
    text: 'Self-trust is the first secret of success.',
    author: 'Ralph Waldo Emerson',
    theme: 'growth',
  },
  {
    text: 'The only person you are destined to become is the person you decide to be.',
    author: 'Ralph Waldo Emerson',
  theme: 'growth',
  },
  {
    text: 'Character cannot be developed in ease and quiet. Only through experience of trial and suffering can the soul be strengthened.',
    author: 'Helen Keller',
    theme: 'growth',
  },
  {
    text: "Life shrinks or expands in proportion to one's courage.",
    author: 'Anaïs Nin',
    theme: 'growth',
  },
  {
    text: 'And the day came when the risk to remain tight in a bud was more painful than the risk it took to blossom.',
    author: 'Anaïs Nin',
    theme: 'growth',
  },
  {
    text: 'When we are no longer able to change a situation, we are challenged to change ourselves.',
    author: 'Viktor Frankl',
    theme: 'growth',
  },
  {
    text: 'He who has a why to live can bear almost any how.',
    author: 'Friedrich Nietzsche',
    theme: 'growth',
  },
  {
    text: 'Do the best you can until you know better. Then when you know better, do better.',
    author: 'Maya Angelou',
    theme: 'growth',
  },
  {
    text: "It always seems impossible until it's done.",
    author: 'Nelson Mandela',
    theme: 'growth',
  },
  {
    text: 'Start where you are. Use what you have. Do what you can.',
    author: 'Arthur Ashe',
    theme: 'growth',
  },
  {
    text: 'Do what you can, with what you have, where you are.',
    author: 'Theodore Roosevelt',
    theme: 'growth',
  },
  {
    text: 'Nothing in the world is worth having or worth doing unless it means effort, pain, difficulty.',
    author: 'Theodore Roosevelt',
    theme: 'growth',
  },
  {
    text: 'You must do the thing you think you cannot do.',
    author: 'Eleanor Roosevelt',
    theme: 'growth',
  },
  {
    text: 'Great works are performed not by strength, but by perseverance.',
    author: 'Samuel Johnson',
    theme: 'growth',
  },
  {
    text: 'Success is not final, failure is not fatal: it is the courage to continue that counts.',
    author: 'Winston Churchill',
    theme: 'growth',
  },
  {
    text: "If you're going through hell, keep going.",
    author: 'Winston Churchill',
    theme: 'growth',
  },
  {
    text: 'What you get by achieving your goals is not as important as what you become by achieving your goals.',
    author: 'Zig Ziglar',
    theme: 'growth',
  },
  {
    text: 'Sow an act, and you reap a habit. Sow a habit, and you reap a character. Sow a character, and you reap a destiny.',
    author: 'Charles Reade',
    theme: 'growth',
  },
  {
    text: 'Nothing in life is to be feared, it is only to be understood. Now is the time to understand more, so that we may fear less.',
    author: 'Marie Curie',
    theme: 'growth',
  },
  {
    text: 'Strength and growth come only through continuous effort and struggle.',
    author: 'Napoleon Hill',
    theme: 'growth',
  },
  {
    text: 'Effort only fully releases its reward after a person refuses to quit.',
    author: 'Napoleon Hill',
    theme: 'growth',
  },
  {
    text: 'No human is limited.',
    author: 'Eliud Kipchoge',
    theme: 'growth',
  },
  {
    text: "Be so good they can't ignore you.",
    author: 'Steve Martin',
    theme: 'growth',
  },
  {
    text: 'The two most powerful warriors are patience and time.',
    author: 'Leo Tolstoy',
    theme: 'growth',
  },
];

// Each theme pairs 25 short subjects with 10 original lines about that subject.
const collections = {
  discipline: {
    subjects: [
      'A daily habit', 'An honest effort', 'A clean start', 'A fresh page', 'An early start',
      'A small promise', 'A morning plan', 'A steady pace', 'A practiced skill', 'One clear rule',
      'A saved hour', 'A repeated step', 'A firm choice', 'A quiet routine', 'A brief reset',
      'A useful limit', 'A simple ritual', 'A timely no', 'A kind boundary', 'A kept promise',
      'One more try', 'A finished rep', 'A kept routine', 'An open notebook', 'A short practice',
    ],
    lines: [
      'beats waiting', 'can start today', 'helps tomorrow', 'makes tomorrow easier',
      'is worth repeating', 'helps on uneven days', 'fits a busy day', 'works in small doses',
      'leaves room to grow', 'counts in private',
    ],
  },
  growth: {
    subjects: [
      'A new idea', 'A small lesson', 'A tough question', 'A first draft', 'A second try',
      'A little courage', 'A patient edit', 'One mistake', 'A candid note', 'A new skill',
      'A better guess', 'A fresh angle', 'A good example', 'A small risk', 'A new route',
      'A brave question', 'An honest reply', 'A short review', 'A quiet experiment', 'A new page',
      'A rough sketch', 'A revised plan', 'An open mind', 'A clear doubt', 'An early stumble',
    ],
    lines: [
      'can teach you plenty', 'need not be perfect', 'offers a next step', 'deserves a look',
      'has room to grow', 'can change your plan', 'gets easier with time', 'is part of learning',
      'can make you curious', 'can be useful today',
    ],
  },
  health: {
    subjects: [
      'A pause', 'A deep breath', 'A glass of water', 'A short walk', 'A decent lunch',
      'A stretch', 'A quiet moment', 'A slow evening', 'A good breakfast', 'An early night',
      'A soft start', 'A rest day', 'A screen break', 'A kind word', 'A moment alone',
      'An easy mile', 'A change of air', 'A calm morning', 'A warm meal', 'A little sunlight',
      'A balanced meal', 'A light workout', 'A slow walk', 'A seated break', 'A midday stretch',
    ],
    lines: [
      'is worth the time', 'can mark a fresh start', 'is a form of care', 'can fit a busy day',
      'can be enough for now', 'is a real priority', 'belongs in the plan', 'can help you reset',
      'can be a daily ritual', 'can be done slowly',
    ],
  },
  productivity: {
    subjects: [
      'A short list', 'A clear goal', 'One next step', 'A fresh timer', 'A tidy desk',
      'A single task', 'A calendar slot', 'A work block', 'A quick sketch', 'A short outline',
      'One less tab', 'A quiet hour', 'A clear desk', 'A simple list', 'A useful note',
      'A planned break', 'A smaller task', 'A single goal', 'A clear finish', 'A loose draft',
      'A calm workspace', 'A brief checklist', 'A realistic plan', 'A good cue', 'A timed session',
    ],
    lines: [
      'can clear the day', 'helps you get unstuck', 'makes focus easier', 'gives you a way in',
      'can save a little time', 'can cut the guesswork', 'can anchor a workday', 'makes a useful start',
      'gives work direction', 'can quiet the noise',
    ],
  },
} satisfies Record<CuratedQuote['theme'], { subjects: string[]; lines: string[] }>;

const themes = Object.keys(collections) as CuratedQuote['theme'][];
export const ORIGINAL_QUOTES: CuratedQuote[] = Array.from({ length: 250 }, (_, index) =>
  themes.map((theme, offset) => {
    const { subjects, lines } = collections[theme];
    const subject = subjects[(index * 7 + offset) % subjects.length];
    const line = lines[(Math.floor(index / subjects.length) + (index % subjects.length) + offset) % lines.length];
    return { text: `${subject} ${line}.`, author: 'TIME', theme };
  })
).flat();

export const CURATED_QUOTES = [...ORIGINAL_QUOTES, ...PREVIOUS_QUOTES.filter(quote => quote.text.length <= 38)];

export function getDailyQuoteIndex(date: Date = new Date()): number {
  const day = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000;
  return ((day % CURATED_QUOTES.length) + CURATED_QUOTES.length) % CURATED_QUOTES.length;
}
