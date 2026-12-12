import { Image } from 'expo-image';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Sprite } from '@/components/avatar';
import { FoodPicker, MacroRings, MealPyramid, localPhotoSource } from '@/components/meal';
import { ShareCard } from '@/components/social/ShareCard';
import {
  Button,
  Card,
  Chip,
  IconButton,
  Pill,
  Screen,
  Sheet,
  Text,
  TextField,
} from '@/components/ui';
import { presetToItem, type FoodPreset } from '@/domain/foods';
import { mealPyramid } from '@/domain/pyramid';
import {
  PORTION_SCALES,
  gameDay,
  scaleMealItem,
  type MealItem,
  type MealSlot,
} from '@/domain/rules';
import type { Meal, PhotoSource } from '@/domain/types';
import { useDailyBudget } from '@/features/body/hooks';
import { useGameState, useNow, useTodayTasks } from '@/features/game/hooks';
import {
  dropQueuedPhoto,
  processMealQueue,
  useChangeMealSlot,
  useMeal,
  useMealPhoto,
  useQueuedMeal,
  useRecomputeMeal,
  useRecordedIssue,
  useRetryAnalyze,
  useSaveManualItems,
} from '@/features/meals/hooks';
import { mealIssueOf, retryKindOf, type MealIssue } from '@/features/meals/issue';
import { useMealShare, useShareMeal } from '@/features/social/hooks';
import { t } from '@/i18n/zh-TW';
import { goBack } from '@/lib/nav';
import { useShareSettings, type ShareChoice } from '@/stores/share';
import type { QueuedMeal } from '@/stores/mealQueue';
import { colors, minTouch, radius, space, stroke } from '@/theme/tokens';

const SLOTS: readonly MealSlot[] = ['breakfast', 'lunch', 'snack', 'dinner', 'late_night'];
/** 上傳失敗幾次後才提供「不附照片」（偶爾斷線不用急著放棄照片） */
const DROP_PHOTO_AFTER = 2;

/**
 * S09 分析結果：照片、店名、總熱量（估計）、品項（點一下改名／份量／刪除，3 次點擊內）、
 * 營養素與建議／影響卡、分享 → 底部固定「看小精靈怎麼說」S10。
 * 還沒有結果時（F04）：講清楚是照片沒傳上去、連不上、辨識服務出錯、還是看不出食物，
 * 每一種都能重試（能重試的話）＋手動登記；離線選的品項先記在手機，連上再同步。
 */
export default function MealResultScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const mealQuery = useMeal(id);
  const queued = useQueuedMeal(id);
  const recorded = useRecordedIssue(id);
  const meal = mealQuery.data ?? null;
  const remotePhoto = useMealPhoto(meal);
  const photo = remotePhoto.data ?? localPhotoSource(queued?.photoUri);

  if (meal && meal.items.length > 0 && (meal.status === 'ready' || meal.status === 'manual')) {
    return <Result meal={meal} photo={photo} />;
  }

  let body;
  if (meal || queued) {
    body = (
      <NoResult
        mealId={id}
        meal={meal}
        queued={queued}
        issue={mealIssueOf(meal, queued, recorded)}
        photo={photo}
      />
    );
  } else if (mealQuery.isLoading) {
    body = <ActivityIndicator color={colors.primaryText} />;
  } else {
    body = <Text color="textMuted">{t.meal.notFound}</Text>;
  }
  return <Page>{body}</Page>;
}

