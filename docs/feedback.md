# RFPAI 站内反馈

用户可以在任意公开页面通过反馈入口（手机页首、桌面右下角）提交留言。站点记录反馈类型、留言、来源路径、界面语言和提交时间。来源只保留路径，留言在页面回放中启用遮蔽。管理员可以按类别查看留言，默认按提交时间从新到旧显示。

## 配置

使用 RFPAI 专用的 Redis 数据库，并通过 HTTPS REST 接口连接。三个变量都配置后，留言入口才显示。

- `RFPAI_FEEDBACK_KV_REST_API_URL` 为数据库的 REST 地址。
- `RFPAI_FEEDBACK_KV_REST_API_TOKEN` 为此数据库的服务端令牌。
- `RFPAI_FEEDBACK_ADMIN_PASSWORD` 为独立的高强度 ASCII 密码，至少 24 字符。管理员打开 `/admin/feedback`，用户名填 `rfpai`。

正式环境使用项目专用存储。受信任的预览分支使用独立密码，VERCEL_ENV=preview 时使用单独的 Redis 键前缀。正式站通过 HTTPS 访问管理页。测试可用开发模式下的本机 Redis REST 测试服务。

每个提交大小受限，单个来源每小时最多 5 条，全站每小时最多 60 条。同一次提交重试会去重。限流使用短期地址摘要，数据库不保存原始 IP。管理员页面关闭统计脚本和搜索索引。
