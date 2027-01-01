import React from 'react';
import {
  LOGO_CHAR_SRC,
  ORBIT_FRONT_ANGLE,
  computeOrbitItemPose,
  type LandingRoleConfig,
} from './landing-roles';
import styles from './create-together.module.css';

interface LandingOrbitArenaProps {
  roles: readonly LandingRoleConfig[];
  activeIdx: number;
  arenaRef: React.RefObject<HTMLDivElement>;
  logoRef: React.RefObject<HTMLDivElement>;
  pupilLRef: React.RefObject<HTMLSpanElement>;
  pupilRRef: React.RefObject<HTMLSpanElement>;
  setItemRef: (index: number) => (node: HTMLButtonElement | null) => void;
  onSelectRole: (index: number) => void;
}

export function LandingOrbitArena({
  roles,
  activeIdx,
  arenaRef,
  logoRef,
  pupilLRef,
  pupilRRef,
  setItemRef,
  onSelectRole,
}: LandingOrbitArenaProps) {
  return (
    <div className={styles.orbitArena} aria-label="CreatorPeep 3D tool orbit">
      {/* Center CreatorPeep Logo on desktop; sits cleanly above the orbit on mobile (<768px) */}
      <div ref={logoRef} className={styles.centerLogo}>
        <h1 className={styles.logoHeading}>
          <span className={styles.logoLockup} aria-label="CreatorPeep">
            <img className={styles.logoChar} src={LOGO_CHAR_SRC} alt="" />
            <span>Creat</span>
            <span className={styles.logoEyeO} aria-hidden="true">
              <span className={styles.eyeSocket}>
                <span ref={pupilLRef} className={styles.eyePupil} />
              </span>
              <span className={styles.eyeSocket}>
                <span ref={pupilRRef} className={styles.eyePupil} />
              </span>
            </span>
            <span>rPeep</span>
          </span>
        </h1>
        <div className={`${styles.wordmarkTag} ${styles.serifTag}`}>create together</div>
      </div>

      {/* Orbital Track Layer: full arena on desktop, dedicated lower ring below wordmark on mobile */}
      <div ref={arenaRef} className={styles.orbitTrack}>
        <div className={styles.spotlightRing} aria-hidden="true" />

        <svg className={styles.orbitSvg} viewBox="0 0 940 440" fill="none" aria-hidden="true">
          <ellipse
            cx="470"
            cy="212"
            rx="348"
            ry="144"
            stroke="rgba(20,17,15,0.13)"
            strokeWidth="1.8"
            strokeDasharray="9 11"
            className={styles.orbitDash}
          />
          <ellipse
            cx="470"
            cy="212"
            rx="238"
            ry="96"
            stroke="rgba(255,214,74,0.46)"
            strokeWidth="2"
            strokeDasharray="5 9"
            className={`${styles.orbitDash} ${styles.orbitDashReverse}`}
          />
        </svg>

        {/* 3D Orbiting Role Icons */}
        <div>
          {roles.map((role, idx) => {
            const isActive = idx === activeIdx;
            const initialPose = computeOrbitItemPose({
              index: idx,
              currentAngle: ORBIT_FRONT_ANGLE,
              rx: 348,
              ry: 142,
              minFrontY: 132,
              staticMode: true,
            });
            return (
              <button
                key={role.id}
                ref={setItemRef(idx)}
                type="button"
                className={`${styles.orbitItem} ${isActive ? styles.orbitItemActive : ''}`}
                style={{
                  transform: initialPose.transform,
                  opacity: Number(initialPose.opacity.toFixed(2)),
                  zIndex: initialPose.zIndex,
                }}
                aria-label={role.label}
                aria-pressed={isActive}
                onClick={() => onSelectRole(idx)}
              >
                <span className={styles.itemImgWrap}>
                  <img src={role.img} alt="" />
                </span>
                <span className={styles.groundShadow} aria-hidden="true" />
                <span className={styles.itemLabel}>{role.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
