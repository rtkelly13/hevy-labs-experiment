'use client';

import { useMemo, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  InlineAction,
  Progress,
  SeverityBadge,
  StatCard,
  useCopyToClipboard,
  useToast,
} from '@rtkelly-labs/design-system';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Check,
  Copy,
  Database,
  GitMerge,
  Layers,
  Pin,
  Scale,
  Sparkles,
} from 'lucide-react';
import { STATION_BY_KIND } from '@/lib/gym/catalog';
import type { GymSpec, GymStation } from '@/lib/gym/schema';
import {
  auditEquipmentTaxonomy,
  serializeTaxonomyProposalJson,
  type CatalogGapKind,
  type PrNormalizationScope,
  type PrVarianceRisk,
} from '@/lib/gym/taxonomyAudit';
import type { HevyExerciseTemplate, HevyWorkout } from '@/lib/hevy/types';

export interface TaxonomyHygienePanelProps {
  workouts: readonly HevyWorkout[];
  templates: readonly HevyExerciseTemplate[];
  gym: GymSpec;
  allGyms?: readonly GymSpec[];
  /** Optional currently selected station on the floorplan; enables 1-click "Pin to Station". */
  selectedStation?: GymStation | null;
  /** Optional callback to bind a Hevy templateId directly to a gym station's hevyBinding. */
  onPinTemplateToStation?: (templateId: string, stationId: string) => void;
  /** Optional callback to focus a matched station on the active gym canvas. */
  onSelectStation?: (stationId: string, levelId: string) => void;
  className?: string;
}

function scoreAccent(score: number): 'success' | 'info' | 'warning' | 'danger' {
  if (score >= 80) return 'success';
  if (score >= 60) return 'info';
  if (score >= 40) return 'warning';
  return 'danger';
}

function scoreSeverity(score: number): 'resolved' | 'info' | 'warning' | 'critical' {
  if (score >= 80) return 'resolved';
  if (score >= 60) return 'info';
  if (score >= 40) return 'warning';
  return 'critical';
}

function scoreLabel(score: number): string {
  if (score >= 80) return 'CLEAN TAXONOMY';
  if (score >= 60) return 'GOOD · REFINABLE';
  if (score >= 40) return 'NEEDS HYGIENE';
  return 'FRAGMENTED';
}

function riskSeverity(risk: PrVarianceRisk): 'critical' | 'warning' | 'info' {
  switch (risk) {
    case 'high':
      return 'critical';
    case 'medium':
      return 'warning';
    case 'low':
      return 'info';
  }
}

function gapSeverity(kind: CatalogGapKind): 'critical' | 'warning' | 'info' {
  switch (kind) {
    case 'unmatched_everywhere':
      return 'critical';
    case 'unmatched_in_active_gym':
      return 'warning';
    case 'equipment_fallback_only':
      return 'info';
  }
}

function gapLabel(kind: CatalogGapKind): string {
  switch (kind) {
    case 'unmatched_everywhere':
      return 'MISSING IN CATALOG';
    case 'unmatched_in_active_gym':
      return 'MISSING AT CLUB';
    case 'equipment_fallback_only':
      return 'EQUIPMENT FALLBACK';
  }
}

function prScopeLabel(scope: PrNormalizationScope): string {
  switch (scope) {
    case 'station_id':
      return 'SCOPE: STATION ID';
    case 'gym_id':
      return 'SCOPE: GYM ID';
    case 'global_ok_with_tag':
      return 'GLOBAL + @GYM TAG';
  }
}

function formatEquipmentTag(equipment: string | null): string {
  if (!equipment || !equipment.trim()) return 'unspecified';
  return equipment.toLowerCase();
}

