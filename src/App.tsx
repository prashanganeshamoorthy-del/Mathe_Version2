/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useCallback, FormEvent, useRef } from 'react';
import confetti from 'canvas-confetti';
import { motion, AnimatePresence } from 'motion/react';
import { Trophy, RefreshCw, CheckCircle2, XCircle, Star, Clock, Timer, Calculator, Grid3X3, ArrowLeftRight, Shuffle, Home, Table, Home as HouseIcon, MoveHorizontal } from 'lucide-react';

type Operator = '+' | '-';

type ProblemType = 'equation' | 'number_wall' | 'comparison' | 'math_table' | 'number_house' | 'number_line';
type Category = 'equation' | 'number_wall' | 'comparison' | 'math_table' | 'number_house' | 'number_line' | 'mixed';

interface EquationProblem {
  type: 'equation';
  a: number;
  b: number;
  operator: Operator;
  answer: number;
  missingPart: 'a' | 'b' | 'answer';
}

interface NumberWallProblem {
  type: 'number_wall';
  values: number[];
  missingIndices: number[];
}

interface ComparisonProblem {
  type: 'comparison';
  a: number;
  b: number;
  answer: '<' | '>' | '=';
}

interface MathTableProblem {
  type: 'math_table';
  operator: Operator;
  topRow: number[];
  leftCol: number[];
}

interface NumberHouseProblem {
  type: 'number_house';
  roofNumber: number;
  rows: { left: number | null; right: number | null }[];
}

interface NumberLineProblem {
  type: 'number_line';
  min: number;
  max: number;
  points: { value: number; isMissing: boolean }[];
}

type Problem = EquationProblem | NumberWallProblem | ComparisonProblem | MathTableProblem | NumberHouseProblem | NumberLineProblem;

const formatTime = (ms: number) => {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
};

const playSound = (type: 'correct' | 'incorrect' | 'win') => {
  try {
    const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();

    const playTone = (freq: number, startTime: number, duration: number, oscType: OscillatorType = 'sine', vol = 0.1) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = oscType;
      osc.frequency.setValueAtTime(freq, startTime);
      
      gain.gain.setValueAtTime(0, startTime);
      gain.gain.linearRampToValueAtTime(vol, startTime + duration * 0.1);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      
      osc.start(startTime);
      osc.stop(startTime + duration);
    };

    const now = ctx.currentTime;

    if (type === 'correct') {
      // Happy chime: C5, E5, G5
      playTone(523.25, now, 0.15, 'sine', 0.1);
      playTone(659.25, now + 0.1, 0.15, 'sine', 0.1);
      playTone(783.99, now + 0.2, 0.3, 'sine', 0.1);

      // Praise Meera
      try {
        if ('speechSynthesis' in window) {
          // Cancel any ongoing speech
          window.speechSynthesis.cancel();
          const praises = [
            'Super gemacht!',
            'Toll!',
            'Klasse!',
            'Richtig!',
            'Spitze!'
          ];
          const randomPraise = praises[Math.floor(Math.random() * praises.length)];
          const utterance = new SpeechSynthesisUtterance(randomPraise);
          utterance.lang = 'de-DE';
          utterance.pitch = 1.4; // Friendly, encouraging pitch
          utterance.rate = 1.1;
          utterance.volume = 0.8;
          window.speechSynthesis.speak(utterance);
        }
      } catch (e) {
        console.error("Speech synthesis failed", e);
      }
    } else if (type === 'incorrect') {
      // Gentle boop: A3 -> G#3
      playTone(220.00, now, 0.2, 'triangle', 0.1);
      playTone(207.65, now + 0.15, 0.3, 'triangle', 0.1);
      
      // Speak "Oh nein! Schau genauer hin."
      try {
        if ('speechSynthesis' in window) {
          // Cancel any ongoing speech
          window.speechSynthesis.cancel();
          const utterance = new SpeechSynthesisUtterance('Oh nein! Schau genauer hin.');
          utterance.lang = 'de-DE';
          utterance.pitch = 1.5; // Higher pitch for a cute, friendly voice
          utterance.rate = 1.2;  // Slightly faster
          utterance.volume = 0.8;
          window.speechSynthesis.speak(utterance);
        }
      } catch (e) {
        console.error("Speech synthesis failed", e);
      }
    } else if (type === 'win') {
      // Fanfare
      const notes = [261.63, 329.63, 392.00, 523.25, 659.25, 783.99, 1046.50]; // C4, E4, G4, C5, E5, G5, C6
      notes.forEach((freq, i) => {
        playTone(freq, now + i * 0.1, 0.2, 'triangle', 0.1);
        playTone(freq * 1.01, now + i * 0.1, 0.2, 'sine', 0.05); // slight chorusing
      });
      // Final chord
      const chordTime = now + notes.length * 0.1;
      playTone(523.25, chordTime, 0.6, 'triangle', 0.1);
      playTone(659.25, chordTime, 0.6, 'triangle', 0.1);
      playTone(783.99, chordTime, 0.6, 'triangle', 0.1);
      playTone(1046.50, chordTime, 0.8, 'triangle', 0.1);
    }
  } catch (e) {
    console.error("Audio playback failed", e);
  }
};

