import { useQueryClient } from '@tanstack/react-query';
import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { Avatar, AvatarHead } from '@/components/avatar';
import { PersonRow } from '@/components/social/PersonRow';
import {
  Button,
  Card,
  CardDivider,
  Chip,
  Icon,
  IconButton,
  Pill,
  ProgressBar,
  Screen,
  Segmented,
  Text,
  TextField,
  type SegmentOption,
} from '@/components/ui';
import { DEMO_SAMPLE_IDS } from '@/data/repos/demo/mealSamples';
import {
  bodyEditInput,
  bodyEditState,
  bodyGoalSummary,
  isHealthierBase,
  isTargetAllowed,
  parseHeight,
  stepTargetWeight,
  type BodyGoalSummary,
} from '@/domain/bodyGoal';
import {
  HEIGHT_RANGE,
  WEIGHT_RANGE,
  bmi,
  bmiCategory,
  bmiDisplay,
  bodyBase,
  levelProgress,
  suggestedTarget,
  taipeiYear,
  type BodyBase,
  type GoalMode,
} from '@/domain/rules';
import type { AvatarConfig, BodyProfile, RoastLevel } from '@/domain/types';
import {
  useDailyBudget,
  useLatestWeight,
  useLogWeight,
  useMyBody,
  useUpdateBody,
  useWeighReminder,
} from '@/features/body/hooks';
import {
  useDevAddDebt,
  useDevSimulateInvite,
  useGameState,
  useMyProfile,
} from '@/features/game/hooks';
import { authErrorMessage } from '@/features/session/errors';
import { useDemoReset, useSignOut } from '@/features/session/hooks';
import { useBlocked, useBoard, useUnblock, useUpdatePrivacy } from '@/features/social/hooks';
import { t } from '@/i18n/zh-TW';
import { addDemoSteps } from '@/lib/activity';
import { env } from '@/lib/env';
import { formatNumber } from '@/lib/time';
import { useDevSettings } from '@/stores/dev';
import { useShareSettings, type ShareChoice } from '@/stores/share';
import { usePalette } from '@/theme/scheme';
import { colors, motion, radius, space } from '@/theme/tokens';

const ROAST: readonly SegmentOption<'0' | '1' | '2'>[] = [
  { value: '0', label: t.me.roast[0] },
  { value: '1', label: t.me.roast[1] },
  { value: '2', label: t.me.roast[2] },
];

const SHARE: readonly SegmentOption<ShareChoice>[] = [
  { value: 'none', label: t.share.choices.none },
  { value: 'private', label: t.share.choices.private },
  { value: 'close_friends', label: t.share.choices.close_friends },
  { value: 'friends', label: t.share.choices.friends },
];

/**
 * S21 我的（基本版）：角色＋等級＋本週摘要、身體資料（只有自己）、社交與隱私、封鎖名單、
 * 「吃東西讓你有壓力時」求助資訊、Demo 工具、登出。衣櫃在 M5。
 */
export default function MeScreen() {
  const me = useMyProfile().data;
  const signOut = useSignOut();
  const reset = useDemoReset();

  return (
    <Screen>
      <Text variant="largeTitle" accessibilityRole="header">
        {t.tabs.me}
      </Text>
      {me ? <ProfileCard /> : null}
      <BodyCard />
      <PrivacyCard />
      <HelpCard />
      {env.demoMode ? (
        <DevCard />
      ) : (
        <Text variant="footnote" color="textMuted">
          {t.me.modeSupabase}
        </Text>
      )}
      <Button
        kind="secondary"
        icon="logout-variant"
        label={t.me.signOut}
        disabled={signOut.isPending}
        onPress={() => signOut.mutate()}
      />
      {env.demoMode ? (
        <Button
          kind="ghost"
          icon="restore"
          label={t.me.resetDemo}
          disabled={reset.isPending}
          onPress={() => reset.mutate()}
        />
      ) : null}
      <View style={styles.footer}>
        <Icon name="heart-outline" size={14} color={colors.textMuted} />
        <Text variant="caption" color="textMuted">
          {t.appName}
        </Text>
      </View>
    </Screen>
  );
}

