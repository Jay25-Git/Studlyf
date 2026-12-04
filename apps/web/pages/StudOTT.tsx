import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Play, X, Clock, Plus, Home, Headphones, Sparkles, BookOpen, BrainCircuit, TrendingUp, ChevronRight, User, Search, History } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import Fuse from 'fuse.js';
import { useAuth } from '../AuthContext';
import { StudottIntro } from '../components/receipt/StudottIntro';
import { StudottMark } from '../components/receipt/StudottMark';

const getYouTubeId = (url: string) => {
  const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
  const match = url.match(regExp);
  return (match && match[2].length === 11) ? match[2] : null;
};

const HighlightText = ({ text, highlight }: { text: string, highlight: string }) => {
  if (!highlight.trim()) return <>{text}</>;
  const regex = new RegExp(`(${highlight})`, 'gi');
  const parts = text.split(regex);
  return (
    <>
      {parts.map((part, i) => 
        regex.test(part) ? (
          <span key={i} className="bg-[#1F8A4C]/40 text-[#7FD3A0] rounded px-0.5">{part}</span>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </>
  );
};

/** YouTube serves a 120x90 grey placeholder (with a 404) when a video no longer exists. */
const isYouTubeStandIn = (img: HTMLImageElement) => /img\.youtube\.com|ytimg\.com/.test(img.src) && img.naturalWidth > 0 && img.naturalWidth <= 120;

const getYouTubeThumbnail = (url: string) => {
  const id = getYouTubeId(url);
  return id ? `https://img.youtube.com/vi/${id}/hqdefault.jpg` : '';
};

const SIDEBAR_ITEMS = [
  { icon: Home, label: 'Home', id: 'home' },
  { icon: Headphones, label: 'Podcast', id: 'podcast' },
  { icon: Sparkles, label: 'Modern Spirituality', id: 'spirituality' },
  { icon: BookOpen, label: 'Micro Learning', id: 'micro' },
  { icon: BrainCircuit, label: 'Vibe with AI', id: 'vibe' },
  { icon: TrendingUp, label: 'Business Studies', id: 'business' },
  { icon: History, label: 'History', id: 'history' },
];

const FEATURED_VIDEOS: VideoItem[] = [
  {
    id: 'feat-2',
    title: 'Mastering System Design in 2026',
    subtitle: 'An architectural deep dive into how top tier tech companies are structuring their microservices, streaming pipelines, and data layers for massive global scale.',
    url: 'https://www.youtube.com/watch?v=RsAKKF2-_Kg',
    category: 'Engineering Mastery',
    duration: '32 mins',
    tags: ['System Design', 'Architecture', 'Advanced']
  },
  {
    id: 'feat-3',
    title: 'The Psychology of Extreme Productivity',
    subtitle: 'Unlocking deep work and flow states. Learn the exact protocols top performers use to manage their time and attention in an era of endless digital distractions.',
    url: 'https://www.youtube.com/watch?v=RINKUFWzwfk',
    category: 'Deep Work',
    duration: '18 mins',
    tags: ['Productivity', 'Focus', 'Mindset']
  },
  {
    id: 'feat-4',
    title: 'Vibe with AI: The LLM Revolution',
    subtitle: 'Understanding the core mechanisms behind large language models and how to leverage prompt engineering as a powerful cognitive extension for your daily workflows.',
    url: 'https://www.youtube.com/watch?v=JABjvOCl4Mg',
    category: 'AI Decoded',
    duration: '52 mins',
    tags: ['LLMs', 'Research', 'Deep Learning']
  },
  {
    id: 'feat-5',
    title: 'Designing Next-Gen User Experiences',
    subtitle: 'Exploring spatial computing, gesture-based interfaces, and how the physical and digital worlds are seamlessly blending together in modern product design.',
    url: 'https://www.youtube.com/watch?v=TX9qSaGXFyg',
    category: 'Design Systems',
    duration: '24 mins',
    tags: ['UI/UX', 'Product', 'Future']
  }
];

const SHORTS_VIDEOS: VideoItem[] = [
  { id: 'short-1', title: 'Why ChatGPT is so smart', url: 'https://www.youtube.com/watch?v=0-FUhQKe-eU', category: 'Shorts', duration: '58s' },
  { id: 'short-2', title: 'Python in 60 Seconds', url: 'https://www.youtube.com/watch?v=RDS4Crfk_wQ', category: 'Shorts', duration: '60s' },
  { id: 'short-3', title: 'React Hooks Explained Fast', url: 'https://www.youtube.com/watch?v=0_Yv7zDawl8', category: 'Shorts', duration: '45s' },
  { id: 'short-4', title: 'System Design Basics', url: 'https://www.youtube.com/watch?v=zZ-VeqYPxoA', category: 'Shorts', duration: '55s' },
  { id: 'short-5', title: 'How to Learn Anything', url: 'https://www.youtube.com/watch?v=7ARBJQn6QkM', category: 'Shorts', duration: '50s' },
  { id: 'short-6', title: 'Best AI Tools for 2026', url: 'https://www.youtube.com/watch?v=3V9DawfbaQk', category: 'Shorts', duration: '59s' },
];

interface VideoItem {
  id: string | number;
  url?: string;
  title?: string;
  subtitle?: string;
  category?: string;
  duration?: string;
  tags?: string[];
  watchedAt?: number;
}

interface CategoryData {
  title: string;
  desc: string;
  videos: VideoItem[];
}

const DEFAULT_CATEGORIES: Record<string, CategoryData> = {
  'podcast': {
    title: 'Podcast',
    desc: 'Deep dives and unfiltered conversations with industry leaders and visionary founders.',
    videos: []
  },
  'spirituality': {
    title: 'Modern Spirituality',
    desc: 'Finding balance, focus, and mental clarity in a hyper-connected, fast-paced world.',
    videos: []
  },
  'micro': {
    title: 'Micro Learning',
    desc: 'Short, powerful bursts of knowledge to accelerate your enterprise career.',
    videos: []
  },
  'vibe': {
    title: 'Vibe with AI',
    desc: 'Exploring the bleeding edge of Artificial Intelligence, prompt engineering, and LLMs.',
    videos: []
  },
  'business': {
    title: 'Business Studies',
    desc: 'Core business concepts, financial literacy, market analysis, and product strategies.',
    videos: []
  }
};

const VideoCard = ({ vid, onPlay, isHistory, onVideoError, highlight = '' }: { vid: VideoItem, onPlay: (vid: VideoItem, title: string, author: string) => void, isHistory?: boolean, onVideoError?: (id: string|number) => void, highlight?: string }) => {
  const [title, setTitle] = useState(vid.title || '');
  const [author, setAuthor] = useState(vid.subtitle || '');
  const [isLoading, setIsLoading] = useState(!vid.title || vid.title.startsWith('Sample Video'));

  useEffect(() => {
    if (vid.url && (!vid.title || vid.title.startsWith('Sample Video'))) {
      // Stagger fetches slightly to avoid sudden burst of requests
      const numericId = typeof vid.id === 'number' ? vid.id : 0;
      const delay = (numericId % 10) * 150;
      const timer = setTimeout(() => {
        fetch(`https://noembed.com/embed?url=${encodeURIComponent(vid.url!)}&format=json`)
          .then(res => res.ok ? res.json() : null)
          .then(data => {
            if (data && !data.error) {
              setTitle(data.title || 'StudOTT Video');
              setAuthor(data.author_name || 'Content');
            } else {
              // The lookup answered \"not found\": the video is gone, so hide its card
              if (data?.error && onVideoError) onVideoError(vid.id);
              setTitle('StudOTT Video');
              setAuthor('Content');
            }
            setIsLoading(false);
          })
          .catch(() => {
            if (onVideoError) onVideoError(vid.id);
            setTitle('StudOTT Video');
            setAuthor('Content');
            setIsLoading(false);
          });
      }, delay);
      return () => clearTimeout(timer);
    } else {
      setIsLoading(false);
    }
  }, [vid.url, vid.title, vid.id]);

  return (
    <div 
      onClick={() => vid.url && onPlay(vid, title, author)}
      className="w-full aspect-video relative rounded-lg overflow-hidden cursor-pointer group shadow-sm hover:shadow-[0_8px_25px_rgba(31, 138, 76,0.4)] border border-[#ECE7DC] hover:border-[#1F8A4C]/50 transition-all duration-300 hover:-translate-y-1 hover:scale-105 bg-[#141414]"
    >
      {vid.url ? (
        <img 
          src={getYouTubeThumbnail(vid.url)} 
          onError={(e) => {
            // No thumbnail means the video was removed or made private: hide the card instead of a broken image
            e.currentTarget.style.visibility = 'hidden';
            if (onVideoError) onVideoError(vid.id);
          }}
          onLoad={(e) => {
            // For a removed video YouTube answers with a 120x90 grey stand-in instead of an error
            if (isYouTubeStandIn(e.currentTarget)) { e.currentTarget.style.visibility = 'hidden'; if (onVideoError) onVideoError(vid.id); }
          }}
          className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-all duration-500 group-hover:scale-105" 
          alt={title || 'Video Thumbnail'} 
        />
      ) : (
        <div className="w-full h-full bg-gradient-to-br from-[#121212] to-[#0A0A0F] flex items-center justify-center opacity-80 group-hover:opacity-100 transition-all duration-500 group-hover:scale-105">
           <Play className="w-8 h-8 text-white/10" />
        </div>
      )}
      
      {/* Shadow Gradients */}
      <div className="absolute inset-0 bg-gradient-to-t from-[#030305] via-[#030305]/20 to-transparent opacity-100 group-hover:opacity-90 transition-opacity" />
      <div className="absolute inset-0 bg-[#1F8A4C]/20 mix-blend-screen opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
      
      {/* Top Tag or Resume CTA */}
      {isHistory ? (
        <div className="absolute top-2 left-2 flex gap-2 opacity-0 group-hover:opacity-100 transition-all duration-300 -translate-y-1 group-hover:translate-y-0 z-10">
          <span className="px-2 py-1 bg-[#1F8A4C]/90 backdrop-blur-md text-white text-[9px] font-black uppercase tracking-wider rounded-md border border-white/20 shadow-[0_4px_15px_rgba(31, 138, 76,0.5)] flex items-center gap-1">
            <Play className="w-2.5 h-2.5 fill-white" /> Resume Watching
          </span>
        </div>
      ) : vid.category ? (
        <div className="absolute top-2 left-2 flex gap-2 opacity-0 group-hover:opacity-100 transition-all duration-300 -translate-y-1 group-hover:translate-y-0 z-10">
          <span className="px-1.5 py-0.5 bg-black/60 backdrop-blur-md text-white text-[8px] font-black uppercase tracking-wider rounded border border-white/10">{vid.category}</span>
        </div>
      ) : null}

      {/* Play Icon - Small */}
      <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-300 scale-90 group-hover:scale-100 z-10">
        <div className="w-10 h-10 bg-white/10 backdrop-blur-xl rounded-full border border-white/30 flex items-center justify-center shadow-[0_0_20px_rgba(31, 138, 76,0.5)] group-hover:bg-white/20 transition-colors">
          <Play className="w-4 h-4 text-white fill-white ml-0.5" />
        </div>
      </div>

      {/* Content Bottom */}
      <div className="absolute bottom-0 left-0 p-2.5 w-full transform translate-y-2 group-hover:translate-y-0 transition-transform duration-300 ease-out z-10">
        {isLoading ? (
          <div className="h-3 w-3/4 bg-white/10 rounded mb-1 animate-pulse" />
        ) : (
          <h3 className="text-white font-semibold text-xs sm:text-sm leading-tight mb-0.5 group-hover:text-[#7FD3A0] transition-colors line-clamp-1">
            <HighlightText text={title || 'Coming Soon'} highlight={highlight} />
          </h3>
        )}
        
        <div className="flex items-center justify-between opacity-0 group-hover:opacity-100 transition-opacity duration-300 delay-75">
          {isLoading ? (
            <div className="h-2 w-1/2 bg-white/10 rounded animate-pulse" />
          ) : (
            <p className="text-gray-400 text-[9px] font-medium line-clamp-1 pr-2">{author || 'Structural layout'}</p>
          )}
          {vid.duration && (
            <span className="flex items-center gap-1 text-[8px] text-white font-bold bg-white/10 px-1.5 py-0.5 rounded border border-white/10 backdrop-blur-md shrink-0">
              <Clock className="w-2.5 h-2.5" /> {vid.duration}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

const ShortCard = ({ vid, onPlay, onVideoError, highlight = '' }: { vid: VideoItem, onPlay: (vid: VideoItem, title: string, author: string) => void, onVideoError?: (id: string|number) => void, highlight?: string }) => {
  const [title, setTitle] = useState(vid.title || '');
  const [author, setAuthor] = useState(vid.subtitle || '');
  const [isLoading, setIsLoading] = useState(!vid.title || vid.title.startsWith('Sample Video'));

  useEffect(() => {
    if (vid.url && (!vid.title || vid.title.startsWith('Sample Video'))) {
      const numericId = typeof vid.id === 'number' ? vid.id : 0;
      const delay = (numericId % 10) * 150;
      const timer = setTimeout(() => {
        fetch(`https://noembed.com/embed?url=${encodeURIComponent(vid.url!)}&format=json`)
          .then(res => res.ok ? res.json() : null)
          .then(data => {
            if (data && !data.error) {
              setTitle(data.title || 'StudOTT Short');
              setAuthor(data.author_name || 'Content');
            } else {
              // The lookup answered \"not found\": the video is gone, so hide its card
              if (data?.error && onVideoError) onVideoError(vid.id);
              setTitle('StudOTT Short');
              setAuthor('Content');
            }
            setIsLoading(false);
          })
          .catch(() => {
            if (onVideoError) onVideoError(vid.id);
            setTitle('StudOTT Short');
            setAuthor('Content');
            setIsLoading(false);
          });
      }, delay);
      return () => clearTimeout(timer);
    } else {
      setIsLoading(false);
    }
  }, [vid.url, vid.title, vid.id]);

  return (
    <div 
      onClick={() => vid.url && onPlay(vid, title, author)}
      className="w-full aspect-[9/16] relative rounded-2xl overflow-hidden cursor-pointer group shadow-sm hover:shadow-[0_8px_30px_rgba(22, 107, 58,0.4)] border border-[#ECE7DC] hover:border-[#166B3A]/50 transition-all duration-300 hover:-translate-y-2 hover:scale-[1.02] bg-[#141414]"
    >
      {vid.url ? (
        <img 
          src={getYouTubeThumbnail(vid.url)} 
          onError={(e) => {
            // No thumbnail means the video was removed or made private: hide the card instead of a broken image
            e.currentTarget.style.visibility = 'hidden';
            if (onVideoError) onVideoError(vid.id);
          }}
          onLoad={(e) => {
            // For a removed video YouTube answers with a 120x90 grey stand-in instead of an error
            if (isYouTubeStandIn(e.currentTarget)) { e.currentTarget.style.visibility = 'hidden'; if (onVideoError) onVideoError(vid.id); }
          }}
          className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-all duration-700 group-hover:scale-110" 
          alt={title || 'Short Thumbnail'} 
        />
      ) : (
        <div className="w-full h-full bg-gradient-to-br from-[#121212] to-[#0A0A0F] flex items-center justify-center opacity-80 group-hover:opacity-100 transition-all duration-500 group-hover:scale-105">
           <Play className="w-8 h-8 text-white/10" />
        </div>
      )}
      
      {/* Shadow Gradients */}
      <div className="absolute inset-0 bg-gradient-to-t from-[#030305] via-[#030305]/40 to-transparent opacity-100 group-hover:opacity-90 transition-opacity" />
      <div className="absolute inset-0 bg-[#166B3A]/20 mix-blend-screen opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
      
      {/* Top Tag Shorts Icon */}
      <div className="absolute top-3 right-3 flex gap-2 z-10">
        <span className="p-1.5 bg-[#166B3A]/90 backdrop-blur-md text-white rounded-full border border-white/20 shadow-[0_4px_15px_rgba(22, 107, 58,0.5)]">
          <svg className="w-4 h-4 fill-white" viewBox="0 0 24 24"><path d="M10 14.65v-5.3L15 12l-5 2.65zm7.77-4.27c-.42-.18-.68-.32-.68-.32l1.61-.74c2.25-1.04 3.23-3.7 2.2-5.94-1.04-2.25-3.7-3.23-5.94-2.2l-9.84 4.54c-1.84.85-2.73 2.92-2.12 4.86.37 1.15 1.19 2.05 2.25 2.54.42.18.68.32.68.32l-1.61.74c-2.25 1.04-3.23 3.7-2.2 5.94 1.04 2.25 3.7 3.23 5.94 2.2l9.84-4.54c1.84-.85 2.73-2.92 2.12-4.86-.37-1.15-1.19-2.05-2.25-2.54z"/></svg>
        </span>
      </div>

      {/* Content Bottom */}
      <div className="absolute bottom-0 left-0 p-4 w-full transform translate-y-1 group-hover:translate-y-0 transition-transform duration-300 ease-out z-10">
        {isLoading ? (
          <div className="h-4 w-3/4 bg-white/10 rounded mb-2 animate-pulse" />
        ) : (
          <h3 className="text-white font-bold text-sm sm:text-base leading-tight mb-1 group-hover:text-[#166B3A] transition-colors line-clamp-2 drop-shadow-md">
            <HighlightText text={title || 'Coming Soon'} highlight={highlight} />
          </h3>
        )}
        
        <div className="flex items-center justify-between opacity-0 group-hover:opacity-100 transition-opacity duration-300 delay-75">
          {isLoading ? (
            <div className="h-2 w-1/2 bg-white/10 rounded animate-pulse" />
          ) : (
            <p className="text-gray-300 text-[11px] font-semibold line-clamp-1 pr-2 drop-shadow-md">{author || 'Educational Short'}</p>
          )}
        </div>
      </div>
    </div>
  );
};

const StudOTT: React.FC = () => {
  const { user } = useAuth();
  const [activeVideoUrl, setActiveVideoUrl] = useState<string | null>(null);
  const [activeMenu, setActiveMenu] = useState('home');
  const [categories, setCategories] = useState<Record<string, CategoryData>>(DEFAULT_CATEGORIES);
  // The "Admit one" intro plays every time STUDOTT opens (it's ~2.6s and any click/key skips it).
  const [showIntro, setShowIntro] = useState(true);
  const [heroVideo, setHeroVideo] = useState(FEATURED_VIDEOS[0]);
  
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  
  const [continueWatchingVideos, setContinueWatchingVideos] = useState<VideoItem[]>([]);
  const [savedVideos, setSavedVideos] = useState<VideoItem[]>([]);
  const [brokenVideoIds, setBrokenVideoIds] = useState<Set<string | number>>(new Set());
  const navigate = useNavigate();

  const userId = user?.user_id || user?.uid || user?.email || 'guest';
  const historyKey = `studott_history_${userId}`;
  const watchlistKey = `studott_watchlist_${userId}`;

  useEffect(() => {
    try {
      const saved = localStorage.getItem(historyKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        const filtered = parsed.filter((v: any) => v.id !== 'feat-1' && !v.title?.includes('Reality of Building an AI'));
        setContinueWatchingVideos(filtered);
        if (filtered.length !== parsed.length) {
          localStorage.setItem(historyKey, JSON.stringify(filtered));
        }
      } else {
        setContinueWatchingVideos([]);
      }
    } catch (e) {
      console.error("Failed to parse history", e);
    }

    try {
      const savedList = localStorage.getItem(watchlistKey);
      if (savedList) {
        setSavedVideos(JSON.parse(savedList));
      } else {
        setSavedVideos([]);
      }
    } catch (e) {
      console.error("Failed to parse watchlist", e);
    }
  }, [historyKey, watchlistKey]);

  const handleVideoOpen = (vid: VideoItem, fetchedTitle: string, fetchedSubtitle: string) => {
    setActiveVideoUrl(vid.url || null);
    if (!vid.url) return;
    
    const fullVid: VideoItem = {
      ...vid,
      title: vid.title || fetchedTitle,
      subtitle: vid.subtitle || fetchedSubtitle,
      watchedAt: Date.now()
    };
    
    setContinueWatchingVideos(prev => {
      const filtered = prev.filter(v => v.url !== fullVid.url);
      const newHistory = [fullVid, ...filtered].slice(0, 15);
      localStorage.setItem(historyKey, JSON.stringify(newHistory));
      return newHistory;
    });
  };

  const handleToggleWatchlist = (vid: VideoItem) => {
    setSavedVideos(prev => {
      const exists = prev.some(v => v.url === vid.url);
      let updated;
      if (exists) {
        updated = prev.filter(v => v.url !== vid.url);
      } else {
        const fullVid: VideoItem = {
          ...vid,
          watchedAt: Date.now()
        };
        updated = [fullVid, ...prev];
      }
      localStorage.setItem(watchlistKey, JSON.stringify(updated));
      return updated;
    });
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const allVideos = useMemo(() => {
    const list: VideoItem[] = [...FEATURED_VIDEOS, ...SHORTS_VIDEOS];
    Object.values(categories).forEach(cat => {
      list.push(...cat.videos);
    });
    const unique = new Map();
    list.forEach(v => { 
      if (v.url && !unique.has(v.url) && !brokenVideoIds.has(v.id)) {
        unique.set(v.url, v); 
      }
    });
    return Array.from(unique.values()) as VideoItem[];
  }, [categories, brokenVideoIds]);

  const fuse = useMemo(() => new Fuse(allVideos, {
    keys: [
      { name: 'title', weight: 0.6 },
      { name: 'tags', weight: 0.25 },
      { name: 'category', weight: 0.1 },
      { name: 'subtitle', weight: 0.05 }
    ],
    includeScore: true,
    threshold: 0.1,
    ignoreLocation: true,
  }), [allVideos]);

  const searchResults = useMemo(() => {
    if (!debouncedSearchQuery.trim()) return [];
    return fuse.search(debouncedSearchQuery).map(res => res.item);
  }, [debouncedSearchQuery, fuse]);

  const suggestions = useMemo(() => {
    if (!searchQuery.trim()) return [];
    return fuse.search(searchQuery).slice(0, 5).map(res => res.item);
  }, [searchQuery, fuse]);

  useEffect(() => {
    const randomVideo = FEATURED_VIDEOS[Math.floor(Math.random() * FEATURED_VIDEOS.length)];
    setHeroVideo(randomVideo);
  }, []);

  const handleIntroEnd = () => {
    setShowIntro(false);
  };

  const heroThumb = getYouTubeThumbnail(heroVideo.url || '');

  const scrollRow = (rowId: string, direction: 'left' | 'right') => {
    const container = document.getElementById(`row-${rowId}`);
    if (container) {
      const scrollAmount = container.clientWidth * 0.75;
      container.scrollBy({ left: direction === 'left' ? -scrollAmount : scrollAmount, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    if (activeVideoUrl) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => { document.body.style.overflow = 'unset'; };
  }, [activeVideoUrl]);

  useEffect(() => {
    const loadData = async () => {
      try {
        const response = await fetch('/data/studott-content.csv');
        if (!response.ok) return;
        const text = await response.text();
        const lines = text.split('\n').map(l => l.trim()).filter(l => l);

        const newCategories = JSON.parse(JSON.stringify(DEFAULT_CATEGORIES));
        let currentKey = '';
        let videoId = 1;

        const getKey = (title: string) => {
          const t = title.toLowerCase();
          if (t.includes('podcast')) return 'podcast';
          if (t.includes('spirituality')) return 'spirituality';
          if (t.includes('micro')) return 'micro';
          if (t.includes('vibe') || t.includes('ai')) return 'vibe';
          if (t.includes('business')) return 'business';
          return t.replace(/\s+/g, '-');
        };

        for (const line of lines) {
          if (line.startsWith('http')) {
            if (currentKey && newCategories[currentKey]) {
              newCategories[currentKey].videos.push({
                id: videoId++,
                url: line,
                category: newCategories[currentKey].title,
                duration: ''
              });
            }
          } else {
            currentKey = getKey(line);
            if (!newCategories[currentKey]) {
              newCategories[currentKey] = { title: line, desc: '', videos: [] };
            } else {
              newCategories[currentKey].title = line;
            }
          }
        }
        
        setCategories(newCategories);
      } catch (err) {
        console.error('Failed to parse CSV data', err);
      }
    };
    loadData();
  }, []);

  return (
    <div className="flex h-screen bg-[#F4F1EA] text-[#121212] font-sans selection:bg-[#1F8A4C]/20 relative overflow-hidden">
      {(showIntro || activeVideoUrl) && (
        <style>{`
          button[aria-label="Open guide"] {
            display: none !important;
          }
          body, html {
            overflow: hidden !important;
            height: 100vh !important;
            width: 100vw !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          video {
            image-rendering: -moz-crisp-edges !important;
            image-rendering: -webkit-crisp-edges !important;
            image-rendering: pixelated !important;
            image-rendering: crisp-edges !important;
            filter: contrast(1.08) brightness(1.02) saturate(1.05) !important;
          }
        `}</style>
      )}
      
      {showIntro && <StudottIntro onDone={handleIntroEnd} />}

      <div className="fixed inset-0 z-0 pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] w-[600px] h-[600px] bg-[#1F8A4C]/[0.06] rounded-full blur-[150px]" />
        <div className="absolute bottom-[20%] right-[-10%] w-[800px] h-[800px] bg-[#166B3A]/[0.05] rounded-full blur-[150px]" />
      </div>

      <AnimatePresence>
        {activeVideoUrl && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[200] bg-black flex items-center justify-center"
          >
            <button 
              onClick={() => setActiveVideoUrl(null)}
              className="absolute top-4 right-4 sm:top-6 sm:right-6 w-10 h-10 sm:w-12 sm:h-12 bg-black/40 rounded-full flex items-center justify-center hover:bg-white/20 hover:scale-110 transition-all z-[210] border border-white/10 shadow-2xl group backdrop-blur-md"
            >
              <X className="w-5 h-5 sm:w-6 sm:h-6 text-white group-hover:rotate-90 transition-transform duration-300" />
            </button>
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              transition={{ type: "spring", damping: 30, stiffness: 300 }}
              className="w-full h-full bg-black relative"
            >
                <div className="absolute inset-0 flex items-center justify-center z-0">
                  <div className="text-white/60 text-center">
                    <div className="w-12 h-12 border-4 border-[#1F8A4C]/30 border-t-[#1F8A4C] rounded-full animate-spin mx-auto mb-4" />
                    <p>Loading video...</p>
                  </div>
                </div>
                <iframe
                  className="relative z-10 w-full h-full"
                  src={`https://www.youtube.com/embed/${getYouTubeId(activeVideoUrl!)}?autoplay=1&rel=0&modestbranding=1`}
                  title="Video player"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  onError={() => {
                    // This is a basic fallback if iframe loading completely fails
                    // Cross-origin prevents robust error detection here, but we do our best
                    console.error("Iframe failed to load.");
                  }}
                ></iframe>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <aside className="hidden md:flex flex-col w-20 xl:w-64 h-full border-r border-[#ECE7DC] bg-white/80 backdrop-blur-3xl z-40 pt-[104px] pb-8 shrink-0 transition-all duration-500">
        <div className="px-6 mb-12 flex justify-center xl:justify-start cursor-pointer" role="button" tabIndex={0} aria-label="STUDLYF home"
          onClick={() => navigate('/')} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate('/'); } }}>
          <span className="xl:hidden"><StudottMark compact /></span>
          <span className="hidden xl:inline-flex"><StudottMark /></span>
        </div>
        
        <nav className="flex-1 flex flex-col gap-2 px-3">
          {SIDEBAR_ITEMS.map((item) => {
            const isActive = activeMenu === item.id;
            return (
              <button 
                key={item.id}
                onClick={() => setActiveMenu(item.id)}
                className={`flex items-center gap-4 px-4 py-3.5 rounded-xl transition-all duration-300 group relative ${isActive ? 'bg-[#1F8A4C]/10 text-[#1F8A4C]' : 'text-slate-500 hover:bg-[#F4F1EA] hover:text-[#121212]'}`}
              >
                <item.icon className={`w-5 h-5 shrink-0 transition-colors ${isActive ? 'text-[#1F8A4C]' : 'group-hover:text-[#1F8A4C]'}`} />
                <span className={`hidden xl:block text-sm font-bold tracking-wide transition-colors ${isActive ? 'text-[#1F8A4C]' : 'text-slate-600 group-hover:text-[#121212]'}`}>{item.label}</span>
                {isActive && (
                  <motion.div layoutId="activeNavIndicator" className="absolute left-0 w-1 h-6 bg-[#1F8A4C] rounded-r-full shadow-[0_0_10px_#1F8A4C]" />
                )}
              </button>
            )
          })}
        </nav>
      </aside>

      <main className="flex-1 w-full relative z-10 overflow-y-auto h-full custom-scrollbar pt-[88px] sm:pt-[104px] pb-16">
        
        <div className="md:hidden flex items-center justify-between px-3 sm:px-6 py-4 sticky top-0 z-40 bg-white/90 backdrop-blur-xl border-b border-[#ECE7DC]">
          <StudottMark size="sm" />
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#1F8A4C] to-[#166B3A] p-[1.5px]">
            <div className="w-full h-full bg-white rounded-full flex items-center justify-center">
              <User className="w-4 h-4 text-[#1F8A4C]" />
            </div>
          </div>
        </div>

        {activeMenu === 'home' ? (
          <>
            <div className="px-3 sm:px-6 lg:px-12 pt-6 pb-2 relative z-50">
              <div className="relative max-w-2xl mx-auto">
                <div className="relative group">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                    <Search className="h-5 w-5 text-slate-500 group-focus-within:text-[#1F8A4C] transition-colors" />
                  </div>
                  <input
                    type="text"
                    className="block w-full pl-11 pr-10 py-3.5 bg-white border border-[#ECE7DC] rounded-2xl text-[#121212] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1F8A4C]/50 focus:border-[#1F8A4C]/50 backdrop-blur-xl transition-all shadow-[0_4px_20px_rgba(18, 18, 18,0.06)]"
                    placeholder="Search by title, mentor, category, or topic..."
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setShowSuggestions(true);
                    }}
                    onFocus={() => setShowSuggestions(true)}
                    onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
                  />
                  {searchQuery && (
                    <button
                      onClick={() => {
                        setSearchQuery('');
                        setDebouncedSearchQuery('');
                      }}
                      className="absolute inset-y-0 right-0 pr-4 flex items-center"
                    >
                      <X className="h-5 w-5 text-slate-400 hover:text-[#121212] transition-colors" />
                    </button>
                  )}
                </div>

                <AnimatePresence>
                  {showSuggestions && suggestions.length > 0 && (
                    <motion.div
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      className="absolute w-full mt-2 bg-white backdrop-blur-2xl border border-[#ECE7DC] rounded-xl shadow-2xl overflow-hidden z-[100]"
                    >
                      {suggestions.map((vid, idx) => (
                        <div
                          key={`sugg-${vid.id || idx}`}
                          onClick={() => {
                            setSearchQuery(vid.title || '');
                            setDebouncedSearchQuery(vid.title || '');
                            setShowSuggestions(false);
                          }}
                          className="px-4 py-3 hover:bg-[#F4F1EA] cursor-pointer flex items-center gap-3 transition-colors border-b border-[#ECE7DC] last:border-0"
                        >
                          <Search className="w-4 h-4 text-slate-400" />
                          <div className="flex-1 min-w-0">
                            <span className="text-[#121212] font-medium text-sm truncate w-full group-hover:text-[#1F8A4C] transition-colors">
                              <HighlightText text={vid.title || 'Untitled'} highlight={searchQuery} />
                            </span>
                            {(vid.category || vid.subtitle) && (
                              <p className="text-slate-500 text-xs truncate">{vid.category} {vid.subtitle ? `• ${vid.subtitle}` : ''}</p>
                            )}
                          </div>
                        </div>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* Search Results */}
            {debouncedSearchQuery.trim() !== '' && (
              <div className="relative z-20 pt-8 pb-12 px-3 sm:px-6 lg:px-12">
                <h2 className="text-2xl font-bold text-[#121212] tracking-tight flex items-center gap-2 mb-6">
                  <Search className="w-6 h-6 text-[#1F8A4C]" />
                  Search Results for "{debouncedSearchQuery}"
                </h2>
                {searchResults.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 md:gap-6">
                    {searchResults.map((vid: VideoItem, idx) => (
                      <motion.div 
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ duration: 0.3, delay: idx * 0.05 }}
                        key={vid.id} 
                        className="w-full"
                      >
                        <VideoCard vid={vid} onPlay={handleVideoOpen} onVideoError={(id) => setBrokenVideoIds(p => new Set(p).add(id))} highlight={debouncedSearchQuery} />
                      </motion.div>
                    ))}
                  </div>
                ) : (
                  <div className="w-full bg-white border border-[#ECE7DC] shadow-sm rounded-2xl p-12 flex flex-col items-center justify-center text-center">
                    <div className="w-20 h-20 bg-[#F4F1EA] rounded-full flex items-center justify-center mb-6">
                      <Search className="w-10 h-10 text-[#1F8A4C]/40" />
                    </div>
                    <h3 className="text-2xl font-bold text-[#121212] mb-3">No matching content found</h3>
                    <p className="text-slate-500 max-w-md mx-auto mb-8">We couldn't find anything matching "{debouncedSearchQuery}". Try adjusting your search or check out our popular topics.</p>
                    <div className="flex gap-4">
                      <button onClick={() => setSearchQuery('AI')} className="px-6 py-2 bg-[#1F8A4C]/10 text-[#1F8A4C] hover:bg-[#1F8A4C] hover:text-white rounded-full text-sm font-semibold transition-all border border-[#1F8A4C]/30">Explore AI</button>
                      <button onClick={() => setSearchQuery('Startup')} className="px-6 py-2 bg-white hover:bg-[#F4F1EA] text-[#121212] rounded-full text-sm font-semibold transition-all border border-[#ECE7DC]">Startup Tips</button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {!debouncedSearchQuery.trim() && (
            <div className="relative pt-8 md:pt-16 lg:pt-20 pb-16 px-6 lg:px-12 flex flex-col-reverse lg:flex-row items-center justify-center gap-10 lg:gap-16 min-h-[60vh] lg:min-h-[75vh]">
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.8, ease: "easeOut" }}
                className="w-full lg:w-1/2 min-w-0 relative z-20 flex flex-col items-start"
              >
                <div className="flex flex-wrap items-center gap-3 mb-6">
                  <span className="px-3 py-1.5 bg-gradient-to-r from-[#1F8A4C] to-[#1F8A4C] text-white text-[10px] font-black uppercase tracking-[0.2em] rounded-md shadow-[0_0_20px_rgba(31, 138, 76,0.4)]">
                    Featured Session
                  </span>
                </div>
                
                {/* Page titles use the wide uppercase display face app-wide, so size this one to its
                    half-width column and let an extra-long word wrap instead of running under the video. */}
                <h1 className="font-black text-[#121212] mb-6 max-w-full [overflow-wrap:anywhere] [hyphens:auto]"
                  style={{ fontSize: 'clamp(2rem, 3.6vw, 4rem)', lineHeight: 1, fontStretch: '105%' }}>
                  {heroVideo.title}
                </h1>
                
                <p className="text-sm sm:text-lg text-[#5E5B55] mb-8 max-w-lg leading-relaxed font-medium">
                  {heroVideo.subtitle}
                </p>
                
                <div className="flex flex-wrap items-center gap-3 mb-10">
                  {heroVideo.tags?.map(tag => (
                    <span key={tag} className="px-3 py-1.5 bg-white border border-[#ECE7DC] text-slate-600 text-[11px] uppercase tracking-wider font-bold rounded-lg">{tag}</span>
                  ))}
                  <span className="px-3 py-1.5 bg-[#F4F1EA] border border-[#1F8A4C]/30 text-[#1F8A4C] text-[11px] uppercase tracking-wider font-bold rounded-lg">{heroVideo.duration}</span>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-4 w-full sm:w-auto">
                  <button 
                    onClick={() => handleVideoOpen(heroVideo, heroVideo.title || '', heroVideo.subtitle || '')}
                    className="w-full sm:w-auto flex items-center justify-center gap-2 px-10 py-4 bg-[#1F8A4C] text-white rounded-xl font-black hover:bg-[#1F8A4C] transition-all hover:scale-105 active:scale-95 shadow-[0_8px_24px_rgba(31, 138, 76,0.3)]"
                  >
                    <Play className="w-5 h-5 fill-white" />
                    <span className="tracking-widest text-sm uppercase">Watch Now</span>
                  </button>
                  <button 
                    onClick={() => handleToggleWatchlist(heroVideo)}
                    className="w-full sm:w-auto flex items-center justify-center gap-2 px-8 py-4 bg-white backdrop-blur-md text-[#121212] rounded-xl font-bold hover:bg-[#F4F1EA] transition-all border border-[#ECE7DC] hover:border-[#1F8A4C]/50 hover:scale-105 active:scale-95 group"
                  >
                    {savedVideos.some(v => v.url === heroVideo.url) ? (
                      <>
                        <X className="w-5 h-5 text-emerald-600 group-hover:text-emerald-700 transition-colors" />
                        <span className="tracking-widest text-sm uppercase text-emerald-600 group-hover:text-emerald-700 transition-colors">Saved</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-5 h-5 text-slate-500 group-hover:text-[#1F8A4C] transition-colors" />
                        <span className="tracking-widest text-sm uppercase text-slate-700 group-hover:text-[#1F8A4C] transition-colors">Save List</span>
                      </>
                    )}
                  </button>
                </div>
              </motion.div>

              <motion.div 
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.8, ease: "easeOut", delay: 0.2 }}
                className="w-full lg:w-1/2 min-w-0 relative z-10"
              >
                <div className="perspective-1000 w-full h-full">
                  <div 
                    className="relative w-full aspect-video sm:aspect-[16/10] lg:aspect-[16/9] rounded-[2rem] overflow-hidden shadow-[0_20px_60px_rgba(31, 138, 76,0.18)] border border-[#ECE7DC] group cursor-pointer transform-gpu hover:rotate-y-[-2deg] hover:rotate-x-[2deg] transition-all duration-700 bg-[#0A0A0F]" 
                    onClick={() => handleVideoOpen(heroVideo, heroVideo.title || '', heroVideo.subtitle || '')}
                  >
                    <img 
                      src={heroThumb} 
                      onError={(e) => {
                        // Removed or private video: show the dark card behind it instead of a broken image
                        e.currentTarget.style.visibility = 'hidden';
                      }}
                      onLoad={(e) => { if (isYouTubeStandIn(e.currentTarget)) e.currentTarget.style.visibility = 'hidden'; }}
                      className="w-full h-full object-cover opacity-70 group-hover:opacity-100 group-hover:scale-105 transition-all duration-1000" 
                      alt="Hero" 
                    />
                    
                    <div className="absolute inset-0 bg-gradient-to-tr from-[#121212] via-[#121212]/20 to-transparent mix-blend-overlay" />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#121212] via-transparent to-transparent opacity-80" />
                    <div className="absolute inset-0 bg-[#1F8A4C]/20 mix-blend-screen opacity-0 group-hover:opacity-100 transition-opacity duration-700" />
                    
                    {/* Premiere Badge */}
                    <div className="absolute bottom-6 right-6 sm:bottom-8 sm:right-8 flex items-center gap-2 bg-black/60 backdrop-blur-md px-4 py-2 rounded-xl border border-white/10 shadow-xl">
                      <div className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse shadow-[0_0_10px_rgba(239,68,68,0.8)]" />
                      <span className="text-[10px] font-black text-white uppercase tracking-widest">Premiere</span>
                    </div>

                    {/* Central Play Button */}
                    <div className="absolute inset-0 flex items-center justify-center scale-90 group-hover:scale-100 transition-transform duration-500 ease-out">
                      <div className="w-16 h-16 sm:w-24 sm:h-24 bg-white/10 backdrop-blur-xl rounded-full flex items-center justify-center border border-white/30 shadow-[0_0_50px_rgba(31, 138, 76,0.5)] group-hover:bg-white/20 group-hover:border-white/50 transition-all duration-300">
                        <Play className="w-6 h-6 sm:w-10 sm:h-10 text-white fill-white ml-1 sm:ml-2 drop-shadow-lg" />
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            </div>

            )}

            {/* Bite-Sized Learning (Shorts) Row */}
            {!debouncedSearchQuery.trim() && (
              <div className="relative z-20 pb-16 px-3 sm:px-6 lg:px-12 -mt-4">
                <motion.div 
                  initial={{ opacity: 0, y: 30 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-100px" }}
                  transition={{ duration: 0.6 }}
                  className="w-full relative group/row"
                >
                  <div className="flex items-center justify-between mb-4 lg:mb-5">
                    <h2 className="text-xl md:text-2xl font-bold text-[#121212] tracking-tight flex items-center gap-2 group-hover/row:text-[#166B3A] transition-colors">
                      <svg className="w-6 h-6 md:w-7 md:h-7 fill-[#166B3A]" viewBox="0 0 24 24"><path d="M10 14.65v-5.3L15 12l-5 2.65zm7.77-4.27c-.42-.18-.68-.32-.68-.32l1.61-.74c2.25-1.04 3.23-3.7 2.2-5.94-1.04-2.25-3.7-3.23-5.94-2.2l-9.84 4.54c-1.84.85-2.73 2.92-2.12 4.86.37 1.15 1.19 2.05 2.25 2.54.42.18.68.32.68.32l-1.61.74c-2.25 1.04-3.23 3.7-2.2 5.94 1.04 2.25 3.7 3.23 5.94 2.2l9.84-4.54c1.84-.85 2.73-2.92 2.12-4.86-.37-1.15-1.19-2.05-2.25-2.54z"/></svg>
                      Bite-Sized Learning
                    </h2>
                  </div>
                  <div className="relative group/scroll">
                    <button 
                      onClick={() => scrollRow('shorts', 'left')}
                      className="absolute left-0 sm:-left-2 top-[45%] -translate-y-[50%] z-30 opacity-0 group-hover/scroll:opacity-100 transition-opacity duration-300 flex items-center justify-center pointer-events-none group-hover/scroll:pointer-events-auto"
                    >
                      <div className="w-10 h-24 sm:w-12 sm:h-32 bg-white/95 backdrop-blur-md rounded-xl flex items-center justify-center border border-[#166B3A]/30 hover:bg-[#166B3A]/10 hover:scale-105 transition-all shadow-lg">
                        <ChevronRight className="w-8 h-8 text-[#166B3A] rotate-180 opacity-90 hover:opacity-100" />
                      </div>
                    </button>

                    <div 
                      id="row-shorts"
                      className="flex overflow-x-auto gap-4 md:gap-5 pb-6 pt-2 snap-x snap-mandatory pr-12 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
                    >
                      {SHORTS_VIDEOS.filter(v => !brokenVideoIds.has(v.id)).map((vid: VideoItem) => (
                        <div key={vid.id} className="w-[140px] sm:w-[180px] md:w-[200px] lg:w-[220px] xl:w-[240px] snap-center shrink-0">
                          <ShortCard vid={vid} onPlay={handleVideoOpen} onVideoError={(id) => setBrokenVideoIds(p => new Set(p).add(id))} />
                        </div>
                      ))}
                    </div>

                    <button 
                      onClick={() => scrollRow('shorts', 'right')}
                      className="absolute right-0 sm:right-2 top-[45%] -translate-y-[50%] z-30 opacity-0 group-hover/scroll:opacity-100 transition-opacity duration-300 flex items-center justify-center pointer-events-none group-hover/scroll:pointer-events-auto"
                    >
                      <div className="w-10 h-24 sm:w-12 sm:h-32 bg-white/95 backdrop-blur-md rounded-xl flex items-center justify-center border border-[#166B3A]/30 hover:bg-[#166B3A]/10 hover:scale-105 transition-all shadow-lg">
                        <ChevronRight className="w-8 h-8 text-[#166B3A] opacity-90 hover:opacity-100" />
                      </div>
                    </button>
                  </div>
                </motion.div>
              </div>
            )}

            {/* Home Rows (Categories) */}
            <div className="relative z-20 pb-24 px-3 sm:px-6 lg:px-12 -mt-4 space-y-12 md:space-y-16">
              {Object.entries(categories).map(([key, row], rIdx) => (
                <motion.div 
                  initial={{ opacity: 0, y: 30 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-100px" }}
                  transition={{ duration: 0.6, delay: rIdx * 0.1 }}
                  key={key}
                  className="w-full relative group/row"
                >
                  <div className="flex items-center justify-between mb-4 lg:mb-5">
                    <h2 
                      onClick={() => setActiveMenu(key)}
                      className="text-xl md:text-2xl font-bold text-[#121212] tracking-tight flex items-center gap-2 cursor-pointer group-hover/row:text-[#1F8A4C] transition-colors"
                    >
                      {row.title}
                      <ChevronRight className="w-5 h-5 md:w-6 md:h-6 text-[#1F8A4C] opacity-0 -ml-2 group-hover/row:opacity-100 group-hover/row:translate-x-1 transition-all duration-300" />
                    </h2>
                  </div>
                  <div className="relative group/scroll">
                    <button 
                      onClick={() => scrollRow(key, 'left')}
                      className="absolute left-0 sm:-left-2 top-[40%] -translate-y-[50%] z-30 opacity-0 group-hover/scroll:opacity-100 transition-opacity duration-300 flex items-center justify-center pointer-events-none group-hover/scroll:pointer-events-auto"
                    >
                      <div className="w-10 h-24 sm:w-12 sm:h-32 bg-white/95 backdrop-blur-md rounded-xl flex items-center justify-center border border-[#ECE7DC] hover:bg-[#F4F1EA] hover:scale-105 transition-all shadow-lg">
                        <ChevronRight className="w-8 h-8 text-[#121212] rotate-180 opacity-70 hover:opacity-100" />
                      </div>
                    </button>

                    <div 
                      id={`row-${key}`}
                      className="flex overflow-x-auto gap-3 md:gap-4 pb-6 pt-2 snap-x snap-mandatory pr-12 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
                    >
                      {row.videos && row.videos.length > 0 ? (
                        row.videos.filter((v: VideoItem) => !brokenVideoIds.has(v.id)).map((vid: VideoItem) => (
                          <div key={vid.id} className="w-[160px] sm:w-[200px] lg:w-[240px] xl:w-[260px] snap-center shrink-0">
                            <VideoCard vid={vid} onPlay={handleVideoOpen} onVideoError={(id) => setBrokenVideoIds(p => new Set(p).add(id))} />
                          </div>
                        ))
                      ) : (
                        Array.from({ length: 7 }).map((_, i) => (
                          <div key={`placeholder-${key}-${i}`} className="w-[160px] sm:w-[200px] lg:w-[240px] xl:w-[260px] snap-center shrink-0">
                            <VideoCard 
                              vid={{ id: `placeholder-${key}-${i}`, category: row.title, duration: 'TBA' }} 
                              onPlay={handleVideoOpen}
                              onVideoError={(id) => setBrokenVideoIds(p => new Set(p).add(id))}
                            />
                          </div>
                        ))
                      )}
                    </div>

                    <button 
                      onClick={() => scrollRow(key, 'right')}
                      className="absolute right-0 sm:right-2 top-[40%] -translate-y-[50%] z-30 opacity-0 group-hover/scroll:opacity-100 transition-opacity duration-300 flex items-center justify-center pointer-events-none group-hover/scroll:pointer-events-auto"
                    >
                      <div className="w-10 h-24 sm:w-12 sm:h-32 bg-white/95 backdrop-blur-md rounded-xl flex items-center justify-center border border-[#ECE7DC] hover:bg-[#F4F1EA] hover:scale-105 transition-all shadow-lg">
                        <ChevronRight className="w-8 h-8 text-[#121212] opacity-70 hover:opacity-100" />
                      </div>
                    </button>
                  </div>
                </motion.div>
              ))}

              {/* My List Row */}
              {savedVideos.length > 0 && (
                <motion.div 
                  initial={{ opacity: 0, y: 30 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-100px" }}
                  transition={{ duration: 0.6 }}
                  className="w-full relative group/row mb-16"
                >
                  <div className="flex items-center justify-between mb-4 lg:mb-5">
                    <h2 className="text-xl md:text-2xl font-bold text-[#121212] tracking-tight flex items-center gap-2 group-hover/row:text-[#1F8A4C] transition-colors">
                      <Plus className="w-5 h-5 md:w-6 md:h-6 text-[#1F8A4C]" />
                      My Saved List
                    </h2>
                  </div>

                  <div className="relative w-full overflow-visible">
                    <div 
                      id="row-saved"
                      className="flex gap-4 overflow-x-scroll pb-6 pt-4 no-scrollbar scroll-smooth snap-x snap-mandatory"
                    >
                      {savedVideos.filter(v => !brokenVideoIds.has(v.id)).map((vid: VideoItem) => (
                        <div key={vid.id} className="w-[160px] sm:w-[200px] lg:w-[240px] xl:w-[260px] snap-center shrink-0">
                          <VideoCard vid={vid} onPlay={handleVideoOpen} onVideoError={(id) => setBrokenVideoIds(p => new Set(p).add(id))} />
                        </div>
                      ))}
                    </div>
                  </div>
                </motion.div>
              )}

              {/* Continue Watching Row */}
              {continueWatchingVideos.length > 0 ? (
                <motion.div 
                  initial={{ opacity: 0, y: 30 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-100px" }}
                  transition={{ duration: 0.6 }}
                  className="w-full relative group/row"
                >
                  <div className="flex items-center justify-between mb-4 lg:mb-5">
                    <h2 className="text-xl md:text-2xl font-bold text-[#121212] tracking-tight flex items-center gap-2 group-hover/row:text-[#1F8A4C] transition-colors">
                      <History className="w-5 h-5 md:w-6 md:h-6 text-[#1F8A4C]" />
                      Continue Watching
                    </h2>
                  </div>
                  <div className="relative group/scroll">
                    <button 
                      onClick={() => scrollRow('continue-watching', 'left')}
                      className="absolute left-0 sm:-left-2 top-[40%] -translate-y-[50%] z-30 opacity-0 group-hover/scroll:opacity-100 transition-opacity duration-300 flex items-center justify-center pointer-events-none group-hover/scroll:pointer-events-auto"
                    >
                      <div className="w-10 h-24 sm:w-12 sm:h-32 bg-white/95 backdrop-blur-md rounded-xl flex items-center justify-center border border-[#ECE7DC] hover:bg-[#F4F1EA] hover:scale-105 transition-all shadow-lg">
                        <ChevronRight className="w-8 h-8 text-[#121212] rotate-180 opacity-70 hover:opacity-100" />
                      </div>
                    </button>

                    <div 
                      id="row-continue-watching"
                      className="flex overflow-x-auto gap-3 md:gap-4 pb-6 pt-2 snap-x snap-mandatory pr-12 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
                    >
                      {continueWatchingVideos.filter(v => !brokenVideoIds.has(v.id)).map((vid: VideoItem) => (
                        <div key={`cw-${vid.id}-${vid.watchedAt}`} className="w-[160px] sm:w-[200px] lg:w-[240px] xl:w-[260px] snap-center shrink-0">
                          <VideoCard vid={vid} onPlay={handleVideoOpen} isHistory={true} onVideoError={(id) => setBrokenVideoIds(p => new Set(p).add(id))} />
                        </div>
                      ))}
                    </div>

                    <button 
                      onClick={() => scrollRow('continue-watching', 'right')}
                      className="absolute right-0 sm:right-2 top-[40%] -translate-y-[50%] z-30 opacity-0 group-hover/scroll:opacity-100 transition-opacity duration-300 flex items-center justify-center pointer-events-none group-hover/scroll:pointer-events-auto"
                    >
                      <div className="w-10 h-24 sm:w-12 sm:h-32 bg-white/95 backdrop-blur-md rounded-xl flex items-center justify-center border border-[#ECE7DC] hover:bg-[#F4F1EA] hover:scale-105 transition-all shadow-lg">
                        <ChevronRight className="w-8 h-8 text-[#121212] opacity-70 hover:opacity-100" />
                      </div>
                    </button>
                  </div>
                </motion.div>
              ) : (
                <div className="w-full relative py-2 mb-8">
                  <div className="flex items-center gap-2 mb-4">
                    <History className="w-5 h-5 md:w-6 md:h-6 text-slate-400" />
                    <h2 className="text-xl md:text-2xl font-bold text-slate-400 tracking-tight">Continue Watching</h2>
                  </div>
                  <div className="w-full bg-white border border-[#ECE7DC] shadow-sm rounded-2xl p-6 sm:p-8 flex items-center justify-center text-center">
                    <p className="text-slate-500 font-medium">Start exploring content to build your watch history.</p>
                  </div>
                </div>
              )}
            </div>
          </>
        ) : (
          /* Gallery View for Specific Category or History */
            <div className="relative pt-8 md:pt-12 pb-24 px-3 sm:px-6 lg:px-12 min-h-[80vh]">
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-10 lg:mb-14"
            >
              <h1 className="text-2xl sm:text-4xl md:text-5xl lg:text-6xl font-black text-[#121212] tracking-tight mb-4 flex items-center gap-4">
                {activeMenu === 'history' ? 'History' : categories[activeMenu]?.title}
              </h1>
              <p className="text-slate-500 text-lg max-w-2xl font-medium">
                {activeMenu === 'history' ? 'Your recently watched content.' : categories[activeMenu]?.desc}
              </p>
            </motion.div>

            {activeMenu === 'history' ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 md:gap-6">
                {continueWatchingVideos.length > 0 ? (
                  continueWatchingVideos.filter(v => !brokenVideoIds.has(v.id)).map((vid: VideoItem, idx: number) => (
                    <motion.div 
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.4, delay: idx * 0.05 }}
                      key={`hist-${vid.id}-${vid.watchedAt}`} 
                      className="w-full"
                    >
                      <VideoCard vid={vid} onPlay={handleVideoOpen} isHistory={true} />
                    </motion.div>
                  ))
                ) : (
                  <div className="col-span-full w-full bg-white border border-[#ECE7DC] shadow-sm rounded-2xl p-12 flex flex-col items-center justify-center text-center">
                    <History className="w-12 h-12 text-slate-400 mb-4" />
                    <h3 className="text-xl font-bold text-[#121212] mb-2">No Watch History</h3>
                    <p className="text-slate-500">Start exploring content to build your watch history.</p>
                  </div>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 md:gap-6">
                {categories[activeMenu]?.videos && categories[activeMenu].videos.length > 0 ? (
                  categories[activeMenu].videos.filter((v: VideoItem) => !brokenVideoIds.has(v.id)).map((vid: VideoItem, idx: number) => (
                    <motion.div 
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.4, delay: idx * 0.05 }}
                      key={vid.id} 
                      className="w-full"
                    >
                      <VideoCard vid={vid} onPlay={handleVideoOpen} />
                    </motion.div>
                  ))
                ) : (
                  Array.from({ length: 12 }).map((_, idx) => (
                    <motion.div 
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.4, delay: idx * 0.05 }}
                      key={`placeholder-${idx}`} 
                      className="w-full"
                    >
                      <VideoCard 
                        vid={{ id: `placeholder-${idx}`, category: categories[activeMenu]?.title, duration: 'TBA' }} 
                        onPlay={handleVideoOpen} 
                      />
                    </motion.div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </main>
      
    </div>
  );
};

export default StudOTT;
