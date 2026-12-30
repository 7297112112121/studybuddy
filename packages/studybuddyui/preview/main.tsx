/**
 * 组件预览页（dev-only）：左侧分类菜单（四族）+ 锚点定位，仿组件文档站
 * 导航形态。组件一律从 ../src/index 桶导出取；词条注册表 DEMOS 是预览页
 * 唯一维护点——沉库新组件在此加一行（与术语表、桶导出、锁定测试同批）。
 */
import { StrictMode, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";

import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  AuroraBackground,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Input,
  Label,
  Markdown,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StarsBackground,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
  WhiteArtBackground,
} from "../src/index";

/** 词条：序号、专业中文名称（对齐术语表）、演示 JSX。 */
type Demo = { no: number; name: string; node: ReactNode };

/** 功能族：术语表代码位置的目录族。 */
type Family = { key: string; title: string; demos: Demo[] };

/** 背景词条格：fixed 装饰层经 transform 容器收进格内。 */
function BackgroundBox({ children }: { children: ReactNode }) {
  return (
    <div className="relative h-40 overflow-hidden rounded-lg border border-border [transform:translateZ(0)]">
      {children}
    </div>
  );
}

/** 词条注册表：按术语表序号排列，分四族。 */
const FAMILIES: Family[] = [
  {
    key: "ui",
    title: "基础展示族（ui/）",
    demos: [
      {
        no: 1,
        name: "按钮",
        node: (
          <div className="flex flex-wrap gap-2">
            <Button>保存</Button>
            <Button variant="outline">边框</Button>
            <Button variant="secondary">次要</Button>
            <Button variant="ghost">幽灵</Button>
            <Button variant="destructive">危险</Button>
            <Button variant="link">链接</Button>
          </div>
        ),
      },
      {
        no: 2,
        name: "卡片",
        node: (
          <Card>
            <CardHeader>
              <CardTitle>卡片标题</CardTitle>
              <CardDescription>卡片描述行</CardDescription>
            </CardHeader>
            <CardContent>正文内容区</CardContent>
            <CardFooter>页脚</CardFooter>
          </Card>
        ),
      },
      {
        no: 4,
        name: "提示条",
        node: (
          <div className="flex flex-col gap-2">
            <Alert>
              <AlertTitle>提示标题</AlertTitle>
              <AlertDescription>默认提示内容</AlertDescription>
              <AlertAction>操作</AlertAction>
            </Alert>
            <Alert variant="destructive">
              <AlertTitle>失败</AlertTitle>
              <AlertDescription>破坏性提示内容</AlertDescription>
            </Alert>
          </div>
        ),
      },
      {
        no: 11,
        name: "页签",
        node: (
          <Tabs defaultValue="a">
            <TabsList>
              <TabsTrigger value="a">登录</TabsTrigger>
              <TabsTrigger value="b">注册</TabsTrigger>
            </TabsList>
            <TabsContent value="a">页签内容一</TabsContent>
            <TabsContent value="b">页签内容二</TabsContent>
          </Tabs>
        ),
      },
      {
        no: 7,
        name: "折叠面板",
        node: (
          <Collapsible>
            <CollapsibleTrigger>展开 / 收起</CollapsibleTrigger>
            <CollapsibleContent>折叠内容</CollapsibleContent>
          </Collapsible>
        ),
      },
      {
        no: 14,
        name: "markdown 渲染",
        node: <Markdown text={"**加粗**、`行内代码` 与 [链接](https://example.com)"} />,
      },
    ],
  },
  {
    key: "form",
    title: "表单族（form/）",
    demos: [
      {
        no: 3,
        name: "下拉选择",
        node: (
          <Select>
            <SelectTrigger aria-label="筛选">
              <SelectValue placeholder="选择项" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="a">选项一</SelectItem>
              <SelectItem value="b">选项二</SelectItem>
            </SelectContent>
          </Select>
        ),
      },
      {
        no: 8,
        name: "输入框",
        node: <Input placeholder="单行输入" />,
      },
      {
        no: 9,
        name: "标签",
        node: (
          <div className="flex flex-col gap-2">
            <Label htmlFor="preview-account">账户名</Label>
            <Input id="preview-account" placeholder="标签与输入框成对" />
          </div>
        ),
      },
      {
        no: 10,
        name: "开关",
        node: (
          <div className="flex items-center gap-3">
            <Switch aria-label="开关" defaultChecked />
            <Switch aria-label="开关" size="sm" />
          </div>
        ),
      },
      {
        no: 12,
        name: "多行文本",
        node: <Textarea placeholder="多行输入" />,
      },
    ],
  },
  {
    key: "overlay",
    title: "弹层族（overlay/）",
    demos: [
      {
        no: 5,
        name: "确认对话框",
        node: (
          <AlertDialog>
            <AlertDialogTrigger>打开确认</AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>确认删除</AlertDialogTitle>
                <AlertDialogDescription>该操作不可撤销</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>取消</AlertDialogCancel>
                <AlertDialogAction>继续</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        ),
      },
      {
        no: 6,
        name: "对话框",
        node: (
          <Dialog>
            <DialogTrigger>打开对话框</DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>对话框标题</DialogTitle>
                <DialogDescription>对话框描述</DialogDescription>
              </DialogHeader>
              <DialogFooter>页脚</DialogFooter>
            </DialogContent>
          </Dialog>
        ),
      },
      {
        no: 13,
        name: "气泡提示",
        node: (
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger>悬停我看提示</TooltipTrigger>
              <TooltipContent>补充说明</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        ),
      },
    ],
  },
  {
    key: "backgrounds",
    title: "背景族（backgrounds/）",
    demos: [
      { no: 15, name: "极光背景", node: <BackgroundBox><AuroraBackground /></BackgroundBox> },
      { no: 16, name: "星点背景", node: <BackgroundBox><StarsBackground /></BackgroundBox> },
      { no: 17, name: "水墨背景", node: <BackgroundBox><WhiteArtBackground /></BackgroundBox> },
    ],
  },
];

