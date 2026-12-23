import { describe, expect, it } from "vitest";
import auth from "@/share/locales/zh-CN/auth.json";
import calendar from "@/share/locales/zh-CN/calendar.json";

/**
 * auth 命名空间文案与 design 文案表逐字对照
 * （docs/dev/AXY-8-auth/design.md「文案」节；E2E 断言以渲染文案为准，
 *  本测试锁定 JSON 源值：全角标点、省略号「…」、破折号「—」、ICU 占位符不得漂移）。
 */
describe("auth.json 文案与 design 文案表逐字一致", () => {
  it("account：登录账号字段", () => {
    expect(auth.account.required).toBe("请输入账户名");
    expect(auth.account.invalid).toBe(
      "格式不对：{accountMin}—{accountMax} 位中文、字母、数字或下划线",
    );
  });

  it("password：密码字段", () => {
    expect(auth.password.required).toBe("请输入密码");
    expect(auth.password.invalid).toBe(
      "密码为 {passwordMin}—{passwordMax} 位，需含字母与数字",
    );
  });

  it("register：注册表单校验", () => {
    expect(auth.register.passwordMismatch).toBe("两次输入的密码不一致");
  });

  it("agreement：协议勾选", () => {
    expect(auth.agreement.required).toBe(
      "请阅读并勾选《用户协议》与《隐私政策》",
    );
  });

  it("error：服务端错误映射（R7 统一文案）", () => {
    expect(auth.error.invalidCredentials).toBe("用户名或密码不匹配");
    expect(auth.error.tooManyAttempts).toBe("操作过于频繁，请稍后再试");
    expect(auth.error.usernameRegistered).toBe("该账户已注册，去登录");
    expect(auth.error.unknown).toBe("出了点问题，请稍后再试");
  });

  it("submit：提交态（省略号为 U+2026）", () => {
    expect(auth.submit.loggingIn).toBe("登录中…");
    expect(auth.submit.registering).toBe("注册中…");
  });

  it("actions：退出登录（全局导航栏右端）", () => {
    expect(auth.actions.signOut).toBe("退出登录");
  });

  it("结构：共 13 个叶子键，命名空间齐全", () => {
    expect(Object.keys(auth).sort()).toEqual(
      [
        "account",
        "actions",
        "agreement",
        "error",
        "password",
        "register",
        "submit",
      ].sort(),
    );
    const leafCount = Object.values(auth).reduce(
      (sum, group) => sum + Object.keys(group as object).length,
      0,
    );
    expect(leafCount).toBe(13);
    expect(Object.keys(auth.register)).toEqual(["passwordMismatch"]);
    expect("phoneRegistered" in auth.error).toBe(false);
    expect("usernameRegistered" in auth.error).toBe(true);
  });
});

describe("calendar.json 文案与 design 键表逐字一致（AXY-22）", () => {
  it("error：E-01/E-02/E-03 逐字 + 防御性键（Global Constraints 补定值）", () => {
    expect(calendar.error.titleRequired).toBe("请填写事项内容");
    expect(calendar.error.saveFailed).toBe("保存失败,请重试");
    expect(calendar.error.endTimeAfterStart).toBe("结束时间需晚于开始时间");
    expect(calendar.error.titleTooLong).toBe("事项内容不能超过 50 字");
    expect(calendar.error.contentTooLong).toBe("具体内容不能超过 2000 字");
    expect(calendar.error.invalidDate).toBe("日期不合法");
    expect(calendar.error.invalidTime).toBe("时间不合法");
  });

  it("empty/page：空态与页题逐字", () => {
    expect(calendar.empty.day).toBe("这天还没有安排");
    expect(calendar.page.title).toBe("日程日历");
  });

  it("结构：error 十八键齐全，无残留手机号时代占位键", () => {
    expect(Object.keys(calendar.error).sort()).toEqual(
      [
        "contentTooLong",
        "deleteFailed",
        "endTimeAfterStart",
        "endTimeRequired",
        "invalidDate",
        "invalidParity",
        "invalidTime",
        "invalidWeekStart",
        "pdfInvalid",
        "pdfRequired",
        "pdfUnrecognized",
        "saveFailed",
        "startTimeRequired",
        "titleRequired",
        "titleTooLong",
        "weekOutOfRange",
        "weekRangeInvalid",
        "weekdayInvalid",
      ].sort(),
    );
    expect("entry" in calendar).toBe(true); // 表单/条目行键组（裁决补键）在场
  });
});
