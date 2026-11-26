import { Placeholder, Screen } from '@/components/ui';
import { t } from '@/i18n/zh-TW';

/** S05 角色誕生（T1.7 製作） */
export default function AvatarScreen() {
  return (
    <Screen edges={['top', 'bottom']}>
      <Placeholder title={t.avatar.title} description={t.avatar.spriteHello} />
    </Screen>
  );
}
