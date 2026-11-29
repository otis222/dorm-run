import { Image } from 'expo-image';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Sprite } from '@/components/avatar';
import { FoodPicker, MacroRings, localPhotoSource } from '@/components/meal';
import { ShareCard } from '@/components/social/ShareCard';
import {
  Button,
  Card,
  Chip,
  IconButton,
  Pill,
  Screen,
  Segmented,
  Sheet,
  Text,
  TextField,
} from '@/components/ui';
import { presetToItem, type FoodPreset } from '@/domain/foods';
import { PORTION_SCALES, scaleMealItem, type MealItem, type MealSlot } from '@/domain/rules';
import type { Meal, PhotoSource } from '@/domain/types';
import {
  processMealQueue,
  useChangeMealSlot,
  useMeal,
  useMealPhoto,
  useQueuedMeal,
  useRecomputeMeal,
  useRetryAnalyze,
} from '@/features/meals/hooks';
import { useMealShare, useShareMeal } from '@/features/social/hooks';
import { t } from '@/i18n/zh-TW';
import { goBack } from '@/lib/nav';
import { useShareSettings, type ShareChoice } from '@/stores/share';
import { colors, minTouch, radius, space, stroke } from '@/theme/tokens';

const SLOTS: readonly MealSlot[] = ['breakfast', 'lunch', 'snack', 'dinner', 'late_night'];

/**
 * S09 分析結果：照片、店名、總熱量（估計）、三大營養素、品項（點一下改名／份量／刪除，3 次點擊內）、
 * 建議／影響卡 → 「看小精靈怎麼說」S10。也負責「分析中」「離線待上傳」「看不出來 → 手動輸入」。
 */
export default function MealResultScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const mealQuery = useMeal(id);
  const queued = useQueuedMeal(id);
  const meal = mealQuery.data ?? null;
  const remotePhoto = useMealPhoto(meal);
  const photo = remotePhoto.data ?? localPhotoSource(queued?.photoUri);

  let body;
  if (!meal) {
    if (queued)
      body = (
        <Waiting
          photo={photo}
          offline={queued.attempts > 0 || !!queued.lastError}
          dailyLimit={queued.lastError === 'daily_limit'}
        />
      );
    else if (mealQuery.isLoading) body = <ActivityIndicator color={colors.primaryText} />;
    else body = <Text color="textMuted">{t.meal.notFound}</Text>;
  } else if (meal.status === 'analyzing' && meal.photoPath) {
    body = (
      <Waiting
        photo={photo}
        offline={false}
        dailyLimit={false}
        mealId={queued ? undefined : meal.id}
      />
    );
  } else if (meal.status === 'failed' || meal.items.length === 0) {
    body = <ManualEntry meal={meal} photo={photo} />;
  } else {
    body = <Result meal={meal} photo={photo} />;
  }

  return (
    <Screen scroll edges={['top', 'bottom']}>
      <View style={styles.header}>
        <IconButton
          icon="arrow-left"
          accessibilityLabel={t.common.back}
          onPress={() => goBack('/' as Href)}
        />
        <Text variant="title2" accessibilityRole="header">
          {t.meal.title}
        </Text>
      </View>
      {body}
    </Screen>
  );
}

function Photo({ source }: { source: PhotoSource | null }) {
  if (!source) return null;
  return (
    <Image
      source={source}
      style={styles.photo}
      contentFit="cover"
      accessibilityIgnoresInvertColors
      accessible={false}
    />
  );
}

/** 分析中／離線待上傳 */
function Waiting({
  photo,
  offline,
  dailyLimit,
  mealId,
}: {
  photo: PhotoSource | null;
  offline: boolean;
  dailyLimit: boolean;
  /** 有給＝佇列裡沒有它（例：別支手機拍的），提供手動重試 */
  mealId?: string;
}) {
  const retry = useRetryAnalyze();
  const line = dailyLimit ? t.meal.dailyLimit : offline ? t.meal.queued : t.meal.analyzing;
  return (
    <>
      <Photo source={photo} />
      <View style={styles.center}>
        <Sprite size={110} mood={offline ? 'sleepy' : 'idle'} line={line} />
        {!offline && !dailyLimit ? (
          <>
            <ActivityIndicator color={colors.primaryText} />
            <Text variant="footnote" color="textMuted">
              {t.meal.analyzingHint}
            </Text>
          </>
        ) : null}
      </View>
      {offline ? (
        <Button
          kind="secondary"
          icon="refresh"
          label={t.meal.queuedRetry}
          onPress={() => void processMealQueue()}
        />
      ) : null}
      {mealId ? (
        <Button
          kind="secondary"
          icon="refresh"
          label={t.meal.retryAnalyze}
          disabled={retry.isPending}
          onPress={() => retry.mutate(mealId)}
        />
      ) : null}
    </>
  );
}

