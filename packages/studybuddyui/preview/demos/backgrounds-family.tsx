/**
 * 背景族（backgrounds/）词条演示：极光/星点/水墨三候选。
 * 沉库新背景在本文件加词条，与术语表、桶导出、锁定测试同批。
 */
import type { ReactNode } from "react";

import {
  AuroraBackground,
  StarsBackground,
  WhiteArtBackground,
} from "../../src/index";
import type { Family } from "../registry";

/** 背景词条格：fixed 装饰层经 transform 容器收进格内。 */
function BackgroundBox({ children }: { children: ReactNode }) {
  return (
    <div className="relative h-40 overflow-hidden rounded-lg border border-border [transform:translateZ(0)]">
      {children}
    </div>
  );
}

/** 背景族：术语表序号 15/16/17。 */
export const BACKGROUNDS_FAMILY: Family = {
  key: "backgrounds",
  title: "背景族（backgrounds/）",
  demos: [
    { no: 15, name: "极光背景", node: <BackgroundBox><AuroraBackground /></BackgroundBox> },
    { no: 16, name: "星点背景", node: <BackgroundBox><StarsBackground /></BackgroundBox> },
    { no: 17, name: "水墨背景", node: <BackgroundBox><WhiteArtBackground /></BackgroundBox> },
  ],
};
