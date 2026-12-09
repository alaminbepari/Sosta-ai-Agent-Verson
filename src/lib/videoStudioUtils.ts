export type VideoDuration = '5s' | '8s' | '10s' | '15s';
export type VideoMotionIntensity = 'subtle' | 'normal' | 'dynamic';

export interface VideoPresetOption {
  id: string;
  label: string;
  promptFragment: string;
}

export const VIDEO_STYLE_PRESETS: readonly VideoPresetOption[] = [
  {
    id: 'cinematic',
    label: 'Cinematic',
    promptFragment: 'cinematic film look, 35mm anamorphic lens, natural depth of field, rich color grading',
  },
  {
    id: 'anime',
    label: 'Anime',
    promptFragment: 'high-detail Japanese anime film style, expressive lighting, crisp cel shading',
  },
  {
    id: '3d-realistic',
    label: '3D Realistic',
    promptFragment: 'photorealistic 3D CGI render, physically based textures, volumetric global illumination',
  },
  {
    id: 'documentary',
    label: 'Documentary',
    promptFragment: 'authentic documentary cinematography, natural daylight, realistic textures',
  },
  {
    id: 'commercial',
    label: 'Commercial',
    promptFragment: 'sleek studio commercial look, crisp specular highlights, premium product framing',
  },
] as const;

export const VIDEO_CAMERA_PRESETS: readonly VideoPresetOption[] = [
  {
    id: 'drone-pan',
    label: 'Drone Pan',
    promptFragment: 'smooth aerial drone sweeping pan shot',
  },
  {
    id: 'slow-mo',
    label: 'Slow-Mo',
    promptFragment: 'ultra-smooth slow-motion capture at 120fps feel',
  },
  {
    id: 'zoom-in',
    label: 'Zoom In',
    promptFragment: 'gradual cinematic push-in zoom toward the subject',
  },
  {
    id: 'tracking',
    label: 'Tracking Shot',
    promptFragment: 'stabilized gimbal tracking shot following the subject smoothly',
  },
  {
    id: 'handheld',
    label: 'Handheld',
    promptFragment: 'subtle natural handheld camera motion for realism',
  },
  {
    id: 'orbit',
    label: 'Orbit',
    promptFragment: 'fluid 360-degree orbital camera rotation around the subject',
  },
] as const;

export const VIDEO_MOTION_LEVELS: ReadonlyArray<{
  id: VideoMotionIntensity;
  label: string;
  promptFragment: string;
}> = [
  {
    id: 'subtle',
    label: 'Subtle',
    promptFragment: 'gentle, calm, minimal motion',
  },
  {
    id: 'normal',
    label: 'Normal',
    promptFragment: 'natural, well-paced motion',
  },
  {
    id: 'dynamic',
    label: 'Dynamic',
    promptFragment: 'energetic, expressive, dynamic movement',
  },
] as const;

export function normalizeVideoDurationForFrames(
  duration: VideoDuration,
  hasStartFrame: boolean,
  hasEndFrame: boolean
): { duration: VideoDuration; clamped: boolean } {
  // Gemini Omni keyframe interpolation (start + end frame) supports durations up to 10s
  if (hasStartFrame && hasEndFrame && duration === '15s') {
    return { duration: '10s', clamped: true };
  }
  return { duration, clamped: false };
}

