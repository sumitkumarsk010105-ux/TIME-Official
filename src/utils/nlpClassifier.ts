import type { CategoryId } from '../types';
import type { CustomSubject, ClassificationResult } from '../types/timelog';

// Compute Levenshtein distance for typo tolerance
export function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1, // deletion
        dp[i][j - 1] + 1, // insertion
        dp[i - 1][j - 1] + cost // substitution
      );
    }
  }

  return dp[m][n];
}

// Normalize word: collapse repeated letters (e.g. "stttudy" -> "study")
function normalizeWord(word: string): string {
  return word.toLowerCase().replace(/(.)\1+/g, '$1');
}

// Strip vowels (e.g. "study" -> "stdy")
function stripVowels(word: string): string {
  return word.toLowerCase().replace(/[aeiou]/g, '');
}

interface CategoryRule {
  category: CategoryId;
  priority: number;
  keywords: string[];
}

const CATEGORY_RULES: CategoryRule[] = [
  // 1. Wasted / Procrastination (Priority 100)
  {
    category: 'waste',
    priority: 100,
    keywords: [
      // Social & scrolling
      'doomscroll',
      'doomscrolling',
      'reels',
      'reel',
      'scroll',
      'scrolling',
      'scrolling endlessly',
      'instagram',
      'insta',
      'ig',
      'facebook',
      'fb',
      'twitter',
      'x.com',
      'threads',
      'snapchat',
      'snap',
      'reddit',
      'tiktok',
      'shorts',
      'youtube shorts',
      'yt shorts',
      'status',
      'whatsapp status',
      'feed',
      
      // Slang / Hinglish waste
      'bakchodi',
      'bakwaas',
      'bakwas',
      'timepass',
      'time pass',
      'faltu',
      'faltoo',
      'falto',
      'vella',
      'vela',
      'velapanti',
      'vellapanti',
      'gappe',
      'gupchup',
      'gapshap',
      'gup shup',
      'chugli',
      'chatter',
      'gossip',
      'gossiping',
      'bekar',
      'bekaar',
      'hawa baazi',
      'masti',
      'time kharab',
      'barbaad',
      'barbad',

      // Psychological slacking
      'procrastinate',
      'procrastinating',
      'procrastination',
      'slacking',
      'slack off',
      'distracted',
      'distraction',
      'wasted',
      'waste',
      'aimless',
      'doing nothing',
      'lazy',
      'laziness',
      'alas',
      'aalas',
      'idling',
      'idle',
      'zoning out',
      'zone out',
      'fidgeting',
      'daydreaming',
      'overthinking',
      'rabbit hole',
      'killed time',
      'kill time',
      'bored',
      'boring',
      'mindless',
      'hang out',
      'hanging out',
      'wandering',
      'loitering',

      // Explicit / Adult
      'porn',
      'masturbat',
      'mutth',
      'hilaana',
      'hilana',

      // Casual gaming / addictive apps
      'pubg',
      'bgmi',
      'freefire',
      'free fire',
      'valorant',
      'val',
      'csgo',
      'counter strike',
      'cod',
      'call of duty',
      'gta',
      'clash royale',
      'clash of clans',
      'fifa',
      'fortnite',
      'minecraft',
      'roblox',
      'ludo',
      'candy crush',
      'chess.com',
      'bullet chess',
      'casual game',
      'playstation',
      'ps5',
      'ps4',
      'xbox',
      'steam',

      // Movies & Bingeing
      'binge',
      'bingeing',
      'netflix',
      'hotstar',
      'prime video',
      'amazon prime',
      'ott',
      'movie',
      'movies',
      'film',
      'cinema',
      'theatre',
      'theater',
      'webseries',
      'web series',
      'series',
      'anime',
      'manga',
      'kdrama',
      'k-drama',
      'twitch',
      'streamer',
      'stream',
      'tv',
      'television',
      'cartoon',
    ],
  },
  // 2. Productive (Priority 90)
  {
    category: 'prod',
    priority: 90,
    keywords: [
      // Coding & Tech
      'dsa',
      'leetcode',
      'codeforces',
      'hackerrank',
      'codechef',
      'algo',
      'algorithm',
      'algorithms',
      'data structures',
      'deep work',
      'code',
      'coding',
      'programmer',
      'programming',
      'developer',
      'development',
      'web dev',
      'app dev',
      'frontend',
      'backend',
      'fullstack',
      'software',
      'debugging',
      'debug',
      'git',
      'github',
      'gitlab',
      'commit',
      'pull request',
      'pr',
      'terminal',
      'linux',
      'bash',
      'docker',
      'kubernetes',
      'aws',
      'cloud',
      'deploy',
      'deployment',
      'react',
      'nextjs',
      'vue',
      'angular',
      'javascript',
      'typescript',
      'js',
      'ts',
      'python',
      'java',
      'cpp',
      'c++',
      'rust',
      'golang',
      'sql',
      'database',
      'dbms',
      'mongodb',
      'postgresql',
      'postgres',
      'mysql',
      'redis',
      'system design',
      'operating system',
      'os',
      'computer networks',
      'cn',
      'api',
      'rest api',
      'graphql',
      'machine learning',
      'ml',
      'ai',
      'deep learning',

      // Academics & Study (English + Hinglish)
      'study',
      'studying',
      'studied',
      'padhai',
      'padhna',
      'padh',
      'padh raha hu',
      'padh rha hu',
      'padhai kar raha hu',
      'revision',
      'revise',
      'revising',
      'reading',
      'read',
      'kitab',
      'book',
      'books',
      'chapter',
      'unit',
      'syllabus',
      'subject',
      'lecture',
      'lectures',
      'video lecture',
      'class',
      'classes',
      'college',
      'school',
      'university',
      'coaching',
      'tution',
      'tuition',
      'batch',
      'pw',
      'unacademy',
      'exam',
      'test',
      'mock test',
      'mock',
      'quiz',
      'assessment',
      'midsem',
      'endsem',
      'viva',
      'gate',
      'cat',
      'jee',
      'neet',
      'upsc',
      'ssc',
      'gre',
      'gmat',
      'toefl',
      'ielts',
      'homework',
      'assignment',
      'lab',
      'practical',
      'record',
      'notes',
      'notemaking',
      'cheat sheet',
      'formula sheet',
      'paper',
      'research paper',
      'research',
      'essay',
      'thesis',
      'dissertation',
      'writing',
      'write',
      'math',
      'maths',
      'mathematics',
      'physics',
      'chemistry',
      'biology',
      'history',
      'geography',
      'economics',
      'commerce',
      'accounts',

      // Career & Work
      'work',
      'working',
      'office',
      'job',
      'internship',
      'intern',
      'task',
      'tasks',
      'project',
      'projects',
      'freelance',
      'client',
      'client call',
      'meeting',
      'meet',
      'zoom',
      'google meet',
      'teams',
      'slack',
      'scrum',
      'standup',
      'sprint',
      'jira',
      'presentation',
      'ppt',
      'slides',
      'excel',
      'spreadsheet',
      'docs',
      'document',
      'documentation',
      'report',
      'email',
      'emails',
      'cold mail',
      'linkedin',
      'portfolio',
      'resume',
      'cv',
      'interview',
      'interview prep',
      'applied',
      'applying',
      'typing',
      'typing practice',
      'speed typing',
      'course',
      'tutorial',
      'learning',
      'learn',
      'problem solving',
      'problems',
      'practicing',
      'practice',
      'trading study',
      'chart analysis',
      'business',
      'startup',
    ],
  },
  // 3. Fitness & Wellness (Workout, Running, Gym, Meditation, Yoga) (Priority 88)
  {
    category: 'fitness',
    priority: 88,
    keywords: [
      // Gym & Lifting
      'gym',
      'gymming',
      'workout',
      'working out',
      'weights',
      'weight training',
      'weightlifting',
      'bodybuilding',
      'calisthenics',
      'pushups',
      'push up',
      'pullups',
      'pull up',
      'chinups',
      'squats',
      'deadlift',
      'bench press',
      'bicep curl',
      'tricep',
      'chest day',
      'leg day',
      'back day',
      'abs',
      'six pack',
      'core workout',
      'dumbbells',
      'barbell',
      'rep',
      'sets',
      'creatine',
      'protein',
      'shaker',

      // Cardio & Outdoor
      'running',
      'run',
      'jogging',
      'jog',
      'sprint',
      'sprinting',
      'walk',
      'walking',
      'morning walk',
      'evening walk',
      'night walk',
      'treadmill',
      'cardio',
      'cycling',
      'cycle',
      'swimming',
      'swim',
      'rope jumping',
      'skipping',
      'hiit',
      'aerobics',
      'stretching',
      'warmup',
      'warm up',
      'cooldown',
      'cool down',
      'mobility',

      // Sports
      'badminton',
      'cricket',
      'football',
      'soccer',
      'basketball',
      'volleyball',
      'tennis',
      'table tennis',
      'tt',
      'squash',
      'boxing',
      'mma',
      'karate',
      'martial arts',

      // Yoga & Spiritual / Mindfulness (Wellness)
      'yoga',
      'yogasana',
      'surya namaskar',
      'pranayam',
      'pranayama',
      'kapalbhati',
      'anulom vilom',
      'breathing',
      'breathwork',
      'deep breathing',
      'meditation',
      'meditate',
      'meditating',
      'mindfulness',
      'dhyan',
      'vipassana',
      'mantra',
      'om chanting',
      'chanting',
      'jaap',
      'jap',
      'hanuman chalisa',
      'puja',
      'pooja',
      'aarti',
      'bhajan',
      'kirtan',
      'namaz',
      'prayer',
      'praying',
      'temple',
      'mandir',
      'gurudwara',
      'mosque',
      'church',
      'god',
      'spiritual',
      'spirituality',
      'journaling',
      'gratitude',
      'sauna',
      'ice bath',
    ],
  },
  // 4. Sleep & Recovery (Priority 85)
  {
    category: 'sleep',
    priority: 85,
    keywords: [
      // Sleep & Naps (English + Hindi/Hinglish)
      'sleep',
      'slept',
      'sleeping',
      'soona',
      'sona',
      'so gaya',
      'so gayi',
      'sone gaya',
      'sone ja raha hu',
      'soya',
      'soye',
      'neend',
      'deep sleep',
      'rem sleep',
      'bedtime',
      'lights out',
      'nap',
      'napping',
      'power nap',
      'afternoon nap',
      'short nap',
      'siesta',
      'dozing',
      'doze off',
      'passed out',
      'rest',
      'resting',
      'rested',
      'aaram',
      'aram',
      'relax',
      'relaxing',
      'relaxed',
      'recovery',
      'recovering',
      'wind down',
      'winding down',
      'unwind',
      'unwinding',
      'chilling',
      'chill out',
      'lay down',
      'lying down',
      'bed',

      // Essentials, Hygiene & Nutrition (Recovery)
      'breakfast',
      'lunch',
      'dinner',
      'meal',
      'eating',
      'eat',
      'ate',
      'food',
      'khana',
      'lunch break',
      'snack',
      'snacks',
      'tea',
      'chai',
      'coffee',
      'water',
      'drinking water',
      'hydration',
      'cooking',
      'cook',
      'bath',
      'bathing',
      'shower',
      'nahana',
      'brush',
      'brushing',
      'teeth',
      'freshen up',
      'fresh',
      'skincare',
      'grooming',
      'haircut',
      'shave',
      'cleaning room',
      'laundry',
    ],
  },
  // 5. Entertainment / Leisure (Priority 80)
  {
    category: 'waste',
    priority: 80,
    keywords: [
      'game',
      'gaming',
      'videogame',
      'spotify',
      'podcast',
      'music',
      'songs',
      'song',
      'listening to music',
      'comic',
      'boardgame',
      'novel',
      'magazine',
    ],
  },
];

