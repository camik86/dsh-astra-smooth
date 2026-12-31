# 减少运行文字动画 · dsh-astra-smooth

一个可选的、可逆的 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 客户端降噪插件：减少运行中文字上的装饰性闪烁，让阅读更安静。**默认关闭**，需要手动开启。

> 社区插件，不是 DeepSeek 官方产品。
>
> 从 v0.2.0 起本项目改名为 `dsh-astra-smooth`（原名 `dsh-smooth`）。

## 功能

- 在插件管理中提供「减少运行文字闪动」开关，只有主动开启后才注入样式。
- 仅隐藏运行文字上不承载信息的装饰性 shimmer，不隐藏运行状态本身。
- 关闭开关、停用或卸载插件会立即移除样式并恢复原状。
- 不修改 DSH 核心代码、不读取会话内容、不发出网络请求。

## 安装

```text
plugin_manager install_bundle github:camik86/dsh-astra-smooth
```

或：

```bash
dsh plugin --profile desktop add github:camik86/dsh-astra-smooth
```

安装后进入**插件管理 → 顺滑 → 减少运行文字闪动**并打开。

## 兼容性

针对 DSH Desktop/Web 0.3.0-rc.4 的界面类名实现，并已在 DSH 0.4.0-rc.1 上验证可加载（`engines.dsh`: `>=0.3.0-rc.1 <0.5.0-0`）；DSH 升级后装饰元素的结构变化可能使规则失效。

## 测试

```bash
node --test
```

## 许可

[MIT](LICENSE)
