import { router } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';

import { AppleGauge } from '@/components/avatar';
import {
  Button,
  Card,
  Chip,
  Icon,
  Screen,
  StepHeader,
  Text,
  TextField,
  type IconName,
} from '@/components/ui';
import { ValueSlider } from '@/components/ValueSlider';
import { appleStage, bmi, HEIGHT_RANGE, WEIGHT_RANGE } from '@/domain/rules';
import type { ActivityLevel, Sex } from '@/domain/types';
import { t } from '@/i18n/zh-TW';
import { useOnboardingStore } from '@/stores/onboarding';
import { colors, minTouch, space } from '@/theme/tokens';

const SEXES: Sex[] = ['female', 'male', 'unspecified'];
const ACTIVITIES: ActivityLevel[] = ['sedentary', 'light', 'moderate', 'active'];
/** 與 DB check 一致 */
const BIRTH_YEAR_RANGE = { min: 1940, max: 2020 };

type Editing = 'height' | 'weight' | null;

/** S03 身高體重（稿③＋補充稿）：直向身高、橫向體重、蘋果 3 態＋十字線、點數字可直接輸入 */
export default function BodyScreen() {
  const { width, height } = useWindowDimensions();
  const body = useOnboardingStore((s) => s.body);
  const setBody = useOnboardingStore((s) => s.setBody);
  const [editing, setEditing] = useState<Editing>(null);
  const [showMore, setShowMore] = useState(false);
  const [birthYearText, setBirthYearText] = useState(body.birthYear ? String(body.birthYear) : '');
  const [birthYearError, setBirthYearError] = useState<string | null>(null);

  const appleSize = Math.min(width - 140, height * 0.32, 300);
  const stage = appleStage(bmi(body.heightCm, body.weightKg));

  function onBirthYear(text: string) {
    const digits = text.replace(/\D/g, '').slice(0, 4);
    setBirthYearText(digits);
    if (digits === '') {
      setBirthYearError(null);
      setBody({ birthYear: null });
      return;
    }
    const y = Number(digits);
    const ok = digits.length === 4 && y >= BIRTH_YEAR_RANGE.min && y <= BIRTH_YEAR_RANGE.max;
    setBirthYearError(ok || digits.length < 4 ? null : t.body.birthYearInvalid);
    setBody({ birthYear: ok ? y : null });
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Screen edges={['top', 'bottom']}>
        <StepHeader step={2} backHref="/intro" />
        <Text variant="title1" accessibilityRole="header">
          {t.body.title}
        </Text>
        <View style={styles.privateRow}>
          <Icon name="lock-outline" size={16} color={colors.textMuted} />
          <Text variant="subhead" color="textMuted" style={styles.flex}>
            {t.body.subtitle}
          </Text>
        </View>

        <Card tone="alt" style={styles.gaugeCard}>
          <View style={[styles.gaugeRow, { height: appleSize + space.xxl }]}>
            <View style={styles.heightCol}>
              <Text variant="caption" color="textMuted" tight>
                {HEIGHT_RANGE.max}
              </Text>
              <View style={styles.flex}>
                <ValueSlider
                  orientation="vertical"
                  min={HEIGHT_RANGE.min}
                  max={HEIGHT_RANGE.max}
                  step={HEIGHT_RANGE.step}
                  hapticEvery={1}
                  value={body.heightCm}
                  onChange={(heightCm) => setBody({ heightCm })}
                  bubbleText={t.body.cm(body.heightCm)}
                  accessibilityLabel={t.body.heightSliderLabel}
                  accessibilityValueText={t.body.cm(body.heightCm)}
                  fillColor={colors.sky}
                />
              </View>
              <Text variant="caption" color="textMuted" tight>
                {HEIGHT_RANGE.min}
              </Text>
            </View>
            <View style={styles.appleWrap}>
              <AppleGauge
                stage={stage}
                size={appleSize}
                accessibilityLabel={t.body.appleLabel(body.heightCm, body.weightKg)}
              />
            </View>
          </View>

          <View style={styles.weightBlock}>
            <ValueSlider
              min={WEIGHT_RANGE.min}
              max={WEIGHT_RANGE.max}
              step={WEIGHT_RANGE.step}
              hapticEvery={1}
              value={body.weightKg}
              onChange={(weightKg) => setBody({ weightKg })}
              bubbleText={t.body.kg(body.weightKg)}
              accessibilityLabel={t.body.weightSliderLabel}
              accessibilityValueText={t.body.kg(body.weightKg)}
            />
            <View style={styles.rangeRow}>
              <Text variant="caption" color="textMuted">
                {WEIGHT_RANGE.min}
              </Text>
              <Text variant="caption" color="textMuted">
                {WEIGHT_RANGE.max}
              </Text>
            </View>
          </View>
        </Card>

        <View style={styles.numbers}>
          <NumberPill
            icon="human-male-height"
            label={t.body.height}
            value={t.body.cm(body.heightCm)}
            onPress={() => setEditing('height')}
            a11yLabel={t.body.editHeight}
          />
          <NumberPill
            icon="scale-bathroom"
            label={t.body.weight}
            value={t.body.kg(body.weightKg)}
            onPress={() => setEditing('weight')}
            a11yLabel={t.body.editWeight}
          />
        </View>
        <Text variant="footnote" color="textMuted" align="center">
          {t.body.tapToType}
        </Text>

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: showMore }}
          onPress={() => setShowMore((v) => !v)}
          style={styles.moreToggle}
        >
          <Icon
            name={showMore ? 'chevron-down' : 'chevron-right'}
            size={22}
            color={colors.primaryText}
          />
          <Text variant="headline" color="primaryText">
            {t.body.more}
          </Text>
        </Pressable>
        {showMore ? (
          <Card>
            <Text variant="subhead" color="textMuted">
              {t.body.sex}
            </Text>
            <View style={styles.chips}>
              {SEXES.map((s) => (
                <Chip
                  key={s}
                  label={t.body.sexOptions[s]}
                  selected={body.sex === s}
                  onPress={() => setBody({ sex: s })}
                />
              ))}
            </View>
            <TextField
              label={t.body.birthYear}
              placeholder={t.body.birthYearPlaceholder}
              value={birthYearText}
              onChangeText={onBirthYear}
              keyboardType="number-pad"
              maxLength={4}
              error={birthYearError}
            />
            <Text variant="subhead" color="textMuted">
              {t.body.activity}
            </Text>
            <View style={styles.chips}>
              {ACTIVITIES.map((a) => (
                <Chip
                  key={a}
                  label={t.body.activityOptions[a]}
                  selected={body.activityLevel === a}
                  onPress={() => setBody({ activityLevel: a })}
                />
              ))}
            </View>
          </Card>
        ) : null}

        <Button
          label={t.body.start}
          size="lg"
          icon="arrow-right-bold"
          onPress={() => router.push('/result')}
        />
      </Screen>

      <NumberEditor
        editing={editing}
        heightCm={body.heightCm}
        weightKg={body.weightKg}
        onClose={() => setEditing(null)}
        onSave={(patch) => {
          setBody(patch);
          setEditing(null);
        }}
      />
    </KeyboardAvoidingView>
  );
}

