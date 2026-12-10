# 毕业项目起步代码

配合第 24 课使用。需要 Node.js 18 或更高版本（终端里 `node -v` 查看）。

1. 在 platform.deepseek.com 申请 API 密钥（国内可以直接用）。
2. 设置环境变量（不要把密钥写进代码）：
   - macOS / Linux：`export DEEPSEEK_API_KEY=你的密钥`
   - Windows PowerShell：`$env:DEEPSEEK_API_KEY="你的密钥"`
3. 运行：`node agent.mjs "北京今天冷吗？冷的话八点提醒我加衣服"`
4. 跑评测：`node eval.mjs`

密钥泄露了（比如不小心传到 GitHub），马上去 DeepSeek 后台删掉它，换一个新的。

`.gitignore` 里已经写了 `.env`：如果你想把密钥放在 `.env` 文件里，它不会被上传。
