// 后端服务地址（部署在 /opt/storage-backend，经 Nginx + Cloudflare 隧道对外提供 HTTPS）
export const CLOUD_API_BASE = 'https://www.conyu.top/storage-api'

// 业务网络请求 / 响应控制台日志开关（敏感字段已自动脱敏）；正式发布前可改为 false 关闭
export const API_LOG_ENABLED = true
