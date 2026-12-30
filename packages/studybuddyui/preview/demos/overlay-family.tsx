/**
 * 弹层族（overlay/）词条演示：确认对话框/对话框/气泡提示。
 * 沉库新组件在本文件加词条，与术语表、桶导出、锁定测试同批。
 */
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "../../src/index";
import type { Family } from "../registry";

/** 弹层族：术语表序号 5/6/13。 */
export const OVERLAY_FAMILY: Family = {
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
};
