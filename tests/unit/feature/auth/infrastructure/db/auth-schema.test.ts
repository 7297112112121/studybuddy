import { getTableConfig } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";

import {
  account,
  session,
  user,
  verification,
  USER_EMAIL_UNIQUE_NAME,
  USER_USERNAME_INDEX_NAME,
} from "@/db/schema";
import { USER_ROLE } from "@/feature/auth/validation";

/** 将列清单转成 name -> column 的映射，便于按列断言。 */
function columnMap(table: Parameters<typeof getTableConfig>[0]) {
  const { columns } = getTableConfig(table);
  return Object.fromEntries(columns.map((c) => [c.name, c]));
}

/** 逐列断言带时区时间戳。 */
function expectTz(cols: Record<string, unknown>, names: string[]): void {
  for (const name of names) {
    const col = cols[name] as { columnType?: string; withTimezone?: boolean };
    expect(col?.columnType, name).toBe("PgTimestamp");
    expect(col?.withTimezone, name).toBe(true);
  }
}

describe("user 表", () => {
  const config = getTableConfig(user);
  const cols = columnMap(user);

  it("表名为 user,列集恰为 14 列(snake_case 烘焙)", () => {
    expect(config.name).toBe("user");
    expect(config.columns.map((c) => c.name).sort()).toEqual([
      "agreed_at",
      "agreement_version",
      "ban_expires",
      "ban_reason",
      "banned",
      "created_at",
      "email",
      "email_verified",
      "id",
      "image",
      "name",
      "role",
      "updated_at",
      "username",
    ]);
  });

  it("id 为主键", () => {
    expect(cols["id"]?.primary).toBe(true);
    expect(cols["id"]?.columnType).toBe("PgText");
  });

  it("name 列 notNull", () => {
    expect(cols["name"]?.notNull).toBe(true);
  });

  it("email 列 notNull 且唯一", () => {
    expect(cols["email"]?.notNull).toBe(true);
    expect(cols["email"]?.isUnique).toBe(true);
  });

  it("邮箱唯一约束名常量锁定为 PG 默认命名", () => {
    expect(USER_EMAIL_UNIQUE_NAME).toBe("user_email_key");
  });

  it("username 列 notNull", () => {
    expect(cols["username"]?.notNull).toBe(true);
  });

  it("唯一索引显式命名且落在 username 列", () => {
    const idx = config.indexes.find(
      (i) => i.config.name === USER_USERNAME_INDEX_NAME,
    );
    expect(idx).toBeDefined();
    // 索引名锁定字面值,防常量漂移(service 层 23505 判定依赖稳定名称)
    expect(idx?.config.name).toBe("user_username");
    expect(idx?.config.unique).toBe(true);
    expect(
      (idx?.config.columns[0] as { name?: string } | undefined)?.name,
    ).toBe("username");
  });

  it("agreementVersion 列 notNull（R15）", () => {
    expect(cols["agreement_version"]?.notNull).toBe(true);
  });

  it("agreedAt 列 notNull（R15）", () => {
    expect(cols["agreed_at"]?.notNull).toBe(true);
  });

  it("emailVerified 为 notNull 默认 false 的 boolean", () => {
    expect(cols["email_verified"]?.notNull).toBe(true);
    expect(cols["email_verified"]?.columnType).toBe("PgBoolean");
    expect(cols["email_verified"]?.default).toBe(false);
  });

  it("banned 为 notNull 默认 false 的 boolean,banReason/banExpires 留痕列 nullable", () => {
    expect(cols["banned"]?.notNull).toBe(true);
    expect(cols["banned"]?.default).toBe(false);
    expect(cols["ban_reason"]?.notNull).toBe(false);
    expect(cols["ban_expires"]?.notNull).toBe(false);
  });

  it("role 列 notNull 且默认与 USER_ROLE 同源", () => {
    expect(cols["role"]?.notNull).toBe(true);
    expect(cols["role"]?.default).toBe(USER_ROLE);
  });

  it("image 列 nullable", () => {
    expect(cols["image"]?.notNull).toBe(false);
  });

  it("createdAt / updatedAt 列 notNull 且默认当前时刻", () => {
    expect(cols["created_at"]?.notNull).toBe(true);
    expect(cols["updated_at"]?.notNull).toBe(true);
    expect(cols["created_at"]?.hasDefault).toBe(true);
    expect(cols["updated_at"]?.hasDefault).toBe(true);
  });

  it("时间列均带时区", () => {
    expectTz(cols, ["ban_expires", "agreed_at", "created_at", "updated_at"]);
  });
});

