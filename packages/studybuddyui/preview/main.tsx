/**
 * 组件预览页（dev-only）：按术语表 3 列表格的顺序渲染全部 17 个组件词条。
 * 组件一律从 ../src/index 桶导出取（预览页 = 桶导出的可视化，沉库新组件
 * 在此补一行 import + 一格 JSX）。
 */
import { StrictMode, type ReactNode } from "react";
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

/** 词条格：中文标签 + 组件样例。 */
function Cell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <div className="rounded-lg border border-border bg-card p-4">{children}</div>
    </div>
  );
}

/** 背景词条格：fixed 装饰层经 transform 容器收进格内。 */
function BackgroundCell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <div className="relative h-40 overflow-hidden rounded-lg border border-border [transform:translateZ(0)]">
        {children}
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold text-foreground">{title}</h2>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(18rem,1fr))] gap-4">{children}</div>
    </section>
  );
}

function Preview() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-10 p-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold text-foreground">@studybuddy/ui 组件预览</h1>
        <p className="text-sm text-muted-foreground">
          按 .agents/rules/术语表.md ui组件术语序号排列；与 app 共用 tokens.css 真源，app 专属皮肤（minimal-white/Geist）不在预览。
        </p>
      </header>

      <Section title="基础展示族（ui/）">
        <Cell label="1 按钮">
          <div className="flex flex-wrap gap-2">
            <Button>保存</Button>
            <Button variant="outline">边框</Button>
            <Button variant="secondary">次要</Button>
            <Button variant="ghost">幽灵</Button>
            <Button variant="destructive">危险</Button>
            <Button variant="link">链接</Button>
          </div>
        </Cell>
        <Cell label="2 卡片">
          <Card>
            <CardHeader>
              <CardTitle>卡片标题</CardTitle>
              <CardDescription>卡片描述行</CardDescription>
            </CardHeader>
            <CardContent>正文内容区</CardContent>
            <CardFooter>页脚</CardFooter>
          </Card>
        </Cell>
        <Cell label="4 提示条">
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
        </Cell>
        <Cell label="11 页签">
          <Tabs defaultValue="a">
            <TabsList>
              <TabsTrigger value="a">登录</TabsTrigger>
              <TabsTrigger value="b">注册</TabsTrigger>
            </TabsList>
            <TabsContent value="a">页签内容一</TabsContent>
            <TabsContent value="b">页签内容二</TabsContent>
          </Tabs>
        </Cell>
        <Cell label="7 折叠面板">
          <Collapsible>
            <CollapsibleTrigger>展开 / 收起</CollapsibleTrigger>
            <CollapsibleContent>折叠内容</CollapsibleContent>
          </Collapsible>
        </Cell>
        <Cell label="14 markdown 渲染">
          <Markdown text={"**加粗**、`行内代码` 与 [链接](https://example.com)"} />
        </Cell>
      </Section>

      <Section title="表单族（form/）">
        <Cell label="3 下拉选择">
          <Select>
            <SelectTrigger aria-label="筛选">
              <SelectValue placeholder="选择项" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="a">选项一</SelectItem>
              <SelectItem value="b">选项二</SelectItem>
            </SelectContent>
          </Select>
        </Cell>
        <Cell label="8 输入框">
          <Input placeholder="单行输入" />
        </Cell>
        <Cell label="9 标签">
          <div className="flex flex-col gap-2">
            <Label htmlFor="preview-account">账户名</Label>
            <Input id="preview-account" placeholder="标签与输入框成对" />
          </div>
        </Cell>
        <Cell label="10 开关">
          <div className="flex items-center gap-3">
            <Switch aria-label="开关" defaultChecked />
            <Switch aria-label="开关" size="sm" />
          </div>
        </Cell>
        <Cell label="12 多行文本">
          <Textarea placeholder="多行输入" />
        </Cell>
      </Section>

      <Section title="弹层族（overlay/）">
        <Cell label="5 确认对话框">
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
        </Cell>
        <Cell label="6 对话框">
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
        </Cell>
        <Cell label="13 气泡提示">
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger>悬停我看提示</TooltipTrigger>
              <TooltipContent>补充说明</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </Cell>
      </Section>

      <Section title="背景族（backgrounds/）">
        <BackgroundCell label="15 极光背景">
          <AuroraBackground />
        </BackgroundCell>
        <BackgroundCell label="16 星点背景">
          <StarsBackground />
        </BackgroundCell>
        <BackgroundCell label="17 水墨背景">
          <WhiteArtBackground />
        </BackgroundCell>
      </Section>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Preview />
  </StrictMode>,
);
