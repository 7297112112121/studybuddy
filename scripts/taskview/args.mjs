// 轻量 CLI 参数解析:位置参数与 --key value / --key=value。

export function parseOptions(argv, valueKeys = []) {
  const values = new Set(valueKeys);
  const options = {};
  const positionals = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith("--")) {
      positionals.push(arg);
      continue;
    }
    const eqIndex = arg.indexOf("=");
    const key = eqIndex === -1 ? arg.slice(2) : arg.slice(2, eqIndex);
    if (values.has(key)) {
      let value;
      if (eqIndex !== -1) {
        value = arg.slice(eqIndex + 1);
      } else {
        value = argv[i + 1];
        if (value === undefined) throw new Error(`选项 --${key} 缺少参数值`);
        i += 1;
      }
      options[key] = value;
    } else {
      if (eqIndex !== -1) throw new Error(`未知选项:${arg}`);
      options[key] = true;
    }
  }
  return { options, positionals };
}
