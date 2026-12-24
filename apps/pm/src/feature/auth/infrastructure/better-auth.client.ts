/** Better Auth 客户端 SDK(浏览器 only):username 登录插件,与插件配置对齐。 */
import { createAuthClient } from "better-auth/client";
import { usernameClient } from "better-auth/client/plugins";

export const authClient = createAuthClient({
  // displayUsername 须与 server 端 username 插件一致(false:无第二列)
  plugins: [usernameClient({ displayUsername: false })],
});
