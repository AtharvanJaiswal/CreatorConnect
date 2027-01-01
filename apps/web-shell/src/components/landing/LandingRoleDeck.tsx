import React, { useRef } from 'react';
import Link from 'next/link';
import { buildRoleLoginHref, type LandingRoleConfig } from './landing-roles';
import styles from './create-together.module.css';

interface LandingRoleDeckProps {
  roles: readonly LandingRoleConfig[];
  activeIdx: number;
  previousRole: LandingRoleConfig | null;
  transitionSeq: number;
  isPaused: boolean;
  authenticatedHomeHref?: string | null | undefined;
  onSelectRole: (index: number) => void;
  onTogglePause: () => void;
}

export function LandingRoleDeck({
  roles,
  activeIdx,
  previousRole,
  transitionSeq,
  isPaused,
  authenticatedHomeHref = null,
  onSelectRole,
  onTogglePause,
}: LandingRoleDeckProps) {
  const activeRole = roles[activeIdx] ?? roles[0]!;
  const chipRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    const count = roles.length;
    let nextIdx: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIdx = (idx + 1) % count;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIdx = (idx - 1 + count) % count;
    } else if (event.key === 'Home') {
      nextIdx = 0;
    } else if (event.key === 'End') {
      nextIdx = count - 1;
    }

    if (nextIdx !== null) {
      event.preventDefault();
      onSelectRole(nextIdx);
      chipRefs.current[nextIdx]?.focus();
    }
  };

  return (
    <section className={styles.bottomDeck} aria-label="Creative role overview">
      <div
        className={styles.copySlot}
        role="tabpanel"
        aria-labelledby={`role-tab-${activeRole.id}`}
      >
        {previousRole && transitionSeq > 0 ? (
          <p
            key={`exit-${transitionSeq}-${previousRole.id}`}
            className={`${styles.heroCopy} ${styles.heroCopyExit}`}
            aria-hidden="true"
          >
            {previousRole.copy}
          </p>
        ) : null}
        <p
          key={`enter-${transitionSeq}-${activeRole.id}`}
          className={`${styles.heroCopy} ${transitionSeq > 0 ? styles.heroCopyEnter : ''}`}
        >
          {activeRole.copy}
        </p>
      </div>

      <div className={styles.chipsRow} role="tablist" aria-label="Choose a creative role">
        {roles.map((role, idx) => {
          const isSelected = idx === activeIdx;
          return (
            <button
              key={role.id}
              ref={(el) => {
                chipRefs.current[idx] = el;
              }}
              id={`role-tab-${role.id}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              tabIndex={isSelected ? 0 : -1}
              className={`${styles.roleChip} ${isSelected ? styles.roleChipActive : ''}`}
              onClick={() => onSelectRole(idx)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
            >
              {role.label}
            </button>
          );
        })}
      </div>

      <div className={styles.ctaRow}>
        <Link
          href={authenticatedHomeHref ?? buildRoleLoginHref(activeRole.id)}
          className={styles.ctaMain}
        >
          {activeRole.cta}
        </Link>
        <button
          type="button"
          className={styles.ctrlRound}
          onClick={onTogglePause}
          aria-label={isPaused ? 'Resume orbit animation' : 'Pause orbit animation'}
          title={isPaused ? 'Resume orbit animation' : 'Pause orbit animation'}
        >
          {isPaused ? (
            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
              <path d="M4.5 3.2v9.6l8-4.8-8-4.8z" />
            </svg>
          ) : (
            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
              <rect x="4" y="3" width="2.8" height="10" rx="1" />
              <rect x="9.2" y="3" width="2.8" height="10" rx="1" />
            </svg>
          )}
        </button>
      </div>
    </section>
  );
}
