import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import type { Task } from '@/domain/types';
import { t } from '@/i18n/zh-TW';

/**
 * 任務本機通知（docs/02 §13）：到期前 1 小時、到期時；完成或延後時取消／重排。
 * 小精靈口吻、溫和；權限被拒或平台不支援（web）時安靜略過，App 照常可用。
 */
const CHANNEL = 'tasks';
const HOUR = 3_600_000;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

let channelReady = false;
async function ensureChannel() {
  if (channelReady || Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: t.notify.channel,
    importance: AndroidImportance.DEFAULT,
  });
  channelReady = true;
}

const ids = (taskId: string) => [`task-${taskId}-soon`, `task-${taskId}-due`];

export async function cancelTaskReminders(taskId: string): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await Promise.all(ids(taskId).map((id) => Notifications.cancelScheduledNotificationAsync(id)));
  } catch {
    // 沒排過就算了
  }
}

export async function scheduleTaskReminders(task: Task): Promise<void> {
  if (Platform.OS === 'web' || !task.deadlineAt) return;
  try {
    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) return;
    await ensureChannel();
    await cancelTaskReminders(task.id);
    const due = Date.parse(task.deadlineAt);
    const [soonId, dueId] = ids(task.id);
    const plans: { id: string; at: number; title: string; body: string }[] = [
      {
        id: soonId ?? '',
        at: due - HOUR,
        title: t.notify.soonTitle,
        body: t.notify.soonBody(task.title),
      },
      { id: dueId ?? '', at: due, title: t.notify.dueTitle, body: t.notify.dueBody },
    ];
    for (const p of plans) {
      if (p.at <= Date.now() + 5_000) continue;
      await Notifications.scheduleNotificationAsync({
        identifier: p.id,
        content: { title: p.title, body: p.body },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: new Date(p.at),
          channelId: CHANNEL,
        },
      });
    }
  } catch {
    // Expo Go 某些平台限制：通知排不上也不影響任務
  }
}