/** 词条格：中文标签 + 组件演示，id 供侧栏锚点定位。 */
function DemoCell({ demo, active }: { demo: Demo; active: boolean }) {
  return (
    <div
      id={`term-${demo.no}`}
      className={`flex scroll-mt-6 flex-col gap-2 rounded-lg border p-4 ${
        active ? "border-ring ring-2 ring-ring/50" : "border-border"
      }`}
    >
      <span className="text-xs font-medium text-muted-foreground">
        {demo.no} {demo.name}
      </span>
      <div className="rounded-lg bg-card p-4">{demo.node}</div>
    </div>
  );
}

function Preview() {
  const [activeNo, setActiveNo] = useState<number | null>(null);

  const jump = (no: number) => {
    setActiveNo(no);
    document.getElementById(`term-${no}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="mx-auto flex w-full max-w-7xl gap-8 p-8">
      <aside className="sticky top-8 h-fit w-56 shrink-0">
        <div className="mb-4 flex flex-col gap-1">
          <span className="text-sm font-semibold text-foreground">@studybuddy/ui</span>
          <span className="text-xs text-muted-foreground">组件预览</span>
        </div>
        <nav className="flex flex-col gap-5">
          {FAMILIES.map((family) => (
            <div key={family.key} className="flex flex-col gap-1">
              <span className="px-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {family.title}
              </span>
              {family.demos.map((demo) => (
                <button
                  key={demo.no}
                  type="button"
                  onClick={() => jump(demo.no)}
                  className={`rounded-md px-2 py-1 text-left text-sm transition-colors ${
                    activeNo === demo.no
                      ? "bg-accent text-accent-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  {demo.name}
                </button>
              ))}
            </div>
          ))}
        </nav>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col gap-10">
        <header className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold text-foreground">组件预览</h1>
          <p className="text-sm text-muted-foreground">
            按 .agents/rules/术语表.md ui组件术语序号排列；与 app 共用 tokens.css 真源，app 专属皮肤
            （minimal-white/Geist）不在预览。左侧菜单点击定位词条。
          </p>
        </header>
        {FAMILIES.map((family) => (
          <section key={family.key} className="flex flex-col gap-4">
            <h2 className="text-lg font-semibold text-foreground">{family.title}</h2>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(20rem,1fr))] gap-4">
              {family.demos.map((demo) => (
                <DemoCell key={demo.no} demo={demo} active={activeNo === demo.no} />
              ))}
            </div>
          </section>
        ))}
      </main>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Preview />
  </StrictMode>,
);