describe("account 表", () => {
  const config = getTableConfig(account);
  const cols = columnMap(account);

  it("表名为 account,列集恰为 14 列(snake_case 烘焙)", () => {
    expect(config.name).toBe("account");
    expect(config.columns.map((c) => c.name).sort()).toEqual([
      "access_token",
      "access_token_expires_at",
      "account_id",
      "created_at",
      "id",
      "id_token",
      "password",
      "provider_id",
      "refresh_token",
      "refresh_token_expires_at",
      "scope",
      "token_type",
      "updated_at",
      "user_id",
    ]);
  });

  it("id 为主键", () => {
    expect(cols["id"]?.primary).toBe(true);
  });

  it("providerId 列存在且 notNull", () => {
    expect(cols["provider_id"]).toBeDefined();
    expect(cols["provider_id"]?.notNull).toBe(true);
  });

  it("accountId 列 notNull", () => {
    expect(cols["account_id"]?.notNull).toBe(true);
  });

  it("userId 外键指向 user.id 且 onDelete cascade", () => {
    expect(cols["user_id"]?.notNull).toBe(true);
    const fk = config.foreignKeys.find(
      (k) =>
        k.reference().columns[0]?.name === "user_id" &&
        k.reference().foreignColumns[0]?.name === "id",
    );
    expect(fk).toBeDefined();
    expect(fk?.onDelete).toBe("cascade");
    expect(fk?.reference().foreignColumns[0]?.name).toBe("id");
  });

  it("password 列 nullable（R13 摘要列，OAuth 场景恒空）", () => {
    expect(cols["password"]).toBeDefined();
    expect(cols["password"]?.notNull).toBe(false);
  });

  it("OAuth 场景列均 nullable", () => {
    for (const name of [
      "access_token",
      "refresh_token",
      "id_token",
      "token_type",
      "scope",
      "access_token_expires_at",
      "refresh_token_expires_at",
    ]) {
      expect(cols[name]?.notNull).toBe(false);
    }
  });

  it("createdAt / updatedAt 列 notNull", () => {
    expect(cols["created_at"]?.notNull).toBe(true);
    expect(cols["updated_at"]?.notNull).toBe(true);
    expect(cols["created_at"]?.hasDefault).toBe(true);
    expect(cols["updated_at"]?.hasDefault).toBe(true);
    expectTz(cols, [
      "access_token_expires_at",
      "refresh_token_expires_at",
      "created_at",
      "updated_at",
    ]);
  });
});

describe("session 表", () => {
  const config = getTableConfig(session);
  const cols = columnMap(session);

  it("表名为 session,列集恰为 9 列(snake_case 烘焙)", () => {
    expect(config.name).toBe("session");
    expect(config.columns.map((c) => c.name).sort()).toEqual([
      "created_at",
      "expires_at",
      "id",
      "impersonated_by",
      "ip_address",
      "token",
      "updated_at",
      "user_agent",
      "user_id",
    ]);
  });

  it("id 为主键", () => {
    expect(cols["id"]?.primary).toBe(true);
  });

  it("token 列 notNull 且唯一", () => {
    expect(cols["token"]?.notNull).toBe(true);
    expect(cols["token"]?.isUnique).toBe(true);
  });

  it("userId 外键 cascade", () => {
    const fk = config.foreignKeys.find(
      (k) => k.reference().foreignColumns[0]?.name === "id",
    );
    expect(fk).toBeDefined();
    expect(fk?.reference().columns[0]?.name).toBe("user_id");
    expect(fk?.onDelete).toBe("cascade");
  });

  it("expiresAt 列 notNull", () => {
    expect(cols["expires_at"]?.notNull).toBe(true);
  });

  it("ipAddress / userAgent / impersonatedBy 列 nullable", () => {
    expect(cols["ip_address"]?.notNull).toBe(false);
    expect(cols["user_agent"]?.notNull).toBe(false);
    expect(cols["impersonated_by"]?.notNull).toBe(false);
  });

  it("createdAt / updatedAt 列 notNull 且带时区", () => {
    expect(cols["created_at"]?.notNull).toBe(true);
    expect(cols["updated_at"]?.notNull).toBe(true);
    expect(cols["created_at"]?.hasDefault).toBe(true);
    expect(cols["updated_at"]?.hasDefault).toBe(true);
    expectTz(cols, ["expires_at", "created_at", "updated_at"]);
  });
});

describe("verification 表", () => {
  const cols = columnMap(verification);

  it("表名为 verification,列集恰为 6 列(snake_case 烘焙)", () => {
    expect(getTableConfig(verification).name).toBe("verification");
    expect(Object.keys(cols).sort()).toEqual([
      "created_at",
      "expires_at",
      "id",
      "identifier",
      "updated_at",
      "value",
    ]);
  });

  it("id 为主键，identifier / value / expiresAt 均 notNull", () => {
    expect(cols["id"]?.primary).toBe(true);
    expect(cols["identifier"]?.notNull).toBe(true);
    expect(cols["value"]?.notNull).toBe(true);
    expect(cols["expires_at"]?.notNull).toBe(true);
  });

  it("createdAt / updatedAt 列 notNull 且带时区", () => {
    expect(cols["created_at"]?.notNull).toBe(true);
    expect(cols["updated_at"]?.notNull).toBe(true);
    expect(cols["created_at"]?.hasDefault).toBe(true);
    expect(cols["updated_at"]?.hasDefault).toBe(true);
    expectTz(cols, ["expires_at", "created_at", "updated_at"]);
  });
});
