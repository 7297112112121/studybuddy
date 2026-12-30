/**
 * @studybuddy/ui 桶导出（词汇机器清单）：库的公开词汇面，导出成员即
 * ui组件术语词条（登记于 .agents/rules/术语表.md），新组件沉库先登记
 * 词条再进本清单；锁定测试见 tests/unit/index.test.ts。
 * 组件按功能族分目录：backgrounds（背景）/ form（表单）/ overlay（弹层）/
 * ui（基础展示）。
 */

// backgrounds（背景体系）
export { default as AuroraBackground } from "./components/backgrounds/aurora-background";
export { default as StarsBackground } from "./components/backgrounds/stars-background";
export { default as WhiteArtBackground } from "./components/backgrounds/white-art-background";

// ui（基础展示）
export { Button, buttonVariants } from "./components/ui/button";
export { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "./components/ui/card";
export {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "./components/ui/alert";
export {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  tabsListVariants,
} from "./components/ui/tabs";
export { Collapsible, CollapsibleContent, CollapsibleTrigger } from "./components/ui/collapsible";
export { default as Markdown } from "./components/ui/markdown";

// form（表单族）
export { Input } from "./components/form/input";
export { Label } from "./components/form/label";
export { Textarea } from "./components/form/textarea";
export { Switch } from "./components/form/switch";
export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "./components/form/select";

// overlay（弹层族）
export {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogOverlay,
  AlertDialogPortal,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "./components/overlay/alert-dialog";
export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
} from "./components/overlay/dialog";
export {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "./components/overlay/tooltip";
