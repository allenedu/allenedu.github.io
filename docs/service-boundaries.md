# 云端身份、通知和订单接口约定

本文供产品和工程评审。当前静态站不调用这些接口。所有表和路径均为待部署约定。

| 业务数据 | 关键字段与约束 | 访问边界 |
| --- | --- | --- |
| accounts, memberships | account_id、tenant_id、role、status；机构内账号唯一 | 学生读本人记录，教师限所负责的班级，管理员限本机构。 |
| classes, enrollments, guardian_links | class_id、student_id、teacher_id；监护人关联含审批、有效期与撤回 | 教师按班级校验，监护人只能访问已获验证关联的学生。 |
| progress_events, assignments, submissions | client_event_id 幂等、owner_id、assignment_revision、submitted_at、updated_at | 分页同步。教师不能读其他班级，本机草稿须先让学生明确同意导入。 |
| consents, security_events | purpose、policy_version、granted_at、revoked_at；审计事件最短必要字段 | 用户可撤销通知等授权；操作审计仅授权人员可读，日志不得带原始答案、文件内容、身份凭据或支付秘密。 |
| products, bookings, orders, payments, entitlements, refunds | 价格版本与币种、买方、唯一外部订单和事件号、权益到期、退款状态 | 支付和退款事件只由后端写入。公开课包展示仅公开属性，付费材料由有效权益控制。 |
| notification_jobs | consent_id、recipient_id、channel、template、status、scheduled_at、unique_key | 尊重退订，失败按上限重试，同一通知去重。邮件或微信只包含必要摘要和登录入口。 |

- `GET /v1/me` 确定当前用户所属机构和角色。前端只用于显示，后端按机构、角色与资源所有者授权。
- `POST /v1/progress/events` 接收本机可同步记录。每项含 `client_event_id`，成功后返回服务端版本和冲突结果。 `GET /v1/progress?cursor=…` 拉取同一用户的变化，包含已删除标记。
- `POST /v1/assignments`、`POST /v1/assignments/{id}/submissions`、`GET /v1/classes/{id}/report` 分别发布、提交及查询。作答按发布时的版本复算；班级和监护人必须通过服务端访问校验。日志记录结果，不记录答案。
- `POST /v1/bookings` 用服务端的时段库存锁定时间。 `POST /v1/orders` 只收商品版本和预约令牌，由服务器读取报价及库存。 `GET /v1/orders/{id}` 查本人订单。 `GET /v1/entitlements` 返回当前有效权限。
- `POST /v1/payment-events` 验证支付商签名，在唯一事件 ID 约束下处理付款或退款。 `POST /v1/orders/{id}/refund-requests` 接收请求；退款成功或失败以支付商事件为准。退款确认后按已公开条款调整权益。
- `POST /v1/notification-preferences` 开关渠道。 `POST /v1/account/export`、`POST /v1/account/deletion-request` 提交导出或删除。拒绝未授权或跨机构访问；手机号或邮箱仅可由后端服务发信，报表不用联系方式作查询键。

上线前用两个机构、两名教师、两个监护人及过期关联分别验证越权拒绝。测试重复事件、部分退款、已失效权益、退订后排队通知、支付商超时、日志脱敏、真实退款流程和备份恢复。高风险字段和服务端密钥由选定服务的安全存储管理。