/** 角色＋等級＋EXP＋本週摘要（還債點、步數） */
function ProfileCard() {
  const me = useMyProfile().data;
  const repay = useBoard('repay');
  const steps = useBoard('steps');
  if (!me) return null;
  const lv = levelProgress(me.exp);
  const myRepay = repay.data?.find((r) => r.userId === me.id)?.score ?? 0;
  const mySteps = steps.data?.find((r) => r.userId === me.id)?.score ?? 0;
  return (
    <Card>
      <View style={styles.row}>
        {me.avatar ? <AvatarHead config={me.avatar} size={64} /> : null}
        <View style={styles.flex}>
          <Text variant="title3">{me.displayName}</Text>
          <Text variant="footnote" color="textMuted">{`@${me.handle}`}</Text>
        </View>
        <Pill label={t.home.level(lv.level)} tone="butter" icon="star-four-points" strong />
      </View>
      <ProgressBar
        tone="exp"
        icon="star-four-points-outline"
        label={t.home.exp}
        value={lv.needed > 0 ? lv.into / lv.needed : 0}
        valueText={t.me.exp(lv.into, lv.needed)}
        thin
      />
      <Text variant="footnote" color="textMuted">
        {t.me.week(myRepay, formatNumber(mySteps))}
      </Text>
      <Button
        kind="secondary"
        icon="account-convert-outline"
        label={t.avatar.change}
        onPress={() => router.push('/character' as Href)}
      />
    </Card>
  );
}

