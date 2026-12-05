import { ANNOUNCEMENT_TYPES } from './announcements.js';
import { DEFAULT_MONTHLY_CREDITS, TIER_META } from './membership.js';

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function safeScriptJson(val) {
  return JSON.stringify(val ?? null)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

const BRAND_LOGO_SVG = `<svg width="30" height="30" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    <linearGradient id="gp-admin-jade" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#0D9488"/>
      <stop offset="55%" stop-color="#0F766E"/>
      <stop offset="100%" stop-color="#115E59"/>
    </linearGradient>
    <linearGradient id="gp-admin-copper" x1="39" y1="12" x2="54" y2="28" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#F59E0B"/>
      <stop offset="100%" stop-color="#D96B43"/>
    </linearGradient>
    <linearGradient id="gp-admin-sheen" x1="10" y1="4" x2="46" y2="42" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FAF9F5" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#FAF9F5" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#gp-admin-jade)"/>
  <rect x="2.75" y="2.75" width="58.5" height="58.5" rx="15.25" stroke="url(#gp-admin-sheen)" stroke-width="1.5"/>
  <path d="M44.5 23.5A15.5 15.5 0 1 0 47.5 34H33.5" stroke="#FAF9F5" stroke-width="5.2" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M33.5 34H47.5V41.5A15.5 15.5 0 0 1 32 47.5" stroke="#CCFBF1" stroke-width="5.2" stroke-linecap="round" stroke-linejoin="round" opacity="0.92"/>
  <path d="M46.5 12.5L48.3 18.2L54 20L48.3 21.8L46.5 27.5L44.7 21.8L39 20L44.7 18.2Z" fill="url(#gp-admin-copper)"/>
</svg>`;

export function renderAdminHtml({
  authenticated,
  isAdmin,
  username,
  membershipEnabled,
  monthlyCredits = DEFAULT_MONTHLY_CREDITS,
  xxdMinTier = 'free',
  emailResetEnabled = false,
  resendKeyHint = '',
  mailFrom = '高词 · GoPrmpt <noreply@goprmpt.com>',
  scriptNonce = '',
}) {
  const title = '高词 · GoPrmpt 用户与会员管理后台';
  const enabledFlag = Boolean(membershipEnabled);
  const mailEnabledFlag = Boolean(emailResetEnabled);
  const safeXxdMinTier = Object.prototype.hasOwnProperty.call(TIER_META, xxdMinTier)
    ? xxdMinTier
    : 'free';
  const xxdTierLabels = {
    free: '所有注册登录会员',
    standard: '标准会员及以上',
    pro: '专业会员及以上',
    internal: '仅内部会员',
  };
  const scriptNonceAttr = scriptNonce ? ` nonce="${escapeHtml(scriptNonce)}"` : '';
  const credits = {
    free: Number(monthlyCredits?.free ?? DEFAULT_MONTHLY_CREDITS.free),
    standard: Number(monthlyCredits?.standard ?? DEFAULT_MONTHLY_CREDITS.standard),
    pro: Number(monthlyCredits?.pro ?? DEFAULT_MONTHLY_CREDITS.pro),
    internal: Number(monthlyCredits?.internal ?? DEFAULT_MONTHLY_CREDITS.internal),
  };
  const statusBadge = enabledFlag
    ? '<span id="topMembershipBadge" class="badge badge-pro">会员体系：已启用</span>'
    : '<span id="topMembershipBadge" class="badge badge-free">会员体系：未启用（全站免费开放）</span>';

  const tierOptionsHtml = Object.values(TIER_META)
    .map(
      (item) =>
        `<option value="${escapeHtml(item.key)}">${escapeHtml(item.label)} (${escapeHtml(item.key)})</option>`,
    )
    .join('');

  const bodyContent =
    authenticated && isAdmin
      ? `
    <div class="shell">
      <header class="topbar">
        <div class="brand-group">
          <div class="brand-mark">${BRAND_LOGO_SVG}</div>
          <div>
            <h1>${title}</h1>
            <div class="meta">当前管理员：<strong>${escapeHtml(username)}</strong> · ${statusBadge}</div>
          </div>
        </div>
        <div class="actions">
          <a class="btn" href="/">返回工作台</a>
          <button id="toggleAdminPwdBtn" class="btn" type="button">修改管理员密码</button>
          <button id="refreshBtn" class="btn" type="button">刷新数据</button>
          <button id="logoutBtn" class="btn btn-danger" type="button">退出登录</button>
        </div>
      </header>

      <section id="adminPwdPanel" class="card admin-pwd-panel" style="display:none">
        <div class="card-head" style="margin-bottom:12px;">
          <div>
            <h2>修改管理员密码</h2>
            <p class="muted">修改后立即生效并持久保存到数据库，容器重启不会被覆盖。</p>
          </div>
          <button id="closeAdminPwdBtn" class="btn btn-sm" type="button">收起</button>
        </div>
        <form id="adminPwdForm" class="inline-pwd-form">
          <label>当前密码
            <input id="adminCurPwd" type="password" autocomplete="current-password" required />
          </label>
          <label>新密码（至少 8 位）
            <input id="adminNewPwd" type="password" autocomplete="new-password" minlength="8" required />
          </label>
          <label>确认新密码
            <input id="adminConfirmPwd" type="password" autocomplete="new-password" minlength="8" required />
          </label>
          <div class="inline-pwd-submit">
            <button id="adminPwdSubmitBtn" class="btn btn-primary" type="submit">保存新密码</button>
          </div>
        </form>
      </section>

      <div id="notice" class="notice" style="display:none"></div>
      <div id="tempPwdBanner" class="temp-pwd-banner" style="display:none">
        <div>
          <strong id="tempPwdTitle">已生成一次性临时密码</strong>
          <span class="muted">请复制并发送给用户，提醒其登录后及时修改：</span>
          <code id="tempPwdCode" class="temp-pwd-code"></code>
        </div>
        <div class="actions">
          <button id="copyTempPwdBtn" class="btn btn-primary btn-sm" type="button">一键复制</button>
          <button id="closeTempPwdBtn" class="btn btn-sm" type="button">关闭</button>
        </div>
      </div>

      <section class="card switch-card" id="membershipCard" data-enabled="${enabledFlag ? '1' : '0'}">
        <div class="switch-top">
          <div class="switch-info">
            <div class="switch-eyebrow">会员体系与月度积分控制</div>
            <h2>会员功能总开关</h2>
            <p id="membershipDesc" class="muted">
              ${
                enabledFlag
                  ? '当前已启用会员功能：工作台将按非会员 / 标准会员 / 专业会员 / 内部会员等级展示权限，并按下方月度积分额度自动发放。'
                  : '当前未启用会员限制：所有用户均可免费使用全站功能；您仍可提前配置四档月度积分与平台模型，并为账号预置会员等级。'
              }
            </p>
          </div>
          <div class="switch-controls">
            <button
              id="membershipSwitch"
              type="button"
              role="switch"
              aria-checked="${enabledFlag ? 'true' : 'false'}"
              aria-label="切换会员功能启用状态"
              class="toggle-switch ${enabledFlag ? 'is-on' : ''}"
            >
              <span class="toggle-thumb"></span>
            </button>
            <div class="switch-status-block">
              <strong id="membershipStateLabel">${enabledFlag ? '已启用' : '未启用'}</strong>
              <button id="membershipActionBtn" type="button" class="btn ${enabledFlag ? '' : 'btn-primary'} btn-sm">
                ${enabledFlag ? '关闭会员功能' : '启用会员功能'}
              </button>
            </div>
          </div>
        </div>

        <form id="monthlyCreditsForm" class="credits-grid">
          <label>非会员每月积分
            <input id="creditsFreeInput" type="number" min="0" max="1000000" step="1" value="${escapeHtml(credits.free)}" required />
          </label>
          <label>标准会员每月积分
            <input id="creditsStandardInput" type="number" min="0" max="1000000" step="1" value="${escapeHtml(credits.standard)}" required />
          </label>
          <label>专业会员每月积分
            <input id="creditsProInput" type="number" min="0" max="1000000" step="1" value="${escapeHtml(credits.pro)}" required />
          </label>
          <label>内部会员每月积分
            <input id="creditsInternalInput" type="number" min="0" max="1000000" step="1" value="${escapeHtml(credits.internal)}" required />
          </label>
          <div class="credits-submit">
            <button id="saveCreditsBtn" class="btn btn-primary" type="submit">保存积分设置</button>
          </div>
        </form>
      </section>

      <section class="card" id="platformModelsCard">
        <div class="card-head" style="margin-bottom:14px;">
          <div>
            <div class="switch-eyebrow">平台模型代理与积分计费</div>
            <h2>平台模型池 · 网站积分扣费</h2>
            <p class="muted">由服务端安全托管上游 API Key 并代理 OpenAI 兼容接口，按会员等级开放并按次扣减网站积分；上游额度用尽或异常时可自动切替至其他有额度的可用模型，全部失败自动退回积分。</p>
          </div>
          <div class="announcements-head-actions">
            <span id="activePlatformModelsBadge" class="badge badge-ok">已启用 0 个</span>
            <button id="togglePlatformModelFormBtn" class="btn btn-primary" type="button">添加平台模型</button>
          </div>
        </div>

        <div id="platformModelFormWrap" class="announcement-form-wrap" style="display:none">
          <div class="announcement-form-head">
            <strong id="platformModelFormTitle">添加平台模型</strong>
            <span class="muted">上游密钥仅保存在服务端数据库，前端与管理列表均不返回明文 Key。</span>
          </div>
          <form id="platformModelForm" class="announcement-form">
            <div class="grid-3">
              <label>模型显示名称（必填）
                <input id="pmName" type="text" maxlength="80" placeholder="例如：硅基流动 DeepSeek-V3" required />
              </label>
              <label>模型 ID / Slug（选填，留空自动生成）
                <input id="pmId" type="text" maxlength="64" placeholder="例如：siliconflow-deepseek-v3" />
              </label>
              <label>厂商 / 来源标签
                <input id="pmProviderLabel" type="text" maxlength="60" value="平台模型" placeholder="例如：硅基流动 SiliconFlow" />
              </label>
            </div>

            <div class="grid-3">
              <label>上游 Base URL（必填，http/https）
                <input id="pmBaseUrl" type="url" maxlength="500" placeholder="https://api.siliconflow.cn/v1" required />
              </label>
              <label>上游 API Key
                <input id="pmApiKey" type="password" autocomplete="off" maxlength="512" placeholder="输入上游 API Key" />
              </label>
              <label>上游模型名称（必填）
                <input id="pmUpstreamModel" type="text" maxlength="128" placeholder="例如：deepseek-ai/DeepSeek-V3" required />
              </label>
            </div>

            <div class="grid-3">
              <label>每次调用消耗积分（0 至 10000）
                <input id="pmCreditCost" type="number" min="0" max="10000" step="1" value="1" required />
              </label>
              <label>最低可用会员等级
                <select id="pmMinTier">
                  ${tierOptionsHtml}
                </select>
              </label>
              <label>排序值（越小越靠前）
                <input id="pmSortOrder" type="number" min="-100000" max="100000" step="1" value="0" />
              </label>
            </div>

            <div class="grid-3">
              <label>默认 temperature（选填）
                <input id="pmTemp" type="number" step="0.05" placeholder="例如：0.7" />
              </label>
              <label>默认 top_p（选填）
                <input id="pmTopP" type="number" step="0.05" placeholder="例如：0.95" />
              </label>
              <label>默认 max_tokens（选填）
                <input id="pmMaxTokens" type="number" min="1" step="1" placeholder="例如：4096" />
              </label>
            </div>

            <div class="grid-2">
              <label>额外默认参数 JSON（选填）
                <textarea id="pmExtraParams" rows="2" placeholder='例如：{"enable_thinking": false}'></textarea>
              </label>
              <div class="stack-fields">
                <label>推广 / Key 申请链接（选填，支持带推广参数）
                  <input id="pmApplyUrl" type="url" maxlength="500" placeholder="https://cloud.siliconflow.cn/i/..." />
                </label>
                <label>模型简介说明（选填）
                  <input id="pmDescription" type="text" maxlength="300" placeholder="例如：高性价比中文提示词优化主力模型" />
                </label>
              </div>
            </div>

            <div class="grid-2">
              <label>优先备用模型（选填，额度用尽或异常时优先切替）
                <select id="pmFallbackModelId">
                  <option value="">自动按排序选择其他有额度模型</option>
                </select>
              </label>
              <div class="sub" style="align-self:center;line-height:1.6;">
                仅在符合用户当前会员等级且已启用的模型中切替；计费严格按请求模型积分扣减一次，全部候选失败才退回积分。
              </div>
            </div>

            <div class="announcement-form-footer">
              <div class="announcement-checks">
                <label class="check-label">
                  <input id="pmEnabled" type="checkbox" checked />
                  <span>启用该平台模型</span>
                </label>
                <label class="check-label">
                  <input id="pmAutoFallback" type="checkbox" checked />
                  <span>额度不足或异常时自动切替</span>
                </label>
              </div>
              <div class="actions">
                <button id="cancelPlatformModelBtn" class="btn" type="button">取消</button>
                <button id="savePlatformModelBtn" class="btn btn-primary" type="submit">保存平台模型</button>
              </div>
            </div>
          </form>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>模型与 ID</th>
                <th>上游接口与 Key</th>
                <th>积分与门槛</th>
                <th>默认参数与推广链接</th>
                <th>状态</th>
                <th>管理操作</th>
              </tr>
            </thead>
            <tbody id="platformModelRows">
              <tr><td colspan="6" class="muted">正在加载平台模型列表...</td></tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="card" id="modelPresetsCard">
        <div class="card-head" style="margin-bottom:14px;">
          <div>
            <div class="switch-eyebrow">国内预设模型配置</div>
            <h2>国内预设模型参数与申请推广链接</h2>
            <p class="muted">统一配置 10 个内置国内模型厂商的 API Key 申请/推广链接、默认模型与推理参数，支持任意 http/https 推广链接与参数。填写主推的硅基流动 SiliconFlow 推广/邀请链接后，将同步更新工作台推荐横幅与模型列表申请按钮。</p>
          </div>
          <span id="enabledPresetsBadge" class="badge badge-ok">已启用 10 / 10</span>
        </div>

        <div id="modelPresetFormWrap" class="announcement-form-wrap" style="display:none">
          <div class="announcement-form-head">
            <strong id="modelPresetFormTitle">编辑国内预设模型</strong>
            <span id="modelPresetDefaultUrlHint" class="muted"></span>
          </div>
          <form id="modelPresetForm" class="announcement-form">
            <div class="grid-3">
              <label>自定义申请 / 推广链接（留空恢复默认）
                <input id="mpApplyUrl" type="url" maxlength="500" placeholder="https://.../?ref=yourcode" />
              </label>
              <label>按钮文案（选填，最多 40 字）
                <input id="mpApplyLabel" type="text" maxlength="40" placeholder="例如：注册领取免费额度" />
              </label>
              <label>默认模型 ID（选填）
                <input id="mpDefaultModelId" type="text" maxlength="128" placeholder="例如：deepseek-ai/DeepSeek-V3" />
              </label>
            </div>

            <div class="grid-3">
              <label>默认 temperature（选填）
                <input id="mpTemp" type="number" step="0.05" placeholder="例如：0.7" />
              </label>
              <label>默认 top_p（选填）
                <input id="mpTopP" type="number" step="0.05" placeholder="例如：0.95" />
              </label>
              <label>默认 max_tokens（选填）
                <input id="mpMaxTokens" type="number" min="1" step="1" placeholder="例如：4096" />
              </label>
            </div>

            <label>额外默认参数 JSON（选填）
              <textarea id="mpExtraParams" rows="2" placeholder='例如：{"enable_thinking": false}'></textarea>
            </label>

            <div class="announcement-form-footer">
              <div class="announcement-checks">
                <label class="check-label">
                  <input id="mpEnabled" type="checkbox" checked />
                  <span>启用该国内预设厂商</span>
                </label>
              </div>
              <div class="actions">
                <button id="resetPresetUrlBtn" class="btn" type="button">清空自定义链接</button>
                <button id="cancelModelPresetBtn" class="btn" type="button">取消</button>
                <button id="saveModelPresetBtn" class="btn btn-primary" type="submit">保存预设配置</button>
              </div>
            </div>
          </form>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>厂商与类别</th>
                <th>当前申请 / 推广链接</th>
                <th>默认模型与参数</th>
                <th>状态</th>
                <th>管理操作</th>
              </tr>
            </thead>
            <tbody id="modelPresetRows">
              <tr><td colspan="5" class="muted">正在加载国内预设模型配置...</td></tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="card mail-card" id="mailSettingsCard">
        <div class="card-head" style="margin-bottom:14px;">
          <div>
            <div class="switch-eyebrow">Resend 邮件发信通道</div>
            <h2>邮箱验证码自助找回密码</h2>
            <p class="muted" id="mailStatusDesc">
              ${
                mailEnabledFlag
                  ? `已启用 Resend 发信（密钥 ${escapeHtml(resendKeyHint || '已保存')}），工作台与管理后台登录页已自动开放「忘记密码」邮箱验证重置。`
                  : '尚未配置 Resend API Key：保存密钥并验证发信域名后，工作台登录页将自动开启「忘记密码」邮箱验证码找回。'
              }
            </p>
          </div>
          <span id="mailStatusBadge" class="badge ${mailEnabledFlag ? 'badge-ok' : 'badge-free'}">
            ${mailEnabledFlag ? '发信通道：已启用' : '发信通道：未配置'}
          </span>
        </div>

        <form id="mailSettingsForm" class="mail-form-grid">
          <label>Resend API Key
            <input
              id="resendApiKeyInput"
              type="password"
              autocomplete="off"
              placeholder="${mailEnabledFlag ? `当前已保存 ${escapeHtml(resendKeyHint)}，留空则保持不变` : '粘贴 re_ 开头的 Resend API Key'}"
            />
          </label>
          <label>发件人地址（需与 Resend 已验证域名一致）
            <input
              id="mailFromInput"
              type="text"
              value="${escapeHtml(mailFrom)}"
              placeholder="高词 · GoPrmpt <noreply@goprmpt.com>"
            />
          </label>
          <div class="mail-form-actions">
            <button id="saveMailBtn" class="btn btn-primary" type="submit">保存发信配置</button>
            <button id="clearMailKeyBtn" class="btn btn-danger" type="button" ${mailEnabledFlag ? '' : 'style="display:none"'}>停用并清空 Key</button>
          </div>
        </form>

        <div class="mail-test-row">
          <input id="testMailToInput" type="email" class="search-input" style="flex:1;min-width:220px;" placeholder="输入你的收件邮箱测试发信（如 123@qq.com）" />
          <button id="sendTestMailBtn" class="btn" type="button" ${mailEnabledFlag ? '' : 'disabled'}>发送测试邮件</button>
        </div>

        <div class="mail-guide">
          <span>配置步骤：1. 登录 <a href="https://resend.com/domains" target="_blank" rel="noopener noreferrer">resend.com</a> 添加域名 <code>goprmpt.com</code> 并把生成的 DNS 记录加到域名解析中 → 2. 在 <a href="https://resend.com/api-keys" target="_blank" rel="noopener noreferrer">API Keys</a> 新建只含 Sending access 的密钥粘贴到上方保存 → 3. 点击「发送测试邮件」确认收到即完成。</span>
        </div>
      </section>

      <section class="card announcements-card" id="announcementsCard">
        <div class="card-head" style="margin-bottom:14px;">
          <div>
            <div class="switch-eyebrow">通知与活动发布</div>
            <h2>站内通知与活动公告</h2>
            <p class="muted" id="announcementsMetaDesc">发布中的通知会实时展示在工作台与插件中，也可通过 Resend 一键推送给已绑定邮箱的活跃用户。</p>
          </div>
          <div class="announcements-head-actions">
            <span id="activeAnnouncementsBadge" class="badge badge-ok">发布中 0 条</span>
            <button id="toggleAnnouncementFormBtn" class="btn btn-primary" type="button">发布新通知</button>
          </div>
        </div>

        <div id="announcementFormWrap" class="announcement-form-wrap" style="display:none">
          <div class="announcement-form-head">
            <strong id="announcementFormTitle">发布新通知</strong>
            <span class="muted">支持重要通知、活动公告与维护提示，跳转链接仅允许 http 或 https 地址。</span>
          </div>
          <form id="announcementForm" class="announcement-form">
            <div class="announcement-form-row">
              <label>通知类型
                <select id="annType" name="type">
                  ${Object.values(ANNOUNCEMENT_TYPES)
                    .map(
                      (item) =>
                        `<option value="${escapeHtml(item.key)}">${escapeHtml(item.label)}</option>`,
                    )
                    .join('')}
                </select>
              </label>
              <label class="ann-title-field">标题（最多 80 字）
                <input id="annTitle" name="title" type="text" maxlength="80" placeholder="例如：高词春季限时活动开启" required />
              </label>
              <label>有效期
                <select id="annExpiry" name="expiry">
                  <option value="never">长期有效</option>
                  <option value="3d">3 天</option>
                  <option value="7d">7 天</option>
                  <option value="30d">30 天</option>
                </select>
              </label>
            </div>

            <label>公告正文（最多 800 字，支持换行）
              <textarea id="annContent" name="content" rows="3" maxlength="800" placeholder="输入面向用户的通知或活动说明内容..." required></textarea>
            </label>

            <div class="announcement-form-row announcement-link-row">
              <label>跳转链接（可选）
                <input id="annLinkUrl" name="linkUrl" type="url" maxlength="500" placeholder="https://goprmpt.com/..." />
              </label>
              <label>按钮文案（可选，最多 32 字）
                <input id="annLinkText" name="linkText" type="text" maxlength="32" placeholder="查看详情" />
              </label>
            </div>

            <div class="announcement-form-footer">
              <div class="announcement-checks">
                <label class="check-label">
                  <input id="annIsActive" type="checkbox" checked />
                  <span>立即发布</span>
                </label>
                <label class="check-label">
                  <input id="annIsPinned" type="checkbox" />
                  <span>置顶优先</span>
                </label>
              </div>
              <div class="actions">
                <button id="cancelAnnouncementBtn" class="btn" type="button">取消</button>
                <button id="saveAnnouncementBtn" class="btn btn-primary" type="submit">保存并发布</button>
              </div>
            </div>
          </form>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>类型与标记</th>
                <th>标题与内容</th>
                <th>状态</th>
                <th>有效期</th>
                <th>邮件推送</th>
                <th>管理操作</th>
              </tr>
            </thead>
            <tbody id="announcementRows">
              <tr><td colspan="6" class="muted">正在加载通知列表...</td></tr>
            </tbody>
          </table>
        </div>

        <div id="announcementCommentsPanel" class="announcement-form-wrap ann-comments-panel" style="display:none">
          <div class="card-head" style="margin-bottom:12px;">
            <div>
              <strong id="annCommentsTitle">公告评论管理</strong>
              <p id="annCommentsSubtitle" class="muted">查看注册会员发表的评论，支持一键删除违规或无效评论。</p>
            </div>
            <div class="actions">
              <button id="refreshAnnCommentsBtn" class="btn btn-sm" type="button">刷新评论</button>
              <button id="closeAnnCommentsBtn" class="btn btn-sm" type="button">收起</button>
            </div>
          </div>
          <div id="annCommentsList" class="ann-comments-list">
            <div class="muted">请选择一条公告查看评论。</div>
          </div>
        </div>
      </section>

      <section class="card" id="xxdLibraryCard">
        <div class="card-head" style="margin-bottom:14px;">
          <div>
            <div class="switch-eyebrow">商业授权内容库 · XXD-COM-008</div>
            <h2>小小东商业授权库（XXD-COM-008）</h2>
            <p class="muted">管理授权 SKILL 与视觉提示词库的最低会员访问门槛及 JSON 批量导入（独立 SQLite 存储，不影响用户登录与积分）。</p>
          </div>
          <div class="announcements-head-actions">
            <span id="xxdAccessBadge" class="badge badge-ok">当前门槛：${escapeHtml(xxdTierLabels[safeXxdMinTier])}</span>
          </div>
        </div>

        <div class="grid-3 xxd-stats-row">
          <div class="stat-card">
            <div class="stat-label">已收录 SKILL 数</div>
            <div class="stat-value stat-accent" id="xxdStatSkills">-</div>
            <div class="stat-sub">商业授权 Agent 技能库</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">已收录视觉提示词数</div>
            <div class="stat-value stat-accent" id="xxdStatPrompts">-</div>
            <div class="stat-sub">精选视觉与工作流提示词</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">本地样张图数量</div>
            <div class="stat-value" id="xxdStatMedia">-</div>
            <div class="stat-sub">仅限已登录授权会员读取</div>
          </div>
        </div>

        <form id="xxdTierForm" class="xxd-tier-row">
          <label>授权库最低会员等级
            <select id="xxdMinTierSelect">
              <option value="free"${safeXxdMinTier === 'free' ? ' selected' : ''}>所有注册登录会员 (free)</option>
              <option value="standard"${safeXxdMinTier === 'standard' ? ' selected' : ''}>标准会员及以上 (standard)</option>
              <option value="pro"${safeXxdMinTier === 'pro' ? ' selected' : ''}>专业会员及以上 (pro)</option>
              <option value="internal"${safeXxdMinTier === 'internal' ? ' selected' : ''}>仅内部会员 (internal)</option>
            </select>
          </label>
          <div class="mail-form-actions">
            <button id="saveXxdMinTierBtn" class="btn btn-primary" type="submit">保存门槛设置</button>
          </div>
        </form>

        <div class="announcement-form-wrap xxd-import-box">
          <div class="announcement-form-head">
            <strong>JSON 批量导入</strong>
            <span class="muted">选择包含 <code>{ prompts, skills, media }</code> 的 JSON 文件；系统将按每批 200 条文本 / 20 张样张图自动分片上传并幂等写入。</span>
          </div>
          <div class="xxd-import-controls">
            <input id="xxdImportFileInput" type="file" accept=".json,application/json" />
            <button id="xxdImportBtn" class="btn btn-primary" type="button">开始分片导入</button>
          </div>
          <div id="xxdImportProgress" class="xxd-import-progress muted" style="display:none"></div>
        </div>
      </section>

      <section class="stats-grid" aria-label="运营统计概览">
        <div class="stat-card">
          <div class="stat-label">注册用户总数</div>
          <div class="stat-value" id="statTotal">-</div>
          <div class="stat-sub" id="statAdmins">含管理员 -</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">会员人数（标准/专业/内部）</div>
          <div class="stat-value stat-accent" id="statPaid">-</div>
          <div class="stat-sub" id="statTierBreakdown">标准 - · 专业 - · 内部 -</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">账号状态</div>
          <div class="stat-value" id="statActive">-</div>
          <div class="stat-sub" id="statDisabled">已停用 -</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">云同步总占用</div>
          <div class="stat-value" id="statBytes">-</div>
          <div class="stat-sub" id="statSyncedUsers">已同步用户 -</div>
        </div>
      </section>

      <section class="card">
        <div class="card-head">
          <div>
            <h2>用户与会员列表</h2>
            <p class="muted">支持按用户名或邮箱检索、按四档会员等级筛选，可快捷升降级、手工调整积分、重置密码或停用账号。</p>
          </div>
          <div class="filter-bar">
            <input id="searchInput" type="search" class="search-input" placeholder="搜索用户名或邮箱..." aria-label="搜索用户名或邮箱" />
            <div class="filter-pills" id="filterPills">
              <button type="button" class="pill is-active" data-filter="all">全部</button>
              <button type="button" class="pill" data-filter="standard">标准会员</button>
              <button type="button" class="pill" data-filter="pro">专业会员</button>
              <button type="button" class="pill" data-filter="internal">内部会员</button>
              <button type="button" class="pill" data-filter="free">非会员</button>
              <button type="button" class="pill" data-filter="disabled">已停用</button>
            </div>
          </div>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>用户名</th>
                <th>邮箱</th>
                <th>会员等级</th>
                <th>可用积分</th>
                <th>到期时间</th>
                <th>云同步占用</th>
                <th>最近同步</th>
                <th>账号状态</th>
                <th>管理操作</th>
              </tr>
            </thead>
            <tbody id="userRows">
              <tr><td colspan="9" class="muted">正在加载用户列表...</td></tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>

    <script${scriptNonceAttr}>
      const CURRENT_ADMIN_USERNAME = ${safeScriptJson(String(username || ''))};
      const ANNOUNCEMENT_TYPES_META = ${safeScriptJson(ANNOUNCEMENT_TYPES)};
      const TIER_META_MAP = ${safeScriptJson(TIER_META)};
      const ONE_DAY_MS = 24 * 60 * 60 * 1000;
      const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
      const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1000;

      const noticeEl = document.getElementById('notice');
      const rowsEl = document.getElementById('userRows');
      const topBadgeEl = document.getElementById('topMembershipBadge');
      const membershipCardEl = document.getElementById('membershipCard');
      const membershipDescEl = document.getElementById('membershipDesc');
      const membershipSwitchEl = document.getElementById('membershipSwitch');
      const membershipStateLabelEl = document.getElementById('membershipStateLabel');
      const membershipActionBtnEl = document.getElementById('membershipActionBtn');
      const monthlyCreditsFormEl = document.getElementById('monthlyCreditsForm');
      const creditsFreeInputEl = document.getElementById('creditsFreeInput');
      const creditsStandardInputEl = document.getElementById('creditsStandardInput');
      const creditsProInputEl = document.getElementById('creditsProInput');
      const creditsInternalInputEl = document.getElementById('creditsInternalInput');
      const saveCreditsBtnEl = document.getElementById('saveCreditsBtn');

      const activePlatformModelsBadgeEl = document.getElementById('activePlatformModelsBadge');
      const togglePlatformModelFormBtnEl = document.getElementById('togglePlatformModelFormBtn');
      const platformModelFormWrapEl = document.getElementById('platformModelFormWrap');
      const platformModelFormTitleEl = document.getElementById('platformModelFormTitle');
      const platformModelFormEl = document.getElementById('platformModelForm');
      const pmNameEl = document.getElementById('pmName');
      const pmIdEl = document.getElementById('pmId');
      const pmProviderLabelEl = document.getElementById('pmProviderLabel');
      const pmBaseUrlEl = document.getElementById('pmBaseUrl');
      const pmApiKeyEl = document.getElementById('pmApiKey');
      const pmUpstreamModelEl = document.getElementById('pmUpstreamModel');
      const pmCreditCostEl = document.getElementById('pmCreditCost');
      const pmMinTierEl = document.getElementById('pmMinTier');
      const pmSortOrderEl = document.getElementById('pmSortOrder');
      const pmTempEl = document.getElementById('pmTemp');
      const pmTopPEl = document.getElementById('pmTopP');
      const pmMaxTokensEl = document.getElementById('pmMaxTokens');
      const pmExtraParamsEl = document.getElementById('pmExtraParams');
      const pmApplyUrlEl = document.getElementById('pmApplyUrl');
      const pmDescriptionEl = document.getElementById('pmDescription');
      const pmFallbackModelIdEl = document.getElementById('pmFallbackModelId');
      const pmEnabledEl = document.getElementById('pmEnabled');
      const pmAutoFallbackEl = document.getElementById('pmAutoFallback');
      const cancelPlatformModelBtnEl = document.getElementById('cancelPlatformModelBtn');
      const savePlatformModelBtnEl = document.getElementById('savePlatformModelBtn');
      const platformModelRowsEl = document.getElementById('platformModelRows');

      const enabledPresetsBadgeEl = document.getElementById('enabledPresetsBadge');
      const modelPresetFormWrapEl = document.getElementById('modelPresetFormWrap');
      const modelPresetFormTitleEl = document.getElementById('modelPresetFormTitle');
      const modelPresetDefaultUrlHintEl = document.getElementById('modelPresetDefaultUrlHint');
      const modelPresetFormEl = document.getElementById('modelPresetForm');
      const mpApplyUrlEl = document.getElementById('mpApplyUrl');
      const mpApplyLabelEl = document.getElementById('mpApplyLabel');
      const mpDefaultModelIdEl = document.getElementById('mpDefaultModelId');
      const mpTempEl = document.getElementById('mpTemp');
      const mpTopPEl = document.getElementById('mpTopP');
      const mpMaxTokensEl = document.getElementById('mpMaxTokens');
      const mpExtraParamsEl = document.getElementById('mpExtraParams');
      const mpEnabledEl = document.getElementById('mpEnabled');
      const resetPresetUrlBtnEl = document.getElementById('resetPresetUrlBtn');
      const cancelModelPresetBtnEl = document.getElementById('cancelModelPresetBtn');
      const saveModelPresetBtnEl = document.getElementById('saveModelPresetBtn');
      const modelPresetRowsEl = document.getElementById('modelPresetRows');

      const searchInputEl = document.getElementById('searchInput');
      const filterPillsEl = document.getElementById('filterPills');
      const adminPwdPanelEl = document.getElementById('adminPwdPanel');
      const adminPwdFormEl = document.getElementById('adminPwdForm');
      const tempPwdBannerEl = document.getElementById('tempPwdBanner');
      const tempPwdTitleEl = document.getElementById('tempPwdTitle');
      const tempPwdCodeEl = document.getElementById('tempPwdCode');
      const mailStatusBadgeEl = document.getElementById('mailStatusBadge');
      const mailStatusDescEl = document.getElementById('mailStatusDesc');
      const resendApiKeyInputEl = document.getElementById('resendApiKeyInput');
      const mailFromInputEl = document.getElementById('mailFromInput');
      const clearMailKeyBtnEl = document.getElementById('clearMailKeyBtn');
      const sendTestMailBtnEl = document.getElementById('sendTestMailBtn');
      const testMailToInputEl = document.getElementById('testMailToInput');
      const activeAnnouncementsBadgeEl = document.getElementById('activeAnnouncementsBadge');
      const announcementsMetaDescEl = document.getElementById('announcementsMetaDesc');
      const toggleAnnouncementFormBtnEl = document.getElementById('toggleAnnouncementFormBtn');
      const announcementFormWrapEl = document.getElementById('announcementFormWrap');
      const announcementFormTitleEl = document.getElementById('announcementFormTitle');
      const announcementFormEl = document.getElementById('announcementForm');
      const annTypeEl = document.getElementById('annType');
      const annTitleEl = document.getElementById('annTitle');
      const annContentEl = document.getElementById('annContent');
      const annLinkUrlEl = document.getElementById('annLinkUrl');
      const annLinkTextEl = document.getElementById('annLinkText');
      const annExpiryEl = document.getElementById('annExpiry');
      const annIsActiveEl = document.getElementById('annIsActive');
      const annIsPinnedEl = document.getElementById('annIsPinned');
      const saveAnnouncementBtnEl = document.getElementById('saveAnnouncementBtn');
      const cancelAnnouncementBtnEl = document.getElementById('cancelAnnouncementBtn');
      const announcementRowsEl = document.getElementById('announcementRows');
      const announcementCommentsPanelEl = document.getElementById('announcementCommentsPanel');
      const annCommentsTitleEl = document.getElementById('annCommentsTitle');
      const annCommentsSubtitleEl = document.getElementById('annCommentsSubtitle');
      const annCommentsListEl = document.getElementById('annCommentsList');
      const refreshAnnCommentsBtnEl = document.getElementById('refreshAnnCommentsBtn');
      const closeAnnCommentsBtnEl = document.getElementById('closeAnnCommentsBtn');
      const xxdAccessBadgeEl = document.getElementById('xxdAccessBadge');
      const xxdStatSkillsEl = document.getElementById('xxdStatSkills');
      const xxdStatPromptsEl = document.getElementById('xxdStatPrompts');
      const xxdStatMediaEl = document.getElementById('xxdStatMedia');
      const xxdTierFormEl = document.getElementById('xxdTierForm');
      const xxdMinTierSelectEl = document.getElementById('xxdMinTierSelect');
      const saveXxdMinTierBtnEl = document.getElementById('saveXxdMinTierBtn');
      const xxdImportFileInputEl = document.getElementById('xxdImportFileInput');
      const xxdImportBtnEl = document.getElementById('xxdImportBtn');
      const xxdImportProgressEl = document.getElementById('xxdImportProgress');

      const XXD_TIER_LABELS = ${safeScriptJson(xxdTierLabels)};
      let currentXxdMinTier = ${safeScriptJson(safeXxdMinTier)};
      let latestTempPassword = '';
      let currentMembershipEnabled = ${safeScriptJson(enabledFlag)};
      let allUsers = [];
      let currentFilter = 'all';
      let allPlatformModels = [];
      let editingPlatformModelId = null;
      let allModelPresets = [];
      let editingPresetProviderId = null;
      let allAnnouncements = [];
      let announcementsLoaded = false;
      let emailableUsersCount = 0;
      let announcementEmailEnabled = ${safeScriptJson(mailEnabledFlag)};
      let editingAnnouncementId = null;
      let editingAnnouncementExpiresAt = null;
      let activeCommentsAnnouncementId = null;
      let activeCommentsAnnouncementTitle = '';

      function showNotice(text, isError = false) {
        noticeEl.textContent = text;
        noticeEl.className = isError ? 'notice notice-error' : 'notice notice-ok';
        noticeEl.style.display = 'block';
      }

      function fmtDate(ms) {
        if (!ms) return '-';
        try { return new Date(ms).toLocaleString('zh-CN'); } catch { return String(ms); }
      }

      function fmtBytes(bytes) {
        if (!bytes) return '0 B';
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / 1024 / 1024).toFixed(2) + ' MB';
      }

      function esc(str) {
        return String(str ?? '').replace(/[&<>"']/g, (c) => ({
          '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        }[c]));
      }

      function isSafeHttpUrl(url) {
        return typeof url === 'string' && (url.startsWith('https://') || url.startsWith('http://'));
      }

      function isSafeCommentImageUrl(url) {
        return (
          typeof url === 'string' &&
          /^\\/user-api\\/announcements\\/comment-images\\/[a-zA-Z0-9-]+$/.test(url)
        );
      }

      function getTierInfo(tier) {
        return TIER_META_MAP[tier] || TIER_META_MAP.free;
      }

      function renderTierBadge(tier) {
        const info = getTierInfo(tier);
        return '<span class="badge ' + esc(info.badgeClass) + '">' + esc(info.label) + '</span>';
      }

      function summarizeParams(params) {
        if (!params || typeof params !== 'object') return '<span class="muted">默认</span>';
        const keys = Object.keys(params);
        if (!keys.length) return '<span class="muted">默认</span>';
        return keys
          .slice(0, 5)
          .map((k) => '<code class="param-chip">' + esc(k) + '=' + esc(JSON.stringify(params[k])) + '</code>')
          .join(' ') + (keys.length > 5 ? ' <span class="sub">+' + (keys.length - 5) + '</span>' : '');
      }

      function fillParamInputs(params, tempEl, topPEl, maxTokensEl, extraEl) {
        const obj = params && typeof params === 'object' ? params : {};
        tempEl.value = obj.temperature !== undefined ? String(obj.temperature) : '';
        topPEl.value = obj.top_p !== undefined ? String(obj.top_p) : '';
        maxTokensEl.value = obj.max_tokens !== undefined ? String(obj.max_tokens) : '';
        const extra = {};
        for (const key of Object.keys(obj)) {
          if (key === 'temperature' || key === 'top_p' || key === 'max_tokens') continue;
          extra[key] = obj[key];
        }
        extraEl.value = Object.keys(extra).length ? JSON.stringify(extra, null, 2) : '';
      }

      function collectParamsFromInputs(tempEl, topPEl, maxTokensEl, extraEl) {
        let params = {};
        const extraText = extraEl.value.trim();
        if (extraText) {
          let parsed;
          try {
            parsed = JSON.parse(extraText);
          } catch {
            throw new Error('额外默认参数不是合法的 JSON 格式');
          }
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            throw new Error('额外默认参数必须为 JSON 对象');
          }
          params = Object.assign({}, parsed);
        }
        if (tempEl.value.trim() !== '') {
          const val = Number(tempEl.value.trim());
          if (!Number.isFinite(val)) throw new Error('temperature 必须为有效数字');
          params.temperature = val;
        }
        if (topPEl.value.trim() !== '') {
          const val = Number(topPEl.value.trim());
          if (!Number.isFinite(val)) throw new Error('top_p 必须为有效数字');
          params.top_p = val;
        }
        if (maxTokensEl.value.trim() !== '') {
          const val = Number(maxTokensEl.value.trim());
          if (!Number.isInteger(val) || val < 1) throw new Error('max_tokens 必须为正整数');
          params.max_tokens = val;
        }
        return params;
      }

      function renderMembershipState(enabled) {
        currentMembershipEnabled = Boolean(enabled);
        membershipCardEl.dataset.enabled = currentMembershipEnabled ? '1' : '0';
        membershipSwitchEl.setAttribute('aria-checked', currentMembershipEnabled ? 'true' : 'false');
        membershipSwitchEl.classList.toggle('is-on', currentMembershipEnabled);
        membershipStateLabelEl.textContent = currentMembershipEnabled ? '已启用' : '未启用';
        membershipActionBtnEl.textContent = currentMembershipEnabled ? '关闭会员功能' : '启用会员功能';
        membershipActionBtnEl.className = currentMembershipEnabled ? 'btn btn-sm' : 'btn btn-primary btn-sm';
        membershipDescEl.textContent = currentMembershipEnabled
          ? '当前已启用会员功能：工作台将按非会员 / 标准会员 / 专业会员 / 内部会员等级展示权限，并按下方月度积分额度自动发放。'
          : '当前未启用会员限制：所有用户均可免费使用全站功能；您仍可提前配置四档月度积分与平台模型，并为账号预置会员等级。';
        topBadgeEl.className = currentMembershipEnabled ? 'badge badge-pro' : 'badge badge-free';
        topBadgeEl.textContent = currentMembershipEnabled
          ? '会员体系：已启用'
          : '会员体系：未启用（全站免费开放）';
      }

      function renderMonthlyCreditsInputs(mc) {
        if (!mc || typeof mc !== 'object') return;
        if (mc.free !== undefined) creditsFreeInputEl.value = String(mc.free);
        if (mc.standard !== undefined) creditsStandardInputEl.value = String(mc.standard);
        if (mc.pro !== undefined) creditsProInputEl.value = String(mc.pro);
        if (mc.internal !== undefined) creditsInternalInputEl.value = String(mc.internal);
      }

      function renderMailState(info) {
        const enabled = Boolean(info.emailResetEnabled);
        mailStatusBadgeEl.className = enabled ? 'badge badge-ok' : 'badge badge-free';
        mailStatusBadgeEl.textContent = enabled ? '发信通道：已启用' : '发信通道：未配置';
        mailStatusDescEl.textContent = enabled
          ? '已启用 Resend 发信（密钥 ' + (info.resendKeyHint || '已保存') + '），工作台与管理后台登录页已自动开放「忘记密码」邮箱验证重置。'
          : '尚未配置 Resend API Key：保存密钥并验证发信域名后，工作台登录页将自动开启「忘记密码」邮箱验证码找回。';
        resendApiKeyInputEl.placeholder = enabled
          ? '当前已保存 ' + (info.resendKeyHint || '') + '，留空则保持不变'
          : '粘贴 re_ 开头的 Resend API Key';
        if (info.mailFrom) {
          mailFromInputEl.value = info.mailFrom;
        }
        clearMailKeyBtnEl.style.display = enabled ? 'inline-flex' : 'none';
        sendTestMailBtnEl.disabled = !enabled;
        announcementEmailEnabled = enabled;
        if (announcementsLoaded) {
          renderAnnouncements();
        }
      }

      function populateFallbackModelOptions(excludeId, selectedValue) {
        const opts = ['<option value="">自动按排序选择其他有额度模型</option>'];
        for (const m of allPlatformModels) {
          if (excludeId && m.id === excludeId) continue;
          const tierLabel = getTierInfo(m.minTier).label;
          const statusSuffix = m.enabled ? '' : '（已停用）';
          opts.push(
            '<option value="' + esc(m.id) + '">' +
              esc(m.name) + ' (' + esc(m.id) + ' · ' + esc(tierLabel) + ')' + statusSuffix +
            '</option>'
          );
        }
        pmFallbackModelIdEl.innerHTML = opts.join('');
        pmFallbackModelIdEl.value = selectedValue && selectedValue !== excludeId ? selectedValue : '';
      }

      function openPlatformModelForm(item) {
        if (item) {
          editingPlatformModelId = item.id;
          platformModelFormTitleEl.textContent = '编辑平台模型：' + item.name;
          savePlatformModelBtnEl.textContent = '保存修改';
          pmNameEl.value = item.name || '';
          pmIdEl.value = item.id || '';
          pmIdEl.disabled = true;
          pmProviderLabelEl.value = item.providerLabel || '平台模型';
          pmBaseUrlEl.value = item.baseUrl || '';
          pmApiKeyEl.value = '';
          pmApiKeyEl.required = false;
          pmApiKeyEl.placeholder = '当前已保存 ' + (item.apiKeyHint || '') + '，留空则保持不变';
          pmUpstreamModelEl.value = item.upstreamModel || '';
          pmCreditCostEl.value = String(item.creditCost ?? 1);
          pmMinTierEl.value = item.minTier || 'standard';
          pmSortOrderEl.value = String(item.sortOrder ?? 0);
          pmApplyUrlEl.value = item.applyUrl || '';
          pmDescriptionEl.value = item.description || '';
          pmEnabledEl.checked = Boolean(item.enabled);
          pmAutoFallbackEl.checked = item.autoFallback !== false;
          populateFallbackModelOptions(item.id, item.fallbackModelId || '');
          fillParamInputs(item.defaultParams, pmTempEl, pmTopPEl, pmMaxTokensEl, pmExtraParamsEl);
        } else {
          editingPlatformModelId = null;
          platformModelFormTitleEl.textContent = '添加平台模型';
          savePlatformModelBtnEl.textContent = '保存平台模型';
          platformModelFormEl.reset();
          pmIdEl.disabled = false;
          pmProviderLabelEl.value = '平台模型';
          pmCreditCostEl.value = '1';
          pmMinTierEl.value = 'standard';
          pmSortOrderEl.value = '0';
          pmApiKeyEl.required = true;
          pmApiKeyEl.placeholder = '输入上游 API Key（必填）';
          pmEnabledEl.checked = true;
          pmAutoFallbackEl.checked = true;
          populateFallbackModelOptions(null, '');
        }
        platformModelFormWrapEl.style.display = 'block';
        togglePlatformModelFormBtnEl.textContent = '收起表单';
        pmNameEl.focus();
      }

      function closePlatformModelForm() {
        editingPlatformModelId = null;
        platformModelFormEl.reset();
        pmIdEl.disabled = false;
        platformModelFormWrapEl.style.display = 'none';
        togglePlatformModelFormBtnEl.textContent = '添加平台模型';
      }

      function renderPlatformModels() {
        const activeCount = allPlatformModels.filter((m) => m.enabled).length;
        activePlatformModelsBadgeEl.textContent = '已启用 ' + activeCount + ' 个';
        activePlatformModelsBadgeEl.className = activeCount > 0 ? 'badge badge-ok' : 'badge badge-free';

        if (!allPlatformModels.length) {
          platformModelRowsEl.innerHTML =
            '<tr><td colspan="6" class="muted">暂无平台模型，点击右上角「添加平台模型」配置第一个服务端代理模型。</td></tr>';
          return;
        }

        const now = Date.now();
        const modelNameById = new Map(allPlatformModels.map((item) => [item.id, item.name]));

        platformModelRowsEl.innerHTML = allPlatformModels.map((m) => {
          const statusBadge = m.enabled
            ? '<span class="badge badge-ok">已启用</span>'
            : '<span class="badge badge-free">已停用</span>';
          let cooldownHtml = '';
          if (m.inCooldown && m.cooldownUntil) {
            const remainMin = Math.max(1, Math.ceil((m.cooldownUntil - now) / 60000));
            const reasonSuffix = m.lastErrorReason ? ' · ' + esc(m.lastErrorReason) : '';
            cooldownHtml =
              '<div style="margin-top:4px;"><span class="badge badge-warn">额度/异常冷却中</span></div>' +
              '<div class="sub" style="margin-top:3px;">约剩 ' + esc(remainMin) + ' 分钟' + reasonSuffix + '</div>';
          } else if (m.lastErrorReason) {
            cooldownHtml =
              '<div class="sub" style="margin-top:3px;">最近异常：' + esc(m.lastErrorReason) + '</div>';
          }
          const preferredName = m.fallbackModelId
            ? (modelNameById.get(m.fallbackModelId) || m.fallbackModelId)
            : '';
          const fallbackHint = m.autoFallback !== false
            ? '自动切替：开启' + (preferredName ? '（优先 ' + preferredName + '）' : '')
            : '自动切替：关闭';
          const fallbackHtml = '<div class="sub" style="margin-top:4px;">' + esc(fallbackHint) + '</div>';
          const clearCooldownBtn = (m.inCooldown || m.lastErrorReason)
            ? '<button class="btn btn-sm" data-pm-act="clear-cooldown" data-id="' + esc(m.id) + '">恢复可用</button>'
            : '';
          const applyLinkHtml = isSafeHttpUrl(m.applyUrl)
            ? '<div class="ann-link-preview"><a href="' + esc(m.applyUrl) + '" target="_blank" rel="noopener noreferrer">推广/申请链接 ↗</a></div>'
            : '';
          const descHtml = m.description
            ? '<div class="ann-preview">' + esc(m.description) + '</div>'
            : '';
          return '<tr>' +
            '<td>' +
              '<strong>' + esc(m.name) + '</strong> ' +
              '<span class="badge badge-neutral">' + esc(m.providerLabel) + '</span>' +
              '<div class="sub">' + esc(m.id) + ' · 排序 ' + esc(m.sortOrder) + '</div>' +
              descHtml +
            '</td>' +
            '<td>' +
              '<div><code>' + esc(m.upstreamModel) + '</code></div>' +
              '<div class="sub">' + esc(m.baseUrl) + '</div>' +
              '<div class="sub">Key: ' + esc(m.apiKeyHint || '已保存') + '</div>' +
            '</td>' +
            '<td>' +
              '<div>' + renderTierBadge(m.minTier) + '</div>' +
              '<div class="sub" style="margin-top:4px;">' + esc(m.creditCost) + ' 积分 / 次</div>' +
            '</td>' +
            '<td>' +
              '<div>' + summarizeParams(m.defaultParams) + '</div>' +
              applyLinkHtml +
            '</td>' +
            '<td>' + statusBadge + cooldownHtml + fallbackHtml + '</td>' +
            '<td class="op-cell">' +
              clearCooldownBtn +
              '<button class="btn btn-sm" data-pm-act="test" data-id="' + esc(m.id) + '">测试连通</button>' +
              '<button class="btn btn-sm" data-pm-act="edit" data-id="' + esc(m.id) + '">编辑</button>' +
              '<button class="btn btn-sm" data-pm-act="toggle" data-id="' + esc(m.id) + '">' + (m.enabled ? '停用' : '启用') + '</button>' +
              '<button class="btn btn-sm btn-danger" data-pm-act="delete" data-id="' + esc(m.id) + '">删除</button>' +
            '</td>' +
          '</tr>';
        }).join('');
      }

      async function loadPlatformModels() {
        try {
          const res = await fetch('/user-api/admin/platform-models', { credentials: 'same-origin' });
          const body = await res.json();
          if (!res.ok) {
            showNotice(body.error || '加载平台模型失败', true);
            return;
          }
          allPlatformModels = Array.isArray(body.models) ? body.models : [];
          renderPlatformModels();
          if (platformModelFormWrapEl.style.display !== 'none') {
            populateFallbackModelOptions(editingPlatformModelId, pmFallbackModelIdEl.value);
          }
        } catch (err) {
          showNotice('加载平台模型异常：' + err.message, true);
        }
      }

      function openModelPresetForm(item) {
        editingPresetProviderId = item.providerId;
        modelPresetFormTitleEl.textContent = '编辑国内预设：' + item.name + ' (' + item.providerId + ')';
        modelPresetDefaultUrlHintEl.textContent = item.defaultApplyUrl
          ? '内置默认链接：' + item.defaultApplyUrl
          : '该厂商无内置默认链接，可直接填写自定义链接。';
        mpApplyUrlEl.value = item.customApplyUrl || '';
        mpApplyUrlEl.placeholder = item.defaultApplyUrl || 'https://...';
        mpApplyLabelEl.value = item.applyLabel || '';
        mpDefaultModelIdEl.value = item.defaultModelId || '';
        mpEnabledEl.checked = Boolean(item.enabled);
        fillParamInputs(item.defaultParams, mpTempEl, mpTopPEl, mpMaxTokensEl, mpExtraParamsEl);
        modelPresetFormWrapEl.style.display = 'block';
        mpApplyUrlEl.focus();
      }

      function closeModelPresetForm() {
        editingPresetProviderId = null;
        modelPresetFormEl.reset();
        modelPresetFormWrapEl.style.display = 'none';
      }

      function formatPresetCategory(category) {
        if (category === 'text') return '<span class="badge badge-neutral">文本</span>';
        if (category === 'image') return '<span class="badge badge-warn">图像</span>';
        return '<span class="badge badge-standard">文本 + 图像</span>';
      }

      function renderModelPresets() {
        const enabledCount = allModelPresets.filter((p) => p.enabled).length;
        enabledPresetsBadgeEl.textContent = '已启用 ' + enabledCount + ' / ' + allModelPresets.length;

        if (!allModelPresets.length) {
          modelPresetRowsEl.innerHTML = '<tr><td colspan="5" class="muted">暂无国内预设模型配置</td></tr>';
          return;
        }

        modelPresetRowsEl.innerHTML = allModelPresets.map((p) => {
          const isCustomUrl = Boolean(p.customApplyUrl);
          const linkHtml = isSafeHttpUrl(p.applyUrl)
            ? '<a class="preset-url-link" href="' + esc(p.applyUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(p.applyUrl) + '</a>' +
              '<div>' +
                (isCustomUrl ? '<span class="badge badge-admin">自定义推广链接</span>' : '<span class="badge badge-free">内置默认链接</span>') +
                (p.applyLabel ? ' <span class="sub">文案：' + esc(p.applyLabel) + '</span>' : '') +
              '</div>'
            : '<span class="muted">无申请链接</span>';

          const modelHtml = p.defaultModelId
            ? '<div><code>' + esc(p.defaultModelId) + '</code></div>'
            : '<div class="muted">使用客户端默认模型</div>';

          const statusBadge = p.enabled
            ? '<span class="badge badge-ok">已启用</span>'
            : '<span class="badge badge-free">已停用</span>';
          const featuredBadge = p.featured
            ? ' <span class="badge badge-pin">主推</span>'
            : '';

          return '<tr>' +
            '<td>' +
              '<strong>' + esc(p.name) + '</strong>' + featuredBadge + ' ' + formatPresetCategory(p.category) +
              '<div class="sub">' + esc(p.providerId) + '</div>' +
            '</td>' +
            '<td class="preset-url-cell">' + linkHtml + '</td>' +
            '<td>' + modelHtml + '<div style="margin-top:4px;">' + summarizeParams(p.defaultParams) + '</div></td>' +
            '<td>' + statusBadge + '</td>' +
            '<td class="op-cell">' +
              '<button class="btn btn-sm" data-mp-act="edit" data-id="' + esc(p.providerId) + '">编辑</button>' +
              '<button class="btn btn-sm" data-mp-act="toggle" data-id="' + esc(p.providerId) + '">' + (p.enabled ? '停用' : '启用') + '</button>' +
            '</td>' +
          '</tr>';
        }).join('');
      }

      async function loadModelPresets() {
        try {
          const res = await fetch('/user-api/admin/model-presets', { credentials: 'same-origin' });
          const body = await res.json();
          if (!res.ok) {
            showNotice(body.error || '加载国内预设模型失败', true);
            return;
          }
          allModelPresets = Array.isArray(body.presets) ? body.presets : [];
          renderModelPresets();
        } catch (err) {
          showNotice('加载国内预设模型异常：' + err.message, true);
        }
      }

      function getAnnouncementTypeInfo(type) {
        return ANNOUNCEMENT_TYPES_META[type] || ANNOUNCEMENT_TYPES_META.notice;
      }

      function setExpiryOptions(existingExpiresAt) {
        const keepOpt = annExpiryEl.querySelector('option[value="keep"]');
        if (existingExpiresAt) {
          const label = '保持原有效期（' + fmtDate(existingExpiresAt) + '）';
          if (keepOpt) {
            keepOpt.textContent = label;
          } else {
            const opt = document.createElement('option');
            opt.value = 'keep';
            opt.textContent = label;
            annExpiryEl.insertBefore(opt, annExpiryEl.firstChild);
          }
          annExpiryEl.value = 'keep';
        } else {
          if (keepOpt) keepOpt.remove();
          annExpiryEl.value = 'never';
        }
      }

      function openAnnouncementForm(item) {
        if (item) {
          editingAnnouncementId = item.id;
          editingAnnouncementExpiresAt = item.expiresAt ?? null;
          announcementFormTitleEl.textContent = '编辑通知';
          saveAnnouncementBtnEl.textContent = '保存修改';
          annTypeEl.value = item.type || 'notice';
          annTitleEl.value = item.title || '';
          annContentEl.value = item.content || '';
          annLinkUrlEl.value = item.linkUrl || '';
          annLinkTextEl.value = item.linkText || '';
          annIsActiveEl.checked = Boolean(item.isActive);
          annIsPinnedEl.checked = Boolean(item.isPinned);
          setExpiryOptions(editingAnnouncementExpiresAt);
        } else {
          editingAnnouncementId = null;
          editingAnnouncementExpiresAt = null;
          announcementFormTitleEl.textContent = '发布新通知';
          saveAnnouncementBtnEl.textContent = '保存并发布';
          announcementFormEl.reset();
          annTypeEl.value = 'notice';
          annIsActiveEl.checked = true;
          annIsPinnedEl.checked = false;
          setExpiryOptions(null);
        }
        announcementFormWrapEl.style.display = 'block';
        toggleAnnouncementFormBtnEl.textContent = '收起表单';
        annTitleEl.focus();
      }

      function closeAnnouncementForm() {
        editingAnnouncementId = null;
        editingAnnouncementExpiresAt = null;
        announcementFormEl.reset();
        setExpiryOptions(null);
        announcementFormWrapEl.style.display = 'none';
        toggleAnnouncementFormBtnEl.textContent = '发布新通知';
      }

      function resolveExpiryTimestamp(value) {
        if (value === 'keep') return editingAnnouncementExpiresAt;
        if (value === '3d') return Date.now() + 3 * ONE_DAY_MS;
        if (value === '7d') return Date.now() + 7 * ONE_DAY_MS;
        if (value === '30d') return Date.now() + 30 * ONE_DAY_MS;
        return null;
      }

      function renderAnnouncements() {
        const now = Date.now();
        const activeCount = allAnnouncements.filter(
          (a) => a.isActive && (!a.expiresAt || a.expiresAt > now)
        ).length;
        activeAnnouncementsBadgeEl.textContent = '发布中 ' + activeCount + ' 条';
        activeAnnouncementsBadgeEl.className = activeCount > 0 ? 'badge badge-ok' : 'badge badge-free';
        announcementsMetaDescEl.textContent =
          '发布中的通知会实时展示在工作台与插件中。当前已绑定邮箱的活跃用户共 ' +
          emailableUsersCount +
          ' 人' +
          (announcementEmailEnabled ? '，可直接一键邮件推送。' : '（配置上方 Resend 通道后可一键邮件推送）。');

        if (!allAnnouncements.length) {
          announcementRowsEl.innerHTML =
            '<tr><td colspan="6" class="muted">暂无通知或活动公告，点击右上角「发布新通知」创建第一条。</td></tr>';
          return;
        }

        announcementRowsEl.innerHTML = allAnnouncements.map((a) => {
          const typeInfo = getAnnouncementTypeInfo(a.type);
          const isExpired = Boolean(a.expiresAt && a.expiresAt <= now);
          const typeBadge =
            '<span class="badge ' + esc(typeInfo.adminBadgeClass) + '">' + esc(typeInfo.label) + '</span>';
          const pinBadge = a.isPinned
            ? ' <span class="badge badge-pin">置顶</span>'
            : '';

          let statusBadge = '<span class="badge badge-ok">发布中</span>';
          if (!a.isActive) {
            statusBadge = '<span class="badge badge-free">已下线</span>';
          } else if (isExpired) {
            statusBadge = '<span class="badge badge-warn">已过期</span>';
          }

          const previewText = String(a.content || '').length > 96
            ? String(a.content).slice(0, 96) + '...'
            : String(a.content || '');
          const safeLink = isSafeHttpUrl(a.linkUrl)
            ? '<div class="ann-link-preview"><a href="' +
              esc(a.linkUrl) +
              '" target="_blank" rel="noopener noreferrer">' +
              esc(a.linkText || a.linkUrl) +
              '</a></div>'
            : '';

          const expiryText = a.expiresAt ? fmtDate(a.expiresAt) : '长期有效';
          const commentCount = Number(a.commentCount || 0);
          const emailStatusHtml = a.emailedAt
            ? '<span>已推 ' + (a.emailedCount || 0) + ' 人</span><div class="sub">' + fmtDate(a.emailedAt) + '</div>'
            : '<span class="muted">未推送</span>';

          const emailDisabledAttr = announcementEmailEnabled
            ? ''
            : ' disabled title="请先配置并保存 Resend 发信通道"';

          return '<tr>' +
            '<td class="ann-type-cell">' + typeBadge + pinBadge + '</td>' +
            '<td class="ann-content-cell">' +
              '<strong>' + esc(a.title) + '</strong>' +
              '<div class="ann-preview">' + esc(previewText) + '</div>' +
              safeLink +
            '</td>' +
            '<td>' + statusBadge + '<div class="sub" style="margin-top:4px;">评论 ' + commentCount + '</div></td>' +
            '<td>' + esc(expiryText) + '</td>' +
            '<td>' + emailStatusHtml + '</td>' +
            '<td class="op-cell">' +
              '<button class="btn btn-sm" data-ann-act="comments" data-id="' + esc(a.id) + '">评论管理</button>' +
              '<button class="btn btn-sm" data-ann-act="edit" data-id="' + esc(a.id) + '">编辑</button>' +
              '<button class="btn btn-sm" data-ann-act="toggle-active" data-id="' + esc(a.id) + '">' + (a.isActive ? '下线' : '发布') + '</button>' +
              '<button class="btn btn-sm" data-ann-act="toggle-pin" data-id="' + esc(a.id) + '">' + (a.isPinned ? '取消置顶' : '置顶') + '</button>' +
              '<button class="btn btn-sm" data-ann-act="send-email" data-id="' + esc(a.id) + '"' + emailDisabledAttr + '>邮件推送</button>' +
              '<button class="btn btn-sm btn-danger" data-ann-act="delete" data-id="' + esc(a.id) + '">删除</button>' +
            '</td>' +
          '</tr>';
        }).join('');
      }

      function closeAnnouncementComments() {
        activeCommentsAnnouncementId = null;
        activeCommentsAnnouncementTitle = '';
        announcementCommentsPanelEl.style.display = 'none';
        annCommentsListEl.innerHTML = '<div class="muted">请选择一条公告查看评论。</div>';
      }

      function renderAnnouncementComments(comments) {
        if (!comments.length) {
          annCommentsListEl.innerHTML = '<div class="muted">该公告暂无会员评论。</div>';
          return;
        }
        annCommentsListEl.innerHTML = comments.map((c) => {
          const adminTag = c.role === 'admin' ? ' <span class="badge badge-admin">管理员</span>' : '';
          const bodyHtml = c.content
            ? '<div class="ann-comment-body">' + esc(c.content) + '</div>'
            : '';
          const thumbHtml = isSafeCommentImageUrl(c.imageUrl)
            ? '<a href="' + esc(c.imageUrl) + '" target="_blank" rel="noopener noreferrer"><img src="' + esc(c.imageUrl) + '" alt="评论图片附件" class="ann-comment-thumb" /></a>'
            : '';
          return '<div class="ann-comment-item">' +
            '<div class="ann-comment-head">' +
              '<div class="ann-comment-meta">' +
                '<strong>' + esc(c.username) + '</strong> ' +
                renderTierBadge(c.effectiveTier) +
                adminTag +
                ' <span class="sub">' + esc(fmtDate(c.createdAt)) + '</span>' +
              '</div>' +
              '<button class="btn btn-sm btn-danger" type="button" data-comment-del="1" data-comment-id="' + esc(c.id) + '" data-comment-user="' + esc(c.username) + '">删除</button>' +
            '</div>' +
            bodyHtml +
            thumbHtml +
          '</div>';
        }).join('');
      }

      async function loadAnnouncementComments(announcementId, title) {
        activeCommentsAnnouncementId = announcementId;
        activeCommentsAnnouncementTitle = title || activeCommentsAnnouncementTitle || '未命名公告';
        annCommentsTitleEl.textContent = '评论管理：' + activeCommentsAnnouncementTitle;
        annCommentsSubtitleEl.textContent = '正在加载会员评论...';
        annCommentsListEl.innerHTML = '<div class="muted">正在加载评论...</div>';
        announcementCommentsPanelEl.style.display = 'block';
        refreshAnnCommentsBtnEl.disabled = true;
        try {
          const res = await fetch(
            '/user-api/announcements/' + encodeURIComponent(announcementId) + '/comments?limit=100',
            { credentials: 'same-origin' }
          );
          const body = await res.json();
          if (!res.ok) {
            annCommentsSubtitleEl.textContent = body.error || '加载评论失败';
            annCommentsListEl.innerHTML = '<div class="muted">' + esc(body.error || '加载评论失败') + '</div>';
            showNotice(body.error || '加载公告评论失败', true);
            return;
          }
          if (activeCommentsAnnouncementId !== announcementId) return;
          const comments = Array.isArray(body.comments) ? body.comments : [];
          const totalCount = Number(body.commentCount ?? comments.length);
          annCommentsTitleEl.textContent = '评论管理：' + activeCommentsAnnouncementTitle + '（共 ' + totalCount + ' 条）';
          annCommentsSubtitleEl.textContent = '查看注册会员发表的评论，支持一键删除违规或无效评论。';
          renderAnnouncementComments(comments);
        } catch (err) {
          annCommentsSubtitleEl.textContent = '加载评论异常：' + err.message;
          showNotice('加载公告评论异常：' + err.message, true);
        } finally {
          refreshAnnCommentsBtnEl.disabled = false;
        }
      }

      async function loadAnnouncements() {
        try {
          const res = await fetch('/user-api/admin/announcements', { credentials: 'same-origin' });
          const body = await res.json();
          if (!res.ok) {
            showNotice(body.error || '加载通知列表失败', true);
            return;
          }
          allAnnouncements = Array.isArray(body.announcements) ? body.announcements : [];
          announcementsLoaded = true;
          emailableUsersCount = Number(body.emailableUsersCount || 0);
          announcementEmailEnabled = Boolean(body.emailEnabled);
          renderAnnouncements();
          if (activeCommentsAnnouncementId) {
            const matched = allAnnouncements.find((a) => a.id === activeCommentsAnnouncementId);
            if (!matched) {
              closeAnnouncementComments();
            } else {
              activeCommentsAnnouncementTitle = matched.title;
            }
          }
        } catch (err) {
          showNotice('加载通知列表异常：' + err.message, true);
        }
      }

      function renderStats(users) {
        const total = users.length;
        const admins = users.filter((u) => u.role === 'admin').length;
        const standardCount = users.filter((u) => u.tier === 'standard').length;
        const proCount = users.filter((u) => u.tier === 'pro').length;
        const internalCount = users.filter((u) => u.tier === 'internal').length;
        const freeCount = total - standardCount - proCount - internalCount;
        const paidCount = standardCount + proCount + internalCount;
        const disabled = users.filter((u) => u.disabled).length;
        const active = total - disabled;
        const totalBytes = users.reduce((sum, u) => sum + (u.syncBytes || 0), 0);
        const syncedUsers = users.filter((u) => (u.syncVersion || 0) > 0).length;

        document.getElementById('statTotal').textContent = String(total);
        document.getElementById('statAdmins').textContent = '含管理员 ' + admins + ' 人';
        document.getElementById('statPaid').textContent = String(paidCount);
        document.getElementById('statTierBreakdown').textContent =
          '标准 ' + standardCount + ' · 专业 ' + proCount + ' · 内部 ' + internalCount + ' · 非会员 ' + freeCount;
        document.getElementById('statActive').textContent = active + ' 正常';
        document.getElementById('statDisabled').textContent = '已停用 ' + disabled + ' 人';
        document.getElementById('statBytes').textContent = fmtBytes(totalBytes);
        document.getElementById('statSyncedUsers').textContent = '已同步账号 ' + syncedUsers + ' 人';
      }

      function renderRows() {
        const q = searchInputEl.value.trim().toLowerCase();
        const filtered = allUsers.filter((u) => {
          if (q) {
            const matchName = String(u.username || '').toLowerCase().includes(q);
            const matchEmail = String(u.email || '').toLowerCase().includes(q);
            if (!matchName && !matchEmail) return false;
          }
          if (currentFilter === 'standard') return u.tier === 'standard';
          if (currentFilter === 'pro') return u.tier === 'pro';
          if (currentFilter === 'internal') return u.tier === 'internal';
          if (currentFilter === 'free') return u.tier === 'free';
          if (currentFilter === 'disabled') return Boolean(u.disabled);
          return true;
        });

        if (!filtered.length) {
          rowsEl.innerHTML = '<tr><td colspan="9" class="muted">没有符合条件的用户</td></tr>';
          return;
        }

        rowsEl.innerHTML = filtered.map((u) => {
          const isSelfAdmin = u.username === CURRENT_ADMIN_USERNAME && u.role === 'admin';
          const emailCell = u.email
            ? '<span>' + esc(u.email) + '</span>'
            : '<span class="muted">未绑定</span>';
          const adminTag = u.role === 'admin'
            ? ' <span class="badge badge-admin">管理员</span>'
            : '';
          const tierBadge = renderTierBadge(u.tier);
          const effectiveHint = u.effectiveTier && u.effectiveTier !== u.tier
            ? '<div class="sub">当前生效：' + esc(getTierInfo(u.effectiveTier).label) + '</div>'
            : '';
          const grantSub = u.lastCreditGrantMonth
            ? esc(u.lastCreditGrantMonth) + ' 已赠 ' + esc(u.lastCreditGrantAmount ?? 0)
            : '本月已赠 ' + esc(u.lastCreditGrantAmount ?? 0);
          const creditCell =
            '<strong>' + esc(u.creditBalance ?? 0) + '</strong>' +
            '<div class="sub">' + grantSub + '</div>';
          const stateBadge = u.disabled
            ? '<span class="badge badge-danger">已停用</span>'
            : '<span class="badge badge-ok">正常</span>';
          const resetPwdBtn = isSelfAdmin
            ? ''
            : '<button class="btn btn-sm" data-act="reset-pwd" data-username="' + esc(u.username) + '" data-id="' + esc(u.id) + '">重置密码</button>';
          const disableBtn = isSelfAdmin
            ? '<button class="btn btn-sm" disabled title="不能停用当前登录的管理员账号">当前管理员</button>'
            : '<button class="btn btn-sm ' + (u.disabled ? '' : 'btn-danger') + '" data-act="toggle" data-disabled="' + (u.disabled ? '1' : '0') + '" data-id="' + esc(u.id) + '">' + (u.disabled ? '启用' : '停用') + '</button>';

          const tierSelectHtml =
            '<span class="inline-tier-picker">' +
              '<select class="mini-select" data-tier-select aria-label="选择会员等级">' +
                '<option value="free"' + (u.tier === 'free' ? ' selected' : '') + '>非会员</option>' +
                '<option value="standard"' + (u.tier === 'standard' ? ' selected' : '') + '>标准会员</option>' +
                '<option value="pro"' + (u.tier === 'pro' ? ' selected' : '') + '>专业会员</option>' +
                '<option value="internal"' + (u.tier === 'internal' ? ' selected' : '') + '>内部会员</option>' +
              '</select>' +
              '<select class="mini-select" data-dur-select aria-label="选择有效期">' +
                '<option value="30d">30天</option>' +
                '<option value="365d">1年</option>' +
                '<option value="forever">永久</option>' +
              '</select>' +
              '<button class="btn btn-sm" data-act="apply-tier" data-id="' + esc(u.id) + '">应用</button>' +
            '</span>';

          return '<tr>' +
            '<td><strong>' + esc(u.username) + '</strong>' + adminTag + '<div class="sub">' + esc(u.id) + '</div></td>' +
            '<td>' + emailCell + '</td>' +
            '<td>' + tierBadge + effectiveHint + '</td>' +
            '<td>' + creditCell + '</td>' +
            '<td>' + fmtDate(u.tierExpiresAt) + '</td>' +
            '<td>' + fmtBytes(u.syncBytes) + ' <span class="sub">v' + (u.syncVersion || 0) + '</span></td>' +
            '<td>' + fmtDate(u.syncUpdatedAt) + '</td>' +
            '<td>' + stateBadge + '</td>' +
            '<td class="op-cell">' +
              tierSelectHtml +
              '<button class="btn btn-sm" data-act="std30" data-id="' + esc(u.id) + '">设为标准+30天</button>' +
              '<button class="btn btn-sm" data-act="pro30" data-id="' + esc(u.id) + '">设为专业+30天</button>' +
              '<button class="btn btn-sm" data-act="intForever" data-id="' + esc(u.id) + '">设为内部(永久)</button>' +
              '<button class="btn btn-sm" data-act="free" data-id="' + esc(u.id) + '">恢复免费</button>' +
              '<button class="btn btn-sm" data-act="adjust-credits" data-username="' + esc(u.username) + '" data-id="' + esc(u.id) + '">调积分</button>' +
              resetPwdBtn +
              disableBtn +
            '</td>' +
          '</tr>';
        }).join('');
      }

      async function loadUsers() {
        rowsEl.innerHTML = '<tr><td colspan="9" class="muted">正在加载...</td></tr>';
        try {
          const res = await fetch('/user-api/admin/users', { credentials: 'same-origin' });
          const body = await res.json();
          if (!res.ok) {
            showNotice(body.error || '加载失败', true);
            return;
          }
          renderMembershipState(Boolean(body.membershipEnabled));
          renderMonthlyCreditsInputs(body.monthlyCredits);
          renderMailState(body);
          allUsers = Array.isArray(body.users) ? body.users : [];
          renderStats(allUsers);
          renderRows();
        } catch (err) {
          showNotice('网络异常：' + err.message, true);
        }
      }

      async function toggleMembershipSetting() {
        const nextVal = !currentMembershipEnabled;
        membershipSwitchEl.disabled = true;
        membershipActionBtnEl.disabled = true;
        try {
          const res = await fetch('/user-api/admin/settings', {
            method: 'PATCH',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ membershipEnabled: nextVal }),
          });
          const body = await res.json();
          if (!res.ok) {
            showNotice(body.error || '切换会员开关失败', true);
            return;
          }
          renderMembershipState(Boolean(body.membershipEnabled));
          showNotice(
            body.membershipEnabled
              ? '已启用全站会员功能，配置已实时保存。'
              : '已关闭会员限制，当前全站恢复免费开放。'
          );
        } catch (err) {
          showNotice('网络异常：' + err.message, true);
        } finally {
          membershipSwitchEl.disabled = false;
          membershipActionBtnEl.disabled = false;
        }
      }

      membershipSwitchEl.addEventListener('click', toggleMembershipSetting);
      membershipActionBtnEl.addEventListener('click', toggleMembershipSetting);

      monthlyCreditsFormEl.addEventListener('submit', async (e) => {
        e.preventDefault();
        const monthlyCredits = {
          free: Number(creditsFreeInputEl.value),
          standard: Number(creditsStandardInputEl.value),
          pro: Number(creditsProInputEl.value),
          internal: Number(creditsInternalInputEl.value),
        };
        for (const key of Object.keys(monthlyCredits)) {
          if (!Number.isInteger(monthlyCredits[key]) || monthlyCredits[key] < 0) {
            showNotice('各等级月度积分必须为非负整数', true);
            return;
          }
        }
        saveCreditsBtnEl.disabled = true;
        try {
          const res = await fetch('/user-api/admin/settings', {
            method: 'PATCH',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ monthlyCredits }),
          });
          const body = await res.json();
          if (!res.ok) {
            showNotice(body.error || '保存月度积分设置失败', true);
            return;
          }
          renderMonthlyCreditsInputs(body.monthlyCredits);
          showNotice('四档会员月度积分额度已保存并生效。');
          await loadUsers();
        } catch (err) {
          showNotice('网络异常：' + err.message, true);
        } finally {
          saveCreditsBtnEl.disabled = false;
        }
      });

      togglePlatformModelFormBtnEl.addEventListener('click', () => {
        const isOpen = platformModelFormWrapEl.style.display !== 'none';
        if (isOpen) {
          closePlatformModelForm();
        } else {
          openPlatformModelForm(null);
        }
      });
      cancelPlatformModelBtnEl.addEventListener('click', closePlatformModelForm);

      platformModelFormEl.addEventListener('submit', async (e) => {
        e.preventDefault();
        let defaultParams;
        try {
          defaultParams = collectParamsFromInputs(pmTempEl, pmTopPEl, pmMaxTokensEl, pmExtraParamsEl);
        } catch (err) {
          showNotice(err.message, true);
          return;
        }
        const isEdit = Boolean(editingPlatformModelId);
        const payload = {
          name: pmNameEl.value.trim(),
          providerLabel: pmProviderLabelEl.value.trim() || '平台模型',
          baseUrl: pmBaseUrlEl.value.trim(),
          upstreamModel: pmUpstreamModelEl.value.trim(),
          creditCost: Number(pmCreditCostEl.value),
          minTier: pmMinTierEl.value,
          defaultParams,
          applyUrl: pmApplyUrlEl.value.trim() || null,
          description: pmDescriptionEl.value.trim() || null,
          sortOrder: Number(pmSortOrderEl.value || 0),
          enabled: pmEnabledEl.checked,
          autoFallback: pmAutoFallbackEl.checked,
          fallbackModelId: pmFallbackModelIdEl.value.trim() || null,
        };
        const apiKeyVal = pmApiKeyEl.value.trim();
        if (!isEdit) {
          if (pmIdEl.value.trim()) payload.id = pmIdEl.value.trim();
          payload.apiKey = apiKeyVal;
        } else if (apiKeyVal) {
          payload.apiKey = apiKeyVal;
        }

        savePlatformModelBtnEl.disabled = true;
        try {
          const endpoint = isEdit
            ? '/user-api/admin/platform-models/' + encodeURIComponent(editingPlatformModelId)
            : '/user-api/admin/platform-models';
          const res = await fetch(endpoint, {
            method: isEdit ? 'PATCH' : 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          const body = await res.json();
          if (!res.ok) {
            showNotice(body.error || '保存平台模型失败', true);
            return;
          }
          closePlatformModelForm();
          showNotice(isEdit ? '平台模型已更新。' : '平台模型已添加。');
          await loadPlatformModels();
        } catch (err) {
          showNotice('网络异常：' + err.message, true);
        } finally {
          savePlatformModelBtnEl.disabled = false;
        }
      });

      platformModelRowsEl.addEventListener('click', async (e) => {
        const btn = e.target.closest('button[data-pm-act]');
        if (!btn) return;
        const id = btn.dataset.id;
        const act = btn.dataset.pmAct;
        const item = allPlatformModels.find((m) => m.id === id);
        if (!item) return;

        if (act === 'edit') {
          openPlatformModelForm(item);
          return;
        }

        if (act === 'clear-cooldown') {
          btn.disabled = true;
          try {
            const res = await fetch(
              '/user-api/admin/platform-models/' + encodeURIComponent(id) + '/clear-cooldown',
              {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: '{}',
              }
            );
            const body = await res.json();
            if (!res.ok) {
              showNotice(body.error || '恢复模型状态失败', true);
            } else {
              showNotice('已解除平台模型「' + item.name + '」的冷却状态。');
              await loadPlatformModels();
            }
          } catch (err) {
            showNotice('请求失败：' + err.message, true);
          } finally {
            btn.disabled = false;
          }
          return;
        }

        if (act === 'test') {
          btn.disabled = true;
          const prevText = btn.textContent;
          btn.textContent = '测试中...';
          try {
            const res = await fetch(
              '/user-api/admin/platform-models/' + encodeURIComponent(id) + '/test',
              {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: '{}',
              }
            );
            const body = await res.json();
            if (!res.ok) {
              showNotice('模型「' + item.name + '」测试失败：' + (body.error || '未知错误'), true);
            } else {
              showNotice(
                '模型「' + item.name + '」连通成功（' + body.latencyMs + 'ms）' +
                (body.replyPreview ? '，回复预览：' + body.replyPreview : '')
              );
              await loadPlatformModels();
            }
          } catch (err) {
            showNotice('连通测试异常：' + err.message, true);
          } finally {
            btn.disabled = false;
            btn.textContent = prevText;
          }
          return;
        }

        if (act === 'toggle') {
          btn.disabled = true;
          try {
            const res = await fetch('/user-api/admin/platform-models/' + encodeURIComponent(id), {
              method: 'PATCH',
              credentials: 'same-origin',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ enabled: !item.enabled }),
            });
            const body = await res.json();
            if (!res.ok) {
              showNotice(body.error || '更新模型状态失败', true);
            } else {
              showNotice('已' + (body.model.enabled ? '启用' : '停用') + '平台模型「' + item.name + '」。');
              await loadPlatformModels();
            }
          } catch (err) {
            showNotice('请求失败：' + err.message, true);
          } finally {
            btn.disabled = false;
          }
          return;
        }

        if (act === 'delete') {
          if (!window.confirm('确定要删除平台模型「' + item.name + '」吗？删除后前端将无法继续调用。')) {
            return;
          }
          btn.disabled = true;
          try {
            const res = await fetch('/user-api/admin/platform-models/' + encodeURIComponent(id), {
              method: 'DELETE',
              credentials: 'same-origin',
            });
            const body = await res.json();
            if (!res.ok) {
              showNotice(body.error || '删除平台模型失败', true);
            } else {
              if (editingPlatformModelId === id) closePlatformModelForm();
              showNotice('已删除平台模型「' + item.name + '」。');
              await loadPlatformModels();
            }
          } catch (err) {
            showNotice('请求失败：' + err.message, true);
          } finally {
            btn.disabled = false;
          }
        }
      });

      resetPresetUrlBtnEl.addEventListener('click', () => {
        mpApplyUrlEl.value = '';
      });
      cancelModelPresetBtnEl.addEventListener('click', closeModelPresetForm);

      modelPresetFormEl.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!editingPresetProviderId) return;
        let defaultParams;
        try {
          defaultParams = collectParamsFromInputs(mpTempEl, mpTopPEl, mpMaxTokensEl, mpExtraParamsEl);
        } catch (err) {
          showNotice(err.message, true);
          return;
        }
        const payload = {
          customApplyUrl: mpApplyUrlEl.value.trim() || null,
          applyLabel: mpApplyLabelEl.value.trim() || null,
          defaultModelId: mpDefaultModelIdEl.value.trim() || null,
          defaultParams,
          enabled: mpEnabledEl.checked,
        };
        saveModelPresetBtnEl.disabled = true;
        try {
          const res = await fetch(
            '/user-api/admin/model-presets/' + encodeURIComponent(editingPresetProviderId),
            {
              method: 'PATCH',
              credentials: 'same-origin',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
            }
          );
          const body = await res.json();
          if (!res.ok) {
            showNotice(body.error || '保存国内预设配置失败', true);
            return;
          }
          closeModelPresetForm();
          showNotice('已保存国内预设「' + body.preset.name + '」配置。');
          await loadModelPresets();
        } catch (err) {
          showNotice('网络异常：' + err.message, true);
        } finally {
          saveModelPresetBtnEl.disabled = false;
        }
      });

      modelPresetRowsEl.addEventListener('click', async (e) => {
        const btn = e.target.closest('button[data-mp-act]');
        if (!btn) return;
        const id = btn.dataset.id;
        const act = btn.dataset.mpAct;
        const item = allModelPresets.find((p) => p.providerId === id);
        if (!item) return;

        if (act === 'edit') {
          openModelPresetForm(item);
          return;
        }
        if (act === 'toggle') {
          btn.disabled = true;
          try {
            const res = await fetch('/user-api/admin/model-presets/' + encodeURIComponent(id), {
              method: 'PATCH',
              credentials: 'same-origin',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ enabled: !item.enabled }),
            });
            const body = await res.json();
            if (!res.ok) {
              showNotice(body.error || '更新预设状态失败', true);
            } else {
              showNotice('已' + (body.preset.enabled ? '启用' : '停用') + '国内预设「' + item.name + '」。');
              await loadModelPresets();
            }
          } catch (err) {
            showNotice('请求失败：' + err.message, true);
          } finally {
            btn.disabled = false;
          }
        }
      });

      searchInputEl.addEventListener('input', renderRows);
      filterPillsEl.addEventListener('click', (e) => {
        const pill = e.target.closest('button[data-filter]');
        if (!pill) return;
        currentFilter = pill.dataset.filter;
        for (const el of filterPillsEl.querySelectorAll('button[data-filter]')) {
          el.classList.toggle('is-active', el === pill);
        }
        renderRows();
      });

      rowsEl.addEventListener('click', async (e) => {
        const btn = e.target.closest('button[data-act]');
        if (!btn) return;
        const id = btn.dataset.id;
        const act = btn.dataset.act;

        if (act === 'adjust-credits') {
          const uname = btn.dataset.username || id;
          const rawDelta = window.prompt('请输入要为用户「' + uname + '」调整的积分数量（正数为增加，负数为扣减）：', '100');
          if (rawDelta === null) return;
          const delta = Number(rawDelta.trim());
          if (!Number.isInteger(delta) || delta === 0) {
            showNotice('积分调整值必须为非零整数', true);
            return;
          }
          const note = window.prompt('调整备注（可选）：', delta > 0 ? '活动赠送积分' : '人工扣减积分');
          if (note === null) return;
          btn.disabled = true;
          try {
            const res = await fetch('/user-api/admin/users/' + encodeURIComponent(id) + '/credits', {
              method: 'POST',
              credentials: 'same-origin',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ delta, note: note.trim() || undefined }),
            });
            const body = await res.json();
            if (!res.ok) {
              showNotice(body.error || '调整积分失败', true);
            } else {
              showNotice('已为用户 ' + body.user.username + ' 调整积分（当前余额 ' + body.creditBalance + '）。');
              await loadUsers();
            }
          } catch (err) {
            showNotice('请求失败：' + err.message, true);
          } finally {
            btn.disabled = false;
          }
          return;
        }

        if (act === 'reset-pwd') {
          const uname = btn.dataset.username || id;
          if (!window.confirm('确定要重置用户「' + uname + '」的密码吗？系统将生成新的 12 位随机临时密码。')) {
            return;
          }
          btn.disabled = true;
          try {
            const res = await fetch('/user-api/admin/users/' + encodeURIComponent(id) + '/reset-password', {
              method: 'POST',
              credentials: 'same-origin',
              headers: { 'Content-Type': 'application/json' },
              body: '{}',
            });
            const body = await res.json();
            if (!res.ok) {
              showNotice(body.error || '重置密码失败', true);
            } else {
              latestTempPassword = body.temporaryPassword || '';
              tempPwdTitleEl.textContent = '已重置用户「' + body.user.username + '」的密码';
              tempPwdCodeEl.textContent = latestTempPassword;
              tempPwdBannerEl.style.display = 'flex';
              showNotice('已为用户 ' + body.user.username + ' 生成新临时密码。');
            }
          } catch (err) {
            showNotice('请求失败：' + err.message, true);
          } finally {
            btn.disabled = false;
          }
          return;
        }

        let payload = {};
        if (act === 'apply-tier') {
          const picker = btn.closest('.inline-tier-picker');
          const tierVal = picker ? picker.querySelector('[data-tier-select]').value : 'free';
          const durVal = picker ? picker.querySelector('[data-dur-select]').value : '30d';
          let tierExpiresAt = null;
          if (tierVal !== 'free') {
            if (durVal === '30d') tierExpiresAt = Date.now() + THIRTY_DAYS_MS;
            else if (durVal === '365d') tierExpiresAt = Date.now() + ONE_YEAR_MS;
            else tierExpiresAt = null;
          }
          payload = { tier: tierVal, tierExpiresAt };
        } else if (act === 'std30') {
          payload = { tier: 'standard', tierExpiresAt: Date.now() + THIRTY_DAYS_MS };
        } else if (act === 'pro30') {
          payload = { tier: 'pro', tierExpiresAt: Date.now() + THIRTY_DAYS_MS };
        } else if (act === 'intForever') {
          payload = { tier: 'internal', tierExpiresAt: null };
        } else if (act === 'free') {
          payload = { tier: 'free', tierExpiresAt: null };
        } else if (act === 'toggle') {
          payload = { disabled: btn.dataset.disabled !== '1' };
        }

        btn.disabled = true;
        try {
          const res = await fetch('/user-api/admin/users/' + encodeURIComponent(id), {
            method: 'PATCH',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          const body = await res.json();
          if (!res.ok) {
            showNotice(body.error || '操作失败', true);
          } else {
            showNotice('已更新用户 ' + body.user.username + '（当前可用积分 ' + (body.user.creditBalance ?? 0) + '）。');
            await refreshAll();
          }
        } catch (err) {
          showNotice('请求失败：' + err.message, true);
        } finally {
          btn.disabled = false;
        }
      });

      document.getElementById('toggleAdminPwdBtn').addEventListener('click', () => {
        const visible = adminPwdPanelEl.style.display !== 'none';
        adminPwdPanelEl.style.display = visible ? 'none' : 'block';
      });
      document.getElementById('closeAdminPwdBtn').addEventListener('click', () => {
        adminPwdPanelEl.style.display = 'none';
      });
      adminPwdFormEl.addEventListener('submit', async (e) => {
        e.preventDefault();
        const cur = document.getElementById('adminCurPwd').value;
        const next = document.getElementById('adminNewPwd').value;
        const confirmVal = document.getElementById('adminConfirmPwd').value;
        if (next.length < 8) {
          showNotice('新密码长度至少为 8 位', true);
          return;
        }
        if (next !== confirmVal) {
          showNotice('两次输入的新密码不一致', true);
          return;
        }
        const submitBtn = document.getElementById('adminPwdSubmitBtn');
        submitBtn.disabled = true;
        try {
          const res = await fetch('/user-api/me/password', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ currentPassword: cur, newPassword: next }),
          });
          const body = await res.json();
          if (!res.ok) {
            showNotice(body.error || '修改密码失败', true);
            return;
          }
          adminPwdFormEl.reset();
          adminPwdPanelEl.style.display = 'none';
          showNotice('管理员密码已更新，下次请使用新密码登录。');
        } catch (err) {
          showNotice('网络异常：' + err.message, true);
        } finally {
          submitBtn.disabled = false;
        }
      });

      document.getElementById('copyTempPwdBtn').addEventListener('click', async () => {
        if (!latestTempPassword) return;
        try {
          await navigator.clipboard.writeText(latestTempPassword);
          showNotice('临时密码已复制到剪贴板。');
        } catch {
          showNotice('浏览器未授予剪贴板权限，请手动复制页面上的临时密码。', true);
        }
      });
      document.getElementById('closeTempPwdBtn').addEventListener('click', () => {
        tempPwdBannerEl.style.display = 'none';
      });

      document.getElementById('mailSettingsForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const saveBtn = document.getElementById('saveMailBtn');
        const keyVal = resendApiKeyInputEl.value.trim();
        const fromVal = mailFromInputEl.value.trim();
        const payload = { mailFrom: fromVal };
        if (keyVal) {
          payload.resendApiKey = keyVal;
        }
        saveBtn.disabled = true;
        try {
          const res = await fetch('/user-api/admin/settings', {
            method: 'PATCH',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          const body = await res.json();
          if (!res.ok) {
            showNotice(body.error || '保存邮件配置失败', true);
            return;
          }
          resendApiKeyInputEl.value = '';
          renderMailState(body);
          showNotice(
            body.emailResetEnabled
              ? 'Resend 发信配置已保存并立即生效，建议立刻发一封测试邮件确认送达。'
              : '发件人地址已更新（当前未配置 API Key，邮箱找回暂未开启）。'
          );
        } catch (err) {
          showNotice('网络异常：' + err.message, true);
        } finally {
          saveBtn.disabled = false;
        }
      });

      clearMailKeyBtnEl.addEventListener('click', async () => {
        if (!window.confirm('确定清空已保存的 Resend API Key 吗？清空后前端将暂停邮箱自助找回密码。')) {
          return;
        }
        clearMailKeyBtnEl.disabled = true;
        try {
          const res = await fetch('/user-api/admin/settings', {
            method: 'PATCH',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ resendApiKey: '' }),
          });
          const body = await res.json();
          if (!res.ok) {
            showNotice(body.error || '清空失败', true);
            return;
          }
          resendApiKeyInputEl.value = '';
          renderMailState(body);
          showNotice('已清空数据库保存的 Resend API Key。');
        } catch (err) {
          showNotice('网络异常：' + err.message, true);
        } finally {
          clearMailKeyBtnEl.disabled = false;
        }
      });

      sendTestMailBtnEl.addEventListener('click', async () => {
        const to = testMailToInputEl.value.trim();
        if (!to) {
          showNotice('请先输入测试收件邮箱地址', true);
          return;
        }
        sendTestMailBtnEl.disabled = true;
        try {
          const res = await fetch('/user-api/admin/test-email', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ to }),
          });
          const body = await res.json();
          if (!res.ok) {
            showNotice(body.error || '测试邮件发送失败', true);
            return;
          }
          showNotice('测试邮件已发往 ' + body.to + '，请检查收件箱（或垃圾箱）。');
        } catch (err) {
          showNotice('网络异常：' + err.message, true);
        } finally {
          sendTestMailBtnEl.disabled = false;
        }
      });

      toggleAnnouncementFormBtnEl.addEventListener('click', () => {
        const isOpen = announcementFormWrapEl.style.display !== 'none';
        if (isOpen) {
          closeAnnouncementForm();
        } else {
          openAnnouncementForm(null);
        }
      });

      cancelAnnouncementBtnEl.addEventListener('click', closeAnnouncementForm);

      announcementFormEl.addEventListener('submit', async (e) => {
        e.preventDefault();
        const payload = {
          type: annTypeEl.value,
          title: annTitleEl.value.trim(),
          content: annContentEl.value.trim(),
          linkUrl: annLinkUrlEl.value.trim() || null,
          linkText: annLinkTextEl.value.trim() || null,
          isActive: annIsActiveEl.checked,
          isPinned: annIsPinnedEl.checked,
          expiresAt: resolveExpiryTimestamp(annExpiryEl.value),
        };
        if (!payload.title || !payload.content) {
          showNotice('请填写公告标题和正文内容', true);
          return;
        }
        saveAnnouncementBtnEl.disabled = true;
        try {
          const isEdit = Boolean(editingAnnouncementId);
          const endpoint = isEdit
            ? '/user-api/admin/announcements/' + encodeURIComponent(editingAnnouncementId)
            : '/user-api/admin/announcements';
          const res = await fetch(endpoint, {
            method: isEdit ? 'PATCH' : 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          const body = await res.json();
          if (!res.ok) {
            showNotice(body.error || '保存通知失败', true);
            return;
          }
          closeAnnouncementForm();
          showNotice(isEdit ? '通知已更新。' : '新通知已保存。');
          await loadAnnouncements();
        } catch (err) {
          showNotice('网络异常：' + err.message, true);
        } finally {
          saveAnnouncementBtnEl.disabled = false;
        }
      });

      announcementRowsEl.addEventListener('click', async (e) => {
        const btn = e.target.closest('button[data-ann-act]');
        if (!btn) return;
        const id = btn.dataset.id;
        const act = btn.dataset.annAct;
        const item = allAnnouncements.find((a) => a.id === id);
        if (!item) return;

        if (act === 'comments') {
          await loadAnnouncementComments(item.id, item.title);
          return;
        }

        if (act === 'edit') {
          openAnnouncementForm(item);
          return;
        }

        if (act === 'delete') {
          if (!window.confirm('确定要删除通知「' + item.title + '」吗？删除后无法恢复。')) {
            return;
          }
          btn.disabled = true;
          try {
            const res = await fetch('/user-api/admin/announcements/' + encodeURIComponent(id), {
              method: 'DELETE',
              credentials: 'same-origin',
            });
            const body = await res.json();
            if (!res.ok) {
              showNotice(body.error || '删除失败', true);
            } else {
              if (editingAnnouncementId === id) {
                closeAnnouncementForm();
              }
              if (activeCommentsAnnouncementId === id) {
                closeAnnouncementComments();
              }
              showNotice('已删除通知「' + item.title + '」。');
              await loadAnnouncements();
            }
          } catch (err) {
            showNotice('请求失败：' + err.message, true);
          } finally {
            btn.disabled = false;
          }
          return;
        }

        if (act === 'send-email') {
          if (!announcementEmailEnabled) {
            showNotice('请先在上方配置并保存 Resend 发信通道。', true);
            return;
          }
          if (emailableUsersCount <= 0) {
            showNotice('当前没有已绑定邮箱的活跃用户可推送。', true);
            return;
          }
          if (
            !window.confirm(
              '确定通过 Resend 向当前 ' +
                emailableUsersCount +
                ' 位已绑定邮箱的活跃用户推送通知「' +
                item.title +
                '」吗？'
            )
          ) {
            return;
          }
          btn.disabled = true;
          try {
            const res = await fetch(
              '/user-api/admin/announcements/' + encodeURIComponent(id) + '/send-email',
              {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: '{}',
              }
            );
            const body = await res.json();
            if (!res.ok) {
              showNotice(body.error || '邮件推送失败', true);
            } else {
              showNotice(
                '邮件推送完成：成功 ' +
                  body.sent +
                  ' 封' +
                  (body.failed ? '，失败 ' + body.failed + ' 封' : '') +
                  '（共 ' +
                  body.total +
                  ' 人）。'
              );
              await loadAnnouncements();
            }
          } catch (err) {
            showNotice('请求失败：' + err.message, true);
          } finally {
            btn.disabled = false;
          }
          return;
        }

        let patch = null;
        if (act === 'toggle-active') {
          patch = { isActive: !item.isActive };
        } else if (act === 'toggle-pin') {
          patch = { isPinned: !item.isPinned };
        }
        if (!patch) return;

        btn.disabled = true;
        try {
          const res = await fetch('/user-api/admin/announcements/' + encodeURIComponent(id), {
            method: 'PATCH',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(patch),
          });
          const body = await res.json();
          if (!res.ok) {
            showNotice(body.error || '更新通知状态失败', true);
          } else {
            showNotice('已更新通知「' + body.announcement.title + '」。');
            await loadAnnouncements();
          }
        } catch (err) {
          showNotice('请求失败：' + err.message, true);
        } finally {
          btn.disabled = false;
        }
      });

      refreshAnnCommentsBtnEl.addEventListener('click', () => {
        if (!activeCommentsAnnouncementId) return;
        loadAnnouncementComments(activeCommentsAnnouncementId, activeCommentsAnnouncementTitle);
      });

      closeAnnCommentsBtnEl.addEventListener('click', closeAnnouncementComments);

      annCommentsListEl.addEventListener('click', async (e) => {
        const btn = e.target.closest('button[data-comment-del]');
        if (!btn || !activeCommentsAnnouncementId) return;
        const commentId = btn.dataset.commentId;
        const commentUser = btn.dataset.commentUser || '该用户';
        if (!commentId) return;
        if (!window.confirm('确定要删除用户「' + commentUser + '」的这条评论吗？删除后无法恢复。')) {
          return;
        }
        btn.disabled = true;
        try {
          const res = await fetch(
            '/user-api/announcements/' +
              encodeURIComponent(activeCommentsAnnouncementId) +
              '/comments/' +
              encodeURIComponent(commentId),
            {
              method: 'DELETE',
              credentials: 'same-origin',
            }
          );
          const body = await res.json();
          if (!res.ok) {
            showNotice(body.error || '删除评论失败', true);
          } else {
            showNotice('已删除用户「' + commentUser + '」的评论。');
            await Promise.all([
              loadAnnouncementComments(activeCommentsAnnouncementId, activeCommentsAnnouncementTitle),
              loadAnnouncements(),
            ]);
          }
        } catch (err) {
          showNotice('删除评论异常：' + err.message, true);
        } finally {
          btn.disabled = false;
        }
      });

      function renderXxdMinTier(tier) {
        const safeTier = Object.prototype.hasOwnProperty.call(XXD_TIER_LABELS, tier) ? tier : 'free';
        currentXxdMinTier = safeTier;
        if (xxdMinTierSelectEl) {
          xxdMinTierSelectEl.value = safeTier;
        }
        if (xxdAccessBadgeEl) {
          xxdAccessBadgeEl.textContent = '当前门槛：' + XXD_TIER_LABELS[safeTier];
        }
      }

      async function loadXxdStats() {
        try {
          const res = await fetch('/user-api/admin/xxd/stats', { credentials: 'same-origin' });
          if (!res.ok) return;
          const body = await res.json();
          if (xxdStatSkillsEl) xxdStatSkillsEl.textContent = String(body.skillCount ?? 0);
          if (xxdStatPromptsEl) xxdStatPromptsEl.textContent = String(body.promptCount ?? 0);
          if (xxdStatMediaEl) xxdStatMediaEl.textContent = String(body.mediaCount ?? 0);
          if (body.minTier) renderXxdMinTier(body.minTier);
        } catch {
          // ignore transient stats error
        }
      }

      function setXxdProgress(text, isError = false) {
        if (!xxdImportProgressEl) return;
        xxdImportProgressEl.textContent = text;
        xxdImportProgressEl.className = isError
          ? 'xxd-import-progress xxd-import-error'
          : 'xxd-import-progress muted';
        xxdImportProgressEl.style.display = 'block';
      }

      xxdTierFormEl.addEventListener('submit', async (e) => {
        e.preventDefault();
        const nextTier = xxdMinTierSelectEl.value;
        saveXxdMinTierBtnEl.disabled = true;
        try {
          const res = await fetch('/user-api/admin/settings', {
            method: 'PATCH',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ xxdMinTier: nextTier }),
          });
          const body = await res.json();
          if (!res.ok) {
            showNotice(body.error || '保存授权库门槛失败', true);
            return;
          }
          renderXxdMinTier(body.xxdMinTier || nextTier);
          showNotice('已更新小小东授权库最低会员等级：' + (XXD_TIER_LABELS[body.xxdMinTier || nextTier] || nextTier) + '。');
        } catch (err) {
          showNotice('网络异常：' + err.message, true);
        } finally {
          saveXxdMinTierBtnEl.disabled = false;
        }
      });

      xxdImportBtnEl.addEventListener('click', async () => {
        const file = xxdImportFileInputEl.files && xxdImportFileInputEl.files[0];
        if (!file) {
          showNotice('请先选择一个 JSON 批次导入文件', true);
          return;
        }
        xxdImportBtnEl.disabled = true;
        xxdImportFileInputEl.disabled = true;
        try {
          setXxdProgress('正在读取并解析 JSON 文件：' + file.name + ' ...');
          const rawText = await file.text();
          let parsed;
          try {
            parsed = JSON.parse(rawText);
          } catch {
            setXxdProgress('JSON 文件格式无效，无法解析。', true);
            showNotice('所选文件不是合法的 JSON 格式', true);
            return;
          }
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            setXxdProgress('JSON 根节点必须为对象（包含 prompts / skills / media）。', true);
            showNotice('JSON 根节点必须为对象', true);
            return;
          }
          const mediaList = Array.isArray(parsed.media) ? parsed.media : [];
          const skillsList = Array.isArray(parsed.skills) ? parsed.skills : [];
          const promptsList = Array.isArray(parsed.prompts) ? parsed.prompts : [];
          if (!mediaList.length && !skillsList.length && !promptsList.length) {
            setXxdProgress('文件中未发现可导入的 skills、prompts 或 media 数据。', true);
            showNotice('文件中没有可导入的数据', true);
            return;
          }

          const chunks = [];
          const MEDIA_CHUNK_SIZE = 20;
          const ITEM_CHUNK_SIZE = 200;
          for (let i = 0; i < mediaList.length; i += MEDIA_CHUNK_SIZE) {
            const slice = mediaList.slice(i, i + MEDIA_CHUNK_SIZE);
            chunks.push({
              label: '样张图 ' + (i + 1) + '-' + (i + slice.length),
              payload: { media: slice },
            });
          }
          for (let i = 0; i < skillsList.length; i += ITEM_CHUNK_SIZE) {
            const slice = skillsList.slice(i, i + ITEM_CHUNK_SIZE);
            chunks.push({
              label: 'SKILL ' + (i + 1) + '-' + (i + slice.length),
              payload: { skills: slice },
            });
          }
          for (let i = 0; i < promptsList.length; i += ITEM_CHUNK_SIZE) {
            const slice = promptsList.slice(i, i + ITEM_CHUNK_SIZE);
            chunks.push({
              label: '提示词 ' + (i + 1) + '-' + (i + slice.length),
              payload: { prompts: slice },
            });
          }

          let totalSkillsUpserted = 0;
          let totalPromptsUpserted = 0;
          let totalMediaSaved = 0;
          let latestTotalSkills = 0;
          let latestTotalPrompts = 0;

          for (let idx = 0; idx < chunks.length; idx += 1) {
            const chunk = chunks[idx];
            setXxdProgress(
              '正在导入第 ' + (idx + 1) + ' / ' + chunks.length + ' 批（' + chunk.label + '）...'
            );
            const res = await fetch('/user-api/admin/xxd/import', {
              method: 'POST',
              credentials: 'same-origin',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(chunk.payload),
            });
            const body = await res.json();
            if (!res.ok) {
              const errMsg = body.error || ('第 ' + (idx + 1) + ' 批导入失败（HTTP ' + res.status + '）');
              setXxdProgress('第 ' + (idx + 1) + ' / ' + chunks.length + ' 批失败：' + errMsg, true);
              showNotice(errMsg, true);
              await loadXxdStats();
              return;
            }
            totalSkillsUpserted += Number(body.skillsUpserted || 0);
            totalPromptsUpserted += Number(body.promptsUpserted || 0);
            totalMediaSaved += Number(body.mediaSaved || 0);
            latestTotalSkills = Number(body.totalSkills || 0);
            latestTotalPrompts = Number(body.totalPrompts || 0);
          }

          const summary =
            '导入完成：本次写入 SKILL ' +
            totalSkillsUpserted +
            ' 条、视觉提示词 ' +
            totalPromptsUpserted +
            ' 条、样张图 ' +
            totalMediaSaved +
            ' 张（当前库内总计：SKILL ' +
            latestTotalSkills +
            ' 条 / 提示词 ' +
            latestTotalPrompts +
            ' 条）。';
          setXxdProgress(summary);
          xxdImportFileInputEl.value = '';
          showNotice(summary);
          await loadXxdStats();
        } catch (err) {
          setXxdProgress('导入异常：' + err.message, true);
          showNotice('导入异常：' + err.message, true);
        } finally {
          xxdImportBtnEl.disabled = false;
          xxdImportFileInputEl.disabled = false;
        }
      });

      async function refreshAll() {
        await Promise.all([
          loadUsers(),
          loadPlatformModels(),
          loadModelPresets(),
          loadAnnouncements(),
          loadXxdStats(),
        ]);
      }

      document.getElementById('refreshBtn').addEventListener('click', refreshAll);
      document.getElementById('logoutBtn').addEventListener('click', async () => {
        await fetch('/user-api/logout', { method: 'POST', credentials: 'same-origin' });
        location.reload();
      });

      refreshAll();
    </script>`
      : `
    <div class="login-wrap">
      <section class="login-card">
        <div class="login-brand">
          ${BRAND_LOGO_SVG}
          <div>
            <div class="login-eyebrow">高词 · GoPrmpt</div>
            <h1>用户与会员管理后台</h1>
          </div>
        </div>
        <p class="muted">${
          authenticated
            ? `当前账号（${escapeHtml(username)}）不是管理员，请切换管理员账号登录。`
            : '请使用管理员账号登录，以控制会员总开关、月度积分、平台模型池与用户等级。'
        }</p>
        <div id="loginNotice" class="notice" style="display:none"></div>
        <form id="loginForm">
          <label>管理员用户名
            <input id="username" name="username" autocomplete="username" required />
          </label>
          <label>密码
            <input id="password" name="password" type="password" autocomplete="current-password" required />
          </label>
          <button type="submit" class="btn btn-primary" style="width:100%;height:40px;margin-top:6px;">登录管理后台</button>
        </form>
        ${
          mailEnabledFlag
            ? `
        <div class="login-reset-toggle">
          <button id="toggleResetBtn" type="button" class="link-btn">忘记密码？用绑定邮箱重置</button>
        </div>
        <form id="resetForm" style="display:none;margin-top:12px;padding-top:12px;border-top:1px solid var(--border);">
          <label>已绑定的管理员邮箱
            <input id="resetEmail" type="email" autocomplete="email" placeholder="name@example.com" required />
          </label>
          <div class="reset-code-row">
            <input id="resetCode" type="text" inputmode="numeric" maxlength="6" placeholder="6 位验证码" />
            <button id="sendResetCodeBtn" type="button" class="btn btn-sm">发送验证码</button>
          </div>
          <label>新密码（至少 8 位）
            <input id="resetNewPwd" type="password" autocomplete="new-password" minlength="8" required />
          </label>
          <button id="confirmResetBtn" type="submit" class="btn btn-primary" style="width:100%;height:38px;">确认重置密码</button>
        </form>`
            : ''
        }
        <div class="login-footer">
          <a href="/">← 返回高词工作台</a>
        </div>
      </section>
    </div>
    <script${scriptNonceAttr}>
      const form = document.getElementById('loginForm');
      const notice = document.getElementById('loginNotice');
      function showLoginNotice(msg, isError) {
        notice.textContent = msg;
        notice.className = isError ? 'notice notice-error' : 'notice notice-ok';
        notice.style.display = 'block';
      }
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        notice.style.display = 'none';
        const username = document.getElementById('username').value.trim();
        const password = document.getElementById('password').value;
        try {
          const res = await fetch('/user-api/login', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password }),
          });
          const body = await res.json();
          if (!res.ok) {
            showLoginNotice(body.error || '登录失败', true);
            return;
          }
          if (body.user?.role !== 'admin') {
            showLoginNotice('该账号没有管理员权限', true);
            return;
          }
          location.reload();
        } catch (err) {
          showLoginNotice('网络异常：' + err.message, true);
        }
      });

      const toggleResetBtn = document.getElementById('toggleResetBtn');
      const resetForm = document.getElementById('resetForm');
      if (toggleResetBtn && resetForm) {
        toggleResetBtn.addEventListener('click', () => {
          const open = resetForm.style.display !== 'none';
          resetForm.style.display = open ? 'none' : 'block';
          toggleResetBtn.textContent = open ? '忘记密码？用绑定邮箱重置' : '收起邮箱重置';
        });
        const sendCodeBtn = document.getElementById('sendResetCodeBtn');
        sendCodeBtn.addEventListener('click', async () => {
          const email = document.getElementById('resetEmail').value.trim();
          if (!email) {
            showLoginNotice('请输入已绑定的邮箱地址', true);
            return;
          }
          sendCodeBtn.disabled = true;
          try {
            const res = await fetch('/user-api/password-reset/request', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ email }),
            });
            const body = await res.json();
            if (!res.ok) {
              showLoginNotice(body.error || '发送失败', true);
            } else {
              showLoginNotice(body.message || '验证码已发送，请查收邮件。', false);
            }
          } catch (err) {
            showLoginNotice('网络异常：' + err.message, true);
          } finally {
            sendCodeBtn.disabled = false;
          }
        });
        resetForm.addEventListener('submit', async (e) => {
          e.preventDefault();
          const email = document.getElementById('resetEmail').value.trim();
          const code = document.getElementById('resetCode').value.trim();
          const newPassword = document.getElementById('resetNewPwd').value;
          const submitBtn = document.getElementById('confirmResetBtn');
          submitBtn.disabled = true;
          try {
            const res = await fetch('/user-api/password-reset/confirm', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ email, code, newPassword }),
            });
            const body = await res.json();
            if (!res.ok) {
              showLoginNotice(body.error || '重置失败', true);
              return;
            }
            resetForm.reset();
            resetForm.style.display = 'none';
            toggleResetBtn.textContent = '忘记密码？用绑定邮箱重置';
            showLoginNotice('密码已重置，请使用新密码登录。', false);
          } catch (err) {
            showLoginNotice('网络异常：' + err.message, true);
          } finally {
            submitBtn.disabled = false;
          }
        });
      }
    </script>`;

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <link rel="icon" type="image/png" sizes="192x192" href="/pwa/icon-192.png?v=goprmpt2" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg?v=goprmpt2" />
  <meta name="theme-color" content="#0F766E" />
  <title>${title}</title>
  <style>
    :root {
      --bg: #FAF9F5;
      --chrome: #F3F1EA;
      --surface: #FFFFFF;
      --border: rgba(24, 24, 27, 0.09);
      --border-strong: rgba(15, 118, 110, 0.34);
      --ink: #18181B;
      --muted: #52525B;
      --subtle: #71717A;
      --accent: #0F766E;
      --accent-hover: #0D9488;
      --accent-soft: rgba(15, 118, 110, 0.11);
      --copper: #D96B43;
      --copper-soft: rgba(217, 107, 67, 0.13);
      --danger: #B91C1C;
      --danger-soft: #FEE2E2;
      --ok: #0F766E;
      --ok-soft: #CCFBF1;
      font-family: 'Inter', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', -apple-system, BlinkMacSystemFont, sans-serif;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px clamp(16px, 3vw, 36px) 48px;
      background: var(--bg);
      color: var(--ink);
      -webkit-font-smoothing: antialiased;
    }
    .shell { max-width: 1280px; margin: 0 auto; display: flex; flex-direction: column; gap: 16px; }
    .topbar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
      flex-wrap: wrap;
      padding: 16px 20px;
      background: var(--chrome);
      border: 1px solid var(--border);
      border-radius: 16px;
    }
    .brand-group { display: flex; align-items: center; gap: 12px; }
    .brand-mark { flex-shrink: 0; display: inline-flex; }
    h1 { margin: 0 0 4px; font-size: 19px; font-weight: 700; letter-spacing: -0.02em; }
    h2 { margin: 0 0 4px; font-size: 16px; font-weight: 650; letter-spacing: -0.01em; }
    p { margin: 0; font-size: 13px; line-height: 1.55; }
    .meta { font-size: 13px; color: var(--muted); display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .actions { display: flex; gap: 8px; flex-wrap: wrap; }
    .card, .login-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 20px;
      box-shadow: 0 1px 2px rgba(24,24,27,0.03), 0 10px 26px -16px rgba(24,24,27,0.12);
    }
    .switch-card {
      display: flex;
      flex-direction: column;
      gap: 16px;
      border-color: var(--border-strong);
      background: linear-gradient(135deg, #FFFFFF 0%, #F7F5EE 100%);
    }
    .switch-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 20px;
      flex-wrap: wrap;
    }
    .switch-info { max-width: 740px; }
    .switch-eyebrow {
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.06em;
      color: var(--accent);
      margin-bottom: 4px;
    }
    .switch-controls { display: flex; align-items: center; gap: 14px; }
    .switch-status-block { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; }
    .toggle-switch {
      position: relative;
      width: 56px;
      height: 32px;
      border-radius: 999px;
      border: 1px solid rgba(24, 24, 27, 0.16);
      background: #E4E2D8;
      cursor: pointer;
      padding: 0;
      transition: background-color 180ms ease, border-color 180ms ease;
    }
    .toggle-switch.is-on {
      background: var(--accent);
      border-color: var(--accent);
    }
    .toggle-switch:disabled { opacity: 0.6; cursor: wait; }
    .toggle-thumb {
      position: absolute;
      top: 3px;
      left: 3px;
      width: 24px;
      height: 24px;
      border-radius: 50%;
      background: #FFFFFF;
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.16);
      transition: transform 180ms ease;
    }
    .toggle-switch.is-on .toggle-thumb { transform: translateX(24px); }

    .credits-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr)) auto;
      gap: 12px;
      align-items: end;
      padding-top: 14px;
      border-top: 1px solid var(--border);
    }
    .credits-grid label { margin: 0; }
    .credits-submit { display: flex; align-items: flex-end; }
    @media (max-width: 900px) {
      .credits-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }

    .grid-3 {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 12px;
      align-items: end;
    }
    .grid-2 {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
      align-items: start;
    }
    .stack-fields { display: flex; flex-direction: column; gap: 8px; }
    @media (max-width: 900px) {
      .grid-3, .grid-2 { grid-template-columns: 1fr; }
    }

    .stats-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
    }
    @media (max-width: 860px) {
      .stats-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    .stat-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 16px;
    }
    .stat-label { font-size: 12px; color: var(--muted); font-weight: 500; }
    .stat-value { font-size: 24px; font-weight: 700; margin: 6px 0 4px; letter-spacing: -0.02em; }
    .stat-accent { color: var(--accent); }
    .stat-sub { font-size: 12px; color: var(--subtle); }

    .card-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 16px;
      flex-wrap: wrap;
      margin-bottom: 16px;
    }
    .filter-bar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .search-input {
      width: 210px;
      padding: 7px 11px;
      border: 1px solid var(--border);
      border-radius: 10px;
      background: var(--bg);
      color: var(--ink);
      font-size: 13px;
      outline: none;
    }
    .search-input:focus { border-color: var(--accent); background: #FFFFFF; }
    .filter-pills { display: flex; gap: 6px; flex-wrap: wrap; }
    .pill {
      padding: 6px 11px;
      border-radius: 999px;
      border: 1px solid var(--border);
      background: var(--bg);
      color: var(--muted);
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
    }
    .pill.is-active {
      background: var(--accent-soft);
      border-color: var(--border-strong);
      color: var(--accent);
      font-weight: 600;
    }

    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { text-align: left; padding: 11px 10px; border-bottom: 1px solid var(--border); vertical-align: middle; }
    th { font-weight: 600; color: var(--muted); white-space: nowrap; font-size: 12px; background: var(--bg); }
    tbody tr:hover { background: rgba(243, 241, 234, 0.45); }
    .sub { font-size: 11px; color: var(--subtle); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .muted { color: var(--muted); }
    .op-cell { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }

    .inline-tier-picker {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px;
      border-radius: 9px;
      background: var(--bg);
      border: 1px solid var(--border);
    }
    .mini-select {
      width: auto !important;
      margin-top: 0 !important;
      padding: 4px 6px !important;
      font-size: 12px !important;
      border-radius: 7px !important;
      background: #FFFFFF !important;
    }

    .param-chip {
      display: inline-block;
      margin: 1px 2px 1px 0;
      padding: 1px 6px;
      border-radius: 6px;
      background: var(--chrome);
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11px;
      color: var(--ink);
    }
    .preset-url-cell { max-width: 340px; word-break: break-all; }
    .preset-url-link {
      display: inline-block;
      margin-bottom: 4px;
      color: var(--accent);
      font-size: 12px;
      text-decoration: none;
    }
    .preset-url-link:hover { text-decoration: underline; }

    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      padding: 7px 13px;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--ink);
      border-radius: 10px;
      cursor: pointer;
      font-size: 13px;
      font-weight: 500;
      text-decoration: none;
      transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;
    }
    .btn:hover:not(:disabled) { background: var(--chrome); border-color: rgba(24, 24, 27, 0.18); }
    .btn:active:not(:disabled) { background: #E9E6DC; transform: translateY(0.5px); }
    .btn:disabled { opacity: 0.55; cursor: not-allowed; }
    .btn-sm { padding: 5px 10px; font-size: 12px; border-radius: 8px; }
    .btn-primary { background: var(--accent); border-color: var(--accent); color: #FAF9F5; }
    .btn-primary:hover:not(:disabled) { background: var(--accent-hover); border-color: var(--accent-hover); color: #FAF9F5; }
    .btn-danger { border-color: rgba(185, 28, 28, 0.32); color: var(--danger); }
    .btn-danger:hover:not(:disabled) { background: var(--danger-soft); border-color: var(--danger); }

    .badge { display: inline-block; padding: 3px 9px; border-radius: 999px; font-size: 12px; font-weight: 600; white-space: nowrap; }
    .badge-free { background: var(--chrome); color: var(--muted); }
    .badge-standard { background: #E0F2FE; color: #0369A1; }
    .badge-pro { background: var(--accent-soft); color: var(--accent); }
    .badge-internal { background: var(--copper-soft); color: #9A3412; }
    .badge-admin { background: var(--copper-soft); color: #9A3412; }
    .badge-neutral { background: #F4F4F5; color: var(--muted); }
    .badge-ok { background: var(--ok-soft); color: var(--ok); }
    .badge-danger { background: var(--danger-soft); color: var(--danger); }
    .badge-warn { background: #FEF3C7; color: #92400E; }
    .badge-pin { background: var(--copper-soft); color: #9A3412; }

    .notice { padding: 11px 14px; border-radius: 12px; font-size: 13px; font-weight: 500; }
    .notice-ok { background: var(--ok-soft); color: #115E59; border: 1px solid rgba(15, 118, 110, 0.25); }
    .notice-error { background: var(--danger-soft); color: #991B1B; border: 1px solid rgba(185, 28, 28, 0.25); }

    .admin-pwd-panel { background: #F7F5EE; border-color: var(--border-strong); }
    .inline-pwd-form {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr)) auto;
      gap: 12px;
      align-items: end;
    }
    .inline-pwd-form label { margin: 0; }
    .inline-pwd-submit { display: flex; align-items: flex-end; }
    @media (max-width: 820px) {
      .inline-pwd-form { grid-template-columns: 1fr; }
    }

    .temp-pwd-banner {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 14px;
      flex-wrap: wrap;
      padding: 14px 18px;
      border-radius: 14px;
      background: #FFF7ED;
      border: 1px solid rgba(217, 107, 67, 0.38);
      font-size: 13px;
    }
    .temp-pwd-code {
      display: inline-block;
      margin-left: 6px;
      padding: 3px 10px;
      border-radius: 8px;
      background: #FFFFFF;
      border: 1px solid rgba(217, 107, 67, 0.35);
      color: #9A3412;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 14px;
      font-weight: 700;
      letter-spacing: 0.04em;
    }

    .login-wrap { min-height: calc(100vh - 72px); display: flex; align-items: center; justify-content: center; }
    .login-card { width: 100%; max-width: 400px; padding: 28px; }
    .login-brand { display: flex; align-items: center; gap: 12px; margin-bottom: 14px; }
    .login-eyebrow { font-size: 12px; font-weight: 600; color: var(--accent); }
    label { display: block; margin: 14px 0; font-size: 13px; font-weight: 500; color: var(--ink); }
    input[type="text"], input[type="password"], input[type="url"], input[type="number"], input[type="email"]:not(.search-input), input:not([type]), select, textarea {
      width: 100%;
      margin-top: 6px;
      padding: 9px 12px;
      border: 1px solid var(--border);
      border-radius: 10px;
      font-size: 14px;
      font-family: inherit;
      background: var(--bg);
      color: var(--ink);
      outline: none;
    }
    textarea { resize: vertical; line-height: 1.55; }
    input:focus, select:focus, textarea:focus { border-color: var(--accent); background: #FFFFFF; }
    .announcements-head-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .announcement-form-wrap {
      margin-bottom: 16px;
      padding: 16px 18px;
      border-radius: 14px;
      background: #F7F5EE;
      border: 1px solid var(--border-strong);
    }
    .announcement-form-head {
      display: flex;
      align-items: baseline;
      gap: 10px;
      flex-wrap: wrap;
      margin-bottom: 12px;
      font-size: 13px;
    }
    .announcement-form label { margin: 0 0 12px; }
    .announcement-form-row {
      display: grid;
      grid-template-columns: 160px minmax(0, 1fr) 180px;
      gap: 12px;
      align-items: end;
    }
    .announcement-link-row { grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); }
    .announcement-form-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
      padding-top: 4px;
    }
    .announcement-checks { display: flex; gap: 18px; flex-wrap: wrap; align-items: center; }
    .announcement-form .check-label {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      margin: 0;
      cursor: pointer;
      user-select: none;
    }
    .check-label input[type="checkbox"] {
      width: 16px;
      height: 16px;
      margin: 0;
      accent-color: var(--accent);
    }
    .ann-type-cell { white-space: nowrap; }
    .ann-content-cell { min-width: 240px; max-width: 420px; }
    .ann-preview {
      margin-top: 4px;
      font-size: 12px;
      line-height: 1.55;
      color: var(--muted);
      white-space: pre-wrap;
      word-break: break-word;
    }
    .ann-link-preview { margin-top: 4px; font-size: 12px; }
    .ann-link-preview a { color: var(--accent); font-weight: 500; text-decoration: none; }
    .ann-link-preview a:hover { text-decoration: underline; }
    .ann-comments-panel { margin-top: 16px; margin-bottom: 0; }
    .ann-comments-list { display: flex; flex-direction: column; gap: 10px; }
    .ann-comment-item {
      padding: 12px 14px;
      border-radius: 12px;
      background: var(--surface);
      border: 1px solid var(--border);
    }
    .ann-comment-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
      margin-bottom: 6px;
    }
    .ann-comment-meta {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
      font-size: 13px;
    }
    .ann-comment-body {
      font-size: 13px;
      line-height: 1.6;
      color: var(--ink);
      white-space: pre-wrap;
      word-break: break-word;
    }
    .ann-comment-thumb {
      max-width: 140px;
      max-height: 100px;
      border-radius: 8px;
      border: 1px solid var(--border);
      margin-top: 6px;
      object-fit: cover;
      display: block;
    }
    @media (max-width: 900px) {
      .announcement-form-row, .announcement-link-row { grid-template-columns: 1fr; }
    }
    .login-footer { margin-top: 16px; text-align: center; font-size: 13px; }
    .login-footer a { color: var(--accent); text-decoration: none; font-weight: 500; }
    .login-footer a:hover { text-decoration: underline; }
    .login-reset-toggle { margin-top: 12px; text-align: center; }
    .link-btn { background: none; border: none; padding: 0; color: var(--accent); font-size: 13px; font-weight: 500; cursor: pointer; }
    .link-btn:hover { text-decoration: underline; }
    .reset-code-row { display: flex; gap: 8px; align-items: center; margin-top: 8px; }
    .reset-code-row input { margin-top: 0; flex: 1; }
    .mail-form-grid { display: grid; grid-template-columns: 1fr 1fr auto; gap: 12px; align-items: end; }
    .mail-form-grid label { margin: 0; }
    .mail-form-actions { display: flex; gap: 8px; align-items: flex-end; flex-wrap: wrap; }
    .mail-test-row { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--border); }
    .mail-guide { margin-top: 12px; font-size: 12px; line-height: 1.6; color: var(--muted); background: var(--bg); border: 1px solid var(--border); border-radius: 10px; padding: 10px 12px; }
    .mail-guide a { color: var(--accent); font-weight: 500; text-decoration: none; }
    .mail-guide a:hover { text-decoration: underline; }
    .mail-guide code { padding: 1px 5px; border-radius: 5px; background: var(--chrome); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; }
    .xxd-stats-row { margin-bottom: 14px; }
    .xxd-tier-row { display: grid; grid-template-columns: minmax(0, 320px) auto; gap: 12px; align-items: end; margin-bottom: 14px; }
    .xxd-tier-row label { margin: 0; }
    .xxd-import-box { margin-bottom: 0; }
    .xxd-import-controls { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
    .xxd-import-controls input[type="file"] { flex: 1; min-width: 220px; font-size: 13px; }
    .xxd-import-progress { margin-top: 10px; font-size: 12px; line-height: 1.5; }
    .xxd-import-error { color: var(--danger); font-weight: 500; }
    @media (max-width: 900px) {
      .mail-form-grid, .xxd-tier-row { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>${bodyContent}</body>
</html>`;
}
