import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  AlarmClock,
  Apple,
  Award,
  BadgeDollarSign,
  Ban,
  Banknote,
  Bath,
  BatteryCharging,
  Bed,
  Bell,
  BellOff,
  Bike,
  BookOpen,
  Bookmark,
  Brain,
  Briefcase,
  Brush,
  Bug,
  Calculator,
  Calendar,
  CalendarCheck,
  Camera,
  Carrot,
  CheckCircle2,
  CigaretteOff,
  ClipboardList,
  Clock,
  Cloud,
  Code2,
  Coffee,
  Coins,
  Compass,
  Cookie,
  Cpu,
  CreditCard,
  CupSoda,
  Database,
  Droplets,
  Dumbbell,
  EyeOff,
  FileText,
  Film,
  Flag,
  Flame,
  FlaskConical,
  Flower2,
  Focus,
  FolderKanban,
  Footprints,
  Gamepad2,
  Gift,
  GitBranch,
  Globe,
  GraduationCap,
  Guitar,
  Heart,
  HeartHandshake,
  HeartPulse,
  Home,
  Hourglass,
  IceCreamCone,
  KeyRound,
  Landmark,
  Languages,
  Laptop,
  Layers,
  Leaf,
  Library,
  Lightbulb,
  ListChecks,
  Lock,
  Mail,
  Megaphone,
  MessageCircle,
  Mic,
  Milk,
  Monitor,
  Moon,
  Mountain,
  Music,
  NotebookPen,
  Palette,
  PenLine,
  PenTool,
  Phone,
  PhoneOff,
  PiggyBank,
  Pill,
  Pizza,
  Plane,
  PlayCircle,
  Receipt,
  Rocket,
  Salad,
  Sandwich,
  Shield,
  ShieldCheck,
  ShieldOff,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  ShowerHead,
  Smile,
  Smartphone,
  SmartphoneNfc,
  Soup,
  Sparkles,
  SprayCan,
  Star,
  Stethoscope,
  Sun,
  Swords,
  Tablet,
  Target,
  Terminal,
  Thermometer,
  Timer,
  Trash2,
  TrendingUp,
  Trophy,
  Tv,
  Users,
  Utensils,
  Video,
  VolumeX,
  Wallet,
  Wifi,
  Wind,
  WineOff,
  Wrench,
  Zap,
} from 'lucide-react';
import type { Habit, HabitIconMode } from '../types';

export type IconCategoryId =
  | 'all'
  | 'study'
  | 'work'
  | 'fitness'
  | 'health'
  | 'food'
  | 'life'
  | 'finance'
  | 'hobbies'
  | 'avoid'
  | 'mindset'
  | 'social'
  | 'digital';

export const ICON_CATEGORIES: { id: IconCategoryId; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'study', label: 'Study' },
  { id: 'work', label: 'Coding & Work' },
  { id: 'fitness', label: 'Fitness' },
  { id: 'health', label: 'Health' },
  { id: 'food', label: 'Food' },
  { id: 'life', label: 'Daily Life' },
  { id: 'finance', label: 'Finance' },
  { id: 'hobbies', label: 'Hobbies' },
  { id: 'avoid', label: 'Avoid' },
  { id: 'mindset', label: 'Mindset' },
  { id: 'social', label: 'Social' },
  { id: 'digital', label: 'Digital' },
];

export interface HabitIconDef {
  id: string;
  label: string;
  category: Exclude<IconCategoryId, 'all'>;
  Icon: LucideIcon;
  keywords: string[];
}