export function TaxonomyHygienePanel({
  workouts,
  templates,
  gym,
  allGyms,
  selectedStation,
  onPinTemplateToStation,
  onSelectStation,
  className,
}: TaxonomyHygienePanelProps) {
  const { show } = useToast();
  const { copied, copy } = useCopyToClipboard(2400);

  const [showUnpinnedOnly, setShowUnpinnedOnly] = useState<boolean>(false);
  const [showJsonPreview, setShowJsonPreview] = useState<boolean>(false);

  const audit = useMemo(
    () =>
      auditEquipmentTaxonomy({
        workouts,
        templates,
        gym,
        allGyms,
      }),
    [allGyms, gym, templates, workouts],
  );

  const proposalJson = useMemo(() => serializeTaxonomyProposalJson(audit), [audit]);

  const selectedEquipmentStation =
    selectedStation && STATION_BY_KIND[selectedStation.kind].isEquipment
      ? selectedStation
      : null;

  const selectedStationLabel = selectedEquipmentStation
    ? (selectedEquipmentStation.label ?? STATION_BY_KIND[selectedEquipmentStation.kind].name)
    : null;

  const visibleRefinements = useMemo(
    () =>
      showUnpinnedOnly
        ? audit.refinements.filter((item) => !item.alreadyPinnedToStation)
        : audit.refinements,
    [audit.refinements, showUnpinnedOnly],
  );

  const handleCopyProposalJson = async () => {
    const ok = await copy(proposalJson);
    if (ok) {
      show({
        title: 'Taxonomy proposal JSON copied',
        description: `${audit.summary.coarseOrCustomCount} refinements, ${audit.summary.catalogGapCount} gaps, ${audit.summary.crossGymPrAlertCount} cross-gym PR alerts (${audit.schemaVersion}).`,
        intent: 'success',
      });
    } else {
      setShowJsonPreview(true);
      show({
        title: 'Clipboard unavailable',
        description: 'Expanded the JSON proposal preview below so you can copy it manually.',
        intent: 'warning',
      });
    }
  };

  const handlePinToStation = (templateId: string, title: string, stationId: string, stationName: string) => {
    if (!onPinTemplateToStation) return;
    onPinTemplateToStation(templateId, stationId);
    show({
      title: 'Exercise pinned to station',
      description: `Bound "${title}" to ${stationName} for exact machine-level tracking.`,
      intent: 'success',
    });
  };

  return (
    <div className={`flex flex-col gap-4 ${className ?? ''}`.trim()}>
      {/* 1. Data Hygiene Overview & Proposal Export */}
      <Card
        variant="panel"
        accent={scoreAccent(audit.hygieneScore)}
        badge="TAXONOMY & DATA HYGIENE"
        title={`Hevy Equipment Hygiene · ${audit.hygieneScore}%`}
        description={`Auditing ${audit.summary.totalTemplatesAnalyzed} templates across ${gym.name} (${audit.equipmentStationCount} stations) to refine coarse equipment buckets, merge custom aliases, and normalize cross-gym PRs.`}
      >
        <div className="mt-3 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <SeverityBadge severity={scoreSeverity(audit.hygieneScore)}>
                {scoreLabel(audit.hygieneScore)}
              </SeverityBadge>
              <Badge accent="quiet">{audit.schemaVersion}</Badge>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <InlineAction
                tone="quiet"
                onClick={() => setShowJsonPreview((prev) => !prev)}
              >
                {showJsonPreview ? 'hide json payload' : 'preview json payload'}
              </InlineAction>
              <Button
                type="button"
                size="sm"
                variant="primary"
                onClick={handleCopyProposalJson}
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{copied ? 'PROPOSAL JSON COPIED' : 'COPY TAXONOMY PROPOSAL JSON'}</span>
              </Button>
            </div>
          </div>

          <Progress
            value={audit.hygieneScore}
            max={100}
            label="Overall Equipment Data Hygiene Score"
            showValue
            accent={scoreAccent(audit.hygieneScore)}
          />

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 font-mono text-[11px]">
            <div className="border-2 border-edge-default bg-surface-sunken px-2 py-1.5">
              <div className="text-content-muted">SPECIFICITY</div>
              <div className="mt-0.5 font-bold text-content-primary">
                {audit.scoreBreakdown.specificityScore}%
              </div>
            </div>
            <div className="border-2 border-edge-default bg-surface-sunken px-2 py-1.5">
              <div className="text-content-muted">DEDUP</div>
              <div className="mt-0.5 font-bold text-content-primary">
                {audit.scoreBreakdown.dedupScore}%
              </div>
            </div>
            <div className="border-2 border-edge-default bg-surface-sunken px-2 py-1.5">
              <div className="text-content-muted">CATALOG FIT</div>
              <div className="mt-0.5 font-bold text-content-primary">
                {audit.scoreBreakdown.coverageScore}%
              </div>
            </div>
            <div className="border-2 border-edge-default bg-surface-sunken px-2 py-1.5">
              <div className="text-content-muted">PR SCOPING</div>
              <div className="mt-0.5 font-bold text-content-primary">
                {audit.scoreBreakdown.prReadinessScore}%
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              title="Coarse / Custom"
              value={String(audit.summary.coarseOrCustomCount)}
              subtitle={`${audit.summary.pinnedRefinementsCount} pinned to station`}
              icon={Layers}
              accent={audit.summary.coarseOrCustomCount > 0 ? 'warning' : 'success'}
            />
            <StatCard
              title="Catalog Gaps"
              value={String(audit.summary.catalogGapCount)}
              subtitle={`${audit.summary.catalogGapSets} affected sets`}
              icon={Database}
              accent={audit.summary.catalogGapCount > 0 ? 'danger' : 'success'}
            />
            <StatCard
              title="Merge Candidates"
              value={String(audit.summary.duplicateCandidateCount)}
              subtitle="Custom & alias pairs"
              icon={GitMerge}
              accent={audit.summary.duplicateCandidateCount > 0 ? 'warning' : 'success'}
            />
            <StatCard
              title="Cross-Gym PRs"
              value={String(audit.summary.crossGymPrAlertCount)}
              subtitle={`${audit.summary.highVariancePrCount} high-variance`}
              icon={Scale}
              accent={audit.summary.highVariancePrCount > 0 ? 'danger' : 'info'}
            />
          </div>

          {showJsonPreview && (
            <div className="border-2 border-edge-strong bg-surface-sunken p-3">
              <div className="mb-1.5 flex items-center justify-between font-mono text-[11px] text-content-muted">
                <span>STRUCTURED PAYLOAD ({audit.schemaVersion})</span>
                <span>{proposalJson.length.toLocaleString('en-US')} bytes</span>
              </div>
              <pre className="max-h-64 overflow-auto font-mono text-[11px] leading-relaxed text-content-secondary">
                {proposalJson}
              </pre>
            </div>
          )}
        </div>
      </Card>

      {/* 2. Coarse-to-Fine Canonical Machine Refinements */}
      <Card
        variant="panel"
        accent="primary"
        badge={`${audit.refinements.length} REFINEMENTS`}
        title="Coarse → Canonical Machine Refinements"
        description="Upgrades generic Hevy buckets (machine, cable, other, cardio, custom) into biomechanically distinct machine archetypes with pulley-ratio & resistance-curve notes."
      >
        <div className="mt-3 flex flex-col gap-3 font-mono text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-edge-subtle pb-2">
            <span className="text-content-muted">
              {selectedStationLabel
                ? `Selected station ready for 1-click pin: ${selectedStationLabel}`
                : 'Select a station or use matched station links below to pin bindings.'}
            </span>
            {audit.summary.pinnedRefinementsCount > 0 && (
              <InlineAction
                tone="quiet"
                onClick={() => setShowUnpinnedOnly((v) => !v)}
              >
                {showUnpinnedOnly ? 'show all refinements' : 'hide already pinned'}
              </InlineAction>
            )}
          </div>

          {visibleRefinements.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {visibleRefinements.map((item) => {
                const targetStationId =
                  selectedEquipmentStation?.id ?? item.matchedStationId;
                const targetStationName =
                  selectedStationLabel ?? item.matchedStationLabel ?? 'Station';

                return (
                  <li
                    key={item.templateId}
                    className="flex flex-col gap-2 border-2 border-edge-default bg-surface-raised p-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-content-primary">{item.title}</span>
                          <Badge accent="quiet">{formatEquipmentTag(item.currentEquipment)}</Badge>
                          {item.isCustom && <Badge accent="secondary">CUSTOM</Badge>}
                          <ArrowRight
                            className="h-3.5 w-3.5 shrink-0 text-accent-primary"
                            aria-hidden="true"
                          />
                          <Badge accent="primary">{item.proposedArchetypeLabel}</Badge>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-content-muted">
                          <span>archetype: {item.proposedArchetypeId}</span>
                          <span>·</span>
                          <span>{Math.round(item.confidence * 100)}% conf</span>
                          {item.setsLogged > 0 && (
                            <>
                              <span>·</span>
                              <span>
                                {item.setsLogged} sets ({item.occurrences} sessions)
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        <SeverityBadge severity={riskSeverity(item.prVarianceRisk)}>
                          {item.prVarianceRisk.toUpperCase()} PR VARIANCE
                        </SeverityBadge>
                      </div>
                    </div>

                    <p className="border-l-2 border-edge-strong pl-2.5 text-[11px] leading-relaxed text-content-secondary">
                      {item.biomechanicsNote}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-edge-subtle pt-2">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-content-muted">
                        {item.matchedStationId && item.matchedStationLabel ? (
                          onSelectStation && item.matchedLevelId ? (
                            <InlineAction
                              onClick={() =>
                                onSelectStation(item.matchedStationId!, item.matchedLevelId!)
                              }
                            >
                              {item.matchedLevelCode ?? 'GF'} · {item.matchedStationLabel}
                            </InlineAction>
                          ) : (
                            <Badge accent="info">
                              {item.matchedLevelCode ?? 'GF'} · {item.matchedStationLabel}
                            </Badge>
                          )
                        ) : (
                          <span>No matching station on {gym.name}</span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {item.alreadyPinnedToStation ? (
                          <Badge accent="success">PINNED TO STATION</Badge>
                        ) : onPinTemplateToStation && targetStationId ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              handlePinToStation(
                                item.templateId,
                                item.title,
                                targetStationId,
                                targetStationName,
                              )
                            }
                          >
                            <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {selectedStationLabel
                                ? `PIN TO ${selectedStationLabel.toUpperCase()}`
                                : 'PIN TO STATION'}
                            </span>
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="flex items-center gap-2 border-2 border-edge-subtle bg-surface-sunken p-3 text-content-muted">
              <Sparkles className="h-4 w-4 shrink-0 text-intent-success" aria-hidden="true" />
              <span>
                All coarse and custom exercise templates are already refined or pinned to stations.
              </span>
            </div>
          )}
        </div>
      </Card>

      {/* 3. Near-Duplicate & Custom Exercise Merge Candidates */}
      <Card
        variant="panel"
        accent={audit.duplicateCandidates.length > 0 ? 'warning' : 'success'}
        badge={`${audit.duplicateCandidates.length} ALIAS PAIRS`}
        title="Near-Duplicate & Custom Exercise Merge Candidates"
        description="Normalizes exercise titles (stripping OEM brand names, parentheticals, and punctuation) to spot custom duplicates that fragment progression history."
      >
        <div className="mt-3 flex flex-col gap-2 font-mono text-xs">
          {audit.duplicateCandidates.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {audit.duplicateCandidates.map((dup) => (
                <li
                  key={dup.id}
                  className="flex flex-col gap-1.5 border-2 border-edge-default bg-surface-raised p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-content-primary">{dup.duplicateTitle}</span>
                      {dup.duplicateIsCustom && <Badge accent="secondary">CUSTOM</Badge>}
                      <ArrowRight
                        className="h-3.5 w-3.5 shrink-0 text-accent-primary"
                        aria-hidden="true"
                      />
                      <span className="font-bold text-intent-success">{dup.canonicalTitle}</span>
                      {!dup.canonicalIsCustom && <Badge accent="info">BUILT-IN</Badge>}
                    </div>
                    <Badge accent="warning">{Math.round(dup.similarity * 100)}% MATCH</Badge>
                  </div>
                  <div className="text-[11px] text-content-muted">
                    normalized key: <span className="text-content-primary">{dup.normalizedKey}</span> ·{' '}
                    {dup.strippedBrandOrNoise
                      ? 'brand/parenthetical noise stripped'
                      : 'token-equivalent movement'}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex items-center gap-2 border-2 border-edge-subtle bg-surface-sunken p-3 text-content-muted">
              <Check className="h-4 w-4 shrink-0 text-intent-success" aria-hidden="true" />
              <span>
                Zero duplicate or brand-aliased exercise templates detected across your library.
              </span>
            </div>
          )}
        </div>
      </Card>

      {/* 4. Catalog Gap Signals */}
      <Card
        variant="panel"
        accent={audit.catalogGaps.length > 0 ? 'danger' : 'success'}
        badge={`${audit.catalogGaps.length} CATALOG GAPS`}
        title="Catalog Gap Signals (Ranked by Set Volume)"
        description="Workout exercises lacking a native station match across mapped gyms (or falling back to generic equipment) — prioritized so Hevy knows which machine archetypes to ship next."
      >
        <div className="mt-3 flex flex-col gap-2 font-mono text-xs">
          {audit.catalogGaps.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {audit.catalogGaps.map((gap) => (
                <li
                  key={gap.templateId}
                  className="flex flex-col gap-2 border-2 border-edge-default bg-surface-raised p-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-content-primary">{gap.title}</span>
                        <Badge accent="quiet">{formatEquipmentTag(gap.equipment)}</Badge>
                        {gap.isCustom && <Badge accent="secondary">CUSTOM</Badge>}
                      </div>
                      <div className="mt-1 text-[11px] text-content-muted">
                        Suggested catalog archetype:{' '}
                        <span className="font-bold text-content-primary">
                          {gap.suggestedArchetypeLabel}
                        </span>{' '}
                        ({gap.suggestedArchetypeId}) · Matched natively at {gap.matchedGymCount}/
                        {gap.totalGymsChecked} gyms
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <Badge accent="primary">{gap.totalSets} SETS</Badge>
                      <SeverityBadge severity={gapSeverity(gap.gapKind)}>
                        {gapLabel(gap.gapKind)}
                      </SeverityBadge>
                    </div>
                  </div>

                  <p className="text-[11px] leading-relaxed text-content-secondary">
                    {gap.catalogRecommendation}
                  </p>

                  {onPinTemplateToStation && selectedEquipmentStation && selectedStationLabel && (
                    <div className="flex items-center justify-end border-t border-edge-subtle pt-2">
                      <InlineAction
                        onClick={() =>
                          handlePinToStation(
                            gap.templateId,
                            gap.title,
                            selectedEquipmentStation.id,
                            selectedStationLabel,
                          )
                        }
                      >
                        pin gap to {selectedStationLabel}
                      </InlineAction>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex items-center gap-2 border-2 border-edge-subtle bg-surface-sunken p-3 text-content-muted">
              <Sparkles className="h-4 w-4 shrink-0 text-intent-success" aria-hidden="true" />
              <span>
                100% of logged workout sets matched native stations on {gym.name} with zero generic
                equipment fallbacks.
              </span>
            </div>
          )}
        </div>
      </Card>

      {/* 5. Cross-Gym PR Variance Alerts */}
      <Card
        variant="panel"
        accent={audit.summary.highVariancePrCount > 0 ? 'warning' : 'info'}
        badge={`${audit.crossGymPrAlerts.length} MULTI-GYM LIFTS`}
        title="Cross-Gym PR Normalization Alerts"
        description="Exercises logged across 2+ gyms via @gym:<slug> tags where pulley ratios, lever curves, or rack geometry warrant station-scoped PR records."
      >
        <div className="mt-3 flex flex-col gap-2.5 font-mono text-xs">
          {audit.crossGymPrAlerts.length > 0 ? (
            <ul className="flex flex-col gap-2.5">
              {audit.crossGymPrAlerts.map((alert) => (
                <li
                  key={alert.templateId}
                  className="flex flex-col gap-2 border-2 border-edge-default bg-surface-raised p-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <AlertTriangle
                          className="h-3.5 w-3.5 shrink-0 text-intent-warning"
                          aria-hidden="true"
                        />
                        <span className="font-bold text-content-primary">{alert.title}</span>
                        <Badge accent="quiet">{alert.proposedArchetypeLabel}</Badge>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-content-muted">
                        <span>{alert.gymCount} clubs</span>
                        <span>·</span>
                        <span>{alert.totalWorkingSets} working sets</span>
                        {alert.weightSpreadKg > 0 && (
                          <>
                            <span>·</span>
                            <span className="font-bold text-content-primary">
                              {alert.weightSpreadKg} kg spread ({alert.weightSpreadPct}%)
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <Badge accent="info">{prScopeLabel(alert.recommendedScope)}</Badge>
                      <SeverityBadge severity={riskSeverity(alert.varianceRisk)}>
                        {alert.varianceRisk.toUpperCase()} VARIANCE
                      </SeverityBadge>
                    </div>
                  </div>

                  <p className="border-l-2 border-edge-strong pl-2.5 text-[11px] leading-relaxed text-content-secondary">
                    {alert.varianceReason}
                  </p>

                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {alert.gyms.map((gymEntry) => (
                      <div
                        key={`${alert.templateId}:${gymEntry.gymKey}`}
                        className="flex items-center justify-between gap-2 border-2 border-edge-subtle bg-surface-sunken px-2.5 py-1.5 text-[11px]"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1 font-bold text-content-primary">
                            <Building2 className="h-3 w-3 shrink-0 text-accent-primary" aria-hidden="true" />
                            <span className="truncate">{gymEntry.gymName}</span>
                          </div>
                          <div className="truncate text-content-muted">
                            {gymEntry.matchedStationLabel ?? 'No mapped station'} ·{' '}
                            {gymEntry.sessions} session{gymEntry.sessions === 1 ? '' : 's'}
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="font-bold text-content-primary">
                            {gymEntry.maxWeightKg > 0 ? `${gymEntry.maxWeightKg} kg` : 'BW / Erg'}
                          </div>
                          {gymEntry.bestE1rmKg > 0 && (
                            <div className="text-content-muted">e1RM {gymEntry.bestE1rmKg} kg</div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex flex-col gap-1.5 border-2 border-edge-subtle bg-surface-sunken p-3 text-content-muted">
              <div className="inline-flex items-center gap-1.5 font-bold text-content-primary">
                <Scale className="h-4 w-4 text-accent-primary" aria-hidden="true" />
                <span>No multi-gym exercises detected yet</span>
              </div>
              <p className="text-[11px] leading-relaxed">
                When the same lift is logged under two different{' '}
                <code className="text-content-primary">@gym:&lt;slug&gt;</code> tags (for example{' '}
                <code className="text-content-primary">@gym:foundry-london</code> and{' '}
                <code className="text-content-primary">@gym:koto-tokyo</code>), this index flags
                pulley-ratio and machine-curve variance automatically.
              </p>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
