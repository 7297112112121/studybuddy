/**
 * 静默保存控制器:防抖合并+flush 直通的时序件;时序经注入排程函数承载
 * (生产注入 setTimeout 包装,测试注入手工排程桩,不依赖真实时延——
 * 单元测试纪律)。
 */

interface AutoSaveOptions {
  /** 保存动作:透传成功与否(store.saveNow 的适配点)。 */
  trigger: () => Promise<boolean>;
  /** 防抖延迟毫秒(BR-03 静默保存档位)。 */
  delayMs: number;
  /** 排程函数:注册延时回调,返回取消句柄。 */
  schedule: (fn: () => void, ms: number) => () => void;
}

interface AutoSaveController {
  /** 编辑通知:合并挂起防抖,延迟 delayMs 后触发保存。 */
  notifyEdit: () => void;
  /** 离开 flush:取消挂起防抖并立即保存,透传结果。 */
  flush: () => Promise<boolean>;
}

/** 创建静默保存控制器(防抖+离开 flush,D 方案承载件)。 */
export function createAutoSaveController(
  options: AutoSaveOptions,
): AutoSaveController {
  const { trigger, delayMs, schedule } = options;
  let cancelPending: (() => void) | null = null;

  return {
    notifyEdit() {
      cancelPending?.();
      cancelPending = schedule(() => {
        cancelPending = null;
        void trigger();
      }, delayMs);
    },
    async flush() {
      cancelPending?.();
      cancelPending = null;
      return trigger();
    },
  };
}