export default function App() {
  const [category, setCategory] = useState<Category | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [userInputs, setUserInputs] = useState<Record<string, string>>({});
  const [score, setScore] = useState(0);
  const [feedback, setFeedback] = useState<'correct' | 'incorrect' | null>(null);
  const [streak, setStreak] = useState(0);
  const [showExplanation, setShowExplanation] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Timer states
  const [startTime, setStartTime] = useState<number>(Date.now());
  const [elapsedTime, setElapsedTime] = useState<number>(0);
  const [bestTimes, setBestTimes] = useState<Record<Category, number | null>>(() => {
    const saved = localStorage.getItem('bestTimes');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return { equation: null, number_wall: null, comparison: null, math_table: null, number_house: null, number_line: null, mixed: null, ...parsed };
      } catch (e) {
        return { equation: null, number_wall: null, comparison: null, math_table: null, number_house: null, number_line: null, mixed: null };
      }
    }
    return { equation: null, number_wall: null, comparison: null, math_table: null, number_house: null, number_line: null, mixed: null };
  });
  const [finalTime, setFinalTime] = useState<number>(0);

  const generateProblem = useCallback((currentCategory: Category) => {
    let typeToGenerate = currentCategory;
    if (typeToGenerate === 'mixed') {
      const rand = Math.random();
      if (rand < 0.16) typeToGenerate = 'equation';
      else if (rand < 0.33) typeToGenerate = 'number_wall';
      else if (rand < 0.5) typeToGenerate = 'comparison';
      else if (rand < 0.66) typeToGenerate = 'math_table';
      else if (rand < 0.83) typeToGenerate = 'number_house';
      else typeToGenerate = 'number_line';
    }

    if (typeToGenerate === 'equation') {
      const operator: Operator = Math.random() > 0.5 ? '+' : '-';
      let a, b, answer;

      if (operator === '+') {
        answer = Math.floor(Math.random() * 21); // 0 to 20
        a = Math.floor(Math.random() * (answer + 1));
        b = answer - a;
      } else {
        a = Math.floor(Math.random() * 21); // 0 to 20
        b = Math.floor(Math.random() * (a + 1));
        answer = a - b;
      }

      const rand = Math.random();
      let missingPart: 'a' | 'b' | 'answer' = 'answer';
      if (rand < 0.25) missingPart = 'a';
      else if (rand < 0.5) missingPart = 'b';

      setProblem({ type: 'equation', a, b, operator, answer, missingPart });
    } else if (typeToGenerate === 'number_wall') {
      const v1 = Math.floor(Math.random() * 7); // 0 to 6
      const maxV0V2 = 20 - 2 * v1;
      const v0 = Math.floor(Math.random() * (maxV0V2 + 1));
      const v2 = Math.floor(Math.random() * (maxV0V2 - v0 + 1));
      const v3 = v0 + v1;
      const v4 = v1 + v2;
      const v5 = v3 + v4;

      const patterns = [
        [3, 4, 5], // Given bottom row
        [0, 2, 5], // Given middle row and bottom middle
        [1, 4, 5], // Given bottom left, bottom right, middle left
        [0, 1, 4], // Given top, middle left, bottom right
        [1, 2, 3], // Given top, middle right, bottom left
        [0, 2, 4]  // Given top, middle left, bottom middle
      ];
      const missingIndices = patterns[Math.floor(Math.random() * patterns.length)];

      setProblem({
        type: 'number_wall',
        values: [v0, v1, v2, v3, v4, v5],
        missingIndices
      });
    } else if (typeToGenerate === 'comparison') {
      const a = Math.floor(Math.random() * 21);
      let b = Math.floor(Math.random() * 21);
      
      // Make equal slightly more likely than pure random (1/21 chance)
      if (Math.random() < 0.15) {
        b = a;
      }

      let answer: '<' | '>' | '=';
      if (a < b) answer = '<';
      else if (a > b) answer = '>';
      else answer = '=';

      setProblem({ type: 'comparison', a, b, answer });
    } else if (typeToGenerate === 'math_table') {
      const operator: Operator = Math.random() > 0.5 ? '+' : '-';
      const cols = 3;
      const rows = 2;
      
      let topRow: number[] = [];
      let leftCol: number[] = [];
      
      if (operator === '+') {
        for (let i = 0; i < rows; i++) leftCol.push(Math.floor(Math.random() * 11));
        for (let i = 0; i < cols; i++) topRow.push(Math.floor(Math.random() * 11));
      } else {
        for (let i = 0; i < rows; i++) leftCol.push(Math.floor(Math.random() * 16) + 5);
        const minLeft = Math.min(...leftCol);
        for (let i = 0; i < cols; i++) topRow.push(Math.floor(Math.random() * (minLeft + 1)));
      }
      
      setProblem({ type: 'math_table', operator, topRow, leftCol });
    } else if (typeToGenerate === 'number_house') {
      const roofNumber = Math.floor(Math.random() * 16) + 5; // 5 to 20
      const numRows = 5;
      const rows: { left: number | null; right: number | null }[] = [];
      
      for (let i = 0; i < numRows; i++) {
        const left = Math.floor(Math.random() * (roofNumber + 1));
        const right = roofNumber - left;
        
        // Randomly hide left or right
        if (Math.random() > 0.5) {
          rows.push({ left, right: null });
        } else {
          rows.push({ left: null, right });
        }
      }
      
      setProblem({ type: 'number_house', roofNumber, rows });
    } else if (typeToGenerate === 'number_line') {
      const min = 0;
      const max = 20;
      const numPoints = Math.floor(Math.random() * 3) + 4; // 4 to 6 points
      
      const values = new Set<number>();
      while (values.size < numPoints) {
        values.add(Math.floor(Math.random() * (max - min + 1)) + min);
      }
      
      const sortedValues = Array.from(values).sort((a, b) => a - b);
      
      const points = sortedValues.map(val => ({
        value: val,
        isMissing: Math.random() > 0.4
      }));
      
      if (points.every(p => p.isMissing)) points[0].isMissing = false;
      if (points.every(p => !p.isMissing)) points[1].isMissing = true;

      setProblem({ type: 'number_line', min, max, points });
    }

    setUserInputs({});
    setFeedback(null);
    setShowExplanation(false);
  }, []);

  const startGame = (cat: Category) => {
    setCategory(cat);
    setStreak(0);
    setScore(0);
    setStartTime(Date.now());
    setElapsedTime(0);
    generateProblem(cat);
  };

  const handleRestart = useCallback(() => {
    if (!category) return;
    setStreak(0);
    setScore(0);
    setStartTime(Date.now());
    setElapsedTime(0);
    generateProblem(category);
  }, [category, generateProblem]);

  useEffect(() => {
    let interval: number;
    if (streak < 10 && category) {
      interval = window.setInterval(() => {
        setElapsedTime(Date.now() - startTime);
      }, 100);
    }
    return () => clearInterval(interval);
  }, [streak, startTime, category]);

  useEffect(() => {
    if (streak >= 10) {
      const duration = 3000;
      const end = Date.now() + duration;

      const frame = () => {
        confetti({
          particleCount: 5,
          angle: 60,
          spread: 55,
          origin: { x: 0 },
          colors: ['#FF6B6B', '#4ECDC4', '#FFE66D', '#1A535C', '#FF9F1C']
        });
        confetti({
          particleCount: 5,
          angle: 120,
          spread: 55,
          origin: { x: 1 },
          colors: ['#FF6B6B', '#4ECDC4', '#FFE66D', '#1A535C', '#FF9F1C']
        });

        if (Date.now() < end) {
          requestAnimationFrame(frame);
        }
      };
      frame();
    }
  }, [streak]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!problem) return;

    let isCorrect = false;
    let isComplete = false;

    if (problem.type === 'equation') {
      const numericInput = parseInt(userInputs['eq'] || '');
      if (isNaN(numericInput)) return;
      isComplete = true;
      if (problem.missingPart === 'a' && numericInput === problem.a) isCorrect = true;
      if (problem.missingPart === 'b' && numericInput === problem.b) isCorrect = true;
      if (problem.missingPart === 'answer' && numericInput === problem.answer) isCorrect = true;
    } else if (problem.type === 'number_wall') {
      isComplete = problem.missingIndices.every(idx => userInputs[idx.toString()] !== undefined && userInputs[idx.toString()] !== '');
      if (!isComplete) return;

      isCorrect = problem.missingIndices.every(idx => {
        return parseInt(userInputs[idx.toString()] || '') === problem.values[idx];
      });
    } else if (problem.type === 'comparison') {
      isComplete = userInputs['comp'] !== undefined;
      if (!isComplete) return;
      isCorrect = userInputs['comp'] === problem.answer;
    } else if (problem.type === 'math_table') {
      isComplete = true;
      isCorrect = true;
      for (let r = 0; r < problem.leftCol.length; r++) {
        for (let c = 0; c < problem.topRow.length; c++) {
          const key = `table_${r}_${c}`;
          const val = userInputs[key];
          if (val === undefined || val === '') {
            isComplete = false;
            break;
          }
          const numVal = parseInt(val);
          const expected = problem.operator === '+' 
            ? problem.leftCol[r] + problem.topRow[c]
            : problem.leftCol[r] - problem.topRow[c];
            
          if (numVal !== expected) {
            isCorrect = false;
          }
        }
      }
    } else if (problem.type === 'number_house') {
      isComplete = true;
      isCorrect = true;
      for (let i = 0; i < problem.rows.length; i++) {
        const isLeftMissing = problem.rows[i].left === null;
        const key = `house_${i}_${isLeftMissing ? 'left' : 'right'}`;
        const val = userInputs[key];
        
        if (val === undefined || val === '') {
          isComplete = false;
          break;
        }
        
        const numVal = parseInt(val);
        const givenVal = isLeftMissing ? problem.rows[i].right! : problem.rows[i].left!;
        
        if (numVal + givenVal !== problem.roofNumber) {
          isCorrect = false;
        }
      }
    } else if (problem.type === 'number_line') {
      isComplete = true;
      isCorrect = true;
      problem.points.forEach((p, i) => {
        if (p.isMissing) {
          const val = userInputs[`line_${i}`];
          if (val === undefined || val === '') {
            isComplete = false;
          } else if (parseInt(val) !== p.value) {
            isCorrect = false;
          }
        }
      });
    }

    if (!isComplete) return;

    if (isCorrect) {
      const newStreak = streak + 1;
      if (newStreak >= 10) {
        playSound('win');
        const timeTaken = Date.now() - startTime;
        setFinalTime(timeTaken);
        if (category) {
          const currentBest = bestTimes[category];
          if (currentBest === null || timeTaken < currentBest) {
            const newBestTimes = { ...bestTimes, [category]: timeTaken };
            setBestTimes(newBestTimes);
            localStorage.setItem('bestTimes', JSON.stringify(newBestTimes));
          }
        }
      } else {
        playSound('correct');
      }

      setFeedback('correct');
      setScore(prev => prev + 1);
      setStreak(newStreak);
      setShowExplanation(false);
      
      confetti({
        particleCount: 100,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#FF6B6B', '#4ECDC4', '#FFE66D', '#1A535C', '#FF9F1C']
      });

      setTimeout(() => {
        if (category) generateProblem(category);
      }, 1500);
    } else {
      playSound('incorrect');
      setFeedback('incorrect');
      setStreak(0);
      setShowExplanation(true);
    }
  };

  const closeExplanation = useCallback(() => {
    setShowExplanation(false);
    setFeedback(null);
    setUserInputs({});
  }, []);

  useEffect(() => {
    if (showExplanation) {
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Enter') {
          closeExplanation();
        }
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    } else {
      // Focus input when explanation closes or on initial load
      setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
    }
  }, [showExplanation, closeExplanation]);

  if (!category) {
    return (
      <div className="min-h-screen bg-[#F0F7FF] font-sans flex flex-col items-center justify-center p-4">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md bg-white rounded-[40px] shadow-2xl p-8 relative z-10 border-8 border-white flex flex-col items-center"
        >
          <h1 className="text-4xl font-black text-blue-800 mb-8 text-center">Was möchtest du üben?</h1>
          
          <div className="flex flex-col gap-4 w-full">
            {[
              { id: 'equation', label: 'Plus & Minus', icon: <Calculator size={28} />, color: 'bg-blue-500 hover:bg-blue-600' },
              { id: 'number_wall', label: 'Zahlenmauern', icon: <Grid3X3 size={28} />, color: 'bg-orange-500 hover:bg-orange-600' },
              { id: 'comparison', label: 'Größer / Kleiner', icon: <ArrowLeftRight size={28} />, color: 'bg-green-500 hover:bg-green-600' },
              { id: 'math_table', label: 'Rechentabellen', icon: <Table size={28} />, color: 'bg-pink-500 hover:bg-pink-600' },
              { id: 'number_house', label: 'Zahlenhäuser', icon: <HouseIcon size={28} />, color: 'bg-teal-500 hover:bg-teal-600' },
              { id: 'number_line', label: 'Zahlenleiste', icon: <MoveHorizontal size={28} />, color: 'bg-indigo-500 hover:bg-indigo-600' },
              { id: 'mixed', label: 'Alles gemischt', icon: <Shuffle size={28} />, color: 'bg-purple-500 hover:bg-purple-600' }
            ].map((cat) => (
              <button
                key={cat.id}
                onClick={() => startGame(cat.id as Category)}
                className={`w-full ${cat.color} text-white p-4 rounded-2xl flex items-center gap-4 transition-transform active:scale-95 shadow-lg`}
              >
                <div className="bg-white/20 p-3 rounded-xl">
                  {cat.icon}
                </div>
                <div className="flex flex-col items-start flex-1">
                  <span className="text-xl font-bold">{cat.label}</span>
                  {bestTimes[cat.id as Category] !== null && (
                    <span className="text-sm font-medium text-white/80 flex items-center gap-1">
                      <Timer size={14} /> Beste Zeit: {formatTime(bestTimes[cat.id as Category]!)}
                    </span>
                  )}
                </div>
              </button>
            ))}
          </div>
        </motion.div>
      </div>
    );
  }

  if (!problem) return null;

  if (streak >= 10) {
    return (
      <div className="min-h-screen bg-[#F0F7FF] font-sans flex flex-col items-center justify-center p-4 overflow-hidden relative">
        {/* Jumping Bunnies */}
        {[...Array(8)].map((_, i) => (
          <motion.div
            key={i}
            className="absolute text-6xl md:text-8xl z-0"
            style={{ bottom: '-100px', left: `${5 + i * 12}%` }}
            animate={{ 
              y: [0, -400 - Math.random() * 300, 0],
              rotate: [0, i % 2 === 0 ? 20 : -20, 0]
            }}
            transition={{ 
              duration: 1.5 + Math.random(), 
              repeat: Infinity, 
              ease: "easeInOut",
              delay: Math.random() * 2
            }}
          >
            🐰
          </motion.div>
        ))}

        <motion.div 
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="w-full max-w-md bg-white rounded-[40px] shadow-2xl p-12 relative z-10 border-8 border-white flex flex-col items-center text-center gap-6"
        >
          <motion.div
            animate={{ rotate: [0, 10, -10, 10, 0] }}
            transition={{ repeat: Infinity, duration: 2 }}
          >
            <Trophy className="text-yellow-500" size={100} />
          </motion.div>
          <h1 className="text-5xl font-black text-slate-800">Du hast gewonnen!</h1>
          <p className="text-xl text-slate-600 font-medium">
            Herzlichen Glückwunsch! Du hast alle 10 Sterne gesammelt.
          </p>
          
          <div className="flex flex-col gap-2 bg-blue-50 p-4 rounded-2xl w-full">
            <div className="flex justify-between items-center text-lg font-bold text-blue-800">
              <span className="flex items-center gap-2"><Clock size={20} /> Deine Zeit:</span>
              <span>{formatTime(finalTime)}</span>
            </div>
            {bestTimes[category] !== null && (
              <div className="flex justify-between items-center text-sm font-bold text-blue-600">
                <span className="flex items-center gap-2"><Timer size={16} /> Beste Zeit:</span>
                <span>{formatTime(bestTimes[category]!)}</span>
              </div>
            )}
          </div>

          <div className="flex gap-4 mt-4 w-full">
            <button 
              onClick={() => setCategory(null)}
              className="flex-1 py-4 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold rounded-full text-lg transition-all shadow-md flex items-center justify-center gap-2"
            >
              <Home size={20} /> Menü
            </button>
            <button 
              onClick={() => {
                setStreak(0);
                setScore(0);
                setStartTime(Date.now());
                setElapsedTime(0);
                generateProblem(category);
              }}
              className="flex-1 py-4 bg-blue-500 hover:bg-blue-600 text-white font-bold rounded-full text-lg transition-all shadow-lg hover:shadow-xl hover:-translate-y-1"
            >
              Nochmal
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  const renderInput = () => (
    <div className="relative">
      <input
        ref={inputRef}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        maxLength={2}
        value={userInputs['eq'] || ''}
        onChange={(e) => {
          const val = e.target.value.replace(/[^0-9]/g, '');
          if (val.length <= 2) setUserInputs(prev => ({ ...prev, eq: val }));
        }}
        placeholder="?"
        autoFocus
        disabled={showExplanation}
        className={`w-24 md:w-32 text-center py-2 md:py-4 bg-slate-50 rounded-3xl border-4 transition-all outline-none
          ${feedback === 'correct' ? 'border-green-400 bg-green-50 text-green-600' : 
            feedback === 'incorrect' ? 'border-red-400 bg-red-50 text-red-600 animate-shake' : 
            'border-slate-100 focus:border-blue-400 focus:bg-white text-slate-700'}`}
      />
      <AnimatePresence>
        {feedback === 'correct' && (
          <motion.div 
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            className="absolute -right-4 -top-4 bg-green-500 text-white p-2 rounded-full shadow-lg"
          >
            <CheckCircle2 size={32} />
          </motion.div>
        )}
        {feedback === 'incorrect' && (
          <motion.div 
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            className="absolute -right-4 -top-4 bg-red-500 text-white p-2 rounded-full shadow-lg"
          >
            <XCircle size={32} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );

  const renderWallBlock = (index: number) => {
    if (problem.type !== 'number_wall') return null;
    const isMissing = problem.missingIndices.includes(index);
    
    const baseClasses = "w-20 h-12 md:w-24 md:h-16 border-2 border-slate-800 flex items-center justify-center text-2xl md:text-3xl font-bold mx-[1px]";
    
    if (isMissing) {
      const isFirstMissing = problem.missingIndices[0] === index;
      return (
        <input
          ref={isFirstMissing ? inputRef : undefined}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={2}
          value={userInputs[index.toString()] || ''}
          onChange={(e) => {
            const val = e.target.value.replace(/[^0-9]/g, '');
            if (val.length <= 2) setUserInputs(prev => ({ ...prev, [index.toString()]: val }));
          }}
          disabled={showExplanation}
          autoFocus={isFirstMissing}
          className={`${baseClasses} text-center bg-blue-50 outline-none focus:bg-blue-100 focus:border-blue-500 transition-colors
            ${feedback === 'correct' ? 'bg-green-100 text-green-700' : 
              feedback === 'incorrect' ? 'bg-red-100 text-red-700 animate-shake' : 'text-blue-700'}`}
        />
      );
    } else {
      return (
        <div className={`${baseClasses} bg-white text-slate-800`}>
          {problem.values[index]}
        </div>
      );
    }
  };

  return (
    <div className="min-h-screen bg-[#F0F7FF] font-sans flex flex-col items-center justify-center p-4 overflow-hidden">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md bg-white rounded-[40px] shadow-2xl p-8 relative z-10 border-8 border-white"
      >
        {/* Header / Score */}
        <div className="flex flex-col gap-6 mb-12">
          <div className="flex justify-between items-center">
            <button 
              onClick={() => setCategory(null)}
              className="flex items-center justify-center w-12 h-12 bg-slate-100 hover:bg-slate-200 rounded-full transition-colors text-slate-600"
              title="Zum Menü"
            >
              <Home size={24} />
            </button>

            <div className="flex items-center gap-2 bg-yellow-100 px-4 py-2 rounded-full border-2 border-yellow-200">
              <Trophy className="text-yellow-600" size={24} />
              <span className="font-bold text-yellow-800 text-xl">{score}</span>
            </div>
            
            <div className="flex items-center gap-2 bg-blue-100 px-4 py-2 rounded-full border-2 border-blue-200">
              <Clock className="text-blue-600" size={20} />
              <span className="font-bold text-blue-800 text-lg font-mono w-12 text-center">{formatTime(elapsedTime)}</span>
            </div>

            <button 
              onClick={handleRestart}
              className="flex items-center justify-center w-12 h-12 bg-slate-100 hover:bg-slate-200 rounded-full transition-colors text-slate-600"
              title="Neustarten"
            >
              <RefreshCw size={24} />
            </button>
          </div>
          
          <div className="flex flex-wrap gap-1 justify-center">
            {[...Array(10)].map((_, i) => (
              <Star 
                key={i} 
                size={20} 
                className={i < streak ? "text-orange-400 fill-orange-400" : "text-gray-200"} 
              />
            ))}
          </div>
        </div>

        {/* Problem Display */}
        <div className="flex flex-col items-center gap-8 mb-12">
          <form onSubmit={handleSubmit} className="flex flex-col items-center justify-center w-full">
            
            {problem.type === 'equation' && (
              <div className="flex flex-wrap items-center justify-center gap-4 md:gap-6 text-6xl md:text-7xl font-black text-slate-800 w-full">
                {problem.missingPart === 'a' ? renderInput() : (
                  <motion.span key={`a-${problem.a}`} initial={{ scale: 0.8 }} animate={{ scale: 1 }}>
                    {problem.a}
                  </motion.span>
                )}

                <span className="text-blue-500">{problem.operator}</span>

                {problem.missingPart === 'b' ? renderInput() : (
                  <motion.span key={`b-${problem.b}`} initial={{ scale: 0.8 }} animate={{ scale: 1 }}>
                    {problem.b}
                  </motion.span>
                )}

                <span className="text-slate-300">=</span>

                {problem.missingPart === 'answer' ? renderInput() : (
                  <motion.span key={`ans-${problem.answer}`} initial={{ scale: 0.8 }} animate={{ scale: 1 }}>
                    {problem.answer}
                  </motion.span>
                )}
              </div>
            )}

            {problem.type === 'number_wall' && (
              <div className="flex flex-col items-center">
                <div className="flex justify-center z-30 relative">
                  {renderWallBlock(5)}
                </div>
                <div className="flex justify-center z-20 relative -mt-[2px]">
                  {renderWallBlock(3)}
                  {renderWallBlock(4)}
                </div>
                <div className="flex justify-center z-10 relative -mt-[2px]">
                  {renderWallBlock(0)}
                  {renderWallBlock(1)}
                  {renderWallBlock(2)}
                </div>
              </div>
            )}

            {problem.type === 'comparison' && (
              <div className="flex flex-col items-center gap-8 w-full">
                <div className="flex items-center justify-center gap-6 text-6xl md:text-7xl font-black text-slate-800">
                  <span>{problem.a}</span>
                  <div className={`w-20 h-20 md:w-24 md:h-24 rounded-full border-4 flex items-center justify-center text-5xl transition-all
                    ${userInputs['comp'] ? 'border-blue-400 bg-blue-50 text-blue-600' : 'border-slate-200 bg-slate-50 text-slate-400'}
                    ${feedback === 'correct' ? 'border-green-400 bg-green-50 text-green-600' : ''}
                    ${feedback === 'incorrect' ? 'border-red-400 bg-red-50 text-red-600 animate-shake' : ''}
                  `}>
                    {userInputs['comp'] || '?'}
                  </div>
                  <span>{problem.b}</span>
                </div>
                
                <div className="flex gap-4">
                  {['<', '=', '>'].map(sign => (
                    <button
                      key={sign}
                      type="button"
                      onClick={() => setUserInputs({ comp: sign })}
                      disabled={showExplanation}
                      className={`w-16 h-16 md:w-20 md:h-20 text-4xl font-bold rounded-2xl border-b-4 active:border-b-0 active:translate-y-1 transition-all flex items-center justify-center
                        ${userInputs['comp'] === sign 
                          ? 'bg-blue-500 border-blue-600 text-white' 
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}`}
                    >
                      {sign}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {problem.type === 'math_table' && (
              <div className="flex flex-col items-center gap-4 w-full overflow-x-auto pb-4">
                <table className="border-collapse border-4 border-slate-800 bg-white shadow-lg">
                  <tbody>
                    <tr>
                      <td className="border-4 border-slate-800 p-2 md:p-4 text-center font-black text-3xl md:text-4xl text-blue-500 bg-slate-100">
                        {problem.operator}
                      </td>
                      {problem.topRow.map((num, c) => (
                        <td key={`top-${c}`} className="border-4 border-slate-800 p-2 md:p-4 text-center font-bold text-2xl md:text-3xl text-slate-800 bg-slate-50 min-w-[60px] md:min-w-[80px]">
                          {num}
                        </td>
                      ))}
                    </tr>
                    {problem.leftCol.map((leftNum, r) => (
                      <tr key={`row-${r}`}>
                        <td className="border-4 border-slate-800 p-2 md:p-4 text-center font-bold text-2xl md:text-3xl text-slate-800 bg-slate-50">
                          {leftNum}
                        </td>
                        {problem.topRow.map((topNum, c) => {
                          const key = `table_${r}_${c}`;
                          const isFirst = r === 0 && c === 0;
                          return (
                            <td key={key} className="border-4 border-slate-800 p-1 md:p-2">
                              <input
                                ref={isFirst ? inputRef : undefined}
                                type="text"
                                inputMode="numeric"
                                pattern="[0-9]*"
                                maxLength={2}
                                value={userInputs[key] || ''}
                                onChange={(e) => {
                                  const val = e.target.value.replace(/[^0-9]/g, '');
                                  if (val.length <= 2) setUserInputs(prev => ({ ...prev, [key]: val }));
                                }}
                                disabled={showExplanation}
                                className={`w-full h-12 md:h-16 text-center text-2xl md:text-3xl font-bold outline-none focus:bg-blue-50 transition-colors
                                  ${feedback === 'correct' ? 'bg-green-100 text-green-700' : 
                                    feedback === 'incorrect' ? 'bg-red-100 text-red-700 animate-shake' : 'text-blue-700'}`}
                              />
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {problem.type === 'number_house' && (
              <div className="flex flex-col items-center w-full max-w-[280px] mx-auto">
                {/* Roof */}
                <div className="relative w-full h-32 mb-1">
                  <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full">
                    <polygon points="50,0 0,100 100,100" fill="white" stroke="#1e293b" strokeWidth="2" />
                  </svg>
                  <div className="absolute inset-0 flex items-end justify-center pb-4">
                    <span className="text-4xl font-black text-slate-800">{problem.roofNumber}</span>
                  </div>
                </div>
                
                {/* Floors */}
                <div className="w-full border-2 border-slate-800 bg-white">
                  {problem.rows.map((row, i) => {
                    const isLeftMissing = row.left === null;
                    const key = `house_${i}_${isLeftMissing ? 'left' : 'right'}`;
                    
                    return (
                      <div key={i} className="flex border-b-2 border-slate-800 last:border-b-0">
                        <div className="flex-1 border-r-2 border-slate-800 p-2 flex items-center justify-center h-16">
                          {isLeftMissing ? (
                            <input
                              ref={i === 0 ? inputRef : undefined}
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              maxLength={2}
                              value={userInputs[key] || ''}
                              onChange={(e) => {
                                const val = e.target.value.replace(/[^0-9]/g, '');
                                if (val.length <= 2) setUserInputs(prev => ({ ...prev, [key]: val }));
                              }}
                              disabled={showExplanation}
                              className={`w-full h-full text-center text-2xl font-bold outline-none focus:bg-blue-50 transition-colors
                                ${feedback === 'correct' ? 'bg-green-100 text-green-700' : 
                                  feedback === 'incorrect' ? 'bg-red-100 text-red-700 animate-shake' : 'text-blue-700'}`}
                            />
                          ) : (
                            <span className="text-2xl font-bold text-slate-800">{row.left}</span>
                          )}
                        </div>
                        <div className="flex-1 p-2 flex items-center justify-center h-16">
                          {!isLeftMissing ? (
                            <input
                              ref={i === 0 ? inputRef : undefined}
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              maxLength={2}
                              value={userInputs[key] || ''}
                              onChange={(e) => {
                                const val = e.target.value.replace(/[^0-9]/g, '');
                                if (val.length <= 2) setUserInputs(prev => ({ ...prev, [key]: val }));
                              }}
                              disabled={showExplanation}
                              className={`w-full h-full text-center text-2xl font-bold outline-none focus:bg-blue-50 transition-colors
                                ${feedback === 'correct' ? 'bg-green-100 text-green-700' : 
                                  feedback === 'incorrect' ? 'bg-red-100 text-red-700 animate-shake' : 'text-blue-700'}`}
                            />
                          ) : (
                            <span className="text-2xl font-bold text-slate-800">{row.right}</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {problem.type === 'number_line' && (
              <div className="flex flex-col items-center w-full py-8">
                <div className="relative w-full h-48 md:h-56">
                  <svg className="absolute inset-0 w-full h-full" preserveAspectRatio="none">
                    {/* Main line */}
                    <line x1="5%" y1="75%" x2="95%" y2="75%" stroke="#1e293b" strokeWidth="2" />
                    
                    {/* Ticks */}
                    {Array.from({ length: problem.max - problem.min + 1 }).map((_, i) => {
                      const val = problem.min + i;
                      const x = 5 + (i / (problem.max - problem.min)) * 90;
                      const isMajor = val % 10 === 0;
                      const isMedium = val % 5 === 0 && !isMajor;
                      const tickHeight = isMajor ? 20 : isMedium ? 15 : 10;
                      return (
                        <line 
                          key={`tick-${val}`}
                          x1={`${x}%`} y1="75%" 
                          x2={`${x}%`} y2={`calc(75% - ${tickHeight}px)`} 
                          stroke="#1e293b" strokeWidth={isMajor ? 2 : 1} 
                        />
                      );
                    })}

                    {/* Connecting lines */}
                    {problem.points.map((p, i) => {
                      const x = 5 + ((p.value - problem.min) / (problem.max - problem.min)) * 90;
                      const boxX = 10 + (i / Math.max(1, problem.points.length - 1)) * 80;
                      
                      return (
                        <line
                          key={`conn-${i}`}
                          x1={`${boxX}%`} y1="40%"
                          x2={`${x}%`} y2="75%"
                          stroke="#64748b"
                          strokeWidth="1.5"
                          strokeDasharray="4 4"
                        />
                      );
                    })}
                  </svg>

                  {/* Boxes */}
                  {problem.points.map((p, i) => {
                    const boxX = 10 + (i / Math.max(1, problem.points.length - 1)) * 80;
                    const isMissing = p.isMissing;
                    const key = `line_${i}`;
                    const firstMissingIndex = problem.points.findIndex(pt => pt.isMissing);
                    
                    return (
                      <div 
                        key={`box-${i}`}
                        className="absolute top-[25%] -translate-x-1/2 -translate-y-1/2 w-16 h-12 md:w-20 md:h-14 bg-white border-2 border-slate-800 flex items-center justify-center shadow-sm"
                        style={{ left: `${boxX}%` }}
                      >
                        {isMissing ? (
                          <input
                            ref={i === firstMissingIndex ? inputRef : undefined}
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            maxLength={2}
                            value={userInputs[key] || ''}
                            onChange={(e) => {
                              const val = e.target.value.replace(/[^0-9]/g, '');
                              if (val.length <= 2) setUserInputs(prev => ({ ...prev, [key]: val }));
                            }}
                            disabled={showExplanation}
                            className={`w-full h-full text-center text-xl md:text-2xl font-bold outline-none focus:bg-blue-50 transition-colors
                              ${feedback === 'correct' ? 'bg-green-100 text-green-700' : 
                                feedback === 'incorrect' ? 'bg-red-100 text-red-700 animate-shake' : 'text-blue-700'}`}
                          />
                        ) : (
                          <span className="text-xl md:text-2xl font-bold text-slate-800">{p.value}</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Hidden submit button to allow Enter key submission */}
            <button type="submit" className="hidden">Prüfen</button>
          </form>
        </div>

        {/* Keypad or Submit Button */}
        <button
          onClick={handleSubmit}
          disabled={Object.keys(userInputs).length === 0 || feedback !== null}
          className="w-full py-5 bg-blue-500 hover:bg-blue-600 disabled:bg-slate-200 text-white text-2xl font-bold rounded-3xl shadow-lg shadow-blue-200 transition-all active:scale-95"
        >
          Prüfen!
        </button>
      </motion.div>

      <div className="mt-8 text-slate-400 font-medium text-center">
        Tippe die richtige Zahl ein und drücke Enter oder Prüfen!
      </div>

      <AnimatePresence>
        {showExplanation && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm"
            onClick={closeExplanation}
          >
            <motion.div
              initial={{ scale: 0.8, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.8, opacity: 0, y: 20 }}
              className="w-full max-w-md bg-white rounded-[40px] shadow-2xl p-8 border-8 border-blue-200 flex flex-col items-center gap-6"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-2xl font-black text-blue-800 text-center">Lass uns zusammen zählen:</h3>
              
              {problem.type === 'equation' && problem.operator === '+' && (
                <div className="flex flex-col items-center gap-4 w-full">
                  <div className="flex flex-wrap justify-center items-center gap-2 text-3xl w-full">
                    <div className="flex flex-wrap gap-1 justify-center bg-slate-50 p-3 rounded-2xl border-2 border-slate-100 min-w-[60px] max-w-[140px]">
                      {Array.from({length: problem.a}).map((_, i) => <span key={`a-${i}`}>🍎</span>)}
                      {problem.a === 0 && <span className="text-slate-300 text-lg flex items-center">0</span>}
                    </div>
                    <span className="font-bold text-blue-400 flex items-center">+</span>
                    <div className="flex flex-wrap gap-1 justify-center bg-slate-50 p-3 rounded-2xl border-2 border-slate-100 min-w-[60px] max-w-[140px]">
                      {Array.from({length: problem.b}).map((_, i) => <span key={`b-${i}`}>🍏</span>)}
                      {problem.b === 0 && <span className="text-slate-300 text-lg flex items-center">0</span>}
                    </div>
                  </div>
                  <span className="font-bold text-blue-400 text-3xl">=</span>
                  <div className="flex flex-wrap gap-1 justify-center bg-slate-50 p-3 rounded-2xl border-2 border-slate-100 max-w-[240px] text-3xl">
                    {Array.from({length: problem.answer}).map((_, i) => <span key={`ans-${i}`}>{i < problem.a ? '🍎' : '🍏'}</span>)}
                    {problem.answer === 0 && <span className="text-slate-300 text-lg flex items-center">0</span>}
                  </div>
                  <p className="text-slate-600 font-medium text-center text-lg mt-2">
                    {problem.a} {problem.a === 1 ? 'Apfel' : 'Äpfel'} und {problem.b} {problem.b === 1 ? 'Apfel' : 'Äpfel'} <br/>
                    sind zusammen <strong className="text-blue-600">{problem.answer} Äpfel</strong>!
                  </p>
                </div>
              )}

              {problem.type === 'equation' && problem.operator === '-' && (
                <div className="flex flex-col items-center gap-4 w-full">
                  <div className="flex flex-wrap justify-center gap-2 text-3xl bg-slate-50 p-4 rounded-2xl border-2 border-slate-100 max-w-[280px]">
                    {Array.from({length: problem.answer}).map((_, i) => (
                      <span key={`ans-${i}`}>🍎</span>
                    ))}
                    {Array.from({length: problem.b}).map((_, i) => (
                      <span key={`b-${i}`} className="relative inline-block">
                        <span className="opacity-40">🍎</span>
                        <span className="absolute inset-0 flex items-center justify-center text-red-500 font-bold text-4xl leading-none">×</span>
                      </span>
                    ))}
                    {problem.a === 0 && <span className="text-slate-300 text-lg flex items-center">0</span>}
                  </div>
                  <p className="text-slate-600 font-medium text-center text-lg mt-2">
                    Wir hatten {problem.a} Äpfel. <br/>
                    {problem.b} {problem.b === 1 ? 'Apfel wird' : 'Äpfel werden'} weggenommen. <br/>
                    Es {problem.answer === 1 ? 'bleibt' : 'bleiben'} <strong className="text-blue-600">{problem.answer} {problem.answer === 1 ? 'Apfel' : 'Äpfel'}</strong> übrig!
                  </p>
                </div>
              )}

              {problem.type === 'number_wall' && (
                <div className="flex flex-col items-center gap-4 w-full">
                  <p className="text-slate-600 font-medium text-center text-lg">
                    Bei einer Zahlenmauer addierst du immer zwei nebeneinander liegende Steine, um den Stein darüber zu erhalten!
                    <br />
                    Fehlt ein unterer Stein, kannst du Minus rechnen.
                  </p>
                  <div className="flex flex-col items-center bg-slate-50 p-4 rounded-2xl border-2 border-slate-100">
                    <div className="flex justify-center z-30 relative">
                      <div className={`w-16 h-12 border-2 border-slate-800 flex items-center justify-center text-xl font-bold mx-[1px] ${problem.missingIndices.includes(5) ? 'bg-green-100 text-green-800' : 'bg-white text-slate-800'}`}>
                        {problem.values[5]}
                      </div>
                    </div>
                    <div className="flex justify-center z-20 relative -mt-[2px]">
                      <div className={`w-16 h-12 border-2 border-slate-800 flex items-center justify-center text-xl font-bold mx-[1px] ${problem.missingIndices.includes(3) ? 'bg-green-100 text-green-800' : 'bg-white text-slate-800'}`}>
                        {problem.values[3]}
                      </div>
                      <div className={`w-16 h-12 border-2 border-slate-800 flex items-center justify-center text-xl font-bold mx-[1px] ${problem.missingIndices.includes(4) ? 'bg-green-100 text-green-800' : 'bg-white text-slate-800'}`}>
                        {problem.values[4]}
                      </div>
                    </div>
                    <div className="flex justify-center z-10 relative -mt-[2px]">
                      <div className={`w-16 h-12 border-2 border-slate-800 flex items-center justify-center text-xl font-bold mx-[1px] ${problem.missingIndices.includes(0) ? 'bg-green-100 text-green-800' : 'bg-white text-slate-800'}`}>
                        {problem.values[0]}
                      </div>
                      <div className={`w-16 h-12 border-2 border-slate-800 flex items-center justify-center text-xl font-bold mx-[1px] ${problem.missingIndices.includes(1) ? 'bg-green-100 text-green-800' : 'bg-white text-slate-800'}`}>
                        {problem.values[1]}
                      </div>
                      <div className={`w-16 h-12 border-2 border-slate-800 flex items-center justify-center text-xl font-bold mx-[1px] ${problem.missingIndices.includes(2) ? 'bg-green-100 text-green-800' : 'bg-white text-slate-800'}`}>
                        {problem.values[2]}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {problem.type === 'comparison' && (
                <div className="flex flex-col items-center gap-4 w-full">
                  <div className="flex items-center justify-center gap-4 text-5xl font-black text-slate-800 bg-slate-50 p-6 rounded-2xl border-2 border-slate-100 w-full">
                    <span>{problem.a}</span>
                    <span className="text-blue-500">{problem.answer}</span>
                    <span>{problem.b}</span>
                  </div>
                  <p className="text-slate-600 font-medium text-center text-lg mt-2">
                    {problem.answer === '<' && <span><strong>{problem.a}</strong> ist kleiner als <strong>{problem.b}</strong>. Das Krokodil frisst immer die größere Zahl!</span>}
                    {problem.answer === '>' && <span><strong>{problem.a}</strong> ist größer als <strong>{problem.b}</strong>. Das Krokodil frisst immer die größere Zahl!</span>}
                    {problem.answer === '=' && <span><strong>{problem.a}</strong> ist genau gleich groß wie <strong>{problem.b}</strong>.</span>}
                  </p>
                </div>
              )}

              {problem.type === 'math_table' && (
                <div className="flex flex-col items-center gap-4 w-full">
                  <p className="text-slate-600 font-medium text-center text-lg">
                    Bei der Rechentabelle rechnest du die Zahl links {problem.operator === '+' ? 'plus' : 'minus'} die Zahl oben!
                  </p>
                  <div className="overflow-x-auto w-full flex justify-center pb-2">
                    <table className="border-collapse border-4 border-slate-800 bg-white">
                      <tbody>
                        <tr>
                          <td className="border-4 border-slate-800 p-2 text-center font-black text-2xl text-blue-500 bg-slate-100">
                            {problem.operator}
                          </td>
                          {problem.topRow.map((num, c) => (
                            <td key={`top-${c}`} className="border-4 border-slate-800 p-2 text-center font-bold text-xl text-slate-800 bg-slate-50 min-w-[50px]">
                              {num}
                            </td>
                          ))}
                        </tr>
                        {problem.leftCol.map((leftNum, r) => (
                          <tr key={`row-${r}`}>
                            <td className="border-4 border-slate-800 p-2 text-center font-bold text-xl text-slate-800 bg-slate-50">
                              {leftNum}
                            </td>
                            {problem.topRow.map((topNum, c) => {
                              const expected = problem.operator === '+' ? leftNum + topNum : leftNum - topNum;
                              const userVal = parseInt(userInputs[`table_${r}_${c}`] || '');
                              const isWrong = isNaN(userVal) || userVal !== expected;
                              return (
                                <td key={`cell-${r}-${c}`} className={`border-4 border-slate-800 p-2 text-center font-bold text-xl
                                  ${isWrong ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>
                                  {expected}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {problem.type === 'number_house' && (
                <div className="flex flex-col items-center gap-4 w-full">
                  <p className="text-slate-600 font-medium text-center text-lg">
                    Im Zahlenhaus müssen die beiden Zahlen in einem Stockwerk zusammen immer die Zahl im Dach ergeben!
                  </p>
                  <div className="flex flex-col items-center w-full max-w-[240px] mx-auto">
                    <div className="relative w-full h-24 mb-1">
                      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full">
                        <polygon points="50,0 0,100 100,100" fill="white" stroke="#1e293b" strokeWidth="2" />
                      </svg>
                      <div className="absolute inset-0 flex items-end justify-center pb-2">
                        <span className="text-3xl font-black text-slate-800">{problem.roofNumber}</span>
                      </div>
                    </div>
                    
                    <div className="w-full border-2 border-slate-800 bg-white">
                      {problem.rows.map((row, i) => {
                        const isLeftMissing = row.left === null;
                        const key = `house_${i}_${isLeftMissing ? 'left' : 'right'}`;
                        const userVal = parseInt(userInputs[key] || '');
                        const givenVal = isLeftMissing ? row.right! : row.left!;
                        const expected = problem.roofNumber - givenVal;
                        const isWrong = isNaN(userVal) || userVal !== expected;
                        
                        return (
                          <div key={i} className="flex border-b-2 border-slate-800 last:border-b-0">
                            <div className={`flex-1 border-r-2 border-slate-800 p-2 flex items-center justify-center h-12
                              ${isLeftMissing ? (isWrong ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700') : 'bg-slate-50'}`}>
                              <span className="text-xl font-bold">{isLeftMissing ? expected : row.left}</span>
                            </div>
                            <div className={`flex-1 p-2 flex items-center justify-center h-12
                              ${!isLeftMissing ? (isWrong ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700') : 'bg-slate-50'}`}>
                              <span className="text-xl font-bold">{!isLeftMissing ? expected : row.right}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {problem.type === 'number_line' && (
                <div className="flex flex-col items-center gap-4 w-full">
                  <p className="text-slate-600 font-medium text-center text-lg">
                    Schau genau, wo der Strich auf der Zahlenleiste hinzeigt! Die längeren Striche sind die 5er und 10er.
                  </p>
                  <div className="relative w-full h-48">
                    <svg className="absolute inset-0 w-full h-full" preserveAspectRatio="none">
                      <line x1="5%" y1="75%" x2="95%" y2="75%" stroke="#1e293b" strokeWidth="2" />
                      {Array.from({ length: problem.max - problem.min + 1 }).map((_, i) => {
                        const val = problem.min + i;
                        const x = 5 + (i / (problem.max - problem.min)) * 90;
                        const isMajor = val % 10 === 0;
                        const isMedium = val % 5 === 0 && !isMajor;
                        const tickHeight = isMajor ? 20 : isMedium ? 15 : 10;
                        return (
                          <line 
                            key={`tick-${val}`}
                            x1={`${x}%`} y1="75%" 
                            x2={`${x}%`} y2={`calc(75% - ${tickHeight}px)`} 
                            stroke="#1e293b" strokeWidth={isMajor ? 2 : 1} 
                          />
                        );
                      })}
                      {problem.points.map((p, i) => {
                        const x = 5 + ((p.value - problem.min) / (problem.max - problem.min)) * 90;
                        const boxX = 10 + (i / Math.max(1, problem.points.length - 1)) * 80;
                        return (
                          <line
                            key={`conn-${i}`}
                            x1={`${boxX}%`} y1="40%"
                            x2={`${x}%`} y2="75%"
                            stroke="#64748b"
                            strokeWidth="1.5"
                            strokeDasharray="4 4"
                          />
                        );
                      })}
                    </svg>
                    {problem.points.map((p, i) => {
                      const boxX = 10 + (i / Math.max(1, problem.points.length - 1)) * 80;
                      const isMissing = p.isMissing;
                      const key = `line_${i}`;
                      const userVal = parseInt(userInputs[key] || '');
                      const isWrong = isMissing && (isNaN(userVal) || userVal !== p.value);
                      
                      return (
                        <div 
                          key={`box-${i}`}
                          className={`absolute top-[25%] -translate-x-1/2 -translate-y-1/2 w-12 h-10 md:w-16 md:h-12 border-2 border-slate-800 flex items-center justify-center
                            ${isMissing ? (isWrong ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700') : 'bg-slate-50 text-slate-800'}`}
                          style={{ left: `${boxX}%` }}
                        >
                          <span className="text-lg md:text-xl font-bold">{p.value}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {problem.type === 'equation' && (
                <div className="w-full bg-blue-50 rounded-2xl p-4 border-2 border-blue-100 flex flex-col items-center mt-2">
                  <span className="text-sm text-blue-600 font-bold uppercase tracking-wider mb-2">Die Aufgabe war:</span>
                  <div className="text-4xl font-black text-slate-700 flex gap-4 items-center">
                    <span className={problem.missingPart === 'a' ? 'text-red-500 underline decoration-4 underline-offset-8' : ''}>{problem.a}</span>
                    <span className="text-blue-400">{problem.operator}</span>
                    <span className={problem.missingPart === 'b' ? 'text-red-500 underline decoration-4 underline-offset-8' : ''}>{problem.b}</span>
                    <span className="text-slate-300">=</span>
                    <span className={problem.missingPart === 'answer' ? 'text-red-500 underline decoration-4 underline-offset-8' : ''}>{problem.answer}</span>
                  </div>
                </div>
              )}

              <button 
                onClick={closeExplanation}
                className="mt-4 px-10 py-4 w-full bg-blue-500 hover:bg-blue-600 text-white font-bold rounded-full text-xl transition-all shadow-lg hover:shadow-xl hover:-translate-y-1 active:scale-95"
              >
                Verstanden!
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <style>{`
        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(-8px); }
          75% { transform: translateX(8px); }
        }
        .animate-shake {
          animation: shake 0.2s ease-in-out 0s 2;
        }
        input::-webkit-outer-spin-button,
        input::-webkit-inner-spin-button {
          -webkit-appearance: none;
          margin: 0;
        }
      `}</style>
    </div>
  );
}
