import type { ReactNode } from 'react';

import { Card } from './Card';
import { Text } from './Text';

type PlaceholderProps = {
  title: string;
  description: string;
  children?: ReactNode;
};

/** 尚未製作的畫面：大標題＋說明卡（之後換成 EmptyState＋小精靈插圖） */
export function Placeholder({ title, description, children }: PlaceholderProps) {
  return (
    <>
      <Text variant="largeTitle" accessibilityRole="header">
        {title}
      </Text>
      <Card tone="surfaceAlt">
        <Text variant="body" color="textMuted">
          {description}
        </Text>
      </Card>
      {children}
    </>
  );
}
