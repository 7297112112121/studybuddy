/**
 * 工作树软链(ITEM-3,D-04/BR-08):本地检测通过后 fs.symlink(Windows 目
 * 录 junction),无网络请求;主树无投影或目标含 git 跟踪文件时拒绝(C-05)。
 */

/**
 * 软链建立:主树 docs/ 与 .agents/ → 工作树同径目录链接。
 * 前置检测:主树投影存在(.pm/state.json 非空);工作树目标目录不含 git
 * 跟踪文件(壳化防护,B-01)。
 * @param {{ mainRoot: string, worktreeRoot: string }} opts
 * @returns {Promise<{ linked: string[] }>} 已建立软链的目录名
 */
export async function link(opts) {
  void opts;
  // TODO(ITEM-3): 检测 → fs.symlink(dir junction) 逐目录
  throw new Error("NOT_IMPLEMENTED: link");
}
