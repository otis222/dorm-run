import { useQueryClient } from '@tanstack/react-query';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';

import { AvatarHead } from '@/components/avatar';
import { PersonRow } from '@/components/social/PersonRow';
import {
  Button,
  Card,
  CardDivider,
  Chip,
  Icon,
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
  WEIGHT_RANGE,
  age,
  bmi,
  bmiCategory,
  bmiDisplay,
  effectiveGoalMode,
  levelProgress,
  taipeiYear,
} from '@/domain/rules';
import type { RoastLevel } from '@/domain/types';
import { useLatestWeight, useLogWeight, useMyBody } from '@/features/body/hooks';
import {
  useDevAddDebt,
  useDevSimulateInvite,
  useGameState,
  useMyProfile,
} from '@/features/game/hooks';
import { useDemoReset, useSignOut } from '@/features/session/hooks';
import { useBlocked, useBoard, useUnblock, useUpdatePrivacy } from '@/features/social/hooks';
import { t } from '@/i18n/zh-TW';
import { addDemoSteps } from '@/lib/activity';
import { env } from '@/lib/env';
import { formatNumber } from '@/lib/time';
import { useDevSettings } from '@/stores/dev';
import { useShareSettings, type ShareChoice } from '@/stores/share';
import { colors, space } from '@/theme/tokens';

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

/** 身體資料（只有自己看得到）：體重、BMI 與國健署分級、身高、模式；更新體重 */
function BodyCard() {
  const body = useMyBody().data;
  const weight = useLatestWeight().data;
  const log = useLogWeight();
  const [year] = useState(() => taipeiYear(Date.now()));
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);

  function save() {
    const v = Number(draft.replace(',', '.'));
    if (!Number.isFinite(v) || v < WEIGHT_RANGE.min || v > WEIGHT_RANGE.max) {
      setError(t.me.weightRange(WEIGHT_RANGE.min, WEIGHT_RANGE.max));
      return;
    }
    setError(null);
    const snapped = Math.round(v / WEIGHT_RANGE.step) * WEIGHT_RANGE.step;
    log.mutate(snapped, {
      onSuccess: () => {
        setEditing(false);
        setDraft('');
      },
    });
  }

  return (
    <Card>
      <View style={styles.row}>
        <Text variant="headline" style={styles.flex}>
          {t.me.bodyTitle}
        </Text>
        <Pill label={t.result.privateNote} tone="alt" icon="lock-outline" />
      </View>
      {body && weight ? (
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
            {t.me.modeNow(
              t.result.mode[
                effectiveGoalMode(
                  body.goalMode,
                  bmi(body.heightCm, weight.weightKg),
                  age(body.birthYear, year),
                )
              ],
            )}
            {`・${t.result.categorySource}`}
          </Text>
        </>
      ) : (
        <Text color="textMuted">{t.me.bodyEmpty}</Text>
      )}
      {editing ? (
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
              <Button kind="secondary" label={t.common.cancel} onPress={() => setEditing(false)} />
            </View>
            <View style={styles.flex}>
              <Button label={t.me.save} disabled={log.isPending} onPress={save} />
            </View>
          </View>
        </>
      ) : body ? (
        <Button
          kind="secondary"
          icon="scale-bathroom"
          label={t.me.updateWeight}
          onPress={() => setEditing(true)}
        />
      ) : null}
      {log.isSuccess && !editing ? (
        <Text variant="footnote" color="textMuted" accessibilityLiveRegion="polite">
          {t.me.saved}
        </Text>
      ) : null}
      <Text variant="footnote" color="textMuted">
        {env.demoMode ? t.me.sourceDemo : t.me.source}
      </Text>
    </Card>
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
      {t.me.helpLines.map((line) => (
        <Text key={line}>{line}</Text>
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
});
