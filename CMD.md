# CLI 命令文档

## 基础命令

### check-login
检查当前登录状态。

```bash
npx auto-rednote check-login
```

### qrcode
获取登录二维码，会在终端显示一个本地 HTTP 服务地址用于展示二维码。

```bash
npx auto-rednote qrcode
```

### logout
退出登录，清除所有存储的 cookies 和会话数据。

```bash
npx auto-rednote logout
```

---

## 账号命令

### profile
获取当前用户的主页信息。

```bash
npx auto-rednote profile
```

### my-notes
获取当前用户的笔记列表。

| 参数 | 类型 | 必填 | 默认值 | 说明 |
|------|------|------|--------|------|
| `-l, --limit` | number | 否 | 50 | 返回数量限制 |

```bash
npx auto-rednote my-notes
npx auto-rednote my-notes --limit 20
```

---

## 内容命令

### feeds
获取推荐 Feed 列表。

| 参数 | 类型 | 必填 | 默认值 | 说明 |
|------|------|------|--------|------|
| `-l, --limit` | number | 否 | 10 | 返回数量限制 |

```bash
npx auto-rednote feeds
npx auto-rednote feeds -l 20
```

### search \<keyword\>
搜索内容。

| 参数 | 类型 | 必填 | 默认值 | 说明 |
|------|------|------|--------|------|
| `keyword` | string | **是** | - | 搜索关键词 |
| `-l, --limit` | number | 否 | 20 | 返回数量限制 |
| `--sort-by` | string | 否 | general | 排序方式 |
| `--type` | string | 否 | all | 笔记类型 |
| `--time` | string | 否 | all | 时间范围 |

```bash
npx auto-rednote search "美食"
npx auto-rednote search "旅游" --limit 10 --type video
```

### get-feed \<feedId\> \<xsecToken\>
获取帖子详情。

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `feedId` | string | **是** | 帖子 ID |
| `xsecToken` | string | **是** | 安全令牌 |

```bash
npx auto-rednote get-feed <feedId> <xsecToken>
```

---

## 互动命令

### like \<feedId\> \<xsecToken\>
点赞或取消点赞帖子。

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `feedId` | string | **是** | 帖子 ID |
| `xsecToken` | string | **是** | 安全令牌 |
| `--unlike` | flag | 否 | 取消点赞 |

```bash
npx auto-rednote like <feedId> <xsecToken>
npx auto-rednote like <feedId> <xsecToken> --unlike
```

### collect \<feedId\> \<xsecToken\>
收藏或取消收藏帖子。

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `feedId` | string | **是** | 帖子 ID |
| `xsecToken` | string | **是** | 安全令牌 |
| `--uncollect` | flag | 否 | 取消收藏 |

```bash
npx auto-rednote collect <feedId> <xsecToken>
npx auto-rednote collect <feedId> <xsecToken> --uncollect
```

### follow \<userId\> \<xsecToken\>
关注或取消关注用户。

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `userId` | string | **是** | 用户 ID |
| `xsecToken` | string | **是** | 安全令牌 |
| `--unfollow` | flag | 否 | 取消关注 |

```bash
npx auto-rednote follow <userId> <xsecToken>
npx auto-rednote follow <userId> <xsecToken> --unfollow
```

### comment \<feedId\> \<xsecToken\> \<content\>
发表评论。

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `feedId` | string | **是** | 帖子 ID |
| `xsecToken` | string | **是** | 安全令牌 |
| `content` | string | **是** | 评论内容 |

```bash
npx auto-rednote comment <feedId> <xsecToken> "写得真好！"
```

### reply \<feedId\> \<xsecToken\> \<commentId\> \<content\>
回复评论。

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `feedId` | string | **是** | 帖子 ID |
| `xsecToken` | string | **是** | 安全令牌 |
| `commentId` | string | **是** | 评论 ID |
| `content` | string | **是** | 回复内容 |

```bash
npx auto-rednote reply <feedId> <xsecToken> <commentId> "同意你的观点！"
```

---

## 发布命令

### publish
发布笔记。

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `-t, --title` | string | **是** | 笔记标题 |
| `-c, --content` | string | **是** | 笔记正文 |
| `-m, --media` | string[] | 否 | 媒体文件路径（可多个） |
| `--tags` | string[] | 否 | 标签列表（可多个） |

```bash
npx auto-rednote publish -t "我的第一篇笔记" -c "这是笔记内容"
npx auto-rednote publish -t "美食分享" -c "今天吃了火锅" --tags "美食" "火锅"
```

---

## 通知命令

### notifications
获取待处理通知列表。

| 参数 | 类型 | 必填 | 默认值 | 说明 |
|------|------|------|--------|------|
| `-l, --limit` | number | 否 | 20 | 最大返回数量 |

```bash
npx auto-rednote notifications
npx auto-rednote notifications -l 50
```

### mark-notification \<notificationId\> \<status\>
标记通知状态。

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `notificationId` | string | **是** | 通知 ID |
| `status` | string | **是** | 状态：replied, skipped, retry |
| `-r, --reply` | string | 否 | 回复内容 |

```bash
npx auto-rednote mark-notification <notificationId> replied
npx auto-rednote mark-notification <notificationId> replied -r "谢谢提醒"
```

### notification-stats
获取通知统计信息。

```bash
npx auto-rednote notification-stats
```

---


## 其他命令

### is-logged-in
检查是否已登录（简单版本）。

```bash
npx auto-rednote is-logged-in
```

### paths
显示默认路径信息。

```bash
npx auto-rednote paths
```

### serve
启动 HTTP REST API 服务器。

| 参数 | 类型 | 必填 | 默认值 | 说明 |
|------|------|------|--------|------|
| `--port` | number | 否 | 8080 | HTTP 端口 |

```bash
npx auto-rednote serve
npx auto-rednote serve --port 3000
```

---

## 使用示例

### 完整登录流程
```bash
# 1. 检查登录状态
npx auto-rednote check-login

# 2. 如果未登录，获取二维码
npx auto-rednote qrcode
# 扫码后等待自动登录

# 3. 验证登录
npx auto-rednote is-logged-in
```

### 搜索并互动
```bash
# 搜索内容
npx auto-rednote search "美食" -l 5

# 点赞帖子
npx auto-rednote like <feedId> <xsecToken>

# 收藏帖子
npx auto-rednote collect <feedId> <xsecToken>

# 发表评论
npx auto-rednote comment <feedId> <xsecToken> "写得真好！"
```

### 发布笔记
```bash
npx auto-rednote publish \
  -t "今日美食" \
  -c "今天在家做了红烧肉，味道棒极了！" \
  --tags "美食" "做饭" "红烧肉"
```
