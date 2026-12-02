import React from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { ToastItem } from "../types/fluency";

interface ToastStackProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export const ToastStack: React.FC<ToastStackProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-4 right-4 z-[70] flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none">
      {toasts.map((t) => {
        const isErr = t.type === "error";
        const isOk = t.type === "success";
        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-3 px-4 py-3 rounded-2xl border shadow-2xl backdrop-blur-md text-sm animate-in fade-in slide-in-from-top-2 duration-200 ${
              isErr
                ? "bg-red-950/90 border-red-500/40 text-red-100"
                : isOk
                  ? "bg-neutral-900/95 border-yellow-400/40 text-neutral-100"
                  : "bg-neutral-900/95 border-neutral-700 text-neutral-200"
            }`}
          >
            {isErr ? (
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            ) : isOk ? (
              <CheckCircle2 className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
            ) : (
              <Info className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
            )}
            <span className="flex-1 leading-snug">{t.message}</span>
            <button
              onClick={() => onDismiss(t.id)}
              className="text-neutral-500 hover:text-neutral-200 transition-colors p-0.5"
              aria-label="Dismiss notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
