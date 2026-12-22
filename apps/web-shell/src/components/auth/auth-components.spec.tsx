import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { OtpInput } from './OtpInput';
import { PasswordStrengthMeter } from './PasswordStrengthMeter';
import { ROLE_CARDS, RoleCard } from './RoleCard';
import { SessionExpiredDialog } from './SessionExpiredDialog';

describe('Public Auth & Onboarding Components', () => {
  it('OtpInput renders 6 numeric boxes with WebOTP-safe attributes and error shake state', () => {
    const html = renderToStaticMarkup(
      <OtpInput
        value="482"
        onChange={vi.fn()}
        error="That code isn't correct. Please try again."
      />,
    );

    const inputMatches = html.match(/<input\b/g) || [];
    expect(inputMatches).toHaveLength(6);
    expect(html).toContain('inputMode="numeric"');
    expect(html).toContain('autoComplete="one-time-code"');
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('cc-anim-shake');
    expect(html).toContain('That code isn&#x27;t correct. Please try again.');
  });

  it('PasswordStrengthMeter displays deterministic strength meter score and rule ticks', () => {
    const html = renderToStaticMarkup(<PasswordStrengthMeter password="Creator2026!" />);
    expect(html).toContain('role="meter"');
    expect(html).toContain('aria-valuenow="4"');
    expect(html).toContain('✓</span><span>At least 8 characters</span>');
    expect(html).toContain('✓</span><span>Contains a number</span>');
    expect(html).toContain('✓</span><span>Contains a special character</span>');
  });

  it('RoleCard renders all 4 self-selectable roles with aria-checked state', () => {
    const html = renderToStaticMarkup(
      <div role="radiogroup">
        {ROLE_CARDS.map((card) => (
          <RoleCard
            key={card.role}
            config={card}
            selected={card.role === 'CREATOR'}
            onSelect={vi.fn()}
          />
        ))}
      </div>,
    );

    expect(html).toContain('Creator / Influencer');
    expect(html).toContain('Production Pro');
    expect(html).toContain('Podcaster');
    expect(html).toContain('Brand');
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain('aria-checked="false"');
  });

  it('SessionExpiredDialog (WEB-15) renders a non-dismissible dialog with single Log In CTA', () => {
    const html = renderToStaticMarkup(<SessionExpiredDialog isOpen={true} onLogin={vi.fn()} />);

    expect(html).toContain('<dialog');
    expect(html).toContain('closedby="none"');
    expect(html).toContain('Session expired');
    expect(html).toContain('For your security, please log in again.');
    expect(html).toContain('>Log In<');
    expect(html).not.toContain('Close dialog');
    expect(html).not.toContain('Dismiss');

    const closedHtml = renderToStaticMarkup(
      <SessionExpiredDialog isOpen={false} onLogin={vi.fn()} />,
    );
    expect(closedHtml).toBe('');
  });
});
