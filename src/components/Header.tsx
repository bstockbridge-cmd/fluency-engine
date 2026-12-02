import React from "react";
import { BookOpen, Brain, Download, Flame, HelpCircle, Mic, SlidersHorizontal, Sparkles } from "lucide-react";
import { AppTab, StudyStats } from "../types/fluency";

interface HeaderProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  dueCount: number;
  stats: StudyStats;
  onOpenSettings: () => void;
  onOpenWhyItWorks: () => void;
}

const TABS: Array<{ id: AppTab; label: string; mobileLabel: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "lab", label: "Phrase Lab", mobileLabel: "Lab", icon: BookOpen },
  { id: "gym", label: "Active Gym", mobileLabel: "Gym", icon: Brain },
  { id: "speech", label: "Speech Lab", mobileLabel: "Speak", icon: Mic },
  { id: "roleplay", label: "Roleplay", mobileLabel: "Roleplay", icon: Sparkles },
  { id: "export", label: "Export", mobileLabel: "Export", icon: Download },
];

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onSelectTab,
  dueCount,
  stats,
  onOpenSettings,
  onOpenWhyItWorks,
}) => {
  return (
    <>
      <header className="px-4 py-4 md:px-8 md:py-5 max-w-6xl mx-auto flex justify-between items-center gap-3">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <img
            src="https://storage.googleapis.com/ai-studio-bucket-162400446775-asia-southeast1/site_logo.svg"
            alt="Elite Speech Logo"
            className="w-8 h-8 md:w-10 md:h-10"
          />
          <div className="flex flex-col">
            <span className="text-lg md:text-xl font-bold text-white tracking-wider font-roboto uppercase leading-none">
              ELITE SPEECH
            </span>
            <span className="text-[10px] md:text-xs font-bold text-yellow-500 tracking-wider uppercase mt-1 leading-none">
              FLUENCY ENGINE
            </span>
          </div>
        </div>

        {/* Desktop Nav */}
        <nav className="hidden lg:flex items-center gap-2">
          <div className="flex space-x-1 bg-neutral-900 p-1 rounded-xl border border-neutral-800 shadow-sm">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => onSelectTab(tab.id)}
                  className={`relative flex items-center px-3.5 py-2 rounded-lg text-sm font-medium transition-all ${
                    isActive
                      ? "bg-yellow-400 text-neutral-950 shadow-sm font-bold"
                      : "text-neutral-400 hover:text-yellow-400 hover:bg-neutral-800/50"
                  }`}
                >
                  <Icon className="w-4 h-4 mr-1.5" />
                  {tab.label}
                  {tab.id === "gym" && dueCount > 0 && (
                    <span
                      className={`ml-1.5 px-1.5 py-0.5 text-[10px] font-bold rounded-full leading-none ${
                        isActive ? "bg-neutral-950 text-yellow-400" : "bg-yellow-400 text-neutral-950"
                      }`}
                    >
                      {dueCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2">
          <div
            title={`${stats.reviewsToday} reviews today · ${stats.totalDeployments} live deployments`}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-neutral-900 border border-neutral-800 text-xs font-bold text-neutral-200"
          >
            <Flame className={`w-3.5 h-3.5 ${stats.streakDays > 0 ? "text-yellow-400" : "text-neutral-600"}`} />
            <span>{stats.streakDays}d</span>
          </div>

          <button
            onClick={onOpenSettings}
            className="flex items-center justify-center px-3 py-2 rounded-xl bg-neutral-900 border border-neutral-800 text-xs font-medium text-neutral-300 hover:text-yellow-400 hover:bg-neutral-800 transition-colors"
            title="Voice & AI Settings"
          >
            <SlidersHorizontal className="w-4 h-4 md:mr-1.5" />
            <span className="hidden md:inline">Voice & AI</span>
          </button>

          <button
            onClick={onOpenWhyItWorks}
            className="flex items-center justify-center px-3 py-2 rounded-xl bg-neutral-900 border border-neutral-800 text-xs font-medium text-neutral-300 hover:text-yellow-400 hover:bg-neutral-800 transition-colors"
            title="Why It Works"
          >
            <HelpCircle className="w-4 h-4 md:mr-1.5" />
            <span className="hidden md:inline">Why It Works</span>
          </button>
        </div>
      </header>

      {/* Mobile / Tablet Bottom Nav */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 bg-neutral-950/90 backdrop-blur-md border-t border-neutral-800 z-40 pb-safe shadow-[0_-10px_40px_rgba(0,0,0,0.5)]">
        <nav className="flex justify-around p-1.5">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => onSelectTab(tab.id)}
                className={`relative flex flex-col items-center justify-center w-full py-2 rounded-xl text-[11px] font-medium transition-colors ${
                  isActive ? "text-yellow-400 bg-neutral-900" : "text-neutral-500 hover:text-neutral-300"
                }`}
              >
                <div className="relative">
                  <Icon className="w-5 h-5 mb-1" />
                  {tab.id === "gym" && dueCount > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 px-1.5 py-0.2 bg-yellow-400 text-neutral-950 text-[9px] font-bold rounded-full leading-tight">
                      {dueCount}
                    </span>
                  )}
                </div>
                {tab.mobileLabel}
              </button>
            );
          })}
        </nav>
      </div>
    </>
  );
};