/** 身體資料（只有自己看得到）：體重、BMI 與國健署分級、身高、模式、小目標與建議熱量；更新體重、編輯身體資料、每週提醒 */
function BodyCard() {
  const body = useMyBody().data;
  const weight = useLatestWeight().data;
  const me = useMyProfile().data;
  const budget = useDailyBudget();
  const log = useLogWeight();
  const [year] = useState(() => taipeiYear(Date.now()));
  const [editing, setEditing] = useState<'none' | 'weight' | 'body'>('none');
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [savedBody, setSavedBody] = useState(false);
  const [evolve, setEvolve] = useState<{ from: BodyBase; to: BodyBase } | null>(null);

  function saveWeight() {
    const v = Number(draft.replace(',', '.'));
    if (!Number.isFinite(v) || v < WEIGHT_RANGE.min || v > WEIGHT_RANGE.max) {
      setError(t.me.weightRange(WEIGHT_RANGE.min, WEIGHT_RANGE.max));
      return;
    }
    setError(null);
    const snapped = Math.round(v / WEIGHT_RANGE.step) * WEIGHT_RANGE.step;
    // 體型進化：只看 BMI 分級的體型往健康方向變，不看、不誇體重變化
    const from = body && weight ? bodyBase(bmi(body.heightCm, weight.weightKg)) : null;
    log.mutate(snapped, {
      onSuccess: () => {
        setEditing('none');
        setDraft('');
        setSavedBody(false);
        const to = body ? bodyBase(bmi(body.heightCm, snapped)) : null;
        setEvolve(from && to && isHealthierBase(from, to) ? { from, to } : null);
      },
    });
  }

  const summary =
    body && weight
      ? bodyGoalSummary({
          heightCm: body.heightCm,
          weightKg: weight.weightKg,
          goalMode: body.goalMode,
          targetWeightKg: body.targetWeightKg,
          birthYear: body.birthYear,
          currentYear: year,
        })
      : null;

  return (
    <Card>
      <View style={styles.row}>
        <Text variant="headline" style={styles.flex}>
          {t.me.bodyTitle}
        </Text>
        <Pill label={t.result.privateNote} tone="alt" icon="lock-outline" />
      </View>
      {evolve && me?.avatar ? (
        <BodyEvolve
          config={me.avatar}
          from={evolve.from}
          to={evolve.to}
          onDone={() => setEvolve(null)}
        />
      ) : null}
      {body && weight && summary ? (
        <>
          <Text>{t.me.weightNow(weight.weightKg.toFixed(1))}</Text>
          <View style={styles.wrap}>
            <Pill label={t.me.bmi(bmiDisplay(body.heightCm, weight.weightKg).toFixed(1))} />
            <Pill
              label={t.result.category[bmiCategory(bmi(body.heightCm, weight.weightKg))]}
              tone="alt"
            />
            <Pill label={t.me.height(body.heightCm)} />
          </View>
          <Text variant="footnote" color="textMuted">
            {t.me.modeNow(t.result.mode[summary.mode])}
            {`・${t.result.categorySource}`}
          </Text>
          <CardDivider />
          <BodyGoal summary={summary} budget={budget?.budget ?? null} />
          <CardDivider />
        </>
      ) : (
        <Text color="textMuted">{t.me.bodyEmpty}</Text>
      )}
      {editing === 'weight' ? (
        <>
          <TextField
            label={t.me.weightLabel}
            value={draft}
            onChangeText={setDraft}
            keyboardType="decimal-pad"
            error={error}
          />
          <View style={styles.row}>
            <View style={styles.flex}>
              <Button kind="secondary" label={t.common.cancel} onPress={() => setEditing('none')} />
            </View>
            <View style={styles.flex}>
              <Button label={t.me.save} disabled={log.isPending} onPress={saveWeight} />
            </View>
          </View>
        </>
      ) : editing === 'body' && body && weight ? (
        <BodyEditForm
          body={body}
          weightKg={weight.weightKg}
          year={year}
          onCancel={() => setEditing('none')}
          onSaved={() => {
            setEditing('none');
            setSavedBody(true);
            setEvolve(null);
          }}
        />
      ) : body ? (
        <>
          <Button
            kind="secondary"
            icon="scale-bathroom"
            label={t.me.updateWeight}
            onPress={() => setEditing('weight')}
          />
          {weight ? (
            <Button
              kind="secondary"
              icon="account-edit-outline"
              label={t.me.editBody}
              onPress={() => setEditing('body')}
            />
          ) : null}
        </>
      ) : null}
      {(log.isSuccess || savedBody) && editing === 'none' ? (
        <Text variant="footnote" color="textMuted" accessibilityLiveRegion="polite">
          {t.me.saved}
        </Text>
      ) : null}
      {body ? (
        <>
          <CardDivider />
          <WeighReminderSwitch />
        </>
      ) : null}
      <Text variant="footnote" color="textMuted">
        {env.demoMode ? t.me.sourceDemo : t.me.source}
      </Text>
    </Card>
  );
}

/** 小目標（依模式）＋每日建議熱量。能量模式不出現任何減重數字；到目標時只中性提示下一步 */
function BodyGoal({ summary, budget }: { summary: BodyGoalSummary; budget: number | null }) {
  return (
    <View style={styles.goal}>
      <View style={styles.rowTight}>
        <Icon name="flag-outline" size={18} color={colors.textMuted} />
        <Text variant="subhead" color="textMuted">
          {t.me.goalTitle}
        </Text>
      </View>
      {summary.mode === 'lose' ? (
        <>
          <Text variant="headline">{t.me.goalStage(summary.target)}</Text>
          {summary.reached ? <Text variant="callout">{t.me.goalReached}</Text> : null}
          <GoalRow
            label={t.result.healthyRange}
            value={t.result.rangeValue(summary.range.min, summary.range.max)}
          />
          <GoalRow label={t.result.ideal} value={t.result.kg(summary.ideal)} />
        </>
      ) : summary.mode === 'maintain' ? (
        <>
          <Text variant="headline">{t.me.goalMaintain(summary.range.min, summary.range.max)}</Text>
          <Text variant="callout">{t.me.goalMaintainTip}</Text>
        </>
      ) : (
        <>
          <Text variant="headline">{t.me.goalEnergy}</Text>
          <Text variant="callout">
            {summary.reason === 'age' ? t.result.energyReasonAge : t.result.energyReasonBmi}
          </Text>
        </>
      )}
      {budget !== null ? (
        <>
          <View style={styles.rowTight}>
            <Icon name="silverware-fork-knife" size={18} color={colors.textMuted} />
            <Text variant="callout">{t.me.budget(budget)}</Text>
          </View>
          <Text variant="caption" color="textMuted">
            {t.me.budgetNote}
          </Text>
        </>
      ) : null}
    </View>
  );
}

function GoalRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.goalRow}>
      <Text variant="callout" color="textMuted" style={styles.flex}>
        {label}
      </Text>
      <Text variant="callout" num>
        {value}
      </Text>
    </View>
  );
}

const MODE_CHOICES: readonly SegmentOption<'maintain' | 'lose'>[] = [
  { value: 'maintain', label: t.result.mode.maintain },
  { value: 'lose', label: t.result.mode.lose },
];

/**
 * 編輯身體資料：身高、模式（減重／維持；能量模式由 rules 判斷、不能手選）、第一階段目標（±0.5 kg）。
 * 目標夾在 [BMI 18.5 下限, 目前體重]；改身高後舊目標自動夾回合法值。不新增體重紀錄。
 */
function BodyEditForm({
  body,
  weightKg,
  year,
  onCancel,
  onSaved,
}: {
  body: BodyProfile;
  weightKg: number;
  year: number;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const save = useUpdateBody();
  const [heightText, setHeightText] = useState(String(body.heightCm));
  const [heightError, setHeightError] = useState<string | null>(null);
  const [chosenMode, setChosenMode] = useState<GoalMode>(body.goalMode);
  const [target, setTarget] = useState(
    () => body.targetWeightKg ?? suggestedTarget(body.heightCm, weightKg),
  );
  const [blocked, setBlocked] = useState<'floor' | 'ceiling' | null>(null);

  // 身高還沒輸入完整時先用原本的身高算，存檔時再擋
  const heightCm = parseHeight(heightText) ?? body.heightCm;
  const state = bodyEditState({
    heightCm,
    weightKg,
    birthYear: body.birthYear,
    currentYear: year,
    chosenMode,
    target,
  });

  function step(dir: 1 | -1) {
    const r = stepTargetWeight(heightCm, weightKg, state.target, dir);
    setTarget(r.target);
    setBlocked(r.blocked);
  }

  function submit() {
    const h = parseHeight(heightText);
    if (h === null) {
      setHeightError(t.me.heightRange(HEIGHT_RANGE.min, HEIGHT_RANGE.max));
      return;
    }
    setHeightError(null);
    if (state.mode === 'lose' && !isTargetAllowed(h, state.target)) {
      setBlocked('floor');
      return;
    }
    save.mutate(bodyEditInput(body, state, h, weightKg), { onSuccess: onSaved });
  }

  return (
    <View style={styles.form}>
      <TextField
        label={t.me.heightLabel}
        value={heightText}
        onChangeText={(v) => {
          setHeightText(v);
          setHeightError(null);
          setBlocked(null);
        }}
        keyboardType="number-pad"
        error={heightError}
      />
      <Text variant="subhead">{t.me.modeLabel}</Text>
      {state.mode === 'energy' ? (
        <View style={styles.rowTight}>
          <Icon name="battery-charging-high" size={22} />
          <View style={styles.flex}>
            <Text variant="headline">{t.me.energyOnly}</Text>
            <Text variant="callout">
              {state.energyReason === 'age' ? t.result.energyReasonAge : t.result.energyReasonBmi}
            </Text>
          </View>
        </View>
      ) : (
        <>
          <Segmented
            options={MODE_CHOICES.filter((o) => state.allowed.includes(o.value))}
            value={state.mode === 'lose' ? 'lose' : 'maintain'}
            onChange={(v) => {
              setChosenMode(v);
              setBlocked(null);
            }}
            accessibilityLabel={t.me.modeLabel}
          />
          <Text variant="footnote" color="textMuted">
            {t.result.modeDesc[state.mode]}
          </Text>
        </>
      )}
      {state.mode === 'lose' ? (
        <>
          <Text variant="subhead">{t.result.target}</Text>
          <View style={styles.stepper}>
            <IconButton
              icon="minus"
              size={52}
              accessibilityLabel={t.result.targetMinus}
              onPress={() => step(-1)}
            />
            <Text variant="title2" num style={styles.flexCenter} accessibilityLiveRegion="polite">
              {t.result.kg(state.target)}
            </Text>
            <IconButton
              icon="plus"
              size={52}
              accessibilityLabel={t.result.targetPlus}
              onPress={() => step(1)}
            />
          </View>
          <Text
            variant="footnote"
            color={blocked ? 'text' : 'textMuted'}
            align="center"
            accessibilityLiveRegion="polite"
          >
            {blocked === 'floor'
              ? t.me.targetFloorBlocked(state.minTarget)
              : blocked === 'ceiling'
                ? t.me.targetCeilingBlocked
                : t.result.targetFloor(state.minTarget)}
          </Text>
        </>
      ) : null}
      {save.error ? (
        <Text variant="footnote" accessibilityLiveRegion="polite">
          {authErrorMessage(save.error)}
        </Text>
      ) : null}
      <View style={styles.row}>
        <View style={styles.flex}>
          <Button kind="secondary" label={t.common.cancel} onPress={onCancel} />
        </View>
        <View style={styles.flex}>
          <Button label={t.me.save} disabled={save.isPending} onPress={submit} />
        </View>
      </View>
    </View>
  );
}

const EVOLVE_SIZE = 120;
const EVOLVE_FADE_MS = 900;

/**
 * 體型進化：舊體型交叉淡化到新體型＋一句只講習慣的鼓勵（不提體重數字）。
 * 系統開了「減少動態」：不交叉淡化，只把新體型淡入。
 */
function BodyEvolve({
  config,
  from,
  to,
  onDone,
}: {
  config: AvatarConfig;
  from: BodyBase;
  to: BodyBase;
  onDone: () => void;
}) {
  const palette = usePalette();
  const reduceMotion = useReducedMotion();
  const oldOpacity = useSharedValue(reduceMotion ? 0 : 1);
  const newOpacity = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) {
      oldOpacity.set(0);
      newOpacity.set(withTiming(1, { duration: motion.transition }));
      return;
    }
    oldOpacity.set(withDelay(motion.transition, withTiming(0, { duration: EVOLVE_FADE_MS })));
    newOpacity.set(withDelay(motion.transition, withTiming(1, { duration: EVOLVE_FADE_MS })));
  }, [reduceMotion, oldOpacity, newOpacity]);

  const oldStyle = useAnimatedStyle(() => ({ opacity: oldOpacity.get() }));
  const newStyle = useAnimatedStyle(() => ({ opacity: newOpacity.get() }));

  return (
    <View
      style={[styles.evolve, { backgroundColor: palette.mintSoft }]}
      accessibilityLiveRegion="polite"
    >
      <View
        style={styles.evolveStage}
        accessible
        accessibilityRole="image"
        accessibilityLabel={t.me.evolveA11y}
      >
        {/* 舊體型在一般排版裡撐出大小，新體型疊在上面 */}
        <Animated.View style={oldStyle}>
          <Avatar config={config} bodyBase={from} width={EVOLVE_SIZE} alive={false} />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, newStyle]}>
          <Avatar config={config} bodyBase={to} width={EVOLVE_SIZE} alive={false} />
        </Animated.View>
      </View>
      <Text variant="title3" align="center">
        {t.me.evolveTitle}
      </Text>
      <Text variant="callout" align="center">
        {t.me.evolveLine}
      </Text>
      <Button kind="secondary" size="sm" label={t.me.evolveDone} onPress={onDone} />
    </View>
  );
}

