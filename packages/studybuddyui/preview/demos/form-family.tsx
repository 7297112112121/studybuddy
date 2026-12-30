/**
 * 表单族（form/）词条演示：下拉选择/输入框/标签/开关/多行文本。
 * 沉库新组件在本文件加词条，与术语表、桶导出、锁定测试同批。
 */
import {
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Textarea,
} from "../../src/index";
import type { Family } from "../registry";

/** 表单族：术语表序号 3/8/9/10/12。 */
export const FORM_FAMILY: Family = {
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
};
