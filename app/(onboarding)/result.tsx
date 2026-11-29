import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Sprite } from '@/components/avatar';
import {
  Button,
  Card,
  CardDivider,
  Icon,
  IconButton,
  Pill,
  Screen,
  StepHeader,
  Text,
  type IconName,
} from '@/components/ui';
import { useSaveBody } from '@/features/body/hooks';
import { authErrorMessage } from '@/features/session/errors';
import {
  ADULT_AGE,
  age,
  bmi,
  bmiCategory,
  bmiDisplay,
  clampTargetWeight,
  goalModeEligibility,
  healthyRange,
  idealWeight,
  minTargetWeight,
  roundTo,
  suggestedTarget,
  taipeiYear,
  WEIGHT_RANGE,
  type GoalMode,
} from '@/domain/rules';
import { t } from '@/i18n/zh-TW';
import { useOnboardingStore } from '@/stores/onboarding';
import { colors, radius, space, stroke } from '@/theme/tokens';

/** 「計算中…」純演出（計算在本機，0.8–1.2 秒） */
const CALCULATING_MS = 1000;

/**
 * S04 BMI 結果（補充稿「計算中…」）：BMI＋國健署分級（中性色）、健康範圍、理想體重、建議模式。
 * 目標永遠 ≥ 18.5 × 身高²；BMI < 18.5 或未滿 18 歲只能用能量模式。只有本人看得到。
 */
export default function ResultScreen() {
  const [calculating, setCalculating] = useState(true);
  useEffect(() => {
    const id = setTimeout(() => setCalculating(false), CALCULATING_MS);
    return () => clearTimeout(id);
  }, []);

  if (calculating) {
    return (
      <Screen scroll={false} edges={['top', 'bottom']} contentStyle={styles.center}>
        <Sprite size={120} />
        <ActivityIndicator color={colors.text} />
        <Text variant="title3" accessibilityLiveRegion="polite">
          {t.result.calculating}
        </Text>
      </Screen>
    );
  }
  return <ResultCard />;
}