/** 每週量體重提醒（預設開）；通知權限沒開時在旁邊說明，不一直跳權限 */
function WeighReminderSwitch() {
  const { enabled, status, setEnabled } = useWeighReminder();
  return (
    <>
      <SettingSwitch
        label={t.me.weighReminder}
        desc={t.me.weighReminderDesc}
        value={enabled}
        onChange={setEnabled}
      />
      {enabled && status === 'denied' ? (
        <View style={styles.rowTight}>
          <Icon name="bell-off-outline" size={18} color={colors.textMuted} />
          <Text variant="footnote" color="textMuted" style={styles.flex}>
            {t.me.weighPermissionOff}
          </Text>
        </View>
      ) : enabled && status === 'unsupported' ? (
        <Text variant="footnote" color="textMuted">
          {t.me.weighUnsupported}
        </Text>
      ) : null}
    </>
  );
}

/** 社交與隱私：吐槽強度、膨脹狀態、膨脹榜、動態預設可見範圍、好友、封鎖名單 */
function PrivacyCard() {
  const me = useMyProfile().data;
  const update = useUpdatePrivacy();
  const { lastChoice, setLastChoice } = useShareSettings();
  const blocked = useBlocked();
  const unblock = useUnblock();
  if (!me) return null;
  const roast = String(me.roastLevel) as '0' | '1' | '2';

  return (
    <Card>
      <Text variant="headline">{t.me.privacyTitle}</Text>

      <Text variant="subhead">{t.me.roastLabel}</Text>
      <Segmented
        options={ROAST}
        value={roast}
        onChange={(v) => update.mutate({ roastLevel: Number(v) as RoastLevel })}
        accessibilityLabel={t.me.roastLabel}
      />
      <Text variant="footnote" color="textMuted">
        {t.me.roastDesc[me.roastLevel]}
      </Text>

      <CardDivider />
      <SettingSwitch
        label={t.me.sharePuff}
        desc={t.me.sharePuffDesc}
        value={me.sharePuff}
        disabled={update.isPending}
        onChange={(v) => update.mutate({ sharePuff: v })}
      />
      <SettingSwitch
        label={t.me.joinPuff}
        desc={t.me.joinPuffDesc}
        value={me.joinPuffBoard}
        disabled={update.isPending}
        onChange={(v) => update.mutate({ joinPuffBoard: v })}
      />

      <CardDivider />
      <Text variant="subhead">{t.me.defaultShare}</Text>
      <Segmented
        options={SHARE}
        value={lastChoice}
        onChange={setLastChoice}
        accessibilityLabel={t.me.defaultShare}
      />

      <CardDivider />
      <Button
        kind="secondary"
        icon="account-multiple-outline"
        label={t.me.friendsButton}
        onPress={() => router.push('/friends' as Href)}
      />
      <Text variant="subhead">{t.me.blockedTitle}</Text>
      {(blocked.data?.length ?? 0) === 0 ? (
        <Text variant="footnote" color="textMuted">
          {t.me.blockedEmpty}
        </Text>
      ) : (
        blocked.data?.map((p) => (
          <PersonRow key={p.id} person={p}>
            <Chip
              label={t.me.unblock}
              disabled={unblock.isPending}
              onPress={() => unblock.mutate(p.id)}
            />
          </PersonRow>
        ))
      )}
      <Text variant="footnote" color="textMuted">
        {t.me.locationSoon}
      </Text>
    </Card>
  );
}

