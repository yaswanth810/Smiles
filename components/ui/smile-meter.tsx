"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { Progress } from "./progress"

interface SmileMeterProps {
  confidence: number;
  isSmiling: boolean;
  faceDetected: boolean;
  className?: string;
}

export function SmileMeter({ confidence, isSmiling, faceDetected, className }: SmileMeterProps) {
  const getSmileMessage = (conf: number) => {
    if (!faceDetected) return "Look at the camera! 👀";
    if (conf >= 80) return "Perfect smile! 😍";
    if (conf >= 60) return "Great smile! 😊";
    if (conf >= 40) return "Good smile! 🙂";
    if (conf >= 20) return "Slight smile 😐";
    return "Try smiling more! 😔";
  };

  const getProgressColor = (conf: number) => {
    if (conf >= 80) return "bg-green-500";
    if (conf >= 60) return "bg-blue-500";
    if (conf >= 40) return "bg-yellow-500";
    if (conf >= 20) return "bg-orange-500";
    return "bg-red-500";
  };

  const getTextColor = (conf: number) => {
    if (conf >= 80) return "text-green-600";
    if (conf >= 60) return "text-blue-600";
    if (conf >= 40) return "text-yellow-600";
    if (conf >= 20) return "text-orange-600";
    return "text-red-600";
  };

  return (
    <div className={cn("space-y-3", className)}>
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-gray-700">Smile Detection</span>
        <span className={cn("text-sm font-bold", getTextColor(confidence))}>
          {confidence}%
        </span>
      </div>
      
      <div className="relative">
        <Progress 
          value={confidence} 
          className="h-3 bg-gray-200 border-2 border-black"
        />
        <div 
          className={cn(
            "absolute top-0 left-0 h-full rounded transition-all duration-300",
            getProgressColor(confidence)
          )}
          style={{ width: `${confidence}%` }}
        />
      </div>
      
      <div className="text-center">
        <p className={cn("text-sm font-semibold", getTextColor(confidence))}>
          {getSmileMessage(confidence)}
        </p>
        {isSmiling && confidence >= 60 && (
          <p className="text-xs text-green-600 mt-1 animate-pulse">
            Ready to capture! 📸
          </p>
        )}
      </div>
    </div>
  );
}
