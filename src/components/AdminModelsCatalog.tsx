import { useMemo, useState } from 'react';
import { Clapperboard, Image as ImageIcon, Pencil, PlugZap, Plus, Search, Trash2 } from 'lucide-react';
import type { AIModelRecord } from '../../shared/types';
import {
  groupModelsForAdminCatalog,
  type AdminModelGroupId,
  type AIProviderFamilyId,
  type ProviderFamilyVisibilityMap,
} from '../lib/providerFamilyUtils';
import { ProviderBrandLogo } from './ProviderBrandLogo';

interface AdminModelsCatalogProps {
  models: AIModelRecord[];
  providerFamilyVisibility: ProviderFamilyVisibilityMap;
  togglingFamilyId: string | null;
  togglingModelId: string | null;
  confirmDeleteModelId: string | null;
  onToggleProviderFamily: (familyId: AIProviderFamilyId, enabled: boolean) => void;
  onBulkToggleFamilyModels: (groupId: AdminModelGroupId, isActive: boolean) => void;
  onToggleModel: (model: AIModelRecord) => void;
  onEditModel: (model: AIModelRecord) => void;
  onDeleteModel: (model: AIModelRecord) => void;
  onOpenAddModel: () => void;
  onOpenModelHub?: () => void;
}

export function AdminModelsCatalog({
  models,
  providerFamilyVisibility,
  togglingFamilyId,
  togglingModelId,
  confirmDeleteModelId,
  onToggleProviderFamily,
  onBulkToggleFamilyModels,
  onToggleModel,
  onEditModel,
  onDeleteModel,
  onOpenAddModel,
  onOpenModelHub,
}: AdminModelsCatalogProps) {
  const [selectedGroup, setSelectedGroup] = useState<'all' | AdminModelGroupId>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const allSections = useMemo(() => groupModelsForAdminCatalog(models), [models]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const visibleSections = useMemo(() => {
    const groupFiltered =
      selectedGroup === 'all'
        ? allSections
        : allSections.filter((section) => section.id === selectedGroup);

    if (!normalizedQuery) return groupFiltered;

    return groupFiltered
      .map((section) => {
        const matched = section.models.filter(
          (m) =>
            m.displayName.toLowerCase().includes(normalizedQuery) ||
            m.modelKey.toLowerCase().includes(normalizedQuery) ||
            m.providerName.toLowerCase().includes(normalizedQuery) ||
            m.capabilities.some((c) => c.toLowerCase().includes(normalizedQuery))
        );
        return {
          ...section,
          models: matched,
        };
      })
      .filter((section) => section.models.length > 0);
  }, [allSections, selectedGroup, normalizedQuery]);

  const totalVisibleModelsForUsers = useMemo(() => {
    const liveIds = new Set<string>();
    for (const section of allSections) {
      if (section.isChatProviderFamily) {
        const famId = section.id as AIProviderFamilyId;
        if (!providerFamilyVisibility[famId]) continue;
      }
      for (const m of section.models) {
        if (m.isActive && m.providerActive) {
          liveIds.add(m.id);
        }
      }
    }
    return liveIds.size;
  }, [allSections, providerFamilyVisibility]);

  return (
    <div className="space-y-5">
      {/* Top Summary & Action Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Control which AI providers and individual models appear to users in the chat workspace.{' '}
            <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-white">
              {totalVisibleModelsForUsers} of {models.length} models live for users
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="relative flex-1 sm:flex-none sm:w-60">
            <Search
              className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search models..."
              aria-label="Search AI models"
              className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-300 dark:border-[#242B3E] bg-white dark:bg-[#0B0E17] text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#4F6BFF]/30"
            />
          </div>

          {onOpenModelHub && (
            <button
              type="button"
              onClick={onOpenModelHub}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-[#242B3E] bg-white dark:bg-[#10131C] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#161B29] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <PlugZap className="w-3.5 h-3.5 shrink-0" />
              <span>Browse API Hub</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenAddModel}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg text-xs font-semibold text-white bg-[#4F6BFF] hover:bg-[#3E58E8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Add AI Model</span>
          </button>
        </div>
      </div>

      {/* Interactive Provider Filter Tabs */}
      <div
        role="tablist"
        aria-label="Filter models by AI provider"
        className="flex items-center gap-1.5 overflow-x-auto pb-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={selectedGroup === 'all'}
          onClick={() => setSelectedGroup('all')}
          className={`inline-flex items-center gap-2 h-9 px-3.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
            selectedGroup === 'all'
              ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-950 dark:border-white'
              : 'bg-white dark:bg-[#10131C] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-[#1E2436] hover:bg-slate-50 dark:hover:bg-[#161B29]'
          }`}
        >
          <span>All Providers</span>
          <span className="font-mono tabular-nums text-[11px] opacity-75">{models.length}</span>
        </button>

        {allSections.map((section) => {
          const isSelected = selectedGroup === section.id;
          const isFamily = section.isChatProviderFamily;
          const familyEnabled = isFamily
            ? providerFamilyVisibility[section.id as AIProviderFamilyId] !== false
            : true;

          return (
            <button
              key={section.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setSelectedGroup(section.id)}
              className={`inline-flex items-center gap-2 h-9 px-3.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                isSelected
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-950 dark:border-white'
                  : 'bg-white dark:bg-[#10131C] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-[#1E2436] hover:bg-slate-50 dark:hover:bg-[#161B29]'
              } ${!familyEnabled ? 'opacity-65' : ''}`}
            >
              {isFamily ? (
                <ProviderBrandLogo family={section.id as AIProviderFamilyId} size="sm" />
              ) : section.id === 'image' ? (
                <ImageIcon className="w-3.5 h-3.5 shrink-0 text-slate-500" aria-hidden="true" />
              ) : (
                <Clapperboard className="w-3.5 h-3.5 shrink-0 text-slate-500" aria-hidden="true" />
              )}
              <span>{section.label}</span>
              <span className="font-mono tabular-nums text-[11px] opacity-75">
                {section.activeCount}/{section.totalCount}
              </span>
            </button>
          );
        })}
      </div>

      {/* Empty Search Result */}
      {visibleSections.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-[#1E2436] bg-white dark:bg-[#10131C] p-10 text-center">
          <p className="text-sm font-medium text-slate-900 dark:text-white">
            No models match &ldquo;{searchQuery}&rdquo;
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Clear your search or switch to All Providers to view the complete lineup.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedGroup('all');
            }}
            className="mt-4 px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-300 dark:border-[#242B3E] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#171C2C]"
          >
            Reset filters
          </button>
        </div>
      ) : (
        /* Separate Provider-Grouped Sections */
        <div className="space-y-5">
          {visibleSections.map((section) => {
            const isFamily = section.isChatProviderFamily;
            const familyId = isFamily ? (section.id as AIProviderFamilyId) : null;
            const providerEnabled = familyId ? providerFamilyVisibility[familyId] !== false : true;
            const isBusyFamily = togglingFamilyId === section.id;

            const liveForUsersCount = providerEnabled
              ? section.models.filter((m) => m.isActive && m.providerActive).length
              : 0;

            return (
              <section
                key={section.id}
                data-testid={`admin-provider-group-${section.id}`}
                className="rounded-xl border border-slate-200 dark:border-[#1E2436] bg-white dark:bg-[#10131C] overflow-hidden"
              >
                {/* Provider Group Header */}
                <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1B2030] flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/60 dark:bg-[#0D111A]">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-white dark:bg-[#161C2C] border border-slate-200 dark:border-[#242B3E] flex items-center justify-center shrink-0">
                      {familyId ? (
                        <ProviderBrandLogo family={familyId} size="md" />
                      ) : section.id === 'image' ? (
                        <ImageIcon
                          className="w-[18px] h-[18px] text-slate-600 dark:text-slate-300"
                          aria-hidden="true"
                        />
                      ) : (
                        <Clapperboard
                          className="w-[18px] h-[18px] text-slate-600 dark:text-slate-300"
                          aria-hidden="true"
                        />
                      )}
                    </span>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
                          {section.label}
                        </h3>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {section.subtitle}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                        <span>
                          {section.activeCount}/{section.totalCount} models enabled
                        </span>
                        <span aria-hidden="true"> · </span>
                        {isFamily ? (
                          providerEnabled && liveForUsersCount > 0 ? (
                            <span className="text-emerald-700 dark:text-emerald-400 font-sans font-medium">
                              Visible to users ({liveForUsersCount} live)
                            </span>
                          ) : !providerEnabled ? (
                            <span className="text-amber-700 dark:text-amber-400 font-sans font-medium">
                              Hidden from users (provider disabled)
                            </span>
                          ) : (
                            <span className="text-amber-700 dark:text-amber-400 font-sans font-medium">
                              Hidden from users (no active models)
                            </span>
                          )
                        ) : (
                          <span className="text-emerald-700 dark:text-emerald-400 font-sans font-medium">
                            {liveForUsersCount} active in {section.id === 'image' ? 'Image Studio' : 'Video Studio'}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  {/* Provider-Level Controls: Bulk Model Actions + Provider Visibility Switch */}
                  <div className="flex items-center gap-3 flex-wrap shrink-0">
                    {section.totalCount > 0 && (
                      <div className="flex items-center gap-2 text-xs">
                        {section.activeCount < section.totalCount && (
                          <button
                            type="button"
                            disabled={isBusyFamily}
                            onClick={() => onBulkToggleFamilyModels(section.id, true)}
                            className="text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white underline underline-offset-2 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                          >
                            Enable all
                          </button>
                        )}
                        {section.activeCount > 0 && section.activeCount < section.totalCount && (
                          <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                            ·
                          </span>
                        )}
                        {section.activeCount > 0 && (
                          <button
                            type="button"
                            disabled={isBusyFamily}
                            onClick={() => onBulkToggleFamilyModels(section.id, false)}
                            className="text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 underline underline-offset-2 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                          >
                            Disable all
                          </button>
                        )}
                      </div>
                    )}

                    {familyId && (
                      <div className="flex items-center gap-2.5 pl-3 border-l border-slate-200 dark:border-[#232A3E]">
                        <span
                          className={`text-xs font-medium whitespace-nowrap ${
                            providerEnabled
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {providerEnabled ? 'Provider Enabled' : 'Provider Disabled'}
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={providerEnabled}
                          aria-label={`Toggle ${section.label} provider visibility for users`}
                          data-testid={`provider-toggle-${familyId}`}
                          disabled={isBusyFamily}
                          onClick={() => onToggleProviderFamily(familyId, !providerEnabled)}
                          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6BFF] disabled:opacity-50 ${
                            providerEnabled
                              ? 'bg-emerald-600 dark:bg-emerald-500'
                              : 'bg-slate-300 dark:bg-[#2A3248]'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                              providerEnabled ? 'translate-x-6' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Models Table for This Provider */}
                {section.models.length === 0 ? (
                  <div className="px-5 py-6 text-xs text-slate-500 dark:text-slate-400">
                    No models configured under {section.label} yet. Click &ldquo;Add AI Model&rdquo;
                    above to register one.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200/80 dark:border-[#1B2030] text-xs text-slate-500 dark:text-slate-400">
                          <th className="py-2.5 px-5 font-medium">Model</th>
                          <th className="py-2.5 px-4 font-medium">API Route</th>
                          <th className="py-2.5 px-4 text-right font-medium">API Cost</th>
                          <th className="py-2.5 px-4 text-right font-medium">Min Tier</th>
                          <th className="py-2.5 px-4 text-right font-medium">User Visibility</th>
                          <th className="py-2.5 px-5 text-right font-medium">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/60 dark:divide-[#1B2030]">
                        {section.models.map((m) => {
                          const isBusyModel = togglingModelId === m.id;
                          const effectivelyLive = providerEnabled && m.isActive && m.providerActive;
                          const isImageOnly =
                            m.capabilities.includes('image') && !m.capabilities.includes('chat');
                          const isVideoOnly =
                            m.capabilities.includes('video') && !m.capabilities.includes('chat');
                          const avgPer1m =
                            (Math.max(0, m.providerInputCostPer1m) +
                              Math.max(0, m.providerOutputCostPer1m)) /
                            2;

                          return (
                            <tr
                              key={m.id}
                              data-testid={`admin-model-row-${m.id}`}
                              className={`transition-colors hover:bg-slate-50/70 dark:hover:bg-[#141926]/60 ${
                                !providerEnabled || !m.isActive ? 'opacity-65' : ''
                              }`}
                            >
                              <td className="py-3 px-5">
                                <p className="font-medium text-slate-900 dark:text-white leading-snug">
                                  {m.displayName}
                                </p>
                                <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                                  {m.modelKey} · {m.capabilities.join(', ')}
                                </p>
                                {!m.providerActive && (
                                  <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-0.5">
                                    Backend route &ldquo;{m.providerName}&rdquo; is disabled in AI
                                    Providers tab
                                  </p>
                                )}
                              </td>
                              <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                {m.providerName}
                              </td>
                              <td className="py-3 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-200">
                                {isImageOnly || isVideoOnly ? (
                                  <span>
                                    ${m.providerOutputCostPer1m.toFixed(2)} /{' '}
                                    {isVideoOnly ? 'clip' : 'image'}
                                  </span>
                                ) : (
                                  <div>
                                    <div>
                                      ${m.providerInputCostPer1m} / ${m.providerOutputCostPer1m} per 1M
                                    </div>
                                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                      Avg ${Number(avgPer1m.toFixed(3))} / 1M
                                    </div>
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-200">
                                {m.minPlanTier === 0 ? 'Free (0)' : `Tier ${m.minPlanTier}`}
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center justify-end gap-2">
                                  <span
                                    className={`text-xs font-medium ${
                                      effectivelyLive
                                        ? 'text-emerald-700 dark:text-emerald-400'
                                        : 'text-slate-500 dark:text-slate-400'
                                    }`}
                                  >
                                    {!providerEnabled
                                      ? 'Provider off'
                                      : m.isActive
                                        ? 'Enabled'
                                        : 'Disabled'}
                                  </span>
                                  <button
                                    type="button"
                                    role="switch"
                                    aria-checked={m.isActive}
                                    aria-label={`Enable or disable ${m.displayName}`}
                                    data-testid={`model-toggle-${m.id}`}
                                    disabled={isBusyModel}
                                    onClick={() => onToggleModel(m)}
                                    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6BFF] disabled:opacity-50 ${
                                      m.isActive
                                        ? 'bg-emerald-600 dark:bg-emerald-500'
                                        : 'bg-slate-300 dark:bg-[#2A3248]'
                                    }`}
                                  >
                                    <span
                                      className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                                        m.isActive ? 'translate-x-4.5' : 'translate-x-1'
                                      }`}
                                    />
                                  </button>
                                </div>
                              </td>
                              <td className="py-3 px-5 text-right space-x-1.5 whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => onEditModel(m)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-[#242B3E] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#171C2C] cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteModel(m)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-red-200 dark:border-red-500/30 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>
                                    {confirmDeleteModelId === m.id ? 'Confirm' : 'Delete'}
                                  </span>
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