function NumberPill({
  icon,
  label,
  value,
  onPress,
  a11yLabel,
}: {
  icon: IconName;
  label: string;
  value: string;
  onPress: () => void;
  a11yLabel: string;
}) {
  return (
    <View style={styles.flex}>
      <Card onPress={onPress} accessibilityLabel={`${a11yLabel}，${value}`} style={styles.pill}>
        <View style={styles.pillLabel}>
          <Icon name={icon} size={18} color={colors.textMuted} />
          <Text variant="footnote" color="textMuted" tight>
            {label}
          </Text>
          <Icon name="pencil-outline" size={16} color={colors.textMuted} />
        </View>
        <Text variant="title2" tight align="center">
          {value}
        </Text>
      </Card>
    </View>
  );
}

function NumberEditor({
  editing,
  heightCm,
  weightKg,
  onClose,
  onSave,
}: {
  editing: Editing;
  heightCm: number;
  weightKg: number;
  onClose: () => void;
  onSave: (patch: { heightCm?: number; weightKg?: number }) => void;
}) {
  const isHeight = editing === 'height';
  const range = isHeight ? HEIGHT_RANGE : WEIGHT_RANGE;
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  function save() {
    const v = Number(text.replace(',', '.'));
    if (!Number.isFinite(v) || v < range.min || v > range.max) {
      setError(t.body.outOfRange(range.min, range.max));
      return;
    }
    const snapped = Math.round(v / range.step) * range.step;
    onSave(isHeight ? { heightCm: snapped } : { weightKg: snapped });
  }

  return (
    <Modal
      visible={editing !== null}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      onShow={() => {
        setText(String(isHeight ? heightCm : weightKg));
        setError(null);
      }}
    >
      <KeyboardAvoidingView
        style={styles.modalBg}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Card style={styles.modalCard}>
          <TextField
            label={isHeight ? t.body.editHeight : t.body.editWeight}
            value={text}
            onChangeText={setText}
            keyboardType="decimal-pad"
            autoFocus
            error={error}
            returnKeyType="done"
            onSubmitEditing={save}
          />
          <Button label={t.common.done} onPress={save} />
          <Button kind="secondary" label={t.common.cancel} onPress={onClose} />
        </Card>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gaugeRow: { flexDirection: 'row', alignItems: 'stretch' },
  // zIndex：直向滑桿的數值氣泡要疊在蘋果上面
  heightCol: { width: 64, alignItems: 'center', gap: space.xs, zIndex: 1 },
  appleWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  weightBlock: { paddingTop: space.lg },
  rangeRow: { flexDirection: 'row', justifyContent: 'space-between' },
  numbers: { flexDirection: 'row', gap: space.md },
  privateRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  gaugeCard: { paddingVertical: space.md },
  pill: { paddingVertical: space.sm, gap: 2 },
  pillLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
  },
  moreToggle: { minHeight: minTouch, flexDirection: 'row', alignItems: 'center', gap: space.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  modalBg: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    padding: space.xl,
  },
  modalCard: { gap: space.md },
});
