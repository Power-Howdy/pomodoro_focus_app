import { useState, useEffect, useCallback, useRef } from "react";

type TimerMode = "focus" | "shortBreak" | "longBreak";

interface TimerSettings {
  focus: number;
  shortBreak: number;
  longBreak: number;
}

interface FocusSession {
  date: string;
  duration: number;
  completedAt: number;
}

interface TodayStats {
  sessions: number;
  totalFocusMinutes: number;
  sessionsHistory: FocusSession[];
}

const DEFAULT_SETTINGS: TimerSettings = {
  focus: 25,
  shortBreak: 5,
  longBreak: 15,
};

const MODE_LABELS: Record<TimerMode, string> = {
  focus: "Focus",
  shortBreak: "Short Break",
  longBreak: "Long Break",
};

const MODE_COLORS: Record<TimerMode, { bg: string; ring: string; text: string; btn: string; btnHover: string }> = {
  focus: {
    bg: "bg-gradient-to-br from-rose-50 to-orange-50",
    ring: "stroke-rose-500",
    text: "text-rose-600",
    btn: "bg-rose-500 hover:bg-rose-600",
    btnHover: "hover:bg-rose-100 text-rose-600",
  },
  shortBreak: {
    bg: "bg-gradient-to-br from-emerald-50 to-teal-50",
    ring: "stroke-emerald-500",
    text: "text-emerald-600",
    btn: "bg-emerald-500 hover:bg-emerald-600",
    btnHover: "hover:bg-emerald-100 text-emerald-600",
  },
  longBreak: {
    bg: "bg-gradient-to-br from-blue-50 to-indigo-50",
    ring: "stroke-blue-500",
    text: "text-blue-600",
    btn: "bg-blue-500 hover:bg-blue-600",
    btnHover: "hover:bg-blue-100 text-blue-600",
  },
};

function getTodayKey(): string {
  return new Date().toISOString().split("T")[0];
}

function loadSettings(): TimerSettings {
  try {
    const saved = localStorage.getItem("pomodoro-settings");
    if (saved) return JSON.parse(saved);
  } catch {}
  return DEFAULT_SETTINGS;
}

function loadTodayStats(): TodayStats {
  try {
    const saved = localStorage.getItem("pomodoro-stats");
    if (saved) {
      const stats = JSON.parse(saved);
      if (stats.date === getTodayKey()) return stats;
    }
  } catch {}
  return { sessions: 0, totalFocusMinutes: 0, sessionsHistory: [] };
}