export const HABIT_ICON_CATALOG: HabitIconDef[] = [
  // Education & Study
  { id: 'book-open', label: 'Reading', category: 'study', Icon: BookOpen, keywords: ['read', 'reading', 'book', 'books', 'novel', 'padhai', 'kitab', 'padhna', 'study', 'chapter'] },
  { id: 'notebook-pen', label: 'Notes', category: 'study', Icon: NotebookPen, keywords: ['notes', 'note', 'notebook', 'likhna', 'journal', 'summary', 'revision'] },
  { id: 'graduation-cap', label: 'College', category: 'study', Icon: GraduationCap, keywords: ['college', 'school', 'class', 'lecture', 'exam', 'degree', 'course', 'padhai', 'university'] },
  { id: 'pen-line', label: 'Writing', category: 'study', Icon: PenLine, keywords: ['write', 'writing', 'essay', 'blog', 'likhna', 'diary', 'copy'] },
  { id: 'calculator', label: 'Maths', category: 'study', Icon: Calculator, keywords: ['math', 'maths', 'ganit', 'algebra', 'calculus', 'aptitude', 'numbers', 'practice'] },
  { id: 'flask', label: 'Science', category: 'study', Icon: FlaskConical, keywords: ['science', 'physics', 'chemistry', 'lab', 'vigyan', 'research', 'experiment'] },
  { id: 'brain', label: 'Learning', category: 'study', Icon: Brain, keywords: ['learn', 'learning', 'brain', 'memory', 'dimaag', 'seekhna', 'skill', 'quiz', 'gk', 'concept'] },
  { id: 'library', label: 'Library', category: 'study', Icon: Library, keywords: ['library', 'bookshelf', 'archive', 'self study', 'pustakalaya'] },
  { id: 'languages', label: 'Language', category: 'study', Icon: Languages, keywords: ['language', 'english', 'hindi', 'vocab', 'vocabulary', 'speaking', 'grammar', 'duolingo', 'bhasha'] },
  { id: 'file-text', label: 'Revision', category: 'study', Icon: FileText, keywords: ['revision', 'revise', 'pdf', 'paper', 'assignment', 'homework', 'test', 'mock', 'pyq'] },
  { id: 'bookmark', label: 'Bookmark', category: 'study', Icon: Bookmark, keywords: ['bookmark', 'save', 'article', 'highlight', 'remember'] },

  // Coding & Work
  { id: 'code', label: 'Coding', category: 'work', Icon: Code2, keywords: ['code', 'coding', 'dsa', 'leetcode', 'programming', 'dev', 'python', 'java', 'cpp', 'javascript', 'react', 'script'] },
  { id: 'laptop', label: 'Programming', category: 'work', Icon: Laptop, keywords: ['laptop', 'computer', 'work', 'study', 'kaam', 'office', 'remote', 'freelance', 'typing'] },
  { id: 'terminal', label: 'Terminal', category: 'work', Icon: Terminal, keywords: ['terminal', 'cli', 'linux', 'bash', 'shell', 'command', 'server', 'devops'] },
  { id: 'database', label: 'DBMS', category: 'work', Icon: Database, keywords: ['dbms', 'database', 'sql', 'postgres', 'mongo', 'backend', 'data'] },
  { id: 'git-branch', label: 'Git', category: 'work', Icon: GitBranch, keywords: ['git', 'github', 'commit', 'push', 'branch', 'pr', 'open source', 'repo'] },
  { id: 'bug', label: 'Debugging', category: 'work', Icon: Bug, keywords: ['bug', 'debug', 'debugging', 'fix', 'testing', 'qa', 'error'] },
  { id: 'briefcase', label: 'Work', category: 'work', Icon: Briefcase, keywords: ['work', 'job', 'office', 'career', 'naukri', 'kaam', 'business', 'meeting', 'interview'] },
  { id: 'folder', label: 'Project', category: 'work', Icon: FolderKanban, keywords: ['project', 'build', 'app', 'portfolio', 'task', 'deliverable', 'kanban'] },
  { id: 'cpu', label: 'Tech', category: 'work', Icon: Cpu, keywords: ['tech', 'technology', 'ai', 'ml', 'hardware', 'os', 'system design', 'chip'] },
  { id: 'globe', label: 'Web Dev', category: 'work', Icon: Globe, keywords: ['web', 'website', 'frontend', 'html', 'css', 'internet', 'deploy'] },
  { id: 'layers', label: 'Fullstack', category: 'work', Icon: Layers, keywords: ['fullstack', 'stack', 'design', 'architecture', 'layers', 'ui'] },
  { id: 'wrench', label: 'Build', category: 'work', Icon: Wrench, keywords: ['build', 'repair', 'setup', 'tools', 'maintenance', 'engineer'] },

  // Fitness & Sports
  { id: 'dumbbell', label: 'Gym', category: 'fitness', Icon: Dumbbell, keywords: ['gym', 'workout', 'weights', 'lifting', 'exercise', 'kasrat', 'vyayam', 'fitness', 'strength', 'muscle', 'pushup', 'pullup', 'squat'] },
  { id: 'footprints', label: 'Walking', category: 'fitness', Icon: Footprints, keywords: ['walk', 'walking', 'steps', '10k', 'run', 'running', 'jog', 'jogging', 'daud', 'daudna', 'chalan', 'morning walk'] },
  { id: 'bike', label: 'Cycling', category: 'fitness', Icon: Bike, keywords: ['cycle', 'cycling', 'bike', 'bicycle', 'cardio', 'ride'] },
  { id: 'activity', label: 'Workout', category: 'fitness', Icon: Activity, keywords: ['activity', 'hiit', 'cardio', 'abs', 'core', 'stretch', 'stretching', 'warmup', 'exercise', 'fitness', 'plank'] },
  { id: 'heart-pulse', label: 'Cardio', category: 'fitness', Icon: HeartPulse, keywords: ['cardio', 'pulse', 'heart', 'stamina', 'endurance', 'aerobics', 'zumba', 'skipping'] },
  { id: 'trophy', label: 'Sports', category: 'fitness', Icon: Trophy, keywords: ['sport', 'sports', 'cricket', 'football', 'badminton', 'tennis', 'basketball', 'khel', 'khelna', 'match'] },
  { id: 'timer', label: 'Training', category: 'fitness', Icon: Timer, keywords: ['training', 'interval', 'sprint', 'stopwatch', 'tabata', 'practice'] },
  { id: 'flame', label: 'Burn', category: 'fitness', Icon: Flame, keywords: ['calorie', 'fat loss', 'burn', 'sweat', 'streak', 'energy', 'intensity'] },
  { id: 'mountain', label: 'Hiking', category: 'fitness', Icon: Mountain, keywords: ['hike', 'hiking', 'trek', 'trekking', 'stairs', 'climb', 'outdoor', 'pahad'] },
  { id: 'swords', label: 'Martial Arts', category: 'fitness', Icon: Swords, keywords: ['boxing', 'mma', 'karate', 'martial', 'judo', 'wrestling', 'combat', 'fight'] },
  { id: 'zap', label: 'Energy', category: 'fitness', Icon: Zap, keywords: ['energy', 'power', 'explosive', 'jump', 'active', 'vitality'] },

  // Health & Wellness
  { id: 'droplets', label: 'Water', category: 'health', Icon: Droplets, keywords: ['water', 'paani', 'pani', 'hydrate', 'hydration', 'drink', 'liter', 'litre', 'glass'] },
  { id: 'pill', label: 'Medicine', category: 'health', Icon: Pill, keywords: ['medicine', 'pill', 'dawai', 'dawa', 'vitamin', 'supplement', 'tablet', 'protein', 'creatine'] },
  { id: 'stethoscope', label: 'Health', category: 'health', Icon: Stethoscope, keywords: ['health', 'doctor', 'checkup', 'sehat', 'swasthya', 'medical', 'bp'] },
  { id: 'heart', label: 'Wellness', category: 'health', Icon: Heart, keywords: ['wellness', 'self care', 'care', 'love', 'gratitude', 'kindness', 'health'] },
  { id: 'apple', label: 'Fruit', category: 'health', Icon: Apple, keywords: ['fruit', 'apple', 'phal', 'healthy', 'diet', 'snack'] },
  { id: 'salad', label: 'Nutrition', category: 'health', Icon: Salad, keywords: ['salad', 'diet', 'nutrition', 'healthy food', 'protein', 'greens', 'veggies'] },
  { id: 'moon', label: 'Sleep', category: 'health', Icon: Moon, keywords: ['sleep', 'neend', 'night', 'bedtime', 'so jana', 'rest', 'nap', 'raat'] },
  { id: 'sun', label: 'Morning', category: 'health', Icon: Sun, keywords: ['morning', 'sunlight', 'subah', 'dhoop', 'wake', 'early', 'vitamin d', 'surya'] },
  { id: 'bed', label: 'Rest', category: 'health', Icon: Bed, keywords: ['bed', 'rest', 'nap', 'aaram', 'sleep', 'recovery', 'power nap'] },
  { id: 'flower', label: 'Meditation', category: 'health', Icon: Flower2, keywords: ['yoga', 'meditation', 'meditate', 'dhyan', 'dhayan', 'pranayam', 'mindfulness', 'peace', 'surya namaskar', 'asana'] },
  { id: 'wind', label: 'Breathing', category: 'health', Icon: Wind, keywords: ['breath', 'breathing', 'pranayama', 'kapalbhati', 'anulom', 'saans', 'relax'] },
  { id: 'leaf', label: 'Nature', category: 'health', Icon: Leaf, keywords: ['nature', 'plant', 'garden', 'fresh air', 'green', 'calm', 'herbal'] },
  { id: 'thermometer', label: 'Recovery', category: 'health', Icon: Thermometer, keywords: ['sauna', 'cold shower', 'ice bath', 'recovery', 'fever', 'temp'] },
  { id: 'battery', label: 'Recharge', category: 'health', Icon: BatteryCharging, keywords: ['recharge', 'break', 'energy', 'rest', 'detox'] },

  // Food & Drinks
  { id: 'coffee', label: 'Coffee', category: 'food', Icon: Coffee, keywords: ['coffee', 'chai', 'tea', 'caffeine', 'drink', 'cup'] },
  { id: 'cup-soda', label: 'Soft Drink', category: 'food', Icon: CupSoda, keywords: ['soda', 'cold drink', 'juice', 'shake', 'smoothie', 'drink'] },
  { id: 'utensils', label: 'Meals', category: 'food', Icon: Utensils, keywords: ['meal', 'food', 'khana', 'lunch', 'dinner', 'eat', 'diet', 'bhojan'] },
  { id: 'pizza', label: 'Junk Food', category: 'food', Icon: Pizza, keywords: ['pizza', 'junk', 'fast food', 'burger', 'cheat', 'outside food', 'no junk'] },
  { id: 'sandwich', label: 'Breakfast', category: 'food', Icon: Sandwich, keywords: ['breakfast', 'nashta', 'morning meal', 'sandwich', 'bread', 'oats'] },
  { id: 'soup', label: 'Cooking', category: 'food', Icon: Soup, keywords: ['cook', 'cooking', 'khana banana', 'kitchen', 'meal prep', 'soup', 'home food'] },
  { id: 'carrot', label: 'Vegetables', category: 'food', Icon: Carrot, keywords: ['vegetable', 'veggie', 'sabzi', 'carrot', 'healthy'] },
  { id: 'milk', label: 'Milk', category: 'food', Icon: Milk, keywords: ['milk', 'doodh', 'dudh', 'dairy', 'calcium', 'shake'] },
  { id: 'cookie', label: 'Snacking', category: 'food', Icon: Cookie, keywords: ['snack', 'cookie', 'biscuit', 'sweet', 'sugar', 'no sugar'] },
  { id: 'ice-cream', label: 'Desserts', category: 'food', Icon: IceCreamCone, keywords: ['dessert', 'ice cream', 'meetha', 'sugar', 'sweet'] },

  // Personal & Daily Life
  { id: 'shower', label: 'Bath', category: 'life', Icon: ShowerHead, keywords: ['bath', 'shower', 'nahana', 'snan', 'hygiene', 'fresh'] },
  { id: 'bath', label: 'Skincare', category: 'life', Icon: Bath, keywords: ['skincare', 'face wash', 'brush', 'grooming', 'skin', 'tub'] },
  { id: 'shirt', label: 'Clothes', category: 'life', Icon: Shirt, keywords: ['clothes', 'laundry', 'kapde', 'dress', 'iron', 'fold', 'wardrobe'] },
  { id: 'spray-can', label: 'Cleaning', category: 'life', Icon: SprayCan, keywords: ['clean', 'cleaning', 'safai', 'room', 'desk', 'tidy', 'wash'] },
  { id: 'home', label: 'Home', category: 'life', Icon: Home, keywords: ['home', 'ghar', 'house', 'chores', 'family', 'make bed'] },
  { id: 'shopping-bag', label: 'Shopping', category: 'life', Icon: ShoppingBag, keywords: ['shop', 'shopping', 'grocery', 'bazaar', 'buy', 'market'] },
  { id: 'alarm-clock', label: 'Wake Up', category: 'life', Icon: AlarmClock, keywords: ['wake', 'wake up', 'uthna', 'alarm', 'early', '5am', '6am', 'morning'] },
  { id: 'calendar', label: 'Routine', category: 'life', Icon: Calendar, keywords: ['routine', 'schedule', 'plan', 'daily', 'calendar', 'timetable'] },
  { id: 'list-checks', label: 'Tasks', category: 'life', Icon: ListChecks, keywords: ['task', 'todo', 'to-do', 'checklist', 'list', 'plan'] },
  { id: 'trash', label: 'Declutter', category: 'life', Icon: Trash2, keywords: ['declutter', 'trash', 'clean', 'remove', 'organize', 'safai'] },
  { id: 'key', label: 'Errands', category: 'life', Icon: KeyRound, keywords: ['errand', 'keys', 'lock', 'door', 'personal'] },

  // Financial Habits
  { id: 'wallet', label: 'Saving', category: 'finance', Icon: Wallet, keywords: ['save', 'saving', 'bachat', 'wallet', 'money', 'paise', 'paisa'] },
  { id: 'coins', label: 'Money', category: 'finance', Icon: Coins, keywords: ['money', 'coin', 'paise', 'income', 'finance', 'earning'] },
  { id: 'piggy-bank', label: 'Savings', category: 'finance', Icon: PiggyBank, keywords: ['savings', 'sip', 'fd', 'piggy', 'bachat', 'deposit', 'fund'] },
  { id: 'credit-card', label: 'Spending', category: 'finance', Icon: CreditCard, keywords: ['spend', 'spending', 'card', 'bill', 'emi', 'kharcha', 'expense'] },
  { id: 'receipt', label: 'Expenses', category: 'finance', Icon: Receipt, keywords: ['expense', 'expenses', 'kharcha', 'track money', 'budget', 'bill', 'receipt'] },
  { id: 'landmark', label: 'Banking', category: 'finance', Icon: Landmark, keywords: ['bank', 'banking', 'tax', 'account', 'loan'] },
  { id: 'trending-up', label: 'Investing', category: 'finance', Icon: TrendingUp, keywords: ['invest', 'investing', 'stock', 'mutual fund', 'trading', 'growth', 'crypto'] },
  { id: 'banknote', label: 'Cash', category: 'finance', Icon: Banknote, keywords: ['cash', 'salary', 'rent', 'payment', 'paise'] },
  { id: 'shopping-cart', label: 'Purchases', category: 'finance', Icon: ShoppingCart, keywords: ['purchase', 'cart', 'buy', 'no spend', 'impulse'] },
  { id: 'dollar', label: 'Budget', category: 'finance', Icon: BadgeDollarSign, keywords: ['budget', 'dollar', 'rupee', 'wealth', 'net worth'] },

  // Hobbies & Creativity
  { id: 'music', label: 'Music', category: 'hobbies', Icon: Music, keywords: ['music', 'gaana', 'song', 'sing', 'singing', 'practice', 'piano'] },
  { id: 'guitar', label: 'Guitar', category: 'hobbies', Icon: Guitar, keywords: ['guitar', 'instrument', 'chord', 'play', 'practice'] },
  { id: 'camera', label: 'Photography', category: 'hobbies', Icon: Camera, keywords: ['photo', 'photography', 'camera', 'shoot', 'edit', 'reel'] },
  { id: 'palette', label: 'Art', category: 'hobbies', Icon: Palette, keywords: ['art', 'draw', 'drawing', 'sketch', 'paint', 'painting', 'color', 'craft'] },
  { id: 'brush', label: 'Painting', category: 'hobbies', Icon: Brush, keywords: ['paint', 'painting', 'brush', 'canvas', 'calligraphy'] },
  { id: 'pen-tool', label: 'Design', category: 'hobbies', Icon: PenTool, keywords: ['design', 'ui', 'ux', 'figma', 'vector', 'creative', 'logo'] },
  { id: 'film', label: 'Movies', category: 'hobbies', Icon: Film, keywords: ['movie', 'film', 'cinema', 'series', 'watch', 'netflix'] },
  { id: 'plane', label: 'Travel', category: 'hobbies', Icon: Plane, keywords: ['travel', 'trip', 'ghumna', 'flight', 'explore', 'vacation'] },
  { id: 'gamepad', label: 'Gaming', category: 'hobbies', Icon: Gamepad2, keywords: ['game', 'gaming', 'play', 'chess', 'pubg', 'valorant', 'bgmi'] },
  { id: 'mic', label: 'Podcast', category: 'hobbies', Icon: Mic, keywords: ['podcast', 'speak', 'speaking', 'voice', 'audio', 'record'] },

  // Habits to Break / Avoid
  { id: 'cigarette-off', label: 'No Smoking', category: 'avoid', Icon: CigaretteOff, keywords: ['smoke', 'smoking', 'no smoking', 'quit', 'cigarette', 'sutta', 'bidi', 'vape', 'tobacco'] },
  { id: 'wine-off', label: 'No Alcohol', category: 'avoid', Icon: WineOff, keywords: ['alcohol', 'no alcohol', 'quit', 'drink', 'daroo', 'daru', 'beer', 'liquor', 'wine', 'nasha'] },
  { id: 'phone-off', label: 'No Phone', category: 'avoid', Icon: PhoneOff, keywords: ['no phone', 'phone', 'mobile', 'stop scrolling', 'detox', 'distraction'] },
  { id: 'ban', label: 'Avoid', category: 'avoid', Icon: Ban, keywords: ['avoid', 'no', 'stop', 'quit', 'break', 'band', 'mat karo', 'addiction', 'bad habit', 'chhodo', 'nofap', 'fap', 'porn'] },
  { id: 'shield-off', label: 'No Distraction', category: 'avoid', Icon: ShieldOff, keywords: ['distraction', 'procrastinate', 'procrastination', 'timepass', 'laziness', 'aalas'] },
  { id: 'eye-off', label: 'Screen Break', category: 'avoid', Icon: EyeOff, keywords: ['eye', 'screen', 'no screen', 'blue light', 'stop reels', 'reels'] },
  { id: 'volume-x', label: 'Quiet', category: 'avoid', Icon: VolumeX, keywords: ['quiet', 'silence', 'no noise', 'calm', 'mute', 'maun'] },
  { id: 'bell-off', label: 'No Alerts', category: 'avoid', Icon: BellOff, keywords: ['notification', 'dnd', 'alert', 'mute', 'focus'] },

  // Mindset & Productivity
  { id: 'focus', label: 'Focus', category: 'mindset', Icon: Focus, keywords: ['focus', 'deep work', 'dhyan', 'concentrate', 'pomodoro', 'session'] },
  { id: 'hourglass', label: 'Time', category: 'mindset', Icon: Hourglass, keywords: ['time', 'samay', 'waqt', 'punctual', 'deadline', 'timer'] },
  { id: 'calendar-check', label: 'Planning', category: 'mindset', Icon: CalendarCheck, keywords: ['plan', 'planning', 'schedule', 'tomorrow', 'review', 'weekly'] },
  { id: 'check-circle', label: 'Discipline', category: 'mindset', Icon: CheckCircle2, keywords: ['discipline', 'done', 'complete', 'habit', 'consistent', 'consistency'] },
  { id: 'lightbulb', label: 'Ideas', category: 'mindset', Icon: Lightbulb, keywords: ['idea', 'think', 'brainstorm', 'creative', 'mind', 'sochna'] },
  { id: 'sparkles', label: 'Growth', category: 'mindset', Icon: Sparkles, keywords: ['growth', 'improve', 'better', 'sparkle', 'magic', 'affirmation', 'spiritual', 'puja', 'pooja', 'prayer', 'namaz', 'mandir', 'bhajan', 'jaap'] },
  { id: 'shield', label: 'Self-control', category: 'mindset', Icon: Shield, keywords: ['control', 'self control', 'willpower', 'strength', 'patience', 'sanyam'] },
  { id: 'flag', label: 'Goals', category: 'mindset', Icon: Flag, keywords: ['goal', 'target', 'lakshya', 'milestone', 'aim'] },
  { id: 'target', label: 'Target', category: 'mindset', Icon: Target, keywords: ['target', 'aim', 'goal', 'focus', 'bullseye'] },
  { id: 'compass', label: 'Direction', category: 'mindset', Icon: Compass, keywords: ['direction', 'purpose', 'vision', 'clarity', 'path'] },
  { id: 'star', label: 'Achievement', category: 'mindset', Icon: Star, keywords: ['star', 'achieve', 'win', 'best', 'priority', 'top'] },
  { id: 'award', label: 'Milestone', category: 'mindset', Icon: Award, keywords: ['award', 'badge', 'reward', 'proud', 'medal'] },
  { id: 'rocket', label: 'Launch', category: 'mindset', Icon: Rocket, keywords: ['rocket', 'startup', 'launch', 'fast', 'hustle', 'ship'] },
  { id: 'clipboard', label: 'Review', category: 'mindset', Icon: ClipboardList, keywords: ['review', 'log', 'audit', 'report', 'diary'] },
  { id: 'clock', label: 'Punctual', category: 'mindset', Icon: Clock, keywords: ['clock', 'time', 'hour', 'early', 'on time'] },

  // Social & Communication
  { id: 'users', label: 'Social', category: 'social', Icon: Users, keywords: ['friend', 'friends', 'dost', 'family', 'parivar', 'social', 'people', 'network', 'talk'] },
  { id: 'message', label: 'Chat', category: 'social', Icon: MessageCircle, keywords: ['message', 'chat', 'reply', 'baat', 'whatsapp', 'dm', 'text'] },
  { id: 'phone', label: 'Call', category: 'social', Icon: Phone, keywords: ['call', 'phone', 'parents', 'mom', 'dad', 'mummy', 'papa', 'baat'] },
  { id: 'mail', label: 'Email', category: 'social', Icon: Mail, keywords: ['email', 'mail', 'inbox', 'gmail', 'reply', 'message'] },
  { id: 'handshake', label: 'Kindness', category: 'social', Icon: HeartHandshake, keywords: ['help', 'kind', 'charity', 'daan', 'volunteer', 'support', 'team'] },
  { id: 'gift', label: 'Gratitude', category: 'social', Icon: Gift, keywords: ['gift', 'thank', 'thanks', 'appreciate', 'surprise'] },
  { id: 'smile', label: 'Mood', category: 'social', Icon: Smile, keywords: ['smile', 'happy', 'mood', 'khush', 'laugh', 'positive'] },
  { id: 'video', label: 'Video Call', category: 'social', Icon: Video, keywords: ['video', 'zoom', 'meet', 'call', 'stream'] },
  { id: 'megaphone', label: 'Speaking', category: 'social', Icon: Megaphone, keywords: ['public speaking', 'debate', 'pitch', 'presentation', 'announce'] },

  // Digital & Screen
  { id: 'smartphone', label: 'Screen Time', category: 'digital', Icon: Smartphone, keywords: ['phone', 'mobile', 'screen', 'instagram', 'reels', 'shorts', 'app', 'social media'] },
  { id: 'smartphone-nfc', label: 'Limit Apps', category: 'digital', Icon: SmartphoneNfc, keywords: ['limit', 'app', 'usage', 'scroll', 'feed'] },
  { id: 'play-circle', label: 'YouTube', category: 'digital', Icon: PlayCircle, keywords: ['youtube', 'video', 'watch', 'shorts', 'binge', 'media'] },
  { id: 'tv', label: 'Binge Watch', category: 'digital', Icon: Tv, keywords: ['tv', 'netflix', 'binge', 'series', 'show', 'watch'] },
  { id: 'monitor', label: 'Desktop', category: 'digital', Icon: Monitor, keywords: ['desktop', 'pc', 'screen', 'computer', 'display'] },
  { id: 'tablet', label: 'Tablet', category: 'digital', Icon: Tablet, keywords: ['tablet', 'ipad', 'kindle', 'ebook'] },
  { id: 'wifi', label: 'Online', category: 'digital', Icon: Wifi, keywords: ['wifi', 'internet', 'online', 'disconnect', 'offline'] },
  { id: 'cloud', label: 'Backup', category: 'digital', Icon: Cloud, keywords: ['backup', 'cloud', 'sync', 'drive', 'save'] },
  { id: 'bell', label: 'Reminders', category: 'digital', Icon: Bell, keywords: ['reminder', 'bell', 'alert', 'notify'] },
  { id: 'lock', label: 'Privacy', category: 'digital', Icon: Lock, keywords: ['lock', 'password', 'security', 'private', 'block'] },
  { id: 'shield-check', label: 'Safe', category: 'digital', Icon: ShieldCheck, keywords: ['blocker', 'safe', 'protect', 'focus mode'] },
];

