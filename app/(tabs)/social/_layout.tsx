import { Stack } from 'expo-router';

/** 好友 tab：頂部 Segmented 切換 動態（S16）／排行（S17）／動友（S18），M4 起補 ranking、buddies 路由 */
export default function SocialLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