function saveStats(stats: TodayStats) {
  localStorage.setItem("pomodoro-stats", JSON.stringify({ ...stats, date: getTodayKey() }));
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

export default function App() {
  const [settings, setSettings] = useState<TimerSettings>(loadSettings);
  const [mode, setMode] = useState<TimerMode>("focus");
  const [timeLeft, setTimeLeft] = useState(settings.focus * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [todayStats, setTodayStats] = useState<TodayStats>(loadTodayStats);
  const [completedPomodoros, setCompletedPomodoros] = useState(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const sessionStartRef = useRef<number | null>(null);
  const handleTimerCompleteRef = useRef<() => void>(() => {});

  const totalTime = settings[mode === "shortBreak" ? "shortBreak" : mode === "longBreak" ? "longBreak" : "focus"] * 60;
  const progress = (totalTime - timeLeft) / totalTime;

  // Save settings when changed
  useEffect(() => {
    localStorage.setItem("pomodoro-settings", JSON.stringify(settings));
  }, [settings]);

  const handleTimerComplete = useCallback(() => {
    setIsRunning(false);
    if (mode === "focus") {
      const duration = settings.focus;
      const newStats = {
        ...todayStats,
        sessions: todayStats.sessions + 1,
        totalFocusMinutes: todayStats.totalFocusMinutes + duration,
        sessionsHistory: [
          ...todayStats.sessionsHistory,
          { date: getTodayKey(), duration, completedAt: Date.now() },
        ],
      };
      setTodayStats(newStats);
      saveStats(newStats);
      setCompletedPomodoros((prev) => prev + 1);

      // Play notification sound
      try {
        const audioCtx = new AudioContext();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.frequency.value = 800;
        gain.gain.value = 0.3;
        osc.start();
        osc.stop(audioCtx.currentTime + 0.3);
      } catch {}
    }
  }, [mode, settings, todayStats]);

  // Keep ref updated
  useEffect(() => {
    handleTimerCompleteRef.current = handleTimerComplete;
  }, [handleTimerComplete]);

  // Timer logic
  useEffect(() => {
    if (isRunning) {
      if (!sessionStartRef.current) sessionStartRef.current = Date.now();
      intervalRef.current = setInterval(() => {
        setTimeLeft((prev) => {
          if (prev <= 1) {
            clearInterval(intervalRef.current!);
            handleTimerCompleteRef.current();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } else {
      if (intervalRef.current) clearInterval(intervalRef.current);
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [isRunning]);

  const switchMode = (newMode: TimerMode) => {
    setIsRunning(false);
    setMode(newMode);
    const duration = newMode === "focus" ? settings.focus : newMode === "shortBreak" ? settings.shortBreak : settings.longBreak;
    setTimeLeft(duration * 60);
    sessionStartRef.current = null;
  };

  const handleStart = () => setIsRunning(true);
  const handlePause = () => setIsRunning(false);
  const handleReset = () => {
    setIsRunning(false);
    const duration = mode === "focus" ? settings.focus : mode === "shortBreak" ? settings.shortBreak : settings.longBreak;
    setTimeLeft(duration * 60);
    sessionStartRef.current = null;
  };

  const updateSetting = (key: keyof TimerSettings, value: number) => {
    const clamped = Math.max(1, Math.min(120, value));
    const newSettings = { ...settings, [key]: clamped };
    setSettings(newSettings);
    if (!isRunning && key === (mode === "shortBreak" ? "shortBreak" : mode === "longBreak" ? "longBreak" : "focus")) {
      setTimeLeft(clamped * 60);
    }
  };

  const colors = MODE_COLORS[mode];

  // SVG circle calculations
  const radius = 120;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progress);

  return (
    <div className={`min-h-screen ${colors.bg} transition-colors duration-700 flex flex-col`}>
      {/* Header */}
      <header className="px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-2xl">🍅</span>
          <h1 className="text-xl font-bold text-gray-800">FocusFlow</h1>
        </div>
        <button
          onClick={() => setShowSettings(!showSettings)}
          className="p-2 rounded-lg hover:bg-white/60 transition-colors text-gray-600"
          title="Settings"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
        </button>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col items-center justify-center px-4 pb-8">
        {/* Mode Tabs */}
        <div className="flex gap-2 mb-8 bg-white/50 backdrop-blur-sm rounded-xl p-1.5 shadow-sm">
          {(["focus", "shortBreak", "longBreak"] as TimerMode[]).map((m) => (
            <button
              key={m}
              onClick={() => switchMode(m)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all duration-300 ${
                mode === m
                  ? `${MODE_COLORS[m].btn} text-white shadow-md`
                  : "text-gray-600 hover:bg-white/60"
              }`}
            >
              {MODE_LABELS[m]}
            </button>
          ))}
        </div>

        {/* Timer Circle */}
        <div className="relative mb-8">
          <svg className="w-72 h-72 -rotate-90 transform" viewBox="0 0 280 280">
            <circle
              cx="140"
              cy="140"
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeWidth="8"
              className="text-gray-200/60"
            />
            <circle
              cx="140"
              cy="140"
              r={radius}
              fill="none"
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className={`${colors.ring} transition-all duration-1000 ease-linear`}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className={`text-6xl font-mono font-bold ${colors.text} tracking-wider`}>
              {formatTime(timeLeft)}
            </span>
            <span className="text-sm text-gray-500 mt-2 font-medium uppercase tracking-wide">
              {MODE_LABELS[mode]}
            </span>
          </div>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-4 mb-10">
          <button
            onClick={handleReset}
            className="p-3 rounded-full bg-white/70 hover:bg-white shadow-sm transition-all text-gray-600 hover:text-gray-800 hover:shadow-md"
            title="Reset"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
          </button>

          <button
            onClick={isRunning ? handlePause : handleStart}
            className={`px-8 py-3 rounded-full ${colors.btn} text-white font-semibold text-lg shadow-lg hover:shadow-xl transition-all duration-200 transform hover:scale-105 active:scale-95`}
          >
            {isRunning ? (
              <span className="flex items-center gap-2">
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                  <rect x="6" y="4" width="4" height="16" rx="1" />
                  <rect x="14" y="4" width="4" height="16" rx="1" />
                </svg>
                Pause
              </span>
            ) : (
              <span className="flex items-center gap-2">
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M8 5v14l11-7z" />
                </svg>
                Start
              </span>
            )}
          </button>

          <button
            onClick={() => {
              if (mode === "focus") {
                switchMode(completedPomodoros > 0 && completedPomodoros % 4 === 0 ? "longBreak" : "shortBreak");
              } else {
                switchMode("focus");
              }
            }}
            className="p-3 rounded-full bg-white/70 hover:bg-white shadow-sm transition-all text-gray-600 hover:text-gray-800 hover:shadow-md"
            title="Skip to next"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 5l7 7-7 7M5 5l7 7-7 7" />
            </svg>
          </button>
        </div>

        {/* Pomodoro Counter */}
        <div className="flex items-center gap-2 mb-8">
          {[...Array(4)].map((_, i) => (
            <div
              key={i}
              className="w-3 h-3 rounded-full transition-all duration-300"
              style={{
                backgroundColor: i < (completedPomodoros % 4)
                  ? (mode === "focus" ? "#f43f5e" : mode === "shortBreak" ? "#10b981" : "#3b82f6")
                  : undefined,
                transform: i < (completedPomodoros % 4) ? "scale(1.1)" : undefined,
              }}
            >
              {i >= (completedPomodoros % 4) && <div className="w-full h-full rounded-full bg-gray-200" />}
            </div>
          ))}
          <span className="text-xs text-gray-500 ml-2">
            {completedPomodoros} completed
          </span>
        </div>

        {/* Today's Stats */}
        <div className="w-full max-w-sm bg-white/60 backdrop-blur-sm rounded-2xl p-6 shadow-sm">
          <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-4">
            Today's Focus
          </h2>
          <div className="grid grid-cols-2 gap-4">
            <div className="text-center">
              <div className={`text-3xl font-bold ${colors.text}`}>
                {todayStats.sessions}
              </div>
              <div className="text-xs text-gray-500 mt-1">Sessions</div>
            </div>
            <div className="text-center">
              <div className={`text-3xl font-bold ${colors.text}`}>
                {todayStats.totalFocusMinutes}
              </div>
              <div className="text-xs text-gray-500 mt-1">Minutes</div>
            </div>
          </div>
          {todayStats.sessionsHistory.length > 0 && (
            <div className="mt-4 pt-4 border-t border-gray-100">
              <div className="text-xs text-gray-400 mb-2">Recent sessions</div>
              <div className="flex flex-wrap gap-1.5">
                {todayStats.sessionsHistory.slice(-8).map((s, i) => (
                  <div
                    key={i}
                    className="w-6 h-6 rounded-md flex items-center justify-center text-white text-xs"
                    style={{
                      backgroundColor: mode === "focus" ? "#f43f5e" : mode === "shortBreak" ? "#10b981" : "#3b82f6",
                      opacity: Math.min(1, 0.4 + i * 0.1),
                    }}
                    title={`${s.duration}min at ${new Date(s.completedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
                  >
                    {s.duration}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Settings Modal */}
      {showSettings && (
        <div className="fixed inset-0 bg-black/30 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={() => setShowSettings(false)}>
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-bold text-gray-800">Timer Settings</h2>
              <button
                onClick={() => setShowSettings(false)}
                className="p-1 rounded-lg hover:bg-gray-100 text-gray-400"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="space-y-5">
              <div>
                <label className="flex items-center justify-between text-sm font-medium text-gray-700 mb-2">
                  <span>🎯 Focus Duration</span>
                  <span className="text-rose-500 font-bold">{settings.focus} min</span>
                </label>
                <input
                  type="range"
                  min="1"
                  max="120"
                  value={settings.focus}
                  onChange={(e) => updateSetting("focus", parseInt(e.target.value))}
                  className="w-full h-2 bg-rose-100 rounded-lg appearance-none cursor-pointer accent-rose-500"
                />
              </div>

              <div>
                <label className="flex items-center justify-between text-sm font-medium text-gray-700 mb-2">
                  <span>☕ Short Break</span>
                  <span className="text-emerald-500 font-bold">{settings.shortBreak} min</span>
                </label>
                <input
                  type="range"
                  min="1"
                  max="30"
                  value={settings.shortBreak}
                  onChange={(e) => updateSetting("shortBreak", parseInt(e.target.value))}
                  className="w-full h-2 bg-emerald-100 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                />
              </div>

              <div>
                <label className="flex items-center justify-between text-sm font-medium text-gray-700 mb-2">
                  <span>🌴 Long Break</span>
                  <span className="text-blue-500 font-bold">{settings.longBreak} min</span>
                </label>
                <input
                  type="range"
                  min="1"
                  max="60"
                  value={settings.longBreak}
                  onChange={(e) => updateSetting("longBreak", parseInt(e.target.value))}
                  className="w-full h-2 bg-blue-100 rounded-lg appearance-none cursor-pointer accent-blue-500"
                />
              </div>
            </div>

            <button
              onClick={() => {
                setSettings(DEFAULT_SETTINGS);
                if (!isRunning) {
                  setTimeLeft(DEFAULT_SETTINGS.focus * 60);
                  if (mode !== "focus") setMode("focus");
                }
              }}
              className="mt-6 w-full py-2 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-600 text-sm font-medium transition-colors"
            >
              Reset to Defaults
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
