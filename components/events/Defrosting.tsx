"use client";

import { useEffect, useRef, useState } from "react";
import defaultImage from "./defrosting.png";

const CRACK_MS = 600;
const TAP_WINDOW_MS = 800;
const RESET_MS = 1100;
const ALMOST_BROKEN_TAPS = 5;
const BREAK_TAPS = 6;
const LIGHT_FADE_MS = 1800;
const VIDEO_URL =
  "https://www.youtube.com/embed/aAkMkVFwAoo?si=73JRHBiCyefRyvCo&autoplay=1&mute=0&amp;start=2";

interface IceBlockProps {
  image?: string;
  sound?: string;
  hint?: string;
  width?: string;
  onPlay?: () => void;
}

type IcePhase = "idle" | "expanded" | "playing" | "revealed";

export default function IceBlock({
  image = defaultImage.src,
  sound = "/its-time.mp3",
  hint = "Kattints a jégre",
  width = "min(70vw, 280px)",
  onPlay,
}: Readonly<IceBlockProps>) {
  const [phase, setPhase] = useState<IcePhase>("idle");
  const [crackLevel, setCrackLevel] = useState(0);
  const [lightFading, setLightFading] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const [openingAudioError, setOpeningAudioError] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const openingAudioRef = useRef<HTMLAudioElement | null>(null);
  const openingAudioContextRef = useRef<AudioContext | null>(null);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fadeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const vibrationTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const tapCount = useRef(0);
  const lastTap = useRef(0);
  const finishedPlayback = useRef(false);
  const openingAudioRequest = useRef(0);
  const playbackRequest = useRef(0);

  useEffect(() => {
    const audio = new Audio(sound);
    const openingAudio = new Audio("/defrosting.mp3");
    audio.preload = "auto";
    openingAudio.preload = "auto";
    openingAudio.onerror = () => setOpeningAudioError(true);
    audio.load();
    openingAudio.load();
    audioRef.current = audio;
    openingAudioRef.current = openingAudio;
    return () => {
      audio.pause();
      openingAudio.pause();
      audio.onended = null;
      audio.onerror = null;
      openingAudio.onerror = null;
      if (resetTimer.current) clearTimeout(resetTimer.current);
      if (fadeTimer.current) clearTimeout(fadeTimer.current);
      if (vibrationTimer.current) clearInterval(vibrationTimer.current);
      if (navigator.vibrate) navigator.vibrate(0);
      if (openingAudioContextRef.current) {
        void openingAudioContextRef.current.close();
        openingAudioContextRef.current = null;
      }
      audioRef.current = null;
      openingAudioRef.current = null;
    };
  }, [sound]);

  const stopVibration = () => {
    if (vibrationTimer.current) clearInterval(vibrationTimer.current);
    vibrationTimer.current = null;
    if (navigator.vibrate) navigator.vibrate(0);
  };

  const reset = () => {
    if (resetTimer.current) clearTimeout(resetTimer.current);
    if (fadeTimer.current) clearTimeout(fadeTimer.current);
    resetTimer.current = null;
    fadeTimer.current = null;
    stopVibration();
    tapCount.current = 0;
    lastTap.current = 0;
    finishedPlayback.current = false;
    openingAudioRequest.current += 1;
    playbackRequest.current += 1;

    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
      audio.onended = null;
      audio.onerror = null;
    }
    const openingAudio = openingAudioRef.current;
    if (openingAudio) {
      openingAudio.pause();
      openingAudio.currentTime = 0;
    }

    setPhase("idle");
    setCrackLevel(0);
    setLightFading(false);
    setAudioError(false);
    setOpeningAudioError(false);
  };

  const revealVideo = (failed = false) => {
    if (finishedPlayback.current) return;
    finishedPlayback.current = true;
    stopVibration();
    setAudioError(failed);
    setPhase("revealed");
    setLightFading(true);
    fadeTimer.current = setTimeout(() => setLightFading(false), LIGHT_FADE_MS);
  };

  const startPlayback = () => {
    setPhase("playing");
    finishedPlayback.current = false;
    const request = ++playbackRequest.current;
    openingAudioRef.current?.pause();
    if (onPlay) onPlay();
    if (navigator.vibrate) navigator.vibrate([120, 70, 120]);
    const audio = audioRef.current;
    if (!audio) {
      revealVideo(true);
      return;
    }

    audio.currentTime = 0;
    audio.onended = () => {
      if (playbackRequest.current === request) revealVideo();
    };
    audio.onerror = () => {
      if (playbackRequest.current === request) revealVideo(true);
    };
    audio.play().catch(() => {
      if (playbackRequest.current === request) revealVideo(true);
    });
  };

  const startVibration = () => {
    if (!navigator.vibrate || vibrationTimer.current) return;
    navigator.vibrate([120, 70, 120]);
    vibrationTimer.current = setInterval(
      () => navigator.vibrate([120, 70, 120]),
      1200,
    );
  };

  const start = () => {
    if (phase !== "idle" && phase !== "expanded") return;
    if (navigator.vibrate) navigator.vibrate(40);

    if (phase === "idle") {
      setPhase("expanded");
      const openingAudio = openingAudioRef.current;
      if (!openingAudio) {
        setOpeningAudioError(true);
      } else {
        openingAudio.currentTime = 0;
        const request = ++openingAudioRequest.current;
        let audioContext = openingAudioContextRef.current;
        if (!audioContext && typeof window.AudioContext !== "undefined") {
          audioContext = new AudioContext();
          const gain = audioContext.createGain();
          gain.gain.value = 2;
          audioContext.createMediaElementSource(openingAudio).connect(gain);
          gain.connect(audioContext.destination);
          openingAudioContextRef.current = audioContext;
        }

        const playOpeningAudio = () => {
          if (openingAudioRequest.current !== request) return;
          return openingAudio.play().catch(() => {
            if (openingAudioRequest.current === request) {
              setOpeningAudioError(true);
            }
          });
        };
        if (audioContext?.state === "suspended") {
          audioContext
            .resume()
            .then(playOpeningAudio)
            .catch(() => setOpeningAudioError(true));
        } else {
          void playOpeningAudio();
        }
      }
      return;
    }

    const now = Date.now();
    if (now - lastTap.current > TAP_WINDOW_MS) {
      tapCount.current = 0;
      setCrackLevel(0);
      stopVibration();
    }
    lastTap.current = now;
    tapCount.current += 1;
    const nextLevel = tapCount.current;
    setCrackLevel(nextLevel);

    if (resetTimer.current) clearTimeout(resetTimer.current);
    resetTimer.current = setTimeout(() => {
      tapCount.current = 0;
      lastTap.current = 0;
      setCrackLevel(0);
      stopVibration();
    }, RESET_MS);

    if (nextLevel >= ALMOST_BROKEN_TAPS) startVibration();
    if (nextLevel >= BREAK_TAPS) {
      if (resetTimer.current) clearTimeout(resetTimer.current);
      startPlayback();
    }
  };

  // a repedés, csillanás és villanás csak a PNG fedett részén látszik
  const maskStyle = image
    ? {
        WebkitMaskImage: `url(${image})`,
        maskImage: `url(${image})`,
        WebkitMaskSize: "100% 100%",
        maskSize: "100% 100%",
        WebkitMaskRepeat: "no-repeat",
        maskRepeat: "no-repeat",
      }
    : undefined;

  const renderCube = () => (
    <button
      type="button"
      className={`ice-block ${image ? "has-image" : "is-drawn"}`}
      onClick={start}
      aria-label={
        phase === "idle"
          ? "Open the ice cube"
          : `Break the ice cube, ${Math.max(0, BREAK_TAPS - tapCount.current)} quick taps remaining`
      }
      aria-busy={phase === "playing"}
    >
      {image ? (
        <img className="ice-img" src={image} alt="" draggable="false" />
      ) : (
        <>
          <span className="ice-figure-wrap">
            <svg
              className="ice-figure"
              viewBox="0 0 100 205"
              aria-hidden="true"
              style={{ filter: "url(#ice-refract)" }}
            >
              <defs>
                <linearGradient id="ice-red" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#f0283d" />
                  <stop offset="1" stopColor="#9c0d24" />
                </linearGradient>
                <linearGradient id="ice-hair" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#f6dc9a" />
                  <stop offset="1" stopColor="#c8974c" />
                </linearGradient>
              </defs>
              <path
                d="M38 30 C33 14 43 7 51 7 C60 7 67 15 62 31 C67 46 64 62 71 80 C66 84 60 80 57 72 C55 66 56 60 55 54 L45 54 C44 60 45 66 43 72 C40 80 34 84 29 80 C36 62 33 46 38 30 Z"
                fill="url(#ice-hair)"
              />
              <rect x="46" y="42" width="8" height="10" fill="#efc4a4" />
              <ellipse cx="50.5" cy="31" rx="8.3" ry="10.4" fill="#f3cbae" />
              <path
                d="M42 26 C44 18 56 16 59 25 C54 21 47 21 42 26 Z"
                fill="#e8c277"
              />
              <path
                d="M40 52 C36 53 33 55 33 59 L37 88 L34 97 C32 116 29 138 25 160 C42 165 58 165 75 160 C71 138 68 116 66 97 L63 88 L67 59 C67 55 64 53 60 52 C56 55 44 55 40 52 Z"
                fill="url(#ice-red)"
              />
              <path
                d="M32 58 C35 53 44 56 50 58 C56 56 65 53 68 58 C68 63 62 61 58 63 C54 65 46 65 42 63 C38 61 32 63 32 58 Z"
                fill="#b8e6f4"
                fillOpacity=".78"
              />
              <path
                d="M24 159 C42 164 58 164 76 159 L77 166 C58 171 42 171 23 166 Z"
                fill="#b8e6f4"
                fillOpacity=".78"
              />
              <rect
                x="35"
                y="86"
                width="30"
                height="4.5"
                rx="2"
                fill="#2a0b10"
              />
              <rect
                x="47.5"
                y="85.4"
                width="5"
                height="5.6"
                rx="1"
                fill="#d9b25a"
              />
              <path
                d="M35 60 L21 80 L36 97"
                fill="none"
                stroke="#c91a31"
                strokeWidth="7"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="37.5" cy="97.5" r="3.4" fill="#f3cbae" />
              <path
                d="M65 60 L73 94 L71 120"
                fill="none"
                stroke="#c91a31"
                strokeWidth="6.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="71" cy="123" r="3.2" fill="#f3cbae" />
              <path
                d="M44 168 L43 203 M57 168 L58 203"
                stroke="#8f0c22"
                strokeWidth="9"
                strokeLinecap="butt"
              />
            </svg>
          </span>
          <span className="ice-frost" aria-hidden="true" />
          <svg className="ice-texture" viewBox="0 0 100 205" aria-hidden="true">
            <rect
              width="100"
              height="205"
              fill="#fff"
              filter="url(#ice-mottle)"
              opacity=".55"
            />
            <rect
              width="100"
              height="205"
              fill="#fff"
              filter="url(#ice-bump)"
              opacity=".7"
            />
          </svg>
        </>
      )}

      <span className="ice-fx" style={maskStyle} aria-hidden="true">
        <span className="ice-glint" />
        <span className="ice-flash" />
        <svg
          className="ice-cracks"
          viewBox="0 0 100 205"
          preserveAspectRatio="none"
        >
          <path
            pathLength="1"
            d="M52 0 L46 38 L60 76 L44 112 L57 150 L48 205"
          />
          <path pathLength="1" d="M60 76 L84 86 L100 80" />
          <path pathLength="1" d="M44 112 L20 122 L0 116" />
          <path pathLength="1" d="M46 38 L28 28 L8 34" />
          <path pathLength="1" d="M57 150 L78 164 L94 158" />
          <path pathLength="1" className="thin" d="M30 123 L26 150 L34 176" />
          <path pathLength="1" className="thin" d="M72 85 L80 112 L74 136" />
        </svg>
      </span>
    </button>
  );

  const overlay = phase !== "idle" && (
    <div
      className={`ice-overlay ${phase === "playing" ? "is-playing" : ""} ${phase === "revealed" ? "is-revealed" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label="Break the ice"
      onClick={(event) => {
        if (
          !(event.target instanceof Element) ||
          !event.target.closest(".ice-block")
        ) {
          reset();
        }
      }}
    >
      <button
        type="button"
        className="ice-close"
        aria-label="Close ice cube"
        onClick={(event) => {
          event.stopPropagation();
          reset();
        }}
      >
        ×
      </button>
      <div
        className={`ice-wrap ${crackLevel ? `crack-level-${Math.min(crackLevel, ALMOST_BROKEN_TAPS)}` : ""} ${crackLevel >= ALMOST_BROKEN_TAPS ? "is-almost-broken" : ""}`}
      >
        {!image && <span className="ice-top" aria-hidden="true" />}
        {renderCube()}
      </div>

      {phase === "expanded" && (
        <p className="ice-hint">Nyomj sokszor a jégre, hogy széttörd!</p>
      )}
      {phase === "revealed" && (
        <iframe
          className="ice-video"
          src={VIDEO_URL}
          title="Christmas video"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      )}
      {audioError && (
        <p className="ice-audio-error" role="status">
          Hang lejátszása sikertelen.
        </p>
      )}
      {openingAudioError && (
        <p className="ice-audio-error" role="status">
          Indító hang lejátszása sikertelen.
        </p>
      )}
      {phase === "playing" && <div className="ice-light" aria-hidden="true" />}
      {phase === "expanded" && crackLevel >= ALMOST_BROKEN_TAPS && (
        <div className="ice-light is-warning" aria-hidden="true" />
      )}
      {phase === "revealed" && lightFading && (
        <div className="ice-light is-fading" aria-hidden="true" />
      )}
    </div>
  );

  return (
    <div className="ice-root">
      <style>{css}</style>
      {!image && (
        <svg
          width="0"
          height="0"
          style={{ position: "absolute" }}
          aria-hidden="true"
        >
          <defs>
            <filter
              id="ice-refract"
              x="-10%"
              y="-10%"
              width="120%"
              height="120%"
            >
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.05 0.035"
                numOctaves="2"
                seed="7"
                result="t"
              />
              <feDisplacementMap
                in="SourceGraphic"
                in2="t"
                scale="5"
                xChannelSelector="R"
                yChannelSelector="G"
              />
              <feGaussianBlur stdDeviation="0.7" />
            </filter>
            <filter id="ice-bump" x="0" y="0" width="100%" height="100%">
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.16 0.11"
                numOctaves="3"
                seed="4"
                result="n"
              />
              <feSpecularLighting
                in="n"
                surfaceScale="3"
                specularConstant="0.9"
                specularExponent="24"
                lightingColor="#ffffff"
                result="s"
              >
                <feDistantLight azimuth="235" elevation="55" />
              </feSpecularLighting>
              <feComposite in="s" in2="SourceAlpha" operator="in" />
            </filter>
            <filter id="ice-mottle" x="0" y="0" width="100%" height="100%">
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.07 0.04"
                numOctaves="2"
                seed="11"
              />
              <feColorMatrix
                type="matrix"
                values="0 0 0 0 0.12  0 0 0 0 0.38  0 0 0 0 0.6  0 0 0 1.6 -0.45"
              />
            </filter>
          </defs>
        </svg>
      )}
      {phase === "idle" && (
        <>
          <div className="ice-wrap" style={{ width }}>
            {!image && <span className="ice-top" aria-hidden="true" />}
            {renderCube()}
          </div>
          {hint && <p className="ice-hint">{hint}</p>}
        </>
      )}
      {overlay}
    </div>
  );
}

const css = `
.ice-root{
  display:flex; flex-direction:column; align-items:center; justify-content:center;
  gap:18px; padding:0px 0px; font-family:inherit; color:inherit;
}
.ice-wrap{
  position:relative;
  filter:drop-shadow(0 16px 22px rgba(3,20,37,.4));
  transition:transform .7s cubic-bezier(.2,.8,.2,1), opacity .5s ease;
}
.ice-overlay{
  position:fixed; inset:0; z-index:99999; display:flex; flex-direction:column;
  align-items:center; justify-content:center; gap:28px; overflow:hidden;
  padding:24px; background:radial-gradient(ellipse at center,#15344d,#050b12);
  color:#fff; animation:ice-overlay-in .7s ease both;
}
.ice-overlay .ice-wrap{
  width:min(36vh,72vw,360px); max-height:78vh;
  animation:ice-cube-in .8s cubic-bezier(.2,.8,.2,1) both;
}
.ice-close{
  position:absolute; top:max(16px,env(safe-area-inset-top)); right:max(16px,env(safe-area-inset-right));
  z-index:3; display:grid; width:44px; height:44px; place-items:center;
  border:1px solid rgba(255,255,255,.55); border-radius:50%;
  background:rgba(0,0,0,.35); color:#fff; font:32px/1 sans-serif; cursor:pointer;
}
.ice-close:focus-visible{outline:3px solid #fff; outline-offset:3px;}
.ice-overlay .ice-block{max-height:78vh;}
.ice-overlay .ice-img{max-height:78vh; object-fit:contain;}
.ice-overlay.is-revealed .ice-wrap{display:none;}
.ice-overlay .ice-hint{z-index:1; text-align:center;}
.ice-video{
  z-index:1; width:min(92vw,960px); aspect-ratio:16/9; border:0;
  border-radius:12px; background:#000; box-shadow:0 20px 70px #0009;
  animation:ice-video-in .8s ease both;
}
.ice-audio-error{z-index:1; margin:0; text-align:center;}
.ice-light{
  position:fixed; inset:0; z-index:2; pointer-events:none;
  background:#fff; opacity:.96; animation:ice-white-pulse .7s ease-in-out infinite alternate;
}
.ice-light.is-fading{animation:ice-light-fade ${LIGHT_FADE_MS}ms ease forwards;}
.ice-light.is-warning{
  opacity:.22; animation:ice-warning-flash .28s ease-in-out infinite alternate;
}
.ice-wrap.is-almost-broken{animation:ice-shake .08s linear infinite;}
.ice-wrap.is-almost-broken .ice-block.has-image{
  filter:brightness(1.3) drop-shadow(0 0 28px rgba(255,255,255,.95));
}

.ice-block{
  all:unset; box-sizing:border-box; position:relative; display:block; cursor:pointer;
  width:100%; max-height:78vh; line-height:0; transition:filter .25s ease;
}
.ice-block:hover{filter:brightness(1.06);}
.ice-block:focus-visible{outline:3px solid #fff; outline-offset:5px;}
.ice-overlay.is-playing .ice-block{cursor:default;}

/* PNG mód */
.ice-img{display:block; width:100%; height:auto; user-select:none; -webkit-user-drag:none;}

/* rajzolt mód */
.ice-top{
  position:absolute; left:0; right:0; top:-3.2%; height:3.4%; z-index:1;
  clip-path:polygon(7% 0,93% 0,100% 100%,0 100%);
  background:linear-gradient(180deg,rgba(235,250,255,.95),rgba(170,215,238,.85));
}
.ice-block.is-drawn{
  aspect-ratio:100/205; overflow:hidden; border-radius:2px;
  background:linear-gradient(90deg,#2d6a93 0%,#4d93bb 45%,#2d6a93 100%);
  box-shadow:
    inset 0 0 0 1.5px rgba(255,255,255,.75),
    inset 9px 0 16px rgba(255,255,255,.28),
    inset -9px 0 18px rgba(8,40,70,.45);
}
.ice-figure-wrap{
  position:absolute; inset:0; display:block;
  filter:drop-shadow(0 0 7px rgba(255,59,74,.5)); transition:filter .5s ease;
}
.ice-wrap[class*="crack-level"] .ice-figure-wrap{
  filter:drop-shadow(0 0 14px rgba(255,59,74,.95)) brightness(1.18);
}
.ice-figure{position:absolute; inset:0; width:100%; height:100%;}
.ice-frost{
  position:absolute; inset:0;
  background:
    linear-gradient(105deg,rgba(255,255,255,.5) 0%,rgba(255,255,255,0) 24%),
    linear-gradient(180deg,rgba(210,240,255,.32) 0%,rgba(120,185,222,.24) 55%,rgba(60,130,180,.34) 100%);
  -webkit-backdrop-filter:blur(1.4px); backdrop-filter:blur(1.4px);
}
.ice-texture{position:absolute; inset:0; width:100%; height:100%; mix-blend-mode:screen;}

/* effektek */
.ice-fx{position:absolute; inset:0; display:block; overflow:hidden; pointer-events:none;}
.ice-glint{
  position:absolute; top:-20%; left:-70%; width:45%; height:150%;
  background:linear-gradient(90deg,transparent,rgba(255,255,255,.5),transparent);
  transform:rotate(14deg); animation:ice-glint 6s ease-in-out infinite;
}
.ice-flash{position:absolute; inset:0; background:#fff; opacity:0;}
.crack-level-1 .ice-cracks path:nth-child(-n+1),
.crack-level-2 .ice-cracks path:nth-child(-n+2),
.crack-level-3 .ice-cracks path:nth-child(-n+3),
.crack-level-4 .ice-cracks path:nth-child(-n+5),
.crack-level-5 .ice-cracks path{stroke-dashoffset:0;}
.crack-level-2 .ice-cracks path:nth-child(n+2),
.crack-level-3 .ice-cracks path:nth-child(n+2),
.crack-level-4 .ice-cracks path:nth-child(n+2),
.crack-level-5 .ice-cracks path:nth-child(n+2){transition-delay:140ms;}
.crack-level-1 .ice-flash,.crack-level-2 .ice-flash,
.crack-level-3 .ice-flash,.crack-level-4 .ice-flash,
.crack-level-5 .ice-flash{animation:ice-flash .5s ease-out;}

.ice-cracks{position:absolute; inset:0; width:100%; height:100%;}
.ice-cracks path{
  fill:none; stroke:rgba(185,230,245,.72); stroke-width:.9; stroke-linecap:round; stroke-linejoin:round;
  stroke-dasharray:1; stroke-dashoffset:1;
  filter:drop-shadow(0 0 1px rgba(8,40,70,.9));
}
.ice-cracks path.thin{stroke-width:.5; stroke-opacity:.62;}
.ice-cracks path{transition:stroke-dashoffset ${CRACK_MS}ms ease-out;}

.ice-hint{margin:0; font-size:15px; animation:ice-pulse 2.4s ease-in-out infinite; transition:opacity .3s;}

@keyframes ice-overlay-in{from{opacity:0}to{opacity:1}}
@keyframes ice-cube-in{from{opacity:.5;transform:scale(.7)}to{opacity:1;transform:scale(1)}}
@keyframes ice-video-in{from{opacity:0;transform:scale(.97)}to{opacity:1;transform:scale(1)}}
@keyframes ice-shake{
  0%{transform:translate(0,0) rotate(0)} 25%{transform:translate(-3px,1px) rotate(-.5deg)}
  50%{transform:translate(3px,-1px) rotate(.5deg)} 75%{transform:translate(-2px,1px) rotate(-.3deg)} 100%{transform:translate(0,0) rotate(0)}
}
@keyframes ice-glint{0%,60%{left:-70%}100%{left:150%}}
@keyframes ice-flash{0%{opacity:.7}100%{opacity:0}}
@keyframes ice-pulse{0%,100%{opacity:.5}50%{opacity:.9}}
@keyframes ice-white-pulse{from{opacity:.9}to{opacity:.99}}
@keyframes ice-warning-flash{from{opacity:.08}to{opacity:.38}}
@keyframes ice-light-fade{from{opacity:.96}to{opacity:0}}

@media (prefers-reduced-motion:reduce){
  .ice-glint,.ice-hint,.ice-wrap.is-almost-broken,.ice-light.is-warning{animation:none}
  .ice-light:not(.is-fading){opacity:.96}
}
`;
