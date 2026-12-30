/**
 * @studybuddy/ui 桶导出（词汇机器清单）：库的公开词汇面，导出成员即
 * ui组件术语词条（登记于 .agents/rules/术语表.md），新组件沉库先登记
 * 词条再进本清单；锁定测试见 index.test.ts。
 */

// button
export { Button, buttonVariants } from "./components/button/button";

// card
export {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "./components/card/card";

// select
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
} from "./components/select/select";

// aurora-background（默认导出组件，随背景体系沉库）
export { default as AuroraBackground } from "./components/aurora-background/aurora-background";

// stars-background
export { default as StarsBackground } from "./components/stars-background/stars-background";

// white-art-background
export { default as WhiteArtBackground } from "./components/white-art-background/white-art-background";

// alert
export {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "./components/alert/alert";

// alert-dialog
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
} from "./components/alert-dialog/alert-dialog";

// collapsible
export {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "./components/collapsible/collapsible";

// dialog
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
} from "./components/dialog/dialog";

// input
export { Input } from "./components/input/input";

// label
export { Label } from "./components/label/label";

// markdown
export { default as Markdown } from "./components/markdown/markdown";

// switch
export { Switch } from "./components/switch/switch";

// tabs
export {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  tabsListVariants,
} from "./components/tabs/tabs";

// textarea
export { Textarea } from "./components/textarea/textarea";

// tooltip
export {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "./components/tooltip/tooltip";
