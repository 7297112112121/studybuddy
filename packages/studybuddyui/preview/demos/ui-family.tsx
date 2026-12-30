/**
 * 基础展示族（ui/）词条演示：按钮/卡片/提示条/页签/折叠面板/markdown 渲染。
 * 沉库新组件在本族目录对应文件加词条，与术语表、桶导出、锁定测试同批。
 */
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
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
  Markdown,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "../../src/index";
import type { Family } from "../registry";

/** 基础展示族：术语表序号 1/2/4/11/7/14。 */
export const UI_FAMILY: Family = {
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
};
