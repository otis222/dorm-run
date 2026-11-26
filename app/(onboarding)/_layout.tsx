import { Stack } from 'expo-router';

/** S02 漸變 → S03 身高體重 → S04 BMI → S05 捏臉 → S06 權限（M1 製作） */
export default function OnboardingLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
