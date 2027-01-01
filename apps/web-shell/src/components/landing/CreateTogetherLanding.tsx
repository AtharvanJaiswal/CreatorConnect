'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../providers/auth-provider';
import { clearOAuthNextPath, readOAuthNextPath } from '../../lib/onboarding-session';
import { resolvePostLoginRoute } from '../../lib/auth-redirect';
import {
  LANDING_ROLES,
  LOGIN_ROUTE,
  MOBILE_ORBIT_BREAKPOINT_PX,
  ORBIT_ANGULAR_SPEED,
  ORBIT_COUNT,
  ORBIT_FRONT_ANGLE,
  ORBIT_SCALE_CONFIG,
  ORBIT_STEP_RAD,
  SIGNUP_ROUTE,
  computeOrbitItemPose,
  getOrbitGeometry,
  type LandingRoleConfig,
} from './landing-roles';
import { LandingBackgroundScenes } from './LandingBackgroundScenes';
import { LandingOrbitArena } from './LandingOrbitArena';
import { LandingRoleDeck } from './LandingRoleDeck';
import styles from './create-together.module.css';

export function CreateTogetherLanding() {
  const router = useRouter();
  const { user, session, isLoading, isNewUser, authError } = useAuth();

  const [activeIdx, setActiveIdx] = useState(0);
  const [previousRole, setPreviousRole] = useState<LandingRoleConfig | null>(null);
  const [transitionSeq, setTransitionSeq] = useState(0);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [isPaused, setIsPaused] = useState(false);

  const arenaRef = useRef<HTMLDivElement>(null);
  const logoRef = useRef<HTMLDivElement>(null);
  const phoneRef = useRef<HTMLDivElement>(null);
  const pupilLRef = useRef<HTMLSpanElement>(null);
  const pupilRRef = useRef<HTMLSpanElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const activeIdxRef = useRef(0);
  const currentAngleRef = useRef(ORBIT_FRONT_ANGLE);
  const boostVelocityRef = useRef(0);
  const phoneTopPxRef = useRef(0);
  const lastFrameRef = useRef(0);
  const pausedRef = useRef(false);

  pausedRef.current = isPaused || prefersReducedMotion;

  // Preserve OAuth callback forwarding & already-signed-in user redirect
  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.search) {
      const params = new URLSearchParams(window.location.search);
      if (params.has('code')) {
        router.replace(`/auth/callback${window.location.search}`);
        return;
      }
      if (params.has('error') || params.has('error_description')) {
        router.replace(`/auth/google${window.location.search}`);
        return;
      }
    }

    if (isLoading || (session?.access_token && !user && !authError)) {
      return;
    }

    const storedOAuthNext = readOAuthNextPath();

    if (user) {
      clearOAuthNextPath();
      router.replace(resolvePostLoginRoute({ ...user, isNewUser }, storedOAuthNext));
      return;
    }

    if (authError && storedOAuthNext) {
      clearOAuthNextPath();
      router.replace(`/auth/google?error=${encodeURIComponent(authError)}`);
    }
  }, [user, session, isLoading, isNewUser, authError, router]);

  // Respect system prefers-reduced-motion setting
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncPreference = () => setPrefersReducedMotion(mq.matches);
    syncPreference();
    mq.addEventListener('change', syncPreference);
    return () => mq.removeEventListener('change', syncPreference);
  }, []);

  const commitActiveIndex = useCallback((nextIdx: number) => {
    const normalized = ((nextIdx % ORBIT_COUNT) + ORBIT_COUNT) % ORBIT_COUNT;
    const prevIdx = activeIdxRef.current;
    if (normalized === prevIdx) return;
    activeIdxRef.current = normalized;
    setPreviousRole(LANDING_ROLES[prevIdx] ?? null);
    setTransitionSeq((s) => s + 1);
    setActiveIdx(normalized);
  }, []);

  const selectRole = useCallback(
    (targetIdx: number) => {
      const normalized = ((targetIdx % ORBIT_COUNT) + ORBIT_COUNT) % ORBIT_COUNT;
      const desiredAngle = ORBIT_FRONT_ANGLE - normalized * ORBIT_STEP_RAD;

      if (pausedRef.current) {
        currentAngleRef.current = desiredAngle;
        boostVelocityRef.current = 0;
        commitActiveIndex(normalized);
        return;
      }

      let diff = (desiredAngle - currentAngleRef.current) % (Math.PI * 2);
      if (diff > Math.PI) diff -= Math.PI * 2;
      if (diff < -Math.PI) diff += Math.PI * 2;
      boostVelocityRef.current = diff * 0.0042;
    },
    [commitActiveIndex],
  );

  // Align 3D mobile frame right below the center logo on desktop; mobile CSS handles compact preview sizing
  const positionMobileFrame = useCallback(() => {
    const logoEl = logoRef.current;
    const phoneEl = phoneRef.current;
    if (!logoEl || !phoneEl) return;

    const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1024;
    if (viewportWidth < MOBILE_ORBIT_BREAKPOINT_PX) {
      phoneTopPxRef.current = 0;
      phoneEl.style.top = '';
      return;
    }

    const logoRect = logoEl.getBoundingClientRect();
    const desiredTop = Math.round(logoRect.bottom + 20);
    phoneTopPxRef.current = desiredTop;
    phoneEl.style.top = `${desiredTop}px`;
  }, []);

  // Apply orbital geometry & pupil tracking frame-by-frame via refs
  const applyOrbitFrame = useCallback((nowMs: number, staticMode: boolean) => {
    const arenaEl = arenaRef.current;
    if (!arenaEl) return;

    const arenaRect = arenaEl.getBoundingClientRect();
    const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : arenaRect.width;
    const geometry = getOrbitGeometry({
      viewportWidth,
      arenaWidth: arenaRect.width,
      arenaHeight: arenaRect.height,
    });
    const { rx, ry, iconSizePx, isMobile } = geometry;
    const arenaCenterY = arenaRect.top + arenaRect.height / 2;
    const minFrontY = isMobile
      ? -ry
      : (phoneTopPxRef.current || arenaCenterY + 60) +
        68 +
        (iconSizePx * ORBIT_SCALE_CONFIG.maxScale) / 2 +
        ORBIT_SCALE_CONFIG.centerLiftPx +
        6 -
        arenaCenterY;

    let eyeTargetX = 0;
    let eyeTargetY = 2;

    itemRefs.current.forEach((el, i) => {
      if (!el) return;
      const pose = computeOrbitItemPose({
        index: i,
        currentAngle: currentAngleRef.current,
        rx,
        ry,
        minFrontY,
        nowMs,
        staticMode,
      });

      el.style.transform = pose.transform;
      el.style.opacity = pose.opacity.toFixed(2);
      el.style.zIndex = String(pose.zIndex);

      if (i === activeIdxRef.current) {
        eyeTargetX = Math.max(-3.5, Math.min(3.5, pose.x / 90));
        eyeTargetY = Math.max(-2.5, Math.min(3.5, pose.y / 55));
      }
    });

    const pL = pupilLRef.current;
    const pR = pupilRRef.current;
    if (pL && pR) {
      const tx = `translate(${eyeTargetX.toFixed(2)}px, ${eyeTargetY.toFixed(2)}px)`;
      pL.style.transform = tx;
      pR.style.transform = tx;
    }
  }, []);

  useEffect(() => {
    const syncLayout = () => {
      positionMobileFrame();
      applyOrbitFrame(
        typeof performance !== 'undefined' ? performance.now() : 0,
        pausedRef.current,
      );
    };

    syncLayout();

    window.addEventListener('resize', syncLayout);
    return () => {
      window.removeEventListener('resize', syncLayout);
    };
  }, [positionMobileFrame, applyOrbitFrame, activeIdx]);

  useEffect(() => {
    if (pausedRef.current) {
      applyOrbitFrame(typeof performance !== 'undefined' ? performance.now() : 0, true);
      return;
    }

    lastFrameRef.current = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const dt = Math.min(64, now - lastFrameRef.current);
      lastFrameRef.current = now;

      currentAngleRef.current -= ORBIT_ANGULAR_SPEED * dt;
      if (Math.abs(boostVelocityRef.current) > 0.00001) {
        currentAngleRef.current += boostVelocityRef.current * dt;
        boostVelocityRef.current *= Math.exp(-dt * 0.0065);
      } else {
        boostVelocityRef.current = 0;
      }

      let bestIdx = 0;
      let bestSin = -Infinity;
      for (let i = 0; i < ORBIT_COUNT; i += 1) {
        const s = Math.sin(currentAngleRef.current + i * ORBIT_STEP_RAD);
        if (s > bestSin) {
          bestSin = s;
          bestIdx = i;
        }
      }
      if (bestIdx !== activeIdxRef.current) {
        commitActiveIndex(bestIdx);
      }

      applyOrbitFrame(now, false);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPaused, prefersReducedMotion, commitActiveIndex, applyOrbitFrame]);

  const setItemRef = useCallback(
    (index: number) => (node: HTMLButtonElement | null) => {
      itemRefs.current[index] = node;
    },
    [],
  );

  const activeRole = LANDING_ROLES[activeIdx] ?? LANDING_ROLES[0]!;
  const authenticatedHomeHref = user ? resolvePostLoginRoute({ ...user, isNewUser }) : null;

  return (
    <div
      className={`${styles.stage} ${isPaused || prefersReducedMotion ? styles.pausedAnimations : ''}`}
    >
      <LandingBackgroundScenes activeRoleId={activeRole.id} />

      {/* Full-Size 3D Transparent Mobile Anchored at Bottom */}
      <div ref={phoneRef} className={styles.mobileFrame3d} aria-hidden="true">
        <div className={styles.phoneNotch} />
        <div className={styles.phoneScreenLabel}>CreatorPeep Mobile</div>
      </div>

      {/* Top Bar */}
      <header className={styles.topbar}>
        <div className={styles.brandPill}>
          <span className={styles.brandDot} aria-hidden="true" />
          Instant Web Workspace
        </div>
        <div className={styles.topActions}>
          <Link
            href={authenticatedHomeHref ?? LOGIN_ROUTE}
            onClick={(e) => {
              if (authenticatedHomeHref) {
                e.preventDefault();
                router.replace(authenticatedHomeHref);
              }
            }}
            className={styles.pillBtn}
          >
            Log in
          </Link>
          <Link href={SIGNUP_ROUTE} className={`${styles.pillBtn} ${styles.pillBtnYellow}`}>
            Join Free
          </Link>
        </div>
      </header>

      <main className={styles.mainWorkspace}>
        <LandingOrbitArena
          roles={LANDING_ROLES}
          activeIdx={activeIdx}
          arenaRef={arenaRef}
          logoRef={logoRef}
          pupilLRef={pupilLRef}
          pupilRRef={pupilRRef}
          setItemRef={setItemRef}
          onSelectRole={selectRole}
        />

        <LandingRoleDeck
          roles={LANDING_ROLES}
          activeIdx={activeIdx}
          previousRole={previousRole}
          transitionSeq={transitionSeq}
          isPaused={isPaused || prefersReducedMotion}
          authenticatedHomeHref={authenticatedHomeHref}
          onSelectRole={selectRole}
          onTogglePause={() => setIsPaused((prev) => !prev)}
        />
      </main>
    </div>
  );
}