/** 看不出來（不是食物、AI 失敗）或沒照片 → 從常見食物選，點一下就好 */
function ManualEntry({ meal, photo }: { meal: Meal; photo: PhotoSource | null }) {
  const recompute = useRecomputeMeal();
  const retry = useRetryAnalyze();
  const pick = (food: FoodPreset) =>
    recompute.mutate({ mealId: meal.id, items: [presetToItem(food)] });
  return (
    <>
      <Photo source={photo} />
      {meal.status === 'failed' ? (
        <Card tone="butter">
          <Text variant="headline">{t.meal.failedTitle}</Text>
          <Text>{t.meal.failedBody}</Text>
          {meal.photoPath ? (
            <Button
              kind="secondary"
              icon="refresh"
              label={t.meal.retryAnalyze}
              disabled={retry.isPending || recompute.isPending}
              onPress={() => retry.mutate(meal.id)}
            />
          ) : null}
        </Card>
      ) : (
        <Text variant="headline">{t.meal.manualTitle}</Text>
      )}
      {recompute.isPending ? <Text color="textMuted">{t.meal.recomputing}</Text> : null}
      {recompute.isError ? <Text color="primaryText">{t.common.genericError}</Text> : null}
      <FoodPicker onPick={pick} disabled={recompute.isPending} />
    </>
  );
}

function Result({ meal, photo }: { meal: Meal; photo: PhotoSource | null }) {
  const recompute = useRecomputeMeal();
  const changeSlot = useChangeMealSlot();
  const [editing, setEditing] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const busy = recompute.isPending || changeSlot.isPending;

  // 分享：已分享過就顯示當時的範圍；沒有就用上次的選擇（第一次預設摯友）
  const existing = useMealShare(meal.id).data ?? null;
  const share = useShareMeal();
  const { lastChoice, setLastChoice } = useShareSettings();
  const [picked, setPicked] = useState<ShareChoice | null>(null);
  const [captionEdit, setCaptionEdit] = useState<string | null>(null);
  const choice: ShareChoice = picked ?? existing?.visibility ?? lastChoice;
  const caption = captionEdit ?? existing?.caption ?? '';

  async function toReaction() {
    const visibility = choice === 'none' ? null : choice;
    // 不分享且沒分享過 → 不建立動態
    if (visibility !== null || existing) {
      try {
        await share.mutateAsync({ mealId: meal.id, visibility, caption: caption.trim() || null });
      } catch {
        return; // 錯誤訊息顯示在按鈕上方；可以改選「不分享」繼續
      }
    }
    setLastChoice(choice);
    router.push(`/meal/${meal.id}/reaction` as Href);
  }

  const save = (items: MealItem[]) => recompute.mutate({ mealId: meal.id, items });
  const editingItem = editing === null ? undefined : meal.items[editing];

  return (
    <>
      <Photo source={photo} />

      <View style={styles.badges}>
        {meal.brand ? <Pill label={meal.brand} tone="butter" icon="storefront-outline" /> : null}
        {meal.status === 'manual' ? <Pill label={t.meal.manualBadge} tone="sky" /> : null}
        {meal.userEdited && meal.status !== 'manual' ? (
          <Pill label={t.meal.edited} tone="mint" />
        ) : null}
      </View>

      <View style={styles.total}>
        <Text variant="largeTitle">{t.meal.totalKcal(meal.kcal ?? 0)}</Text>
        <Pill label={t.meal.estimate} tone="alt" size="sm" />
      </View>

      <MacroRings protein={meal.proteinG ?? 0} fat={meal.fatG ?? 0} carbs={meal.carbsG ?? 0} />

      <View style={styles.section}>
        <Text variant="headline">{t.meal.slotTitle}</Text>
        <Segmented
          options={SLOTS.map((s) => ({ value: s, label: t.slots[s] }))}
          value={meal.slot}
          onChange={(slot) => slot !== meal.slot && changeSlot.mutate({ meal, slot })}
          accessibilityLabel={t.meal.slotTitle}
        />
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text variant="headline">{t.meal.itemsTitle}</Text>
          <Pill label={t.meal.estimate} tone="alt" size="sm" />
        </View>
        <Text variant="footnote" color="textMuted">
          {t.meal.editHint}
        </Text>
        {meal.items.map((item, index) => (
          <Pressable
            key={`${item.name}-${index}`}
            disabled={busy}
            onPress={() => setEditing(index)}
            accessibilityRole="button"
            accessibilityLabel={t.meal.a11yItem(item.name, item.kcal)}
            style={({ pressed }) => [styles.item, pressed && styles.pressed]}
          >
            <View style={styles.flex}>
              <Text>{item.name}</Text>
              <Text variant="footnote" color="textMuted">
                {item.scale === 1 ? item.portion : `${item.portion} ${t.meal.scale(item.scale)}`}
              </Text>
            </View>
            <Text variant="subhead">{t.meal.kcal(item.kcal)}</Text>
          </Pressable>
        ))}
        <Button
          kind="secondary"
          label={t.meal.addItem}
          disabled={busy}
          onPress={() => setAdding(true)}
        />
        {busy ? <Text color="textMuted">{t.meal.recomputing}</Text> : null}
        {recompute.isError || changeSlot.isError ? (
          <Text color="primaryText">{t.common.genericError}</Text>
        ) : null}
      </View>

      {meal.suggestion ? (
        <Card tone="butter">
          <Text variant="headline">💡 {t.meal.suggestionTitle}</Text>
          <Text>{meal.suggestion}</Text>
        </Card>
      ) : null}
      {meal.impact ? (
        <Card tone="sky">
          <Text variant="headline">{t.meal.impactTitle}</Text>
          <Text>{meal.impact}</Text>
        </Card>
      ) : null}

      <ShareCard
        choice={choice}
        onChoice={setPicked}
        caption={caption}
        onCaption={setCaptionEdit}
      />
      {share.isError ? <Text color="primaryText">{t.share.failed}</Text> : null}
      <Button
        size="lg"
        icon="emoticon-happy-outline"
        label={t.meal.toReaction}
        disabled={busy || share.isPending}
        onPress={() => void toReaction()}
      />

      <ItemSheet
        item={editingItem}
        canDelete={meal.items.length > 1}
        onClose={() => setEditing(null)}
        onSave={(next) => {
          if (editing === null) return;
          save(
            next === null
              ? meal.items.filter((_, i) => i !== editing)
              : meal.items.map((it, i) => (i === editing ? next : it)),
          );
          setEditing(null);
        }}
      />

      <Sheet visible={adding} title={t.meal.addItem} onClose={() => setAdding(false)}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.sheetList}>
          <FoodPicker
            disabled={busy}
            onPick={(food) => {
              save([...meal.items, presetToItem(food)]);
              setAdding(false);
            }}
          />
        </ScrollView>
      </Sheet>
    </>
  );
}

