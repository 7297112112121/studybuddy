/**
 * 组件实现源码映射：?raw 静态导入（构建期字符串打包，dev-only），
 * 按术语表序号取码。沉库新组件：加一个 ?raw 导入 + SOURCE 一行。
 */
import alertDialogSrc from "../src/components/overlay/alert-dialog.tsx?raw";
import auroraBackgroundSrc from "../src/components/backgrounds/aurora-background.tsx?raw";
import buttonSrc from "../src/components/ui/button.tsx?raw";
import cardSrc from "../src/components/ui/card.tsx?raw";
import collapsibleSrc from "../src/components/ui/collapsible.tsx?raw";
import dialogSrc from "../src/components/overlay/dialog.tsx?raw";
import inputSrc from "../src/components/form/input.tsx?raw";
import labelSrc from "../src/components/form/label.tsx?raw";
import markdownSrc from "../src/components/ui/markdown.tsx?raw";
import selectSrc from "../src/components/form/select.tsx?raw";
import starsBackgroundSrc from "../src/components/backgrounds/stars-background.tsx?raw";
import switchSrc from "../src/components/form/switch.tsx?raw";
import tabsSrc from "../src/components/ui/tabs.tsx?raw";
import textareaSrc from "../src/components/form/textarea.tsx?raw";
import tooltipSrc from "../src/components/overlay/tooltip.tsx?raw";
import whiteArtBackgroundSrc from "../src/components/backgrounds/white-art-background.tsx?raw";
import alertSrc from "../src/components/ui/alert.tsx?raw";

export const SOURCE: Record<number, string> = {
  1: buttonSrc,
  2: cardSrc,
  3: selectSrc,
  4: alertSrc,
  5: alertDialogSrc,
  6: dialogSrc,
  7: collapsibleSrc,
  8: inputSrc,
  9: labelSrc,
  10: switchSrc,
  11: tabsSrc,
  12: textareaSrc,
  13: tooltipSrc,
  14: markdownSrc,
  15: auroraBackgroundSrc,
  16: starsBackgroundSrc,
  17: whiteArtBackgroundSrc,
};
