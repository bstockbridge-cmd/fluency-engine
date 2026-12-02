import React from "react";
import { Heart, Layers, Lightbulb, Search, Target, Users, X } from "lucide-react";

interface WhyItWorksModalProps {
  open: boolean;
  onClose: () => void;
}

export const WhyItWorksModal: React.FC<WhyItWorksModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-end md:items-center justify-center md:p-4"
      onClick={onClose}
    >
      <div
        className="bg-neutral-900 md:rounded-3xl rounded-t-3xl border-t md:border border-neutral-800 w-full max-w-2xl max-h-[90vh] md:max-h-[85vh] overflow-y-auto custom-scrollbar p-6 md:p-10 relative shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-12 h-1.5 bg-neutral-800 rounded-full mx-auto mb-6 md:hidden" />

        <button
          onClick={onClose}
          className="absolute top-6 right-6 text-neutral-500 hover:text-yellow-400 transition-colors p-2 bg-neutral-950 rounded-full md:bg-transparent"
          aria-label="Close"
        >
          <X className="w-6 h-6" />
        </button>

        <div className="mb-8 pr-12">
          <span className="inline-flex items-center px-3 py-1.5 bg-neutral-950 text-yellow-400 rounded-full text-xs font-semibold uppercase tracking-wider border border-neutral-800 mb-4 shadow-sm">
            <Lightbulb className="w-3.5 h-3.5 mr-1.5" />
            The Method
          </span>
          <h2 className="text-2xl md:text-3xl font-bold text-white tracking-tight">Why It Works</h2>
          <p className="text-neutral-400 mt-3 text-sm md:text-base leading-relaxed">
            Fluency Engine is built around cognitive science principles for turning passive C1/C2 knowledge into natural, automatic speech.
          </p>
        </div>

        <div className="space-y-4">
          <div className="bg-neutral-950 rounded-2xl p-5 md:p-6 border border-neutral-800">
            <div className="flex items-center mb-3">
              <div className="bg-neutral-900 p-2.5 rounded-xl border border-neutral-800 mr-4 shrink-0">
                <Users className="w-5 h-5 text-yellow-400" />
              </div>
              <h3 className="text-base md:text-lg font-bold text-neutral-100">
                1. Learn Language in Real Social Situations
              </h3>
            </div>
            <p className="text-neutral-400 text-sm leading-relaxed">
              Fluency means knowing <em>who</em> you are talking to and <em>how</em> a phrase lands emotionally.
              In <strong className="text-yellow-400">Phrase Lab</strong>, every thought is mapped across three registers
              so you see the social subtext before choosing your words.
            </p>
          </div>

          <div className="bg-neutral-950 rounded-2xl p-5 md:p-6 border border-neutral-800">
            <div className="flex items-center mb-3">
              <div className="bg-neutral-900 p-2.5 rounded-xl border border-neutral-800 mr-4 shrink-0">
                <Heart className="w-5 h-5 text-yellow-400" />
              </div>
              <h3 className="text-base md:text-lg font-bold text-neutral-100">
                2. Connect New Language to Personal Experience
              </h3>
            </div>
            <p className="text-neutral-400 text-sm leading-relaxed">
              Adults remember expressions tied to real memories. Guided reflection prompts help you anchor each phrase
              to a real conversation from your own life—then recall it from memory inside <strong className="text-yellow-400">Active Gym</strong>.
            </p>
          </div>

          <div className="bg-neutral-950 rounded-2xl p-5 md:p-6 border border-neutral-800">
            <div className="flex items-center mb-3">
              <div className="bg-neutral-900 p-2.5 rounded-xl border border-neutral-800 mr-4 shrink-0">
                <Lightbulb className="w-5 h-5 text-yellow-400" />
              </div>
              <h3 className="text-base md:text-lg font-bold text-neutral-100">
                3. Build Understanding & Rhythm, Not Rote Memorization
              </h3>
            </div>
            <p className="text-neutral-400 text-sm leading-relaxed">
              Visual stress maps, neural audio at 1x and 0.8x, and instant <strong>Shadow & Compare</strong> let you train your ear
              and tongue together rather than silently staring at flashcards.
            </p>
          </div>

          <div className="bg-neutral-950 rounded-2xl p-5 md:p-6 border border-neutral-800">
            <div className="flex items-center mb-3">
              <div className="bg-neutral-900 p-2.5 rounded-xl border border-neutral-800 mr-4 shrink-0">
                <Layers className="w-5 h-5 text-yellow-400" />
              </div>
              <h3 className="text-base md:text-lg font-bold text-neutral-100">
                4. Learn Patterns Across Multiple Contexts
              </h3>
            </div>
            <p className="text-neutral-400 text-sm leading-relaxed">
              Spaced-repetition drills evolve as you level up: from choosing the right tone, to transferring chunks into
              brand-new <strong className="text-yellow-400">Context Cloze</strong> sentences, to live two-voice <strong className="text-yellow-400">Roleplay</strong>.
            </p>
          </div>

          <div className="bg-neutral-950 rounded-2xl p-5 md:p-6 border border-neutral-800">
            <div className="flex items-center mb-3">
              <div className="bg-neutral-900 p-2.5 rounded-xl border border-neutral-800 mr-4 shrink-0">
                <Search className="w-5 h-5 text-yellow-400" />
              </div>
              <h3 className="text-base md:text-lg font-bold text-neutral-100">
                5. Encourage Active Discovery & Spontaneous Deployment
              </h3>
            </div>
            <p className="text-neutral-400 text-sm leading-relaxed">
              Use <strong className="text-yellow-400">Catch in the Wild</strong> to pull native chunks out of real emails or screenshots,
              then deploy them in <strong className="text-yellow-400">Speech Lab</strong> missions where the AI rewards real-world usage.
            </p>
          </div>
        </div>

        <div className="mt-6 bg-yellow-400/10 rounded-2xl p-5 md:p-6 border border-yellow-400/30">
          <div className="flex items-center mb-2">
            <div className="bg-neutral-950 p-2 rounded-xl border border-yellow-400/30 mr-3 shrink-0">
              <Target className="w-5 h-5 text-yellow-400" />
            </div>
            <h3 className="text-base md:text-lg font-bold text-yellow-400">
              Real Learning, Real Easy, Real Results
            </h3>
          </div>
          <p className="text-neutral-300 text-sm leading-relaxed">
            Every saved phrase moves seamlessly from <strong>Discovery → Prosody → Spaced Recall → Live Conversation</strong>—so your vocabulary shows up automatically when it counts.
          </p>
        </div>
      </div>
    </div>
  );
};