/** 改一個品項：點份量倍數就直接套用（第 2 次點擊）；換成其他食物（3 次點擊內）；改名稱按「完成」；刪除 */
function ItemSheet({
  item,
  canDelete,
  onClose,
  onSave,
}: {
  item: MealItem | undefined;
  canDelete: boolean;
  onClose: () => void;
  /** null＝刪除 */
  onSave: (next: MealItem | null) => void;
}) {
  const [replacing, setReplacing] = useState(false);
  const close = () => {
    setReplacing(false);
    onClose();
  };
  return (
    <Sheet
      visible={!!item}
      title={replacing ? t.meal.replaceTitle : t.meal.itemSheetTitle}
      onClose={close}
    >
      {item ? (
        replacing ? (
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.sheetList}>
            <FoodPicker
              onPick={(food) => {
                setReplacing(false);
                onSave(presetToItem(food));
              }}
            />
          </ScrollView>
        ) : (
          <ItemEditor
            key={`${item.name}-${item.kcal}`}
            item={item}
            canDelete={canDelete}
            onReplace={() => setReplacing(true)}
            onSave={(next) => {
              setReplacing(false);
              onSave(next);
            }}
          />
        )
      ) : null}
    </Sheet>
  );
}

function ItemEditor({
  item,
  canDelete,
  onReplace,
  onSave,
}: {
  item: MealItem;
  canDelete: boolean;
  onReplace: () => void;
  onSave: (next: MealItem | null) => void;
}) {
  const [name, setName] = useState(item.name);
  const trimmed = name.trim();
  return (
    <View style={styles.editor}>
      <TextField
        label={t.meal.itemName}
        value={name}
        onChangeText={setName}
        maxLength={20}
        returnKeyType="done"
      />
      <Text variant="headline">{t.meal.portion}</Text>
      <View style={styles.scales}>
        {PORTION_SCALES.map((s) => (
          <Chip
            key={s}
            label={t.meal.scale(s)}
            selected={item.scale === s}
            onPress={() => onSave({ ...scaleMealItem(item, s), name: trimmed || item.name })}
          />
        ))}
      </View>
      <Text variant="footnote" color="textMuted">
        {t.meal.totalKcal(item.kcal)}（{t.meal.estimate}）
      </Text>
      <Button
        label={t.meal.saveItem}
        icon="check"
        onPress={() => onSave(trimmed && trimmed !== item.name ? { ...item, name: trimmed } : item)}
      />
      <Button
        kind="secondary"
        icon="swap-horizontal"
        label={t.meal.replaceItem}
        onPress={onReplace}
      />
      {canDelete ? (
        <Button
          kind="ghost"
          icon="trash-can-outline"
          label={t.meal.deleteItem}
          onPress={() => onSave(null)}
        />
      ) : (
        <Text variant="footnote" color="textMuted">
          {t.meal.lastItem}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  photo: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: radius.xl,
    borderWidth: stroke,
    borderColor: colors.line,
    backgroundColor: colors.surfaceAlt,
  },
  center: { alignItems: 'center', gap: space.md, paddingVertical: space.lg },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  total: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
  section: { gap: space.sm },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: minTouch + 8,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderRadius: radius.md,
    borderWidth: stroke,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  pressed: { backgroundColor: colors.peachSoft },
  flex: { flex: 1 },
  scales: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  editor: { gap: space.md },
  sheetList: { paddingBottom: space.lg },
});
