import { RouteSketch } from './RouteSketch';
import type { LiveRouteMapProps } from './types';

/** 網頁預覽沒有地圖：畫路線縮圖，最後一點畫成目前位置 */
export function LiveRouteMap(props: LiveRouteMapProps) {
  return <RouteSketch {...props} live />;
}