const ICON_MAP = new Map<string, HabitIconDef>(HABIT_ICON_CATALOG.map((item) => [item.id, item]));

export function getIconById(id?: string): HabitIconDef | null {
  if (!id) return null;
  return ICON_MAP.get(id) || null;
}

/** Lightweight local keyword/synonym matching (English, Hindi & Hinglish). Zero AI API calls. */
export function getRecommendedIcons(query: string, limit = 6): HabitIconDef[] {
  const clean = query.trim().toLowerCase();
  if (!clean) {
    return HABIT_ICON_CATALOG.slice(0, limit);
  }
  const tokens = clean.split(/[\s,._/+&()\-]+/).filter(Boolean);

  const scored: { def: HabitIconDef; score: number }[] = [];
  for (const def of HABIT_ICON_CATALOG) {
    let score = 0;
    const labelLow = def.label.toLowerCase();
    if (labelLow === clean || def.id === clean) score += 100;
    else if (labelLow.includes(clean)) score += 60;

    for (const kw of def.keywords) {
      if (kw === clean) score += 90;
      else if (clean.includes(kw) && kw.length >= 3) score += 50;
      for (const t of tokens) {
        if (kw === t) score += 45;
        else if (t.length >= 3 && (kw.startsWith(t) || t.startsWith(kw))) score += 22;
        else if (t.length >= 4 && kw.includes(t)) score += 10;
      }
    }

    if (score > 0) scored.push({ def, score });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.def);
}