function Page({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  return (
    <Screen scroll edges={['top', 'bottom']} footer={footer}>
      <View style={styles.header}>
        <IconButton
          icon="arrow-left"
          accessibilityLabel={t.common.back}
          onPress={() => goBack('/' as Href)}
        />
        <Text variant="title2" accessibilityRole="header" style={styles.flex}>
          {t.meal.title}
        </Text>
      </View>
      {children}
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

/** 還沒有結果：狀態卡（原因＋重試）＋手動登記 */
function NoResult({
  mealId,
  meal,
  queued,
  issue,
  photo,
}: {
  mealId: string;
  meal: Meal | null;
  queued: QueuedMeal | undefined;
  issue: MealIssue | null;
  photo: PhotoSource | null;
}) {
  const retry = useRetryAnalyze();
  const save = useSaveManualItems();
  const [wantManual, setWantManual] = useState(false);
  const draft = queued?.manualItems ?? [];
  const noPhoto = !meal?.photoPath && !queued?.photoUri;
  const inProgress = issue === null || issue === 'uploading';
  const retryKind = retryKindOf(issue, { queued: !!queued, hasCloudPhoto: !!meal?.photoPath });
  const busy = save.isPending || retry.isPending;
  const showPicker = noPhoto || !inProgress || wantManual || draft.length > 0;

  const saveItems = (items: MealItem[]) => save.mutate({ mealId, meal, items });
  const pick = (food: FoodPreset) => saveItems([...draft, presetToItem(food)]);
  const onRetry = () => {
    if (retryKind === 'queue') void processMealQueue();
    else if (retryKind === 'analyze') retry.mutate(mealId);
  };
  const retryButton = retryKind ? (
    <Button
      kind="secondary"
      icon="refresh"
      label={retryKind === 'queue' ? t.meal.queuedRetry : t.meal.retryAnalyze}
      disabled={busy}
      onPress={onRetry}
    />
  ) : null;

  let status: ReactNode = null;
  if (draft.length > 0) {
    status = <ManualDraft items={draft} disabled={busy} onChange={saveItems} retry={retryButton} />;
  } else if (noPhoto && inProgress) {
    status = <Text variant="headline">{t.meal.manualTitle}</Text>;
  } else if (inProgress) {
    status = (
      <Card>
        <View style={styles.center}>
          <Sprite
            size={96}
            mood="idle"
            line={issue === 'uploading' ? t.meal.uploading : t.meal.analyzing}
          />
          <ActivityIndicator color={colors.primaryText} />
          <Text variant="footnote" color="textMuted" align="center">
            {t.meal.analyzingHint}
          </Text>
        </View>
        {/* 不在佇列（例：別支手機拍的、伺服器一直沒回）→ 可以請伺服器再分析一次 */}
        {!queued && meal?.photoPath ? (
          <Button
            kind="secondary"
            icon="refresh"
            label={t.meal.retryAnalyze}
            disabled={busy}
            onPress={() => retry.mutate(mealId)}
          />
        ) : null}
        {!wantManual ? (
          <Button
            kind="ghost"
            icon="pencil-outline"
            label={t.meal.manualNow}
            onPress={() => setWantManual(true)}
          />
        ) : null}
      </Card>
    );
  } else if (issue) {
    const copy = t.meal.issue[issue];
    status = (
      <Card tone="butter" accessibilityRole="alert">
        <Text variant="headline">{copy.title}</Text>
        <Text>{copy.body}</Text>
        {retryButton}
        {issue === 'upload' && (queued?.attempts ?? 0) >= DROP_PHOTO_AFTER ? (
          <Button
            kind="ghost"
            icon="image-off-outline"
            label={t.meal.dropPhoto}
            disabled={busy}
            onPress={() => void dropQueuedPhoto(mealId)}
          />
        ) : null}
      </Card>
    );
  }

  return (
    <>
      <Photo source={photo} />
      {status}
      {save.isPending ? <Text color="textMuted">{t.meal.recomputing}</Text> : null}
      {save.isError ? <Text color="primaryText">{t.common.genericError}</Text> : null}
      {showPicker ? <FoodPicker onPick={pick} disabled={busy} /> : null}
    </>
  );
}

/** 離線手動選的品項（還在手機裡）：可以刪、可以再加，連上就同步 */
function ManualDraft({
  items,
  disabled,
  onChange,
  retry,
}: {
  items: MealItem[];
  disabled: boolean;
  onChange: (items: MealItem[]) => void;
  retry: ReactNode;
}) {
  const total = items.reduce((sum, i) => sum + i.kcal, 0);
  return (
    <Card tone="sky">
      <Text variant="headline">{t.meal.manualPendingTitle}</Text>
      <Text variant="footnote">{t.meal.manualPendingBody}</Text>
      {items.map((item, index) => (
        <View key={`${item.name}-${index}`} style={styles.draftRow}>
          <View style={styles.flex}>
            <Text>{item.name}</Text>
            <Text variant="footnote" color="textMuted">
              {item.portion}・{t.meal.kcal(item.kcal)}
            </Text>
          </View>
          <IconButton
            icon="close"
            accessibilityLabel={t.meal.removeItem(item.name)}
            onPress={() => {
              if (!disabled) onChange(items.filter((_, i) => i !== index));
            }}
          />
        </View>
      ))}
      <View style={styles.total}>
        <Text variant="title3">{t.meal.totalKcal(total)}</Text>
        <Pill label={t.meal.estimate} tone="alt" size="sm" />
      </View>
      {retry}
    </Card>
  );
}

function Result({ meal, photo }: { meal: Meal; photo: PhotoSource | null }) {
  const recompute = useRecomputeMeal();
  const changeSlot = useChangeMealSlot();
  const [editing, setEditing] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const busy = recompute.isPending || changeSlot.isPending;

  // 食物金字塔：能量模式不標偏油偏甜，也不出現還債。身高體重還沒載入時一律當能量模式（跟伺服器一樣保守）
  const budget = useDailyBudget();
  const energy = !budget || budget.goalMode === 'energy' || meal.spriteReaction === 'energy';
  const pyramid = mealPyramid(meal.items, { energyMode: energy, slot: meal.slot });
  // 還債按鈕只給今天的餐，而且這餐還沒接過任務（做完了也不再叫人為同一餐再動一次）
  const debt = useGameState().data?.debtPoints ?? 0;
  const today = gameDay(useNow(60_000));
  const todayTasks = useTodayTasks().data;
  const taken = todayTasks?.some((tk) => tk.sourceMealId === meal.id) ?? true;
  const canRepay =
    pyramid.tone === 'rich' &&
    meal.debtPoints > 0 &&
    debt > 0 &&
    !taken &&
    gameDay(meal.eatenAt) === today;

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

  // 主操作固定在底部（F04：放大字級時內容捲動，按鈕一直找得到）
  const footer = (
    <>
      {share.isError ? <Text color="primaryText">{t.share.failed}</Text> : null}
      <Button
        size="lg"
        icon="emoticon-happy-outline"
        label={t.meal.toReaction}
        disabled={busy || share.isPending}
        onPress={() => void toReaction()}
      />
    </>
  );

  return (
    <Page footer={footer}>
      <Photo source={photo} />

      {/* 第一層：這餐多少（估計）＋品項（要改的都在這裡） */}
      <View style={styles.section}>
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

      <View style={styles.section}>
        <Text variant="headline">{t.meal.slotTitle}</Text>
        <View style={styles.chips} accessibilityRole="radiogroup">
          {SLOTS.map((s) => (
            <Chip
              key={s}
              label={t.slots[s]}
              selected={s === meal.slot}
              disabled={busy}
              onPress={() => s !== meal.slot && changeSlot.mutate({ meal, slot: s })}
            />
          ))}
        </View>
      </View>

      {/* 第二層：營養素與建議（參考用） */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text variant="headline">{t.meal.moreTitle}</Text>
          <Pill label={t.meal.estimate} tone="alt" size="sm" />
        </View>
        <MealPyramid
          pyramid={pyramid}
          onRepay={canRepay ? () => router.push(`/repay?mealId=${meal.id}` as Href) : undefined}
        />
        <MacroRings protein={meal.proteinG ?? 0} fat={meal.fatG ?? 0} carbs={meal.carbsG ?? 0} />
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
      </View>

      <ShareCard
        choice={choice}
        onChoice={setPicked}
        caption={caption}
        onCaption={setCaptionEdit}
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
    </Page>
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
    // 照片矮一點（F04）：主要資訊與操作不用滑很遠
    aspectRatio: 16 / 9,
    borderRadius: radius.xl,
    borderWidth: stroke,
    borderColor: colors.line,
    backgroundColor: colors.surfaceAlt,
  },
  center: { alignItems: 'center', gap: space.md, paddingVertical: space.lg },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  draftRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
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
