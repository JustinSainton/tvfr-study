/**
 * Local notifications — only when something truly changes state.
 *
 * Strategy: once per week at 9am local, check which topics have JUST crossed
 * into `stale`. If any, send a single grouped notification: "3 topics need
 * review." Never spam; never fire on fading (we respect "quiet by default").
 */
import * as Notifications from 'expo-notifications';

export async function requestPermissionsIfNeeded(): Promise<boolean> {
  const { status } = await Notifications.getPermissionsAsync();
  if (status === 'granted') return true;
  const req = await Notifications.requestPermissionsAsync();
  return req.status === 'granted';
}

export async function scheduleWeeklyReview(topicsNeedingReview: number) {
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (topicsNeedingReview === 0) return;
  await Notifications.scheduleNotificationAsync({
    content: {
      title: `${topicsNeedingReview} ${topicsNeedingReview === 1 ? 'topic is' : 'topics are'} stale`,
      body: 'Open Prep to see what needs review.',
      sound: 'default',
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
      weekday: 2, // Monday
      hour: 9,
      minute: 0,
    },
  });
}