const FALLBACK_ICON: HabitIconDef = ICON_MAP.get('sparkles') || HABIT_ICON_CATALOG[0];

/**
 * Resolve the effective icon for a habit based on its iconMode preference:
 * - 'none'   -> null (never reserve space or show a placeholder!)
 * - 'custom' -> manually chosen icon (never overwritten automatically!)
 * - 'auto'   -> top keyword match or subtle fallback icon
 */
export function resolveHabitIcon(
  habit: Pick<Habit, 'name' | 'iconMode' | 'iconName'>
): HabitIconDef | null {
  const mode: HabitIconMode = habit.iconMode || 'auto';
  if (mode === 'none') return null;
  if (mode === 'custom') {
    return getIconById(habit.iconName) || FALLBACK_ICON;
  }
  const best = getRecommendedIcons(habit.name, 1);
  return best[0] || FALLBACK_ICON;
}

const RECENT_ICONS_KEY = 'time_recent_habit_icons_v1';

export function loadRecentIconIds(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_ICONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string' && ICON_MAP.has(id)).slice(0, 8)
      : [];
  } catch {
    return [];
  }
}

export function saveRecentIconId(iconId: string): void {
  if (!ICON_MAP.has(iconId)) return;
  try {
    const existing = loadRecentIconIds().filter((id) => id !== iconId);
    localStorage.setItem(RECENT_ICONS_KEY, JSON.stringify([iconId, ...existing].slice(0, 8)));
  } catch {
    // ignore storage errors
  }
}
