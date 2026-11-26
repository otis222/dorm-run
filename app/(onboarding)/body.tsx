import { Placeholder, Screen } from '@/components/ui';
import { t } from '@/i18n/zh-TW';

/** S03 身高體重（T1.5 製作） */
export default function BodyScreen() {
  return (
    <Screen edges={['top', 'bottom']}>
      <Placeholder title={t.body.title} description={t.body.subtitle} />
    </Screen>
  );
}