function SettingSwitch({
  label,
  desc,
  value,
  disabled,
  onChange,
}: {
  label: string;
  desc: string;
  value: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <View style={styles.row}>
      <View style={styles.flex}>
        <Text>{label}</Text>
        <Text variant="footnote" color="textMuted">
          {desc}
        </Text>
      </View>
      <Switch
        value={value}
        disabled={disabled}
        onValueChange={onChange}
        accessibilityLabel={label}
        // 說明是另一個元素，螢幕閱讀器停在開關上時也要念到（例：分享範圍）
        accessibilityHint={desc}
        trackColor={{ false: colors.track, true: colors.mint }}
        thumbColor={colors.surface}
        ios_backgroundColor={colors.track}
      />
    </View>
  );
}

/** 「吃東西讓你有壓力時」：純文字資訊（PRD S21） */
function HelpCard() {
  return (
    <Card tone="alt">
      <View style={styles.row}>
        <Icon name="hand-heart-outline" size={22} />
        <Text variant="headline" style={styles.flex}>
          {t.me.helpTitle}
        </Text>
      </View>
      {/* F06／F07：兩段求助內文比內文小一階（callout 16／23），電話完整、放大字級照常換行 */}
      {t.me.helpLines.map((line) => (
        <Text key={line} variant="callout">
          {line}
        </Text>
      ))}
      <Text variant="footnote" color="textMuted">
        {t.me.helpNote}
      </Text>
    </Card>
  );
}