export function classifyActivityTitle(
  title: string,
  customSubjects: CustomSubject[] = []
): ClassificationResult {
  const cleanTitle = title.trim().toLowerCase();
  if (!cleanTitle) {
    return {
      category: 'sleep',
      confidence: 'low',
      matchedKeyword: '',
      reason: 'Blank title defaults to Sleep & Rest',
      priority: 50,
    };
  }

  // 1. Check Custom Subjects first (Highest Priority: 110)
  for (const subject of customSubjects) {
    const subjectName = subject.name.toLowerCase();
    if (cleanTitle.includes(subjectName)) {
      return {
        category: subject.category || 'prod',
        confidence: 'high',
        matchedKeyword: subject.name,
        reason: `Matched registered subject "${subject.name}"`,
        priority: 110,
      };
    }

    if (subject.shortcuts && subject.shortcuts.length > 0) {
      for (const rawShortcut of subject.shortcuts) {
        const sc = rawShortcut.trim().toLowerCase();
        if (!sc) continue;
        const escapedSc = sc.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(`\\b${escapedSc}\\b`, 'i');
        if (regex.test(cleanTitle) || cleanTitle === sc) {
          return {
            category: subject.category || 'prod',
            confidence: 'high',
            matchedKeyword: rawShortcut,
            reason: `Matched shortcut "${rawShortcut}" for subject "${subject.name}"`,
            priority: 110,
          };
        }
      }
    }
  }

  const words = cleanTitle.split(/[\s,._-]+/).filter(Boolean);

  // 2a. Pass 1a: Multi-word exact phrase matches across all rules (beats single-word overlap e.g. "short nap" vs "shorts", "rest api" vs "rest")
  for (const rule of CATEGORY_RULES) {
    for (const kw of rule.keywords) {
      if (!kw.includes(' ')) continue;
      if (cleanTitle.includes(kw)) {
        return {
          category: rule.category,
          confidence: 'high',
          matchedKeyword: kw,
          reason: `Exact match with phrase "${kw}"`,
          priority: rule.priority,
        };
      }
    }
  }

  // 2b. Pass 1b: Single-word exact token matches across all rules (handles "c++", avoids substring traps like "downstream"->"stream")
  for (const rule of CATEGORY_RULES) {
    for (const kw of rule.keywords) {
      if (kw.includes(' ')) continue;
      if (words.includes(kw)) {
        return {
          category: rule.category,
          confidence: 'high',
          matchedKeyword: kw,
          reason: `Exact match with keyword "${kw}"`,
          priority: rule.priority,
        };
      }
    }
  }

  // 2b. Pass 2: Normalized repeated letters & vowel-dropped phonetic matches across all rules
  for (const rule of CATEGORY_RULES) {
    for (const kw of rule.keywords) {
      for (const word of words) {
        if (normalizeWord(word) === kw) {
          return {
            category: rule.category,
            confidence: 'high',
            matchedKeyword: kw,
            reason: `Matched keyword "${kw}" (normalized repeated letters)`,
            priority: rule.priority,
          };
        }
        if (word.length >= 3 && kw.length >= 4 && stripVowels(word) === stripVowels(kw)) {
          return {
            category: rule.category,
            confidence: 'medium',
            matchedKeyword: kw,
            reason: `Matched keyword "${kw}" (phonetic/vowel similarity)`,
            priority: rule.priority,
          };
        }
      }
    }
  }

  // 2c. Pass 3: Typo-tolerant Levenshtein distance match (strict enough to avoid false positives like coding->boring)
  for (const rule of CATEGORY_RULES) {
    for (const kw of rule.keywords) {
      if (kw.length < 4 || kw.includes(' ')) continue;
      const maxAllowed = kw.length >= 9 ? 2 : 1;
      for (const word of words) {
        if (word.length < 3 || Math.abs(word.length - kw.length) > maxAllowed) continue;
        const dist = levenshteinDistance(word, kw);
        if (dist <= maxAllowed) {
          return {
            category: rule.category,
            confidence: dist === 1 ? 'high' : 'medium',
            matchedKeyword: kw,
            reason: `Typo/Phonetic match with "${kw}"`,
            priority: rule.priority,
          };
        }
      }
    }
  }

  // 3. Fallback for unrecognized words or gibberish (No meaning -> Procrastination)
  return {
    category: 'waste',
    confidence: 'low',
    matchedKeyword: '',
    reason: 'Unrecognized / Random word -> Procrastination',
    priority: 10,
  };
}
