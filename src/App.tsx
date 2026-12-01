import React, { useState, useEffect, useRef, useCallback } from 'react';
import { BookOpen, Brain, Download, Plus, Trash2, Copy, Check, ExternalLink, RefreshCw, Loader2, Sparkles, Search, HelpCircle, X, Users, Heart, Lightbulb, Layers, Target, Mic, FileJson, Upload, RotateCcw, Newspaper } from 'lucide-react';
import Markdown from 'react-markdown';

const PROFESSIONAL_SITUATIONS = [
  "Strategic Planning Session",
  "Performance Review",
  "Client Pitch or Proposal",
  "Conflict Resolution / Feedback",
  "Negotiating Terms or Budget",
  "Project Status Update",
  "Networking Event / Introduction",
  "Brainstorming / Ideation Session",
  "Cross-departmental Sync",
  "Job Interview"
];

const CASUAL_SITUATIONS = [
  "Catching up with an old friend",
  "Chatting at a coffee shop",
  "Talking with a neighbor over the fence",
  "Discussing weekend plans at a party",
  "Casual dinner with extended family",
  "Waiting in line at the grocery store",
  "Chatting during a commute/train ride",
  "Hanging out at a sports game or event",
  "Running into an acquaintance at the mall",
  "Relaxing conversation on a weekend hike"
];

const SPEAKING_TOPICS = [
  "How do you tactfully handle a situation where a colleague’s contribution to a joint project has been subpar, yet you need to maintain a positive relationship with them for future tasks?",
  "How do you respond when a senior leader publicly takes credit for an idea you originally proposed in private?",
  "How do you address a team member who consistently interrupts others during meetings without making them defensive?",
  "How do you handle receiving critical feedback during a performance review that you believe is completely unjustified?",
  "How do you navigate a situation where two of your teammates refuse to speak to each other due to a past personal disagreement?",
  "How do you professionally tell a peer that their habit of complaining is bringing down the morale of the entire office?",
  "How do you respond when a client or stakeholder makes an inappropriate comment or joke during a business lunch?",
  "How do you handle a colleague who frequently asks for your help but never offers assistance when you need it?",
  "How do you manage a situation where a coworker is spreading rumors about upcoming company layoffs?",
  "How do you confront someone who consistently leaves a shared workspace or common area in a mess?",
  "How do you handle a peer who bypasses you and goes directly to your boss whenever they want something from your department?",
  "How do you communicate with a manager whose instructions are constantly vague and changing?",
  "How do you respond when someone gives you unsolicited advice on a subject where you are the actual expert?",
  "How do you handle a situation where a coworker constantly tries to push their own responsibilities onto your desk?",
  "How do you deal with a colleague who acts like your boss, even though you hold the same job title?",
  "How do you push back when your manager assigns you a high-priority project, but your schedule is already completely full?",
  "How do you decide which tasks to delay when three different departments declare their requests are urgent?",
  "How do you maintain your focus and productivity when your office environment is highly distracting and loud?",
  "How do you recover your momentum after spending three days working on a project, only to have leadership cancel it?",
  "How do you switch off from work and establish boundaries when your team uses instant messaging apps at all hours?",
  "How do you handle the stress of covering for a coworker who is on a long-term leave of absence?",
  "How do you communicate to your team that you are falling behind on your tasks and need help catching up?",
  "How do you manage your time when a required daily meeting consistently runs an hour longer than scheduled?",
  "How do you stay motivated when you are assigned routine, repetitive tasks that offer no creative challenge?",
  "How do you prepare yourself mentally before initiating a conversation you know will cause conflict?",
  "How do you politely decline an invitation to an optional but highly encouraged after-hours work event when you are exhausted?",
  "How do you reset your daily schedule when a sudden morning crisis completely derails your planned tasks?",
  "How do you approach your boss to negotiate a permanent work-from-home schedule?",
  "How do you handle the anxiety of waiting for approval on a major project that is currently stalled by upper management?",
  "How do you pace yourself during a busy season so you do not burn out before the final deadline?",
  "How do you build trust with a newly formed remote team where members have never met in person?",
  "How do you motivate a peer who seems completely disengaged from a project that you both need to finish?",
  "How do you integrate a new hire into an established team that is highly resistant to outsiders?",
  "How do you ensure that quieter team members have their ideas heard during a brainstorming session dominated by loud voices?",
  "How do you politely correct a coworker who keeps mispronouncing your name or using the wrong title?",
  "How do you navigate working on a group project where no one has been designated as the official leader?",
  "How do you share negative survey results with your team without causing widespread discouragement?",
  "How do you handle a situation where a majority of the team agrees on a direction, but you strongly believe it will fail?",
  "How do you support a team member who is struggling with their mental health without crossing professional boundaries?",
  "How do you convince a group of older, more experienced colleagues to adopt a completely new way of working?",
  "How do you build rapport with an executive team that operates in a different city and rarely visits your office?",
  "How do you gracefully step down from leading a committee when you realize you no longer have the time for it?",
  "How do you celebrate a major team victory when you know the next quarter is going to be incredibly difficult?",
  "How do you handle a situation where team members are communicating in a language you do not understand during work meetings?",
  "How do you repair your reputation with your team after you make a significant public mistake?",
  "How do you pivot your presentation on the fly when you notice the audience is completely losing interest?",
  "How do you deliver bad news about a project delay to external stakeholders without losing their confidence?",
  "How do you explain a highly complex concept to a group of colleagues who have no background in your area of expertise?",
  "How do you apologize to a client after accidentally sending them a confidential email meant for someone else?",
  "How do you structure an email to an executive who is known for only reading the first sentence of any message?",
  "How do you politely interrupt an executive who is rambling off-topic during a time-sensitive briefing?",
  "How do you ask for clarification when you completely missed what was said on a call because you were distracted?",
  "How do you communicate a shift in company strategy to your team when you personally disagree with the new direction?",
  "How do you write a response to a rude and aggressive email without matching the sender's hostile tone?",
  "How do you handle Q&A after a presentation when someone asks a detailed question that you do not know the answer to?",
  "How do you deliver a compelling project update when absolutely no progress has been made since the last meeting?",
  "How do you ask your boss for a higher budget for a project they previously told you to complete with zero extra costs?",
  "How do you follow up with a senior leader who has ignored your last three requests for an urgent signature?",
  "How do you wrap up a meeting that is going in circles without making the participants feel dismissed?",
  "How do you transition a casual networking conversation into a formal business proposition?",
  "How do you handle discovering that a close colleague is bending company rules to meet their monthly targets?",
  "How do you manage the situation when you realize you made a significant financial error that no one else has noticed yet?",
  "How do you respond if a vendor offers you an expensive personal gift in exchange for renewing their contract?",
  "How do you approach HR if you witness behavior that makes you uncomfortable, but you are not the direct victim?",
  "How do you handle a request from your boss to complete a personal errand for them during work hours?",
  "How do you answer an interview question asking about your biggest weakness without using a cliché?",
  "How do you explain a significant gap in your employment history to a skeptical hiring manager?",
  "How do you react when you accidentally overhear confidential information about an upcoming merger?",
  "How do you handle a situation where you suspect a coworker is coming to the office under the influence of alcohol?",
  "How do you decline a project that conflicts with your personal ethical beliefs?",
  "How do you handle the discovery that a peer is secretly working a second full-time job during company hours?",
  "How do you maintain a professional relationship with a former peer who was just promoted to be your boss?",
  "How do you respectfully challenge a company policy that you feel actively discriminates against a specific group of people?",
  "How do you handle being asked to sign a document that you believe contains inaccurate data?",
  "How do you act when you are passed over for a promotion, and the person who got the job asks you for help learning the role?",
  "How do you advocate for a major process change when the standard response from leadership is always 'this is how we have always done it'?",
  "How do you lead a strategy meeting when the actual manager is present in the room but staying completely silent?",
  "How do you decide when a project is 'good enough' to launch versus when it needs more testing?",
  "How do you analyze a recurring problem in your department to find the root cause instead of just treating the symptoms?",
  "How do you persuade a reluctant department to share their data with your team for a cross-functional project?",
  "How do you prioritize features for a new product when sales, marketing, and engineering all have entirely different goals?",
  "How do you identify which metrics actually matter when management asks for a comprehensive report on team performance?",
  "How do you create a sense of urgency for a project that has a deadline six months away?",
  "How do you secure resources for an experimental project that has no guaranteed return on investment?",
  "How do you plan for a worst-case scenario without causing panic among your team members?",
  "How do you get buy-in from a stakeholder who has a reputation for rejecting every new idea presented to them?",
  "How do you measure the success of a soft-skills training program where the results are difficult to quantify?",
  "How do you decide whether to build a solution internally or hire an outside vendor to do it?",
  "How do you approach standardizing a process across multiple regional offices that all have distinct local cultures?",
  "How do you gracefully kill a 'pet project' championed by an executive when the data proves it is a failure?",
  "How do you ask for a raise when the company has recently announced a freeze on new hiring?",
  "How do you transition into a completely different department without losing your current seniority?",
  "How do you build a personal brand within a large corporation without appearing arrogant?",
  "How do you find a mentor in your industry when you do not naturally have access to senior leaders?",
  "How do you bounce back from a terrible performance review and prove you have changed?",
  "How do you ask your employer to pay for a costly certification course that would benefit your career?",
  "How do you maintain your industry knowledge when your daily work leaves you no time to read or study?",
  "How do you handle the realization that you no longer enjoy the career path you spent years building?",
  "How do you prepare for a promotion interview when you are competing against your closest friends at work?",
  "How do you define what professional success looks like for you over the next five years?"
];

