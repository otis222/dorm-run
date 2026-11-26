import { Placeholder, Screen } from '@/components/ui';
import { t } from '@/i18n/zh-TW';

/** S04 BMI 結果（T1.6 製作） */
export default function ResultScreen() {
  return (
    <Screen edges={['top', 'bottom']}>
      <Placeholder title={t.result.title} description={t.result.calculating} />
    </Screen>
  );
}
