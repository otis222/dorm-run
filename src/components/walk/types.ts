export type RouteMapProps = {
  points: readonly { lat: number; lng: number }[];
  height: number;
  accessibilityLabel: string;
};

/** 走路中的即時地圖：填滿外層給的空間（外層決定高度） */
export type LiveRouteMapProps = {
  points: readonly { lat: number; lng: number }[];
  accessibilityLabel: string;
};