function ResultCard() {
  const draft = useOnboardingStore((s) => s.body);
  const save = useSaveBody();

  const { heightCm, weightKg } = draft;
  const [year] = useState(() => taipeiYear(Date.now()));
  const summary = useMemo(() => {
    const b = bmi(heightCm, weightKg);
    const years = age(draft.birthYear, year);
    return {
      bmi: bmiDisplay(heightCm, weightKg),
      category: bmiCategory(b),
      range: healthyRange(heightCm),
      ideal: roundTo(idealWeight(heightCm), 1),
      eligibility: goalModeEligibility(b, years),
      minor: years < ADULT_AGE,
      minTarget: minTargetWeight(heightCm),
    };
  }, [heightCm, weightKg, draft.birthYear, year]);

  const [mode, setMode] = useState<GoalMode>(summary.eligibility.suggested);
  const [target, setTarget] = useState(() =>
    // 健康體位改選減重時，理想體重可能比目前還重 → 一律夾在 [下限, 目前體重]
    clampTargetWeight(heightCm, weightKg, suggestedTarget(heightCm, weightKg)),
  );
  const effectiveMode = summary.eligibility.allowed.includes(mode)
    ? mode
    : summary.eligibility.suggested;

  function stepTarget(dir: 1 | -1) {
    setTarget((v) => clampTargetWeight(heightCm, weightKg, v + dir * WEIGHT_RANGE.step));
  }

  function next() {
    save.mutate(
      {
        weightKg,
        body: {
          heightCm,
          sex: draft.sex,
          birthYear: draft.birthYear,
          activityLevel: draft.activityLevel,
          goalMode: effectiveMode,
          targetWeightKg:
            effectiveMode === 'lose' ? clampTargetWeight(heightCm, weightKg, target) : null,
        },
      },
      { onSuccess: () => router.push('/avatar') },
    );
  }

  return (
    <Screen edges={['top', 'bottom']}>
      <StepHeader step={3} backHref="/body" />
      <Text variant="title1" accessibilityRole="header">
        {t.result.title}
      </Text>
      <View style={styles.privateRow}>
        <Icon name="lock-outline" size={16} color={colors.textMuted} />
        <Text variant="subhead" color="textMuted">
          {t.result.privateNote}
        </Text>
      </View>

      <Card>
        <View style={styles.bmiRow}>
          <View>
            <Text variant="footnote" color="textMuted">
              {t.result.bmi}
            </Text>
            <Text variant="display">{summary.bmi.toFixed(1)}</Text>
          </View>
          {/* 分級用中性色膠囊，不用紅色 */}
          <Pill label={t.result.category[summary.category]} tone="alt" size="md" strong />
        </View>
        <Text variant="caption" color="textMuted">
          {t.result.categorySource}
        </Text>
        <CardDivider />
        <Row
          icon="heart-outline"
          label={t.result.healthyRange}
          value={t.result.rangeValue(summary.range.min, summary.range.max)}
        />
        <Row
          icon="star-four-points-outline"
          label={t.result.ideal}
          value={t.result.kg(summary.ideal)}
        />
      </Card>

      <Text variant="title3" accessibilityRole="header">
        {t.result.modeTitle}
      </Text>
      {summary.eligibility.allowed.map((m) => (
        <ModeOption
          key={m}
          mode={m}
          selected={effectiveMode === m}
          suggested={summary.eligibility.suggested === m && summary.eligibility.allowed.length > 1}
          onPress={() => setMode(m)}
        />
      ))}
      {effectiveMode === 'energy' ? (
        <View style={styles.note}>
          <Icon name="battery-charging-high" size={22} />
          <Text style={styles.flex}>
            {summary.minor ? t.result.energyReasonAge : t.result.energyReasonBmi}
          </Text>
        </View>
      ) : null}

      {effectiveMode === 'lose' ? (
        <Card>
          <Text variant="subhead" color="textMuted">
            {t.result.target}
          </Text>
          <View style={styles.stepper}>
            <IconButton
              icon="minus"
              size={52}
              accessibilityLabel={t.result.targetMinus}
              onPress={() => stepTarget(-1)}
            />
            <Text variant="title1" style={styles.targetValue} accessibilityLiveRegion="polite">
              {t.result.kg(target)}
            </Text>
            <IconButton
              icon="plus"
              size={52}
              accessibilityLabel={t.result.targetPlus}
              onPress={() => stepTarget(1)}
            />
          </View>
          <Text variant="footnote" color="textMuted" align="center">
            {t.result.targetFloor(summary.minTarget)}
          </Text>
        </Card>
      ) : null}

      {save.error ? (
        <View style={styles.note}>
          <Icon name="emoticon-confused-outline" size={22} />
          <Text style={styles.flex}>{authErrorMessage(save.error)}</Text>
        </View>
      ) : null}
      <Button
        label={t.result.next}
        size="lg"
        icon="arrow-right-bold"
        disabled={save.isPending}
        onPress={next}
      />
    </Screen>
  );
}

function Row({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  return (
    <View style={styles.row}>
      <View style={styles.rowLabel}>
        <Icon name={icon} size={18} color={colors.textMuted} />
        <Text color="textMuted">{label}</Text>
      </View>
      <Text variant="headline">{value}</Text>
    </View>
  );
}

const MODE_ICON: Record<GoalMode, IconName> = {
  lose: 'run-fast',
  maintain: 'scale-balance',
  energy: 'battery-charging-high',
};

function ModeOption({
  mode,
  selected,
  suggested,
  onPress,
}: {
  mode: GoalMode;
  selected: boolean;
  suggested: boolean;
  onPress: () => void;
}) {
  return (
    <Card
      onPress={onPress}
      selected={selected}
      tone={selected ? 'alt' : 'surface'}
      accessibilityRole="radio"
      accessibilityLabel={`${t.result.mode[mode]}${suggested ? `，${t.result.suggested}` : ''}`}
      accessibilityHint={t.result.modeDesc[mode]}
    >
      <View style={styles.modeHeader}>
        <Icon name={selected ? 'radiobox-marked' : 'radiobox-blank'} size={24} />
        <Icon name={MODE_ICON[mode]} size={22} />
        <Text variant="headline" style={styles.flex}>
          {t.result.mode[mode]}
        </Text>
        {suggested ? (
          <Pill label={t.result.suggested} tone="butter" icon="thumb-up-outline" />
        ) : null}
      </View>
      <Text variant="subhead" color="textMuted">
        {t.result.modeDesc[mode]}
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.lg },
  privateRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  bmiRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowLabel: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  modeHeader: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: stroke,
    borderColor: colors.mintLip,
    backgroundColor: colors.mintSoft,
  },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  targetValue: { flex: 1, textAlign: 'center' },
});
