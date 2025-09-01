"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { Camera, Zap, Target } from "lucide-react"

interface CameraOverlayProps {
  isSmiling: boolean;
  confidence: number;
  faceDetected: boolean;
  className?: string;
}

export function CameraOverlay({ isSmiling, confidence, faceDetected, className }: CameraOverlayProps) {
  const getOverlayStyle = () => {
    if (!faceDetected) return "border-gray-400 border-dashed";
    if (confidence >= 60) return "border-green-500 border-solid shadow-green-500/50";
    if (confidence >= 40) return "border-yellow-500 border-solid shadow-yellow-500/50";
    return "border-red-500 border-solid shadow-red-500/50";
  };

  const getCenterIcon = () => {
    if (!faceDetected) return <Target className="w-8 h-8 text-gray-400" />;
    if (isSmiling && confidence >= 60) return <Zap className="w-8 h-8 text-green-500 animate-pulse" />;
    return <Camera className="w-8 h-8 text-blue-500" />;
  };

  return (
    <div className={cn("absolute inset-0 pointer-events-none", className)}>
      {/* Face detection frame */}
      <div className={cn(
        "absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2",
        "w-64 h-64 border-4 rounded-full transition-all duration-300",
        "shadow-lg",
        getOverlayStyle()
      )}>
        {/* Center icon */}
        <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2">
          {getCenterIcon()}
        </div>
        
        {/* Corner indicators */}
        <div className="absolute -top-2 -left-2 w-4 h-4 border-l-4 border-t-4 border-current rounded-tl-lg" />
        <div className="absolute -top-2 -right-2 w-4 h-4 border-r-4 border-t-4 border-current rounded-tr-lg" />
        <div className="absolute -bottom-2 -left-2 w-4 h-4 border-l-4 border-b-4 border-current rounded-bl-lg" />
        <div className="absolute -bottom-2 -right-2 w-4 h-4 border-r-4 border-b-4 border-current rounded-br-lg" />
      </div>

      {/* Confidence indicator */}
      {faceDetected && (
        <div className="absolute top-4 left-1/2 transform -translate-x-1/2">
          <div className={cn(
            "px-4 py-2 rounded-full border-2 border-black font-bold text-sm",
            confidence >= 60 ? "bg-green-400" : confidence >= 40 ? "bg-yellow-400" : "bg-red-400"
          )}>
            {confidence >= 60 ? "🎯 Ready!" : confidence >= 40 ? "😊 Almost!" : "😐 Smile more!"}
          </div>
        </div>
      )}

      {/* Capture hint */}
      {isSmiling && confidence >= 60 && (
        <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2">
          <div className="bg-green-400 px-6 py-3 rounded-full border-2 border-black font-bold animate-bounce">
            📸 Perfect! Tap to capture!
          </div>
        </div>
      )}
    </div>
  );
}