export default function App() {
  const [phrases, setPhrases] = useState(() => {
    try {
      const saved = localStorage.getItem('kaiHsinPhrases');
      if (saved) {
        return JSON.parse(saved);
      }
    } catch (e) {
      console.error("Error reading from local storage:", e);
    }
    return [];
  });
  const [activeTab, setActiveTab] = useState('tracker');
  const [copySuccess, setCopySuccess] = useState(false);
  const [copyAnkiSuccess, setCopyAnkiSuccess] = useState(false);
  const [showWhyItWorks, setShowWhyItWorks] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  // Form State
  const [original, setOriginal] = useState('');
  const [target, setTarget] = useState('');
  const [formality, setFormality] = useState('Professional');
  const [directness, setDirectness] = useState('Neutral');
  const [intent, setIntent] = useState('Explain');
  const [anchor, setAnchor] = useState('');
  const [generatedNotes, setGeneratedNotes] = useState('');
  const [media, setMedia] = useState('');
  const [youglishMedia, setYouglishMedia] = useState('');

  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [loadingMedia, setLoadingMedia] = useState(false);
  const [hasGenerated, setHasGenerated] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  // Auto-fetch new suggestions when dropdowns change (if user has already triggered a search)
  useEffect(() => {
    if (hasGenerated && original) {
      getSuggestions(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formality, directness, intent]);

  // Speech Lab State
  const [speechTranscript, setSpeechTranscript] = useState('');
  const [loadingSpeechAnalysis, setLoadingSpeechAnalysis] = useState(false);
  const [speechAnalysisResults, setSpeechAnalysisResults] = useState([]);
  const [addedPhrases, setAddedPhrases] = useState(new Set());
  const [isRecording, setIsRecording] = useState(false);
  const [speakingTopic, setSpeakingTopic] = useState('');
  const [speechStyle, setSpeechStyle] = useState('Casual');

  // Practice State
  const [practiceIndex, setPracticeIndex] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);

  // Script Generation State
  const [generatingScript, setGeneratingScript] = useState(false);
  const [generatedScript, setGeneratedScript] = useState('');
  const [conversationType, setConversationType] = useState('Professional');
  const [scriptSituation, setScriptSituation] = useState('Strategic Planning Session');



  // Save to local storage whenever phrases change
  useEffect(() => {
    try {
      localStorage.setItem('kaiHsinPhrases', JSON.stringify(phrases));
    } catch (e) {
      console.error("Local storage error:", e);
    }
  }, [phrases]);

  const handleAddPhrase = (e: React.FormEvent | React.MouseEvent) => {
    e.preventDefault();
    if (!original || !target) return;

    const newPhrase = {
      id: Date.now() + Math.random(),
      original,
      target,
      formality,
      directness,
      anchor,
      notes: generatedNotes,
      media,
      youglishMedia,
      mastery: 0,
      dateAdded: new Date().toLocaleDateString()
    };

    setPhrases((prev: any) => [newPhrase, ...prev]);
    
    // Clear form except original
    setTarget('');
    setAnchor('');
    setGeneratedNotes('');
    setMedia('');
    setYouglishMedia('');
  };

  const handleDelete = (id: number) => {
    setPhrases(phrases.filter((p: any) => p.id !== id));
  };

  const handleFindNews = async (id: number, targetPhrase: string) => {
    setPhrases(phrases.map((p: any) => p.id === id ? { ...p, newsLoading: true } : p));
    
    try {
      const response = await fetch('/api/news', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: targetPhrase })
      });
      
      const data = await response.json();
      
      setPhrases((prev: any) => prev.map((p: any) => {
        if (p.id === id) {
          return {
            ...p,
            newsLoading: false,
            newsSearched: true,
            newsUrl: data.url,
            newsTitle: data.title
          };
        }
        return p;
      }));
    } catch (err) {
      console.error("Error finding news:", err);
      setPhrases((prev: any) => prev.map((p: any) => p.id === id ? { ...p, newsLoading: false, newsSearched: true, newsUrl: null } : p));
    }
  };

  const addAnalysisToTracker = (result: any) => {
    const newPhrase = {
      id: Date.now() + Math.random(),
      original: result.original,
      target: result.upgraded || 'See explanation',
      formality: 'Neutral',
      directness: 'Direct',
      anchor: result.explanation,
      media: '',
      youglishMedia: '',
      mastery: 0,
      dateAdded: new Date().toLocaleDateString()
    };
    setPhrases((prev: any) => [newPhrase, ...prev]);
  };

  // Cache for suggestions
  const cacheRef = useRef<Record<string, any>>({});

  const getSuggestions = async (skipCache: boolean | React.MouseEvent = false) => {
    if (!original) return;
    
    const shouldSkipCache = typeof skipCache === 'boolean' ? skipCache : true;
    const cacheKey = `${original}-${formality}-${directness}-${intent}`;
    if (!shouldSkipCache && cacheRef.current[cacheKey]) {
      const data = cacheRef.current[cacheKey];
      if (data.native_alternative) setTarget(data.native_alternative);
      
      const notes = [];
      if (data.linguistic_notes) notes.push(`Notes: ${data.linguistic_notes}`);
      if (data.prosody_map) notes.push(`Prosody: ${data.prosody_map}`);
      setGeneratedNotes(notes.join('\n\n'));
      
      if (data.youtube_search_query) setMedia(`https://www.youtube.com/results?search_query=${encodeURIComponent(data.youtube_search_query)}`);
      if (data.youglish_query) setYouglishMedia(`https://youglish.com/pronounce/${encodeURIComponent(data.youglish_query)}/english`);
      return;
    }

    setLoadingSuggestions(true);
    setHasGenerated(true);
    
    try {
      const response = await fetch('/api/suggest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ original, formality, directness, intent })
      });
      
      if (!response.ok) {
        if (response.status === 429) {
          alert("AI is currently experiencing high demand or rate limits. Please try again in a moment.");
        } else {
          alert("Failed to generate suggestions. Please try again.");
        }
        throw new Error('Failed to fetch suggestions');
      }
      
      const data = await response.json();
      cacheRef.current[cacheKey] = data;

      if (data.native_alternative) setTarget(data.native_alternative);
      
      const notes = [];
      if (data.linguistic_notes) notes.push(`Notes: ${data.linguistic_notes}`);
      if (data.prosody_map) notes.push(`Prosody: ${data.prosody_map}`);
      setGeneratedNotes(notes.join('\n\n'));
      
      if (data.youtube_search_query) setMedia(`https://www.youtube.com/results?search_query=${encodeURIComponent(data.youtube_search_query)}`);
      if (data.youglish_query) setYouglishMedia(`https://youglish.com/pronounce/${encodeURIComponent(data.youglish_query)}/english`);
      
    } catch (err) {
      console.error("Error generating suggestions:", err);
    } finally {
      setLoadingSuggestions(false);
    }
  };

  const getMediaExample = async () => {
    if (!target) return;
    setLoadingMedia(true);
    
    try {
      const response = await fetch('/api/media', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target })
      });
      
      if (!response.ok) {
        if (response.status === 429) {
          alert("AI is currently experiencing high demand or rate limits. Please try again in a moment.");
        } else {
          alert("Failed to fetch media example. Please try again.");
        }
        throw new Error('Failed to fetch media example');
      }
      
      const data = await response.json();
      
      if (data.youtubeUrl) {
        setMedia(data.youtubeUrl);
      }
      if (data.youglishUrl) {
        setYouglishMedia(data.youglishUrl);
      }
      if (data.context) {
        setAnchor(prev => prev ? `${prev}\nContext from web: "${data.context}"` : `Context from web: "${data.context}"`);
      }
    } catch (err) {
      console.error("Error finding web example:", err);
    } finally {
      setLoadingMedia(false);
    }
  };

  const handleGenerateScript = async () => {
    if (phrases.length === 0) return;
    setGeneratingScript(true);
    setGeneratedScript('');
    
    try {
      const response = await fetch('/api/generate-script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phrases, situation: scriptSituation, type: conversationType })
      });
      
      if (!response.ok) {
        if (response.status === 429) {
          alert("AI is currently experiencing high demand or rate limits. Please try again in a moment.");
        } else {
          alert("Failed to generate script. Please try again.");
        }
        throw new Error('Failed to generate script');
      }
      
      const data = await response.json();
      if (data.script) {
        setGeneratedScript(data.script);
      }
    } catch (err) {
      console.error("Error generating script:", err);
    } finally {
      setGeneratingScript(false);
    }
  };

  const handleDownloadProsody = () => {
    // Basic markdown stripping for plain text output
    const plainText = generatedScript
      .replace(/[#*`_]/g, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    
    const words = plainText.split(/\s+/).filter(w => w.length > 0);
    const wordCount = words.length;
    const spaceCount = wordCount > 0 ? wordCount : 0;
    
    const prosodyData = {
      text: plainText,
      wordIntonations: new Array(wordCount).fill(0),
      wordPacings: new Array(wordCount).fill(0),
      spaceIntonations: new Array(spaceCount).fill(0),
      spacePacings: new Array(spaceCount).fill(0),
      customVideoId: ""
    };
    
    const dataStr = JSON.stringify(prosodyData, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'prosody-script.json';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const analyzeSpeech = async (style: string) => {
    if (!speechTranscript) return;
    setLoadingSpeechAnalysis(true);
    setSpeechAnalysisResults([]);
    setAddedPhrases(new Set());
    
    try {
      const response = await fetch('/api/analyze-speech', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript: speechTranscript, style })
      });
      
      if (!response.ok) {
        if (response.status === 429) {
          alert("AI is currently experiencing high demand or rate limits. Please try again in a moment.");
        } else {
          alert("Failed to analyze speech. Please try again.");
        }
        throw new Error('Failed to analyze speech');
      }
      
      const data = await response.json();
      setSpeechAnalysisResults(data);
    } catch (err) {
      console.error("Error analyzing speech:", err);
    } finally {
      setLoadingSpeechAnalysis(false);
    }
  };

  const generateTopic = () => {
    const randomIndex = Math.floor(Math.random() * SPEAKING_TOPICS.length);
    setSpeakingTopic(SPEAKING_TOPICS[randomIndex]);
  };

  const transcriptSnapshotRef = React.useRef('');
  const shouldRecordRef = React.useRef(false);
  const latestTranscriptRef = React.useRef(speechTranscript);

  useEffect(() => {
    latestTranscriptRef.current = speechTranscript;
  }, [speechTranscript]);

  const toggleRecording = () => {
    if (isRecording) {
      // Logic for stopping is handled in onend or by calling stop
      setIsRecording(false);
      shouldRecordRef.current = false;
      // We rely on window.recognition instance which we will create below
      if ((window as any).recognition) {
        (window as any).recognition.stop();
      }
    } else {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (!SpeechRecognition) {
        alert("Speech recognition is not supported in this browser. Please use Chrome or Edge.");
        return;
      }
      
      const recognition = new SpeechRecognition();
      const isAndroid = /Android/i.test(navigator.userAgent);
      
      recognition.continuous = true;
      // Android Chrome has a severe bug where continuous=true + interimResults=true causes
      // the recognizer to repeatedly restart, causing constant beeping and duplicated text.
      // Disabling interim results on Android fixes both the beeping and the text duplication.
      recognition.interimResults = !isAndroid;
      recognition.lang = 'en-US';

      // Capture the current transcript so we can append to it instead of overwriting
      transcriptSnapshotRef.current = latestTranscriptRef.current;
      shouldRecordRef.current = true;

      recognition.onstart = () => {
        setIsRecording(true);
      };

      recognition.onresult = (event: any) => {
        let currentSessionTranscript = '';
        for (let i = 0; i < event.results.length; i++) {
          const chunk = event.results[i][0].transcript;
          
          if (isAndroid && currentSessionTranscript && chunk.toLowerCase().startsWith(currentSessionTranscript.toLowerCase().trim())) {
            // Android Chrome bug: sometimes the new chunk contains the entire previous transcript.
            // If the new chunk literally starts with the entire transcript so far, just replace it.
            currentSessionTranscript = chunk;
          } else {
            // Add a space between phrases if it doesn't already have one
            if (currentSessionTranscript && !chunk.startsWith(' ') && !currentSessionTranscript.endsWith(' ')) {
              currentSessionTranscript += ' ';
            }
            currentSessionTranscript += chunk;
          }
        }
        
        const base = transcriptSnapshotRef.current;
        const spacer = base && currentSessionTranscript && !base.endsWith(' ') && !currentSessionTranscript.startsWith(' ') ? ' ' : '';
        const newTranscript = base + spacer + currentSessionTranscript;
        setSpeechTranscript(newTranscript);
        latestTranscriptRef.current = newTranscript;
      };

      recognition.onerror = (event: any) => {
        console.error("Speech recognition error", event.error);
        if (event.error === 'not-allowed') {
          alert("Microphone access was denied. If you are using the app in an iframe/preview, try opening it in a new tab. Make sure your browser has microphone permissions enabled.");
          shouldRecordRef.current = false;
        }
        // "no-speech" is a non-fatal error where it just didn't hear anything for a while.
        // We will let onend restart it if we still want to be recording.
        if (event.error !== 'no-speech') {
          shouldRecordRef.current = false;
        }
        setIsRecording(false);
      };

      recognition.onend = () => {
        if (shouldRecordRef.current) {
          transcriptSnapshotRef.current = latestTranscriptRef.current;
          try {
            recognition.start();
          } catch (e) {
            console.error("Failed to restart speech recognition:", e);
            shouldRecordRef.current = false;
            setIsRecording(false);
          }
        } else {
          setIsRecording(false);
        }
      };

      (window as any).recognition = recognition;
      recognition.start();
    }
  };

  const generateExportText = () => {
    let text = "📝 Lesson Vocabulary & Fluency Notes\n";
    text += "====================================\n\n";
    
    phrases.forEach((p: any, index) => {
      text += `${index + 1}. Phrase Upgrade\n`;
      text += `   * You Said: "${p.original}"\n`;
      text += `   * Native Alternative: "${p.target}"\n`;
      text += `   * Social Context: ${p.formality}, ${p.directness}\n`;
      if (p.anchor) text += `   * Personal Memory: ${p.anchor}\n`;
      if (p.media) text += `   * YouTube Example: ${p.media}\n`;
      if (p.youglishMedia) text += `   * YouGlish Search: ${p.youglishMedia}\n`;
      text += "\n";
    });

    return text;
  };

  const handleCopy = () => {
    const text = generateExportText();
    
    const textArea = document.createElement("textarea");
    textArea.value = text;
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    try {
      document.execCommand('copy');
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    } catch (err) {
      console.error('Unable to copy', err);
    }
    document.body.removeChild(textArea);
  };

  const ankiClean = (s: string) => {
    return String(s || '').replace(/[\t\n\r]+/g, ' ').trim();
  };

  const ankiTag = (s: string) => {
    return String(s || 'general').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  };

  const generateAnkiText = (withTags: boolean = false) => {
    if (!phrases || phrases.length === 0) return '';
    return phrases.map((p: any) => {
      const front = ankiClean(p.target || p.original);
      
      let backParts = [];
      if (p.original && p.target && p.original !== p.target) {
        backParts.push(`Instead of: "${ankiClean(p.original)}"`);
      }
      if (p.anchor) {
        backParts.push(`Memory: ${ankiClean(p.anchor)}`);
      }
      if (p.notes) {
        backParts.push(`Notes: ${ankiClean(p.notes)}`);
      }
      if (p.media) {
        backParts.push(`YouTube: ${p.media}`);
      }
      if (p.youglishMedia) {
        backParts.push(`YouGlish: ${p.youglishMedia}`);
      }
      
      const back = backParts.length > 0 ? backParts.join(' · ') : `Native Alternative for "${ankiClean(p.original)}"`;
      
      const row = [front, back];
      if (withTags) {
        const tags = ['elitespeech'];
        if (p.formality) tags.push(ankiTag(p.formality));
        if (p.directness) tags.push(ankiTag(p.directness));
        row.push(tags.join(' '));
      }
      return row.join('\t');
    }).join('\n');
  };

  const handleDownloadAnki = (withTags: boolean = false) => {
    if (phrases.length === 0) return;
    const text = generateAnkiText(withTags);
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const dateStr = new Date().toISOString().split('T')[0];
    const filename = `elitespeech-anki-deck-${dateStr}${withTags ? '-tags' : ''}.txt`;
    
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  const handleCopyAnki = (withTags: boolean = false) => {
    if (phrases.length === 0) return;
    const text = generateAnkiText(withTags);
    
    const textArea = document.createElement("textarea");
    textArea.value = text;
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    try {
      document.execCommand('copy');
      setCopyAnkiSuccess(true);
      setTimeout(() => setCopyAnkiSuccess(false), 2000);
    } catch (err) {
      console.error('Unable to copy Anki text', err);
    }
    document.body.removeChild(textArea);
  };

  const nextPracticeCard = () => {
    setShowAnswer(false);
    setPracticeIndex((prev) => {
      if (phrases.length === 0) return 0;
      let next = Math.floor(Math.random() * phrases.length);
      if (phrases.length > 1 && next === prev) {
        next = (next + 1) % phrases.length;
      }
      return next;
    });
  };

  const handleExportJson = () => {
    const dataStr = JSON.stringify(phrases, null, 2);
    const dataUri = 'data:application/json;charset=utf-8,'+ encodeURIComponent(dataStr);
    const exportFileDefaultName = 'fluency-engine-backup.json';

    const linkElement = document.createElement('a');
    linkElement.setAttribute('href', dataUri);
    linkElement.setAttribute('download', exportFileDefaultName);
    linkElement.click();
  };

  const handleImportJson = (event: React.ChangeEvent<HTMLInputElement>) => {
    const fileReader = new FileReader();
    if (event.target.files && event.target.files.length > 0) {
      fileReader.readAsText(event.target.files[0], "UTF-8");
      fileReader.onload = (e) => {
        try {
          const content = e.target?.result as string;
          const parsed = JSON.parse(content);
          if (Array.isArray(parsed)) {
            setPhrases(parsed);
            alert("Data imported successfully!");
          } else {
            alert("Invalid JSON format. Expected an array of phrases.");
          }
        } catch (error) {
          alert("Error parsing JSON file.");
        }
      };
    }
    // reset input
    event.target.value = '';
  };

  const handleReset = () => {
    setShowResetConfirm(true);
  };

  const confirmReset = () => {
    setPhrases([]);
    localStorage.removeItem('kaiHsinPhrases');
    setShowResetConfirm(false);
  };

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100 font-sans pb-24 md:pb-8">
      
      {/* Header */}
      <header className="px-4 py-4 md:px-8 md:py-6 max-w-6xl mx-auto flex justify-between items-center gap-4">
        {/* Logo Section */}
        <div className="flex items-center gap-3">
          <img src="https://storage.googleapis.com/ai-studio-bucket-162400446775-asia-southeast1/site_logo.svg" alt="Elite Speech Logo" className="w-8 h-8 md:w-10 md:h-10" />
          <div className="flex flex-col">
            <span className="text-lg md:text-xl font-bold text-white tracking-wider font-roboto uppercase leading-none">ELITE SPEECH</span>
            <span className="text-[10px] md:text-xs font-bold text-yellow-500 tracking-wider uppercase mt-1 leading-none">FLUENCY ENGINE</span>
          </div>
        </div>
        
        {/* Actions & Navigation */}
        <div className="flex items-center">
          <button
            onClick={() => setShowWhyItWorks(true)}
            className="md:hidden flex items-center justify-center w-10 h-10 rounded-full bg-neutral-900 border border-neutral-800 text-neutral-400 hover:text-yellow-400 transition-colors"
          >
            <HelpCircle className="w-5 h-5" />
          </button>
          
          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-3">
            <div className="flex space-x-1 bg-neutral-900 p-1 rounded-xl border border-neutral-800 shadow-sm">
              <button 
                onClick={() => setActiveTab('tracker')}
                className={`flex items-center px-4 py-2 rounded-lg text-sm font-medium transition-all ${activeTab === 'tracker' ? 'bg-yellow-400 text-neutral-950 shadow-sm' : 'text-neutral-400 hover:text-yellow-400 hover:bg-neutral-800/50'}`}
              >
                <BookOpen className="w-4 h-4 mr-2" />
                Phrase Tracker
              </button>
              <button 
                onClick={() => setActiveTab('speech')}
                className={`flex items-center px-4 py-2 rounded-lg text-sm font-medium transition-all ${activeTab === 'speech' ? 'bg-yellow-400 text-neutral-950 shadow-sm' : 'text-neutral-400 hover:text-yellow-400 hover:bg-neutral-800/50'}`}
              >
                <Mic className="w-4 h-4 mr-2" />
                Speech Lab
              </button>
              <button 
                onClick={() => setActiveTab('practice')}
                className={`flex items-center px-4 py-2 rounded-lg text-sm font-medium transition-all ${activeTab === 'practice' ? 'bg-yellow-400 text-neutral-950 shadow-sm' : 'text-neutral-400 hover:text-yellow-400 hover:bg-neutral-800/50'}`}
              >
                <Brain className="w-4 h-4 mr-2" />
                Active Practice
              </button>
              <button 
                onClick={() => setActiveTab('export')}
                className={`flex items-center px-4 py-2 rounded-lg text-sm font-medium transition-all ${activeTab === 'export' ? 'bg-yellow-400 text-neutral-950 shadow-sm' : 'text-neutral-400 hover:text-yellow-400 hover:bg-neutral-800/50'}`}
              >
                <Download className="w-4 h-4 mr-2" />
                Data & Export
              </button>
            </div>

            <button
              onClick={() => setShowWhyItWorks(true)}
              className="flex items-center justify-center px-4 py-2.5 rounded-xl bg-neutral-900 border border-neutral-800 text-sm font-medium text-neutral-300 hover:text-yellow-400 hover:bg-neutral-800 transition-colors shadow-sm ml-2"
            >
              <HelpCircle className="w-4 h-4 mr-2" />
              Why It Works
            </button>
          </nav>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-6xl mx-auto px-4 md:px-8">
        
        {/* Tracker Tab */}
        {activeTab === 'tracker' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            
            {/* Add New Phrase Form (Bento Box 1) */}
            <div className="lg:col-span-1 min-w-0 bg-neutral-900 rounded-3xl p-5 md:p-6 border border-neutral-800 flex flex-col h-fit shadow-lg shadow-black/20">
              <h2 className="text-xl font-bold text-yellow-400 mb-6 flex items-center">
                <Plus className="w-5 h-5 mr-2" /> Add New Phrase
              </h2>
              
              <form onSubmit={handleAddPhrase} className="flex flex-col gap-5 flex-grow">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-neutral-500 mb-2">Original Phrase</label>
                  <div className="flex gap-2">
                    <input 
                      type="text" 
                      required
                      value={original}
                      onChange={(e) => setOriginal(e.target.value)}
                      placeholder="e.g. I'm thinking about changing jobs."
                      className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2.5 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400 transition-colors"
                    />
                    <button
                      type="button"
                      onClick={getSuggestions}
                      disabled={!original || loadingSuggestions}
                      className="shrink-0 bg-yellow-400 hover:bg-yellow-300 text-neutral-950 px-3 py-2.5 rounded-lg transition-colors disabled:opacity-50 flex items-center justify-center font-medium text-sm shadow-sm"
                      title="Generate Native Alternatives"
                    >
                      {loadingSuggestions ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Sparkles className="w-3.5 h-3.5 mr-1.5" /> Suggest</>}
                    </button>
                  </div>
                </div>
                
                <div>
                  <button 
                    type="button" 
                    onClick={() => setShowAdvanced(!showAdvanced)}
                    className="text-xs font-bold uppercase tracking-wider text-neutral-500 hover:text-neutral-300 flex items-center transition-colors"
                  >
                    {showAdvanced ? 'Hide Advanced Settings' : 'Advanced Settings'}
                  </button>
                </div>

                {showAdvanced && (
                  <div className="flex flex-col gap-5 animate-in fade-in slide-in-from-top-2 duration-200">
                    <div className="flex flex-col gap-4">
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1.5">Setting: Who are you talking to?</label>
                        <select 
                          value={formality}
                          onChange={(e) => setFormality(e.target.value)}
                          className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400 transition-colors appearance-none"
                        >
                          <option>Formal</option>
                          <option>Professional</option>
                          <option>Casual</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1.5">Tone: How direct?</label>
                        <select 
                          value={directness}
                          onChange={(e) => setDirectness(e.target.value)}
                          className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400 transition-colors appearance-none"
                        >
                          <option>Direct</option>
                          <option>Neutral</option>
                          <option>Diplomatic</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1.5">Goal: What are you trying to achieve?</label>
                        <select 
                          value={intent}
                          onChange={(e) => setIntent(e.target.value)}
                          className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400 transition-colors appearance-none"
                        >
                          <option>Explain</option>
                          <option>Persuade</option>
                          <option>Push Back</option>
                          <option>Soften</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-neutral-500 mb-2">Where are you saying this? <span className="normal-case font-medium text-neutral-600">(Optional)</span></label>
                      <textarea 
                        value={anchor}
                        onChange={(e) => setAnchor(e.target.value)}
                        placeholder="When is a real time you felt this way?"
                        rows={2}
                        className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400 transition-colors resize-none"
                      />
                    </div>
                  </div>
                )}

                {target && (
                  <div className="mt-2 bg-neutral-950 rounded-xl p-5 border border-neutral-800 shadow-sm animate-in fade-in zoom-in-95 duration-200">
                    <label className="block text-xs font-bold uppercase tracking-wider text-neutral-500 mb-2">Native Alternative</label>
                    <textarea 
                      required
                      value={target}
                      onChange={(e) => setTarget(e.target.value)}
                      rows={2}
                      className="w-full bg-neutral-900 border border-neutral-800 rounded-lg px-3 py-2.5 text-base text-neutral-100 focus:outline-none focus:border-yellow-400 transition-colors font-medium mb-4 resize-none"
                    />

                    {generatedNotes && (
                      <div className="mb-5 text-sm text-neutral-400 bg-neutral-900/50 p-4 rounded-xl border border-neutral-800/50 leading-relaxed prose prose-invert prose-sm prose-p:my-2 prose-strong:text-yellow-400 max-w-none">
                        <Markdown>{generatedNotes}</Markdown>
                      </div>
                    )}
                    
                    <div className="flex flex-col gap-2 mt-2">
                      {(youglishMedia || media) && (
                        <div className="flex gap-2">
                          {youglishMedia && (
                            <a 
                              href={youglishMedia}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex-1 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-300 text-xs font-bold py-2.5 px-3 rounded-lg transition-colors flex items-center justify-center whitespace-nowrap"
                            >
                              <Mic className="w-3.5 h-3.5 mr-1.5" /> YouGlish
                            </a>
                          )}
                          {media && (
                            <a 
                              href={media}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex-1 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-300 text-xs font-bold py-2.5 px-3 rounded-lg transition-colors flex items-center justify-center whitespace-nowrap"
                            >
                              <Search className="w-3.5 h-3.5 mr-1.5" /> YouTube
                            </a>
                          )}
                        </div>
                      )}
                      
                      <button 
                        type="button"
                        onClick={handleAddPhrase}
                        className="w-full bg-yellow-400 hover:bg-yellow-300 text-neutral-950 text-xs font-bold py-2.5 px-4 rounded-lg transition-colors shadow-sm flex items-center justify-center"
                      >
                        Save to Database
                      </button>
                    </div>
                  </div>
                )}
              </form>
            </div>

            {/* Saved Phrases List (Bento Box 2) */}
            <div className="lg:col-span-2 min-w-0 bg-neutral-900 rounded-3xl p-5 md:p-6 border border-neutral-800 shadow-lg shadow-black/20">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-3">
                <h2 className="text-xl font-bold text-yellow-400 flex items-center">
                  <BookOpen className="w-5 h-5 mr-2" /> Database ({phrases.length})
                </h2>
                {phrases.length > 0 && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleDownloadAnki(false)}
                      className="flex items-center text-xs bg-yellow-400 hover:bg-yellow-300 text-neutral-950 font-bold px-3 py-1.5 rounded-lg transition-colors shadow-sm"
                      title="Download Anki deck file (.txt)"
                    >
                      <Download className="w-3.5 h-3.5 mr-1" /> Export for Anki
                    </button>
                    <button
                      onClick={() => handleCopyAnki(false)}
                      className="flex items-center text-xs bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-medium px-3 py-1.5 rounded-lg transition-colors border border-neutral-700"
                      title="Copy TSV text for Anki"
                    >
                      {copyAnkiSuccess ? <Check className="w-3.5 h-3.5 mr-1 text-green-400" /> : <Copy className="w-3.5 h-3.5 mr-1" />}
                      {copyAnkiSuccess ? 'Copied!' : 'Copy Anki'}
                    </button>
                  </div>
                )}
              </div>
              
              <div className="space-y-4 md:overflow-y-auto md:max-h-[70vh] md:pr-2 custom-scrollbar">
                {phrases.length === 0 ? (
                  <div className="text-center text-neutral-500 py-12 border-2 border-dashed border-neutral-800 rounded-2xl mx-2">
                    No phrases added yet. Use the form to start building vocabulary!
                  </div>
                ) : (
                  phrases.map((phrase: any) => (
                    <div key={phrase.id} className="bg-neutral-950 p-5 rounded-2xl border border-neutral-800 hover:border-neutral-700 transition-colors relative group">
                      <button 
                        onClick={() => handleDelete(phrase.id)}
                        className="absolute top-4 right-4 text-neutral-600 hover:text-red-400 md:opacity-0 md:group-hover:opacity-100 transition-opacity p-2 -m-2"
                        title="Delete Phrase"
                      >
                        <Trash2 className="w-5 h-5" />
                      </button>
                      
                      <div className="mb-3 pr-8">
                        <span className="text-xs font-semibold uppercase tracking-wider text-neutral-500">Instead of:</span>
                        <p className="text-neutral-300 line-through decoration-red-500/50 mt-1 text-base">{phrase.original}</p>
                      </div>
                      
                      <div className="mb-5">
                        <span className="text-xs font-semibold uppercase tracking-wider text-yellow-400">Say this:</span>
                        <p className="text-xl md:text-2xl font-medium text-neutral-100 mt-1">{phrase.target}</p>
                      </div>

                      <div className="flex flex-wrap gap-2 mb-5">
                        <span className="px-3 py-1.5 bg-neutral-800 text-neutral-300 rounded-lg text-xs font-medium border border-neutral-700">{phrase.formality}</span>
                        <span className="px-3 py-1.5 bg-neutral-800 text-neutral-300 rounded-lg text-xs font-medium border border-neutral-700">{phrase.directness}</span>
                      </div>

                      <div className="bg-neutral-900 rounded-xl p-4 border border-neutral-800 text-sm space-y-3">
                        {phrase.anchor && (
                          <p className="leading-relaxed"><strong className="text-neutral-400 block mb-1">Memory:</strong> {phrase.anchor}</p>
                        )}
                          {phrase.notes && (
                            <div className="leading-relaxed prose prose-invert prose-sm prose-p:my-2 prose-strong:text-yellow-400 max-w-none">
                              <strong className="text-neutral-400 block mb-1">Notes & Prosody:</strong> 
                              <Markdown>{phrase.notes}</Markdown>
                            </div>
                          )}
                          <div className="pt-1 flex flex-col gap-2">
                            {phrase.media && (
                              <a href={phrase.media} target="_blank" rel="noreferrer" className="inline-flex items-center text-yellow-400 hover:text-yellow-300 transition-colors font-medium">
                                <ExternalLink className="w-4 h-4 mr-1.5" />
                                View YouTube Example
                              </a>
                            )}
                            {phrase.youglishMedia && (
                              <a href={phrase.youglishMedia} target="_blank" rel="noreferrer" className="inline-flex items-center text-yellow-400 hover:text-yellow-300 transition-colors font-medium">
                                <ExternalLink className="w-4 h-4 mr-1.5" />
                                Search on YouGlish
                              </a>
                            )}
                            
                            {!phrase.newsSearched ? (
                              <button 
                                onClick={() => handleFindNews(phrase.id, phrase.target)}
                                disabled={phrase.newsLoading}
                                className="inline-flex items-center text-neutral-400 hover:text-neutral-300 transition-colors font-medium text-left mt-2 disabled:opacity-50"
                              >
                                {phrase.newsLoading ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Newspaper className="w-4 h-4 mr-1.5" />}
                                {phrase.newsLoading ? 'Searching news...' : 'Find Related News Context'}
                              </button>
                            ) : phrase.newsUrl ? (
                              <a href={phrase.newsUrl} target="_blank" rel="noreferrer" className="inline-flex items-center text-blue-400 hover:text-blue-300 transition-colors font-medium mt-2">
                                <Newspaper className="w-4 h-4 mr-1.5" />
                                Read Story: {phrase.newsTitle || 'News Article'}
                              </a>
                            ) : (
                              <div className="inline-flex items-center text-neutral-500 font-medium mt-2">
                                <Newspaper className="w-4 h-4 mr-1.5 opacity-50" />
                                No connected news story available.
                              </div>
                            )}
                          </div>
                        </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* Speech Lab Tab */}
        {activeTab === 'speech' && (
          <div className="max-w-4xl mx-auto space-y-6">
            <div className="bg-neutral-900 rounded-3xl p-6 border border-neutral-800 shadow-lg shadow-black/20">
              <div className="mb-6">
                <h2 className="text-xl font-bold text-yellow-400 flex items-center">
                  <Mic className="w-5 h-5 mr-2" /> Voice Analysis
                </h2>
                <p className="text-neutral-400 mt-2 text-sm">
                  Record yourself speaking naturally about a topic. Our AI will analyze your speech and suggest advanced vocabulary upgrades.
                </p>
              </div>

              <div className="space-y-4 mb-6">
                 <div className="flex flex-col md:flex-row gap-4 items-start md:items-center">
                   <button
                     onClick={generateTopic}
                     className="bg-neutral-800 hover:bg-neutral-700 text-yellow-400 px-4 py-2 rounded-xl transition-colors flex items-center whitespace-nowrap"
                   >
                     <Lightbulb className="w-4 h-4 mr-2" />
                     Generate Topic
                   </button>
                   {speakingTopic && (
                     <div className="bg-neutral-950 px-4 py-2 rounded-xl border border-neutral-800 flex-grow text-neutral-300 text-sm">
                       <strong className="text-neutral-500 mr-2">Topic:</strong> {speakingTopic}
                     </div>
                   )}
                 </div>
              </div>

              <div className="space-y-4">
                <div className="relative">
                  <textarea
                    value={speechTranscript}
                    onChange={(e) => setSpeechTranscript(e.target.value)}
                    placeholder="Click the microphone to start recording, or paste your spoken transcript here..."
                    className="w-full h-48 bg-neutral-950 border border-neutral-800 rounded-2xl p-4 pr-16 text-neutral-100 focus:outline-none focus:border-yellow-400 transition-colors resize-none custom-scrollbar"
                  />
                  <button
                    onClick={toggleRecording}
                    className={`absolute top-4 right-4 p-3 rounded-xl transition-colors flex items-center justify-center ${isRecording ? 'bg-red-500/20 text-red-500 hover:bg-red-500/30' : 'bg-neutral-800 text-neutral-400 hover:text-yellow-400 hover:bg-neutral-700'}`}
                    title={isRecording ? "Stop Recording" : "Start Recording"}
                  >
                    <Mic className={`w-5 h-5 ${isRecording ? 'animate-pulse' : ''}`} />
                  </button>
                </div>
                
                <div className="flex flex-col sm:flex-row gap-3">
                  <select
                    value={speechStyle}
                    onChange={(e) => setSpeechStyle(e.target.value)}
                    className="sm:w-1/3 bg-neutral-950 border border-neutral-800 rounded-xl px-4 py-3 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400 transition-colors appearance-none"
                  >
                    <option value="Casual">Casual</option>
                    <option value="Business Casual">Business Casual</option>
                    <option value="Business Formal">Business Formal</option>
                  </select>
                  <button
                    onClick={() => analyzeSpeech(speechStyle)}
                    disabled={!speechTranscript || loadingSpeechAnalysis}
                    className="flex-1 bg-yellow-400 hover:bg-yellow-300 text-neutral-950 font-bold px-4 py-3 rounded-xl transition-colors disabled:opacity-50 flex items-center justify-center text-sm shadow-sm"
                  >
                    {loadingSpeechAnalysis ? <Loader2 className="w-5 h-5 animate-spin mr-2" /> : <Sparkles className="w-5 h-5 mr-2" />}
                    {loadingSpeechAnalysis ? 'Analyzing...' : 'Analyze Speech'}
                  </button>
                </div>
              </div>
            </div>

            {speechAnalysisResults.length > 0 && (
              <div className="bg-neutral-900 rounded-3xl p-6 border border-neutral-800 shadow-lg shadow-black/20">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-4">
                  <h3 className="text-lg font-bold text-yellow-400 flex items-center">
                    <Target className="w-5 h-5 mr-2" /> Suggested Upgrades
                  </h3>
                  <button
                    onClick={() => {
                      setSpeechAnalysisResults([]);
                    }}
                    className="text-xs font-medium text-neutral-400 hover:text-red-400 flex items-center transition-colors px-3 py-1.5 rounded-lg border border-neutral-800 hover:border-red-500/30 hover:bg-red-500/10"
                  >
                    <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
                    Undo & Retry
                  </button>
                </div>
                <p className="text-neutral-400 text-sm mb-4">
                  Click any of the suggestions below to automatically add them to your Tracker!
                </p>
                <div className="space-y-4">
                  {speechAnalysisResults.map((result: any, i: number) => {
                    const isAdded = addedPhrases.has(i);
                    return (
                    <div key={i} className="bg-neutral-950 p-4 rounded-xl border border-neutral-800 flex flex-col md:flex-row gap-4 justify-between items-start md:items-center">
                      <div className="flex-1">
                        <span className="text-xs font-bold text-neutral-500 uppercase tracking-widest block mb-1">You said:</span>
                        <p className="text-neutral-200 line-through decoration-red-500/50">{result.original}</p>
                        <p className="text-neutral-400 text-sm mt-2"><strong className="text-neutral-500">Why:</strong> {result.explanation}</p>
                        {result.upgraded && (
                          <p className="text-green-400 text-sm mt-2"><strong className="text-neutral-500">Try:</strong> {result.upgraded}</p>
                        )}
                      </div>
                      <button
                        onClick={() => {
                          if (!isAdded) {
                            addAnalysisToTracker(result);
                            setAddedPhrases(new Set(addedPhrases).add(i));
                          }
                        }}
                        disabled={isAdded}
                        className={`w-full md:w-auto shrink-0 px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center justify-center ${isAdded ? 'bg-green-500/20 text-green-400' : 'bg-neutral-800 hover:bg-neutral-700 text-yellow-400'}`}
                      >
                        {isAdded ? <><Check className="w-4 h-4 mr-1" /> Added</> : 'Add to Tracker'}
                      </button>
                    </div>
                  )})}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Practice Tab */}
        {activeTab === 'practice' && (
          <div className="max-w-3xl mx-auto">
            {phrases.length === 0 ? (
               <div className="bg-neutral-900 rounded-3xl p-10 md:p-12 border border-neutral-800 text-center shadow-lg shadow-black/20">
                 <Brain className="w-12 h-12 text-neutral-700 mx-auto mb-4" />
                 <h2 className="text-xl text-neutral-300 mb-2">No phrases to practice yet.</h2>
                 <p className="text-neutral-500">Add some phrases in the Tracker first.</p>
               </div>
            ) : (
              <div className="bg-neutral-900 rounded-3xl p-6 md:p-12 border border-neutral-800 min-h-[60vh] md:min-h-[400px] flex flex-col justify-center relative shadow-lg shadow-black/20">
                
                <div className="text-center mb-10">
                  <span className="inline-block px-4 py-1.5 bg-neutral-950 text-neutral-400 rounded-full text-xs font-semibold uppercase tracking-wider border border-neutral-800 mb-8">
                    Active Recall Training
                  </span>
                  
                  <p className="text-neutral-500 mb-3 text-sm md:text-base">How would you naturally say...</p>
                  <p className="text-2xl md:text-4xl font-medium text-neutral-200 leading-tight">"{phrases[practiceIndex % phrases.length]?.original}"</p>
                </div>

                {showAnswer ? (
                  <div className="text-center animate-in fade-in slide-in-from-bottom-4 duration-500">
                    <p className="text-xs font-bold text-yellow-400 uppercase tracking-widest mb-3">Native Alternative</p>
                    <p className="text-3xl md:text-5xl font-bold text-white mb-10 leading-tight">{phrases[practiceIndex % phrases.length]?.target}</p>
                    
                    {phrases[practiceIndex % phrases.length]?.anchor && (
                      <div className="bg-neutral-950 p-5 rounded-2xl border border-neutral-800 inline-block text-left max-w-lg w-full">
                        <span className="text-xs text-neutral-500 uppercase font-bold block mb-2">Personal Connection</span>
                        <p className="text-neutral-300 text-sm md:text-base leading-relaxed">{phrases[practiceIndex % phrases.length]?.anchor}</p>
                      </div>
                    )}

                    <div className="mt-12 flex justify-center">
                      <button 
                        onClick={nextPracticeCard}
                        className="flex items-center justify-center w-full md:w-auto bg-neutral-800 hover:bg-neutral-700 text-white px-8 py-4 rounded-xl transition-colors font-semibold text-lg"
                      >
                        <RefreshCw className="w-5 h-5 mr-2" /> Next Phrase
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="text-center mt-auto md:mt-8">
                    <button 
                      onClick={() => setShowAnswer(true)}
                      className="w-full md:w-auto bg-yellow-400 hover:bg-yellow-300 text-neutral-950 font-bold px-10 py-5 rounded-xl text-lg transition-colors shadow-lg shadow-yellow-400/20"
                    >
                      Reveal Answer
                    </button>
                  </div>
                )}
                
              </div>
            )}
          </div>
        )}

        {/* Export Tab */}
        {activeTab === 'export' && (
          <div className="max-w-4xl mx-auto space-y-6">
            <div className="bg-neutral-900 rounded-3xl p-5 md:p-10 border border-neutral-800 shadow-lg shadow-black/20">
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
                <div>
                  <h2 className="text-2xl font-bold text-yellow-400">Data Management</h2>
                  <p className="text-neutral-400 mt-1">Export, import, or reset your phrase database.</p>
                </div>
                <div className="flex flex-col md:flex-row gap-3 w-full md:w-auto">
                  <button 
                    onClick={handleExportJson}
                    className="flex items-center justify-center bg-neutral-800 hover:bg-neutral-700 text-neutral-200 px-4 py-2.5 rounded-xl transition-colors font-medium"
                  >
                    <Upload className="w-4 h-4 mr-2" />
                    Export Backup (JSON)
                  </button>
                  <label className="flex items-center justify-center bg-neutral-800 hover:bg-neutral-700 text-neutral-200 px-4 py-2.5 rounded-xl transition-colors font-medium cursor-pointer">
                    <Download className="w-4 h-4 mr-2" />
                    Import Backup
                    <input type="file" accept=".json" onChange={handleImportJson} className="hidden" />
                  </label>
                  <button 
                    onClick={handleReset}
                    className="flex items-center justify-center bg-red-500/10 hover:bg-red-500/20 text-red-400 px-4 py-2.5 rounded-xl transition-colors font-medium"
                  >
                    <RotateCcw className="w-4 h-4 mr-2" />
                    Reset Data
                  </button>
                </div>
              </div>
            </div>

            {/* Anki Flashcard Deck Export Box */}
            <div className="bg-neutral-900 rounded-3xl p-5 md:p-10 border border-neutral-800 shadow-lg shadow-black/20">
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
                <div>
                  <h2 className="text-2xl font-bold text-yellow-400 flex items-center">
                    <Download className="w-6 h-6 mr-2 text-yellow-400" />
                    Anki Flashcard Deck Export (.txt)
                  </h2>
                  <p className="text-neutral-400 mt-1">Export all saved database entries ({phrases.length}) into TSV format ready for Anki import.</p>
                </div>
                <div className="flex flex-wrap gap-3 w-full md:w-auto">
                  <button 
                    onClick={() => handleDownloadAnki(false)}
                    disabled={phrases.length === 0}
                    className="flex items-center justify-center bg-yellow-400 hover:bg-yellow-300 text-neutral-950 font-bold px-4 py-2.5 rounded-xl transition-colors disabled:opacity-50"
                  >
                    <Download className="w-4 h-4 mr-2" />
                    Download Anki File (.txt)
                  </button>
                  <button 
                    onClick={() => handleDownloadAnki(true)}
                    disabled={phrases.length === 0}
                    className="flex items-center justify-center bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-medium px-4 py-2.5 rounded-xl transition-colors border border-neutral-700 disabled:opacity-50"
                  >
                    <Download className="w-4 h-4 mr-2" />
                    With Tags (.txt)
                  </button>
                  <button 
                    onClick={() => handleCopyAnki(false)}
                    disabled={phrases.length === 0}
                    className="flex items-center justify-center bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-medium px-4 py-2.5 rounded-xl transition-colors border border-neutral-700 disabled:opacity-50"
                  >
                    {copyAnkiSuccess ? <Check className="w-4 h-4 mr-2 text-green-400" /> : <Copy className="w-4 h-4 mr-2" />}
                    {copyAnkiSuccess ? 'Copied!' : 'Copy Anki Text'}
                  </button>
                </div>
              </div>

              {/* Step-by-step Anki instructions */}
              <div className="bg-neutral-950 border border-neutral-800/80 rounded-2xl p-5 mb-6 text-xs md:text-sm text-neutral-400 leading-relaxed">
                <strong className="text-neutral-200 block mb-2 font-semibold">Anki Import Instructions:</strong>
                <ol className="list-decimal list-inside space-y-1.5 text-neutral-300">
                  <li>In Anki, select <span className="font-semibold text-yellow-400">File → Import</span> (or press <code className="bg-neutral-900 px-1.5 py-0.5 rounded text-neutral-200 border border-neutral-800">Ctrl+I</code> / <code className="bg-neutral-900 px-1.5 py-0.5 rounded text-neutral-200 border border-neutral-800">Cmd+I</code>).</li>
                  <li>Choose the downloaded <code className="bg-neutral-900 px-1.5 py-0.5 rounded text-neutral-200 border border-neutral-800">.txt</code> file (or paste into a text file).</li>
                  <li>Set Note Type to <span className="text-neutral-200 font-semibold">Basic</span>, and Field Separator to <span className="text-neutral-200 font-semibold">Tab</span>.</li>
                  <li>Verify <span className="text-neutral-200">Field 1 → Front</span> and <span className="text-neutral-200">Field 2 → Back</span>, then click <span className="font-semibold text-yellow-400">Import</span>. ✅</li>
                </ol>
              </div>

              {/* Anki TSV Text Preview */}
              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-neutral-500">Anki TSV Raw Data Preview</label>
                <textarea 
                  readOnly
                  value={generateAnkiText(false) || 'No database entries to export yet.'}
                  className="w-full h-44 bg-neutral-950 border border-neutral-800 rounded-2xl p-4 text-neutral-300 font-mono text-xs focus:outline-none resize-none custom-scrollbar"
                />
              </div>
            </div>

            <div className="bg-neutral-900 rounded-3xl p-5 md:p-10 border border-neutral-800 shadow-lg shadow-black/20">
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
                <div>
                  <h2 className="text-2xl font-bold text-yellow-400">Generate Script</h2>
                  <p className="text-neutral-400 mt-1">Weave your saved phrases into a flawless conversation script.</p>
                </div>
                <div className="flex flex-col md:flex-row gap-3 w-full md:w-auto">
                  <select
                    value={conversationType}
                    onChange={(e) => {
                      const newType = e.target.value;
                      setConversationType(newType);
                      setScriptSituation(newType === 'Professional' ? PROFESSIONAL_SITUATIONS[0] : CASUAL_SITUATIONS[0]);
                    }}
                    className="w-full md:w-40 bg-neutral-950 border border-neutral-800 rounded-xl px-4 py-3 text-neutral-100 focus:outline-none focus:border-yellow-400 transition-colors appearance-none text-base"
                  >
                    <option value="Professional">Professional</option>
                    <option value="Casual">Casual</option>
                  </select>
                  <select
                    value={scriptSituation}
                    onChange={(e) => setScriptSituation(e.target.value)}
                    className="w-full md:w-64 bg-neutral-950 border border-neutral-800 rounded-xl px-4 py-3 text-neutral-100 focus:outline-none focus:border-yellow-400 transition-colors appearance-none text-base"
                  >
                    {(conversationType === 'Professional' ? PROFESSIONAL_SITUATIONS : CASUAL_SITUATIONS).map(sit => (
                      <option key={sit} value={sit}>{sit}</option>
                    ))}
                  </select>
                  <button 
                    onClick={handleGenerateScript}
                    disabled={phrases.length === 0 || generatingScript}
                    className="flex items-center justify-center w-full md:w-auto bg-neutral-100 hover:bg-white text-neutral-900 font-bold px-6 py-3 md:py-3 rounded-xl transition-colors whitespace-nowrap text-lg md:text-base disabled:opacity-50"
                  >
                    {generatingScript ? <Loader2 className="w-5 h-5 mr-2 animate-spin" /> : <Sparkles className="w-5 h-5 mr-2" />}
                    {generatingScript ? 'Generating...' : 'Generate Script'}
                  </button>
                </div>
              </div>
              
              {generatedScript ? (
                <div className="flex flex-col gap-4">
                  <div className="w-full bg-neutral-950 border border-neutral-800 rounded-2xl p-6 text-neutral-300 text-sm md:text-base prose prose-invert prose-yellow max-w-none prose-p:leading-relaxed prose-headings:text-neutral-100 prose-strong:text-yellow-400">
                    <Markdown>{generatedScript}</Markdown>
                  </div>
                  <button 
                    onClick={handleDownloadProsody}
                    className="flex items-center justify-center bg-neutral-800 hover:bg-neutral-700 text-neutral-200 px-6 py-3 rounded-xl transition-colors font-bold self-end"
                  >
                    <Download className="w-5 h-5 mr-2" />
                    Download for Prosody Studio
                  </button>
                </div>
              ) : (
                <div className="w-full bg-neutral-950 border border-neutral-800 border-dashed rounded-2xl p-10 flex flex-col items-center justify-center text-center">
                  <BookOpen className="w-12 h-12 text-neutral-700 mb-4" />
                  <p className="text-neutral-500 font-medium max-w-sm">Click "Generate Script" to create an elite conversation script using your saved vocabulary.</p>
                </div>
              )}
            </div>

            <div className="bg-neutral-900 rounded-3xl p-5 md:p-10 border border-neutral-800 shadow-lg shadow-black/20">
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
                <div>
                  <h2 className="text-2xl font-bold text-yellow-400">Text Notes</h2>
                  <p className="text-neutral-400 mt-1">Copy this summary to paste into your documents.</p>
                </div>
                <button 
                  onClick={handleCopy}
                  className="flex items-center justify-center w-full md:w-auto bg-yellow-400 hover:bg-yellow-300 text-neutral-950 font-bold px-6 py-3 md:py-3 rounded-xl transition-colors whitespace-nowrap text-lg md:text-base"
                >
                  {copySuccess ? <Check className="w-5 h-5 mr-2" /> : <Copy className="w-5 h-5 mr-2" />}
                  {copySuccess ? 'Copied!' : 'Copy to Clipboard'}
                </button>
              </div>
              
              <textarea 
                readOnly
                value={generateExportText()}
                className="w-full h-[60vh] md:h-96 bg-neutral-950 border border-neutral-800 rounded-2xl p-5 text-neutral-300 font-mono text-sm md:text-base focus:outline-none resize-none custom-scrollbar"
              />
            </div>
          </div>
        )}

      </main>

      {/* Mobile Bottom Navigation */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 bg-neutral-950/80 backdrop-blur-md border-t border-neutral-800 z-40 pb-safe shadow-[0_-10px_40px_rgba(0,0,0,0.5)]">
        <nav className="flex justify-around p-2">
          <button 
            onClick={() => setActiveTab('tracker')}
            className={`flex flex-col items-center justify-center w-full py-2 rounded-xl text-[11px] font-medium transition-colors ${activeTab === 'tracker' ? 'text-yellow-400 bg-neutral-900' : 'text-neutral-500 hover:text-neutral-300'}`}
          >
            <BookOpen className="w-6 h-6 mb-1.5" />
            Tracker
          </button>
          <button 
            onClick={() => setActiveTab('speech')}
            className={`flex flex-col items-center justify-center w-full py-2 rounded-xl text-[11px] font-medium transition-colors ${activeTab === 'speech' ? 'text-yellow-400 bg-neutral-900' : 'text-neutral-500 hover:text-neutral-300'}`}
          >
            <Mic className="w-6 h-6 mb-1.5" />
            Speech Lab
          </button>
          <button 
            onClick={() => setActiveTab('practice')}
            className={`flex flex-col items-center justify-center w-full py-2 rounded-xl text-[11px] font-medium transition-colors ${activeTab === 'practice' ? 'text-yellow-400 bg-neutral-900' : 'text-neutral-500 hover:text-neutral-300'}`}
          >
            <Brain className="w-6 h-6 mb-1.5" />
            Practice
          </button>
          <button 
            onClick={() => setActiveTab('export')}
            className={`flex flex-col items-center justify-center w-full py-2 rounded-xl text-[11px] font-medium transition-colors ${activeTab === 'export' ? 'text-yellow-400 bg-neutral-900' : 'text-neutral-500 hover:text-neutral-300'}`}
          >
            <Download className="w-6 h-6 mb-1.5" />
            Export
          </button>
        </nav>
      </div>

      {/* Reset Confirm Modal */}
      {showResetConfirm && (
        <div
          className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4"
          onClick={() => setShowResetConfirm(false)}
        >
          <div
            className="bg-neutral-900 rounded-3xl border border-neutral-800 w-full max-w-md p-6 md:p-8 relative shadow-2xl animate-in fade-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-2xl font-bold text-red-500 mb-2">Reset Data?</h3>
            <p className="text-neutral-300 mb-6">
              Are you sure you want to delete all your saved phrases? This action cannot be undone, and all your progress will be lost. Consider exporting a backup first.
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                onClick={() => setShowResetConfirm(false)}
                className="flex-1 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 py-3 rounded-xl transition-colors font-medium"
              >
                Cancel
              </button>
              <button
                onClick={confirmReset}
                className="flex-1 bg-red-500 hover:bg-red-600 text-white py-3 rounded-xl transition-colors font-bold"
              >
                Yes, Delete All
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Why It Works Modal */}
      {showWhyItWorks && (
        <div
          className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-end md:items-center justify-center md:p-4"
          onClick={() => setShowWhyItWorks(false)}
        >
          <div
            className="bg-neutral-900 md:rounded-3xl rounded-t-3xl border-t md:border border-neutral-800 w-full max-w-2xl max-h-[90vh] md:max-h-[85vh] overflow-y-auto custom-scrollbar p-6 md:p-10 relative shadow-2xl animate-in slide-in-from-bottom-8 md:slide-in-from-bottom-4 duration-300"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-1.5 bg-neutral-800 rounded-full mx-auto mb-6 md:hidden" />
            
            <button
              onClick={() => setShowWhyItWorks(false)}
              className="absolute top-6 right-6 text-neutral-500 hover:text-yellow-400 transition-colors p-2 bg-neutral-950 rounded-full md:bg-transparent"
              aria-label="Close"
            >
              <X className="w-6 h-6 md:w-6 md:h-6" />
            </button>

            <div className="mb-8 pr-12">
              <span className="inline-flex items-center px-3 py-1.5 bg-neutral-950 text-yellow-400 rounded-full text-xs font-semibold uppercase tracking-wider border border-neutral-800 mb-4 shadow-sm">
                <Lightbulb className="w-3.5 h-3.5 mr-1.5" />
                The Method
              </span>
              <h2 className="text-2xl md:text-3xl font-bold text-white tracking-tight">Why It Works</h2>
              <p className="text-neutral-400 mt-3 text-sm md:text-base leading-relaxed">
                This approach is based on findings from cognitive science about how adults learn and retain language most effectively.
              </p>
            </div>

            <div className="space-y-4">
              {/* Principle 1 */}
              <div className="bg-neutral-950 rounded-2xl p-5 md:p-6 border border-neutral-800">
                <div className="flex items-center mb-4">
                  <div className="bg-neutral-900 p-2.5 rounded-xl border border-neutral-800 mr-4 shrink-0 shadow-sm">
                    <Users className="w-5 h-5 text-yellow-400" />
                  </div>
                  <h3 className="text-base md:text-lg font-bold text-neutral-100 leading-tight">Learn Language in Real Social Situations</h3>
                </div>
                <p className="text-neutral-400 text-sm md:text-base leading-relaxed mb-3">
                  Fluency is more than knowing vocabulary and grammar. It also involves understanding when, where, and with whom certain expressions should be used.
                </p>
                <p className="text-neutral-300 text-sm md:text-base leading-relaxed">
                  Instead of learning phrases in isolation, learners explore the social context behind them. This helps them understand levels of formality, indirectness, politeness, and tone.
                </p>
              </div>

              {/* Principle 2 */}
              <div className="bg-neutral-950 rounded-2xl p-5 md:p-6 border border-neutral-800">
                <div className="flex items-center mb-4">
                  <div className="bg-neutral-900 p-2.5 rounded-xl border border-neutral-800 mr-4 shrink-0 shadow-sm">
                    <Heart className="w-5 h-5 text-yellow-400" />
                  </div>
                  <h3 className="text-base md:text-lg font-bold text-neutral-100 leading-tight">Connect New Language to Personal Experience</h3>
                </div>
                <p className="text-neutral-400 text-sm md:text-base leading-relaxed mb-3">
                  People remember information better when it relates to their own lives.
                </p>
                <p className="text-neutral-300 text-sm md:text-base leading-relaxed">
                  Rather than practicing generic examples, learners use new vocabulary to talk about real experiences and memories, moving language from passive recognition into active use.
                </p>
              </div>

              {/* Principle 3 */}
              <div className="bg-neutral-950 rounded-2xl p-5 md:p-6 border border-neutral-800">
                <div className="flex items-center mb-4">
                  <div className="bg-neutral-900 p-2.5 rounded-xl border border-neutral-800 mr-4 shrink-0 shadow-sm">
                    <Lightbulb className="w-5 h-5 text-yellow-400" />
                  </div>
                  <h3 className="text-base md:text-lg font-bold text-neutral-100 leading-tight">Build Understanding, Not Memorization</h3>
                </div>
                <p className="text-neutral-400 text-sm md:text-base leading-relaxed mb-3">
                  Simply repeating a phrase many times may improve short-term recall, but it often doesn't lead to lasting fluency.
                </p>
                <p className="text-neutral-300 text-sm md:text-base leading-relaxed">
                  This approach encourages learners to think about how language works by analyzing differences in meaning, tone, and style.
                </p>
              </div>

              {/* Principle 4 */}
              <div className="bg-neutral-950 rounded-2xl p-5 md:p-6 border border-neutral-800">
                <div className="flex items-center mb-4">
                  <div className="bg-neutral-900 p-2.5 rounded-xl border border-neutral-800 mr-4 shrink-0 shadow-sm">
                    <Layers className="w-5 h-5 text-yellow-400" />
                  </div>
                  <h3 className="text-base md:text-lg font-bold text-neutral-100 leading-tight">Learn Patterns Across Multiple Contexts</h3>
                </div>
                <p className="text-neutral-400 text-sm md:text-base leading-relaxed mb-3">
                  Hearing a phrase from only one teacher or in only one situation limits learning.
                </p>
                <p className="text-neutral-300 text-sm md:text-base leading-relaxed">
                  To develop true fluency, learners need exposure to language across different speakers, accents, media sources, and real-world contexts.
                </p>
              </div>

              {/* Principle 5 */}
              <div className="bg-neutral-950 rounded-2xl p-5 md:p-6 border border-neutral-800">
                <div className="flex items-center mb-4">
                  <div className="bg-neutral-900 p-2.5 rounded-xl border border-neutral-800 mr-4 shrink-0 shadow-sm">
                    <Search className="w-5 h-5 text-yellow-400" />
                  </div>
                  <h3 className="text-base md:text-lg font-bold text-neutral-100 leading-tight">Encourage Active Discovery</h3>
                </div>
                <p className="text-neutral-400 text-sm md:text-base leading-relaxed mb-3">
                  Research shows that actively searching for examples strengthens learning.
                </p>
                <p className="text-neutral-300 text-sm md:text-base leading-relaxed">
                  Learners are encouraged to notice target phrases in podcasts, videos, and articles, building awareness of how language is actually used by proficient speakers.
                </p>
              </div>
            </div>

            {/* Closing: Long-Term Retention */}
            <div className="mt-6 bg-yellow-400/10 rounded-2xl p-5 md:p-6 border border-yellow-400/30">
              <div className="flex items-center mb-4">
                <div className="bg-neutral-950 p-2.5 rounded-xl border border-yellow-400/30 mr-4 shrink-0 shadow-sm">
                  <Target className="w-5 h-5 text-yellow-400" />
                </div>
                <h3 className="text-base md:text-lg font-bold text-yellow-400 leading-tight">Support Long-Term Retention</h3>
              </div>
              <p className="text-neutral-300 text-sm md:text-base leading-relaxed mb-3">
                The goal is not simply to remember vocabulary for a test or lesson. The goal is to make language readily available when it is needed in real conversations.
              </p>
              <p className="text-neutral-300 text-sm md:text-base leading-relaxed">
                By combining personal relevance, social context, pattern recognition, and active engagement, this method helps learners transform passive knowledge into practical, everyday fluency.
              </p>
            </div>
            
            {/* Extra padding at bottom for mobile to ensure scroll goes past the content */}
            <div className="h-8 md:h-0" />
          </div>
        </div>
      )}

      {/* Global Styles for Scrollbar inside the app */}
      <style dangerouslySetInnerHTML={{__html: `
        .custom-scrollbar::-webkit-scrollbar {
          width: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #3f3f46;
          border-radius: 8px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #facc15;
        }
        
        @supports (padding-bottom: env(safe-area-inset-bottom)) {
          .pb-safe {
            padding-bottom: env(safe-area-inset-bottom);
          }
        }
      `}} />
    </div>
  );
}
