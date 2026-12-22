'use client';

import React, { useEffect, useState } from 'react';
import type { CategoryResponse, SkillProficiency, SkillResponse } from '@creatorconnect/contracts';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../../../../providers/auth-provider';
import { profileService } from '../../../../lib/profile-service';
import { cycleSkillProficiency } from '../../../../lib/profile-validation';
import { AuthButton } from '../../../../components/auth/AuthButton';
import { AuthTextField } from '../../../../components/auth/AuthTextField';
import { ProfilePageHeader } from '../../../../components/profile/ProfileHeader';
import { CategoryChipPicker } from '../../../../components/profile/CategoryChipPicker';
import { SkillProficiencyRow } from '../../../../components/profile/SkillProficiencyRow';
import { UnsavedChangesModal } from '../../../../components/profile/UnsavedChangesModal';
import { useUnsavedChangesGuard } from '../../../../components/profile/useUnsavedChangesGuard';

interface SelectedSkillEntry {
  skillId: string;
  proficiency: SkillProficiency;
}

export default function CategorySkillsPage() {
  const { user, accessToken } = useAuth();

  const [categories, setCategories] = useState<CategoryResponse[]>([]);
  const [skills, setSkills] = useState<SkillResponse[]>([]);
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([]);
  const [selectedSkills, setSelectedSkills] = useState<SelectedSkillEntry[]>([]);
  const [skillQuery, setSkillQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const roles = Array.isArray(user?.roles) ? user.roles : [];
  const isCreator = roles.includes('CREATOR');

  const guard = useUnsavedChangesGuard({ selectedCategoryIds, selectedSkills });

  useEffect(() => {
    let active = true;
    if (!accessToken) return;

    Promise.all([
      profileService.getActiveCategories(),
      profileService.getActiveSkills(),
      profileService.getMeProfiles(accessToken),
    ])
      .then(([activeCats, activeSkills, meProfiles]) => {
        if (!active) return;
        setCategories(activeCats);
        setSkills(activeSkills);

        const initialCategoryIds = (meProfiles.creator?.categories || []).map((c) => c.id);
        const initialSkills = (meProfiles.skills || []).map((s) => ({
          skillId: s.skillId,
          proficiency: s.proficiency,
        }));

        setSelectedCategoryIds(initialCategoryIds);
        setSelectedSkills(initialSkills);
        guard.markSavedSnapshot({
          selectedCategoryIds: initialCategoryIds,
          selectedSkills: initialSkills,
        });
      })
      .catch((err: unknown) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load categories and skills.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken]);

  const toggleCategory = (categoryId: string) => {
    setSelectedCategoryIds((prev) => {
      if (prev.includes(categoryId)) return prev.filter((id) => id !== categoryId);
      if (prev.length >= 3) return prev;
      return [...prev, categoryId];
    });
  };

  const toggleSkill = (skillId: string) => {
    setSelectedSkills((prev) => {
      if (prev.some((s) => s.skillId === skillId)) {
        return prev.filter((s) => s.skillId !== skillId);
      }
      if (prev.length >= 10) return prev;
      return [...prev, { skillId, proficiency: 'INTERMEDIATE' }];
    });
  };

  const cycleSkill = (skillId: string) => {
    setSelectedSkills((prev) =>
      prev.map((item) =>
        item.skillId === skillId
          ? { ...item, proficiency: cycleSkillProficiency(item.proficiency) }
          : item,
      ),
    );
  };

  const nextRoleHref = roles.includes('BRAND')
    ? '/profile/company-details'
    : roles.includes('PROFESSIONAL') && !isCreator
      ? '/profile/professional-details'
      : roles.includes('PODCASTER') && !isCreator
        ? '/profile/podcast-details'
        : '/profile/creator-details';

  const handleSave = async () => {
    setErrorMsg(null);
    if (isCreator && (selectedCategoryIds.length < 1 || selectedCategoryIds.length > 3)) {
      setErrorMsg('Please select between 1 and 3 primary categories.');
      return;
    }

    setSaving(true);
    try {
      if (isCreator) {
        await profileService.updateCreatorProfile(
          { categoryIds: selectedCategoryIds },
          accessToken,
        );
      }
      await profileService.updateUserSkills({ skills: selectedSkills }, accessToken);
      guard.markSavedSnapshot({ selectedCategoryIds, selectedSkills });
      guard.navigateWithGuard(nextRoleHref);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save categories and skills.');
    } finally {
      setSaving(false);
    }
  };

  const filteredSkills = skills.filter((s) =>
    s.name.toLowerCase().includes(skillQuery.trim().toLowerCase()),
  );

  return (
    <div>
      <ProfilePageHeader
        crumb="Profile Setup / Category & Skills"
        title="Category & Skills"
        subtitle="Select 1 to 3 primary categories and up to 10 skills with your proficiency level."
      />

      {errorMsg ? (
        <div
          role="alert"
          className="mb-4 rounded-[14px] border border-[#F6C4C0] bg-[#FDF0EE] px-4 py-3 text-[12.5px] font-semibold text-[#D8483C]"
        >
          {errorMsg}
        </div>
      ) : null}

      {loading ? (
        <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-10 flex items-center justify-center gap-3 text-sm font-semibold text-[#6F675E]">
          <Loader2 className="w-5 h-5 animate-spin text-[#FFD64A]" />
          <span>Loading taxonomy catalog…</span>
        </div>
      ) : (
        <div className="space-y-4">
          <section className="bg-white border border-[#E7E0D5] rounded-[20px] p-5 shadow-[0_3px_12px_rgba(20,17,15,0.04)]">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-[15px] font-extrabold text-[#14110F]">Primary Categories</h2>
              <span className="px-3 py-1 rounded-full bg-[#F2ECE1] text-[11.5px] font-bold">
                {selectedCategoryIds.length} of 3 selected
              </span>
            </div>

            {categories.length === 0 ? (
              <p className="text-[12.5px] text-[#6F675E]">No active categories returned by API.</p>
            ) : (
              <CategoryChipPicker
                categories={categories}
                selectedIds={selectedCategoryIds}
                onToggle={toggleCategory}
                maxSelection={3}
              />
            )}
          </section>

          <section className="bg-white border border-[#E7E0D5] rounded-[20px] p-5 shadow-[0_3px_12px_rgba(20,17,15,0.04)]">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-[15px] font-extrabold text-[#14110F]">Skills &amp; Expertise</h2>
              <span className="px-3 py-1 rounded-full bg-[#F2ECE1] text-[11.5px] font-bold">
                {selectedSkills.length} of 10 skills
              </span>
            </div>

            <div className="mb-3">
              <AuthTextField
                id="skills-search"
                label="Filter skills"
                placeholder="Search skills (e.g. Color Grading, Drone Operation)..."
                value={skillQuery}
                onChange={(e) => setSkillQuery(e.target.value)}
              />
            </div>

            <div className="space-y-2.5">
              {filteredSkills.length === 0 ? (
                <p className="text-[12.5px] text-[#6F675E]">No matching active skills found.</p>
              ) : (
                filteredSkills.map((skill) => {
                  const chosen = selectedSkills.find((s) => s.skillId === skill.id);
                  return (
                    <SkillProficiencyRow
                      key={skill.id}
                      name={skill.name}
                      selected={Boolean(chosen)}
                      proficiency={chosen?.proficiency}
                      disabledAdd={selectedSkills.length >= 10}
                      onToggle={() => toggleSkill(skill.id)}
                      onCycleProficiency={() => cycleSkill(skill.id)}
                    />
                  );
                })
              )}
            </div>

            <div className="flex items-center justify-between gap-3 pt-5 mt-5 border-t border-[#E7E0D5]">
              <AuthButton
                variant="outline"
                onClick={() => guard.navigateWithGuard('/profile/basic-info')}
              >
                ← Basic Information
              </AuthButton>
              <AuthButton variant="primary" loading={saving} onClick={handleSave}>
                Save &amp; Continue →
              </AuthButton>
            </div>
          </section>
        </div>
      )}

      <UnsavedChangesModal
        isOpen={guard.modalOpen}
        onKeepEditing={guard.keepEditing}
        onDiscard={guard.discardAndNavigate}
      />
    </div>
  );
}