/** Demo 工具（只有 EXPO_PUBLIC_DEMO_MODE=1） */
function DevCard() {
  const client = useQueryClient();
  const game = useGameState();
  const addDebt = useDevAddDebt();
  const simulateInvite = useDevSimulateInvite();
  const {
    timeScale,
    realPedometer,
    mealSample,
    themeOverride,
    setTimeScale,
    setRealPedometer,
    setMealSample,
    setThemeOverride,
  } = useDevSettings();
  const nextTheme = () =>
    setThemeOverride(
      themeOverride === 'auto' ? 'night' : themeOverride === 'night' ? 'day' : 'auto',
    );
  // 拍照時假 AI 回傳哪一種：點一下換下一個
  const nextSample = () => {
    const i = DEMO_SAMPLE_IDS.findIndex((id) => id === mealSample);
    setMealSample(DEMO_SAMPLE_IDS[(i + 1) % DEMO_SAMPLE_IDS.length] ?? 'bento');
  };
  return (
    <Card tone="alt">
      <View style={styles.row}>
        <Icon name="flask-outline" size={22} />
        <Text variant="headline" style={styles.flex}>
          {t.me.devTitle}
        </Text>
        <Pill label={t.home.debt(game.data?.debtPoints ?? 0)} tone="warm" />
      </View>
      <Text variant="footnote" color="textMuted">
        {t.me.modeDemo}
      </Text>
      <Button
        icon="food-drumstick-outline"
        label={t.me.devAddDebt}
        disabled={addDebt.isPending}
        onPress={() => addDebt.mutate(4)}
      />
      <Button
        kind="secondary"
        icon="shoe-print"
        label={t.me.devSteps}
        onPress={() => {
          addDemoSteps(1000);
          void client.invalidateQueries({ queryKey: ['activity'] });
        }}
      />
      <Button
        kind="secondary"
        icon="account-multiple-plus-outline"
        label={simulateInvite.isSuccess ? t.me.devInviteSent : t.me.devInvite}
        disabled={simulateInvite.isPending}
        onPress={() => simulateInvite.mutate()}
      />
      <View style={styles.wrap}>
        <Chip
          label={t.me.devTimeScale}
          icon="fast-forward-outline"
          selected={timeScale === 60}
          tone="sky"
          onPress={() => setTimeScale(timeScale === 60 ? 1 : 60)}
        />
        <Chip
          label={t.me.devRealPedometer}
          icon="cellphone-sound"
          selected={realPedometer}
          tone="mint"
          onPress={() => setRealPedometer(!realPedometer)}
        />
        <Chip
          label={t.me.devMealSample(t.mealSamples[mealSample] ?? mealSample)}
          icon="food-outline"
          tone="butter"
          onPress={nextSample}
        />
        <Chip
          label={t.me.devTheme(themeOverride)}
          icon="weather-night"
          tone="lilac"
          selected={themeOverride !== 'auto'}
          onPress={nextTheme}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  footer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: space.xs },
  rowTight: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  goal: { gap: space.xs },
  goalRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.sm },
  form: { gap: space.md },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  flexCenter: { flex: 1, textAlign: 'center' },
  evolve: { alignItems: 'center', gap: space.sm, padding: space.md, borderRadius: radius.md },
  evolveStage: { width: EVOLVE_SIZE },
});
