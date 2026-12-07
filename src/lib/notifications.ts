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

/**
 * G3 每週量體重提醒：每週日 09:00 的本機通知（只講自己、語氣溫和）。
 * 固定 identifier，重排前先取消，不會重複排。
 */
const WEIGH_ID = 'weigh-weekly';
const WEIGH_CHANNEL = 'reminders';
/** expo-notifications 的 weekday：1＝週日 */
export const WEIGH_REMINDER = { weekday: 1, hour: 9, minute: 0 } as const;

/** granted：已排上｜denied：通知權限沒開｜unsupported：平台不支援（web）或排不上 */
export type ReminderStatus = 'granted' | 'denied' | 'unsupported';

/** 目前的通知權限（不會跳權限要求） */
export async function reminderPermission(): Promise<{
  status: ReminderStatus;
  canAskAgain: boolean;
}> {
  if (Platform.OS === 'web') return { status: 'unsupported', canAskAgain: false };
  try {
    const perm = await Notifications.getPermissionsAsync();
    return { status: perm.granted ? 'granted' : 'denied', canAskAgain: perm.canAskAgain };
  } catch {
    return { status: 'unsupported', canAskAgain: false };
  }
}

/** 使用者自己打開開關時才呼叫：系統還允許再問才跳一次權限要求 */
export async function requestReminderPermission(): Promise<ReminderStatus> {
  const current = await reminderPermission();
  if (current.status !== 'denied' || !current.canAskAgain) return current.status;
  try {
    return (await Notifications.requestPermissionsAsync()).granted ? 'granted' : 'denied';
  } catch {
    return 'unsupported';
  }
}

export async function cancelWeighReminder(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await Notifications.cancelScheduledNotificationAsync(WEIGH_ID);
  } catch {
    // 沒排過就算了
  }
}

/** 有權限才排；沒權限回 denied（畫面顯示「通知權限沒開」），不在這裡跳權限要求 */
export async function scheduleWeighReminder(): Promise<ReminderStatus> {
  const perm = await reminderPermission();
  if (perm.status !== 'granted') return perm.status;
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(WEIGH_CHANNEL, {
        name: t.me.weighChannel,
        importance: AndroidImportance.DEFAULT,
      });
    }
    await cancelWeighReminder();
    await Notifications.scheduleNotificationAsync({
      identifier: WEIGH_ID,
      content: { title: t.me.weighNotifyTitle, body: t.me.weighNotifyBody },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
        ...WEIGH_REMINDER,
        channelId: WEIGH_CHANNEL,
      },
    });
    return 'granted';
  } catch {
    return 'unsupported';
  }
}
