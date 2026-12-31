import React from 'react';
import type { LandingRoleId } from './landing-roles';
import styles from './create-together.module.css';

interface LandingBackgroundScenesProps {
  activeRoleId: LandingRoleId;
}

const EQ_BAR_COUNT = 26;
const EQ_BAR_INDICES = Array.from({ length: EQ_BAR_COUNT }, (_, idx) => idx);

export function LandingBackgroundScenes({ activeRoleId }: LandingBackgroundScenesProps) {
  const sceneClass = (roleId: LandingRoleId) =>
    `${styles.scene} ${activeRoleId === roleId ? styles.sceneActive : ''}`;

  return (
    <div className={styles.bgScenes} aria-hidden="true">
      {/* 0: Photographer — Camera Aperture + Viewfinder */}
      <div className={sceneClass('photographer')}>
        <div className={`${styles.vfCorner} ${styles.vfTl}`} />
        <div className={`${styles.vfCorner} ${styles.vfTr}`} />
        <div className={`${styles.vfCorner} ${styles.vfBl}`} />
        <div className={`${styles.vfCorner} ${styles.vfBr}`} />
        <svg className={styles.apertureSvg} viewBox="0 0 400 400" fill="none">
          <g className={styles.apertureSpin} stroke="#14110F" strokeWidth="2.5">
            <circle cx="200" cy="200" r="175" strokeDasharray="12 10" />
            <circle cx="200" cy="200" r="130" />
            <circle cx="200" cy="200" r="72" stroke="#D9A800" strokeWidth="4" />
            <line x1="200" y1="25" x2="290" y2="145" />
            <line x1="351" y1="112" x2="275" y2="235" />
            <line x1="351" y1="288" x2="205" y2="278" />
            <line x1="200" y1="375" x2="110" y2="255" />
            <line x1="49" y1="288" x2="125" y2="165" />
            <line x1="49" y1="112" x2="195" y2="122" />
          </g>
        </svg>
        <div className={styles.metaHud}>1/250s · f/1.8 · ISO 400 · AF-LOCK</div>
      </div>

      {/* 1: Creator — Vertical Reel Frame + Rising Sparkles/Hearts */}
      <div className={sceneClass('creator')}>
        <div className={styles.reelOutline}>
          <div className={`${styles.socialPop} ${styles.socialPopOne}`}>♥</div>
          <div className={`${styles.socialPop} ${styles.socialPopTwo}`}>✦</div>
          <div className={`${styles.socialPop} ${styles.socialPopThree}`}>▶</div>
          <div className={`${styles.socialPop} ${styles.socialPopFour}`}>★</div>
        </div>
      </div>

      {/* 2: Videographer — Rotating Cinema Film Reels + REC 24FPS */}
      <div className={sceneClass('videographer')}>
        <div className={styles.recStamp}>
          <span className={styles.recDot} />
          REC · 00:04:18:12 · 24FPS
        </div>
        <div className={`${styles.filmStripBar} ${styles.filmStripTop}`} />
        <div className={`${styles.filmStripBar} ${styles.filmStripBottom}`} />
        <svg
          className={`${styles.filmReel} ${styles.filmReelOne}`}
          viewBox="0 0 200 200"
          fill="none"
          stroke="#14110F"
          strokeWidth="4"
        >
          <circle cx="100" cy="100" r="90" />
          <circle cx="100" cy="100" r="22" />
          <circle cx="100" cy="48" r="18" />
          <circle cx="150" cy="84" r="18" />
          <circle cx="131" cy="142" r="18" />
          <circle cx="69" cy="142" r="18" />
          <circle cx="50" cy="84" r="18" />
        </svg>
        <svg
          className={`${styles.filmReel} ${styles.filmReelTwo}`}
          viewBox="0 0 200 200"
          fill="none"
          stroke="#14110F"
          strokeWidth="4"
        >
          <circle cx="100" cy="100" r="90" />
          <circle cx="100" cy="100" r="22" />
          <circle cx="100" cy="48" r="18" />
          <circle cx="150" cy="84" r="18" />
          <circle cx="131" cy="142" r="18" />
          <circle cx="69" cy="142" r="18" />
          <circle cx="50" cy="84" r="18" />
        </svg>
      </div>

      {/* 3: Director — Snapping Clapperboard + SCENE stamp */}
      <div className={sceneClass('director')}>
        <div className={`${styles.spotCone} ${styles.spotConeLeft}`} />
        <div className={`${styles.spotCone} ${styles.spotConeRight}`} />
        <div className={styles.sceneStamp}>SCENE 04 · TAKE 2 · ACTION</div>
        <svg className={styles.clapWrap} viewBox="0 0 420 260" fill="none">
          <rect x="40" y="114" width="340" height="130" rx="14" stroke="#14110F" strokeWidth="6" />
          <line x1="70" y1="164" x2="350" y2="164" stroke="#14110F" strokeWidth="4" />
          <line x1="70" y1="204" x2="290" y2="204" stroke="#14110F" strokeWidth="4" />
          <g className={styles.clapArm}>
            <rect x="40" y="80" width="340" height="34" rx="8" fill="#14110F" />
            <path d="M80 80 L110 80 L90 114 L60 114 Z" fill="#FFD64A" />
            <path d="M150 80 L180 80 L160 114 L130 114 Z" fill="#FFD64A" />
            <path d="M220 80 L250 80 L230 114 L200 114 Z" fill="#FFD64A" />
            <path d="M290 80 L320 80 L300 114 L270 114 Z" fill="#FFD64A" />
          </g>
        </svg>
      </div>

      {/* 4: Editor — Live Multi-Track Video Timeline + Scrubbing Playhead */}
      <div className={sceneClass('editor')}>
        <div className={styles.timelineBg}>
          <div className={styles.tlPlayhead} />
          <div className={styles.tlTrack}>
            <div className={styles.tlClip} style={{ width: '18%' }} />
            <div
              className={`${styles.tlClip} ${styles.tlClipGold}`}
              style={{ width: '30%', animationDelay: '.4s' }}
            />
            <div className={styles.tlClip} style={{ width: '22%', animationDelay: '.8s' }} />
            <div
              className={`${styles.tlClip} ${styles.tlClipGold}`}
              style={{ width: '16%', animationDelay: '.2s' }}
            />
          </div>
          <div className={styles.tlTrack}>
            <div
              className={`${styles.tlClip} ${styles.tlClipGold}`}
              style={{ width: '24%', animationDelay: '.5s' }}
            />
            <div className={styles.tlClip} style={{ width: '20%', animationDelay: '.1s' }} />
            <div className={styles.tlClip} style={{ width: '34%', animationDelay: '.9s' }} />
          </div>
          <div className={styles.tlTrack}>
            <div className={styles.tlClip} style={{ width: '42%', animationDelay: '.3s' }} />
            <div
              className={`${styles.tlClip} ${styles.tlClipGold}`}
              style={{ width: '26%', animationDelay: '.7s' }}
            />
            <div className={styles.tlClip} style={{ width: '18%', animationDelay: '.2s' }} />
          </div>
        </div>
      </div>

      {/* 5: Podcaster — Acoustic Soundwave Ripples + EQ Frequency Bars */}
      <div className={sceneClass('podcaster')}>
        <div className={styles.waveRing} />
        <div className={`${styles.waveRing} ${styles.waveRingTwo}`} />
        <div className={`${styles.waveRing} ${styles.waveRingThree}`} />
        <div className={styles.bgEq}>
          {EQ_BAR_INDICES.map((barIdx) => (
            <i
              key={barIdx}
              className={styles.bgEqBar}
              style={{ animationDelay: `${(barIdx * 0.11).toFixed(2)}s` }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