export function composeVideoPrompt(params: {
  basePrompt: string;
  styleId?: string | null;
  cameraId?: string | null;
  motionIntensity?: VideoMotionIntensity;
  negativePrompt?: string;
  hasStartFrame?: boolean;
  hasEndFrame?: boolean;
}): string {
  const trimmedBase = params.basePrompt.trim();
  if (!trimmedBase) return '';

  const parts: string[] = [trimmedBase];
  const lowerBase = trimmedBase.toLowerCase();

  if (params.hasStartFrame && params.hasEndFrame) {
    if (!lowerBase.includes('first frame') && !lowerBase.includes('end frame')) {
      parts.push('Transition seamlessly from the provided starting frame to the ending frame.');
    }
  } else if (params.hasEndFrame && !params.hasStartFrame) {
    parts.push('Build the scene smoothly toward the provided ending frame.');
  }

  const stylePreset = params.styleId
    ? VIDEO_STYLE_PRESETS.find((p) => p.id === params.styleId)
    : undefined;
  if (stylePreset && !lowerBase.includes(stylePreset.label.toLowerCase())) {
    parts.push(`Visual style: ${stylePreset.promptFragment}.`);
  }

  const cameraPreset = params.cameraId
    ? VIDEO_CAMERA_PRESETS.find((p) => p.id === params.cameraId)
    : undefined;
  if (cameraPreset && !lowerBase.includes(cameraPreset.label.toLowerCase())) {
    parts.push(`Camera movement: ${cameraPreset.promptFragment}.`);
  }

  if (params.motionIntensity && params.motionIntensity !== 'normal') {
    const motion = VIDEO_MOTION_LEVELS.find((m) => m.id === params.motionIntensity);
    if (motion) {
      parts.push(`Motion pace: ${motion.promptFragment}.`);
    }
  }

  const cleanNeg = (params.negativePrompt ?? '').trim();
  if (cleanNeg) {
    parts.push(`Avoid: ${cleanNeg}.`);
  }

  return parts.join(' ');
}

export function formatElapsedTimer(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getVideoRenderStage(
  elapsedSeconds: number,
  isExtending = false
): { label: string; progressPct: number } {
  const s = Math.max(0, elapsedSeconds);
  if (s < 4) {
    return {
      label: isExtending ? 'Loading previous clip context...' : 'Preparing scene & keyframes...',
      progressPct: Math.min(18, 8 + s * 3),
    };
  }
  if (s < 14) {
    return {
      label: 'Synthesizing camera & subject motion...',
      progressPct: Math.min(48, 18 + (s - 4) * 3),
    };
  }
  if (s < 32) {
    return {
      label: 'Rendering lighting, depth & audio...',
      progressPct: Math.min(78, 48 + (s - 14) * 1.65),
    };
  }
  return {
    label: 'Finalizing & encoding MP4 clip...',
    progressPct: Math.min(95, Math.round(78 + (1 - Math.exp(-(s - 32) / 30)) * 17)),
  };
}

export function getImageRenderStage(
  elapsedSeconds: number,
  isEditing = false
): { label: string; progressPct: number } {
  const s = Math.max(0, elapsedSeconds);
  if (s < 2) {
    return {
      label: isEditing ? 'Analyzing reference image...' : 'Composing visual layout...',
      progressPct: 22,
    };
  }
  if (s < 6) {
    return {
      label: 'Refining lighting, details & textures...',
      progressPct: Math.min(72, 25 + (s - 2) * 12),
    };
  }
  return {
    label: 'Finishing high-resolution image...',
    progressPct: Math.min(94, Math.round(72 + (1 - Math.exp(-(s - 6) / 10)) * 22)),
  };
}

export function computeFloatingPopoverPosition(params: {
  triggerRect: { top: number; bottom: number; left: number; right: number; width: number };
  menuWidth: number;
  menuMaxHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  gap?: number;
  margin?: number;
}): { top: number; left: number; width: number; openUpward: boolean } {
  const gap = params.gap ?? 6;
  const margin = params.margin ?? 10;
  const width = Math.min(params.menuWidth, Math.max(140, params.viewportWidth - margin * 2));

  let left = params.triggerRect.left;
  if (left + width > params.viewportWidth - margin) {
    left = params.triggerRect.right - width;
  }
  left = Math.max(margin, Math.min(left, params.viewportWidth - width - margin));

  const spaceBelow = params.viewportHeight - params.triggerRect.bottom - gap - margin;
  const spaceAbove = params.triggerRect.top - gap - margin;
  const openUpward = spaceBelow < Math.min(200, params.menuMaxHeight) && spaceAbove > spaceBelow;

  const top = openUpward
    ? Math.max(margin, params.triggerRect.top - gap - Math.min(params.menuMaxHeight, spaceAbove))
    : Math.min(
        params.viewportHeight - margin - 60,
        params.triggerRect.bottom + gap
      );

  return {
    top: Math.round(top),
    left: Math.round(left),
    width: Math.round(width),
    openUpward,
  };
}
