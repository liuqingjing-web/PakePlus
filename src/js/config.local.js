/*
 * 本机私有配置：仅存于这台电脑，不会写进备份文件，也不要打进手机安装包。
 * 换电脑时在「设置 → AI 接口」里重新填即可。
 *
 * 注意：这里**故意不放 AI Key**。
 *   - 电脑端：Key 放在 app\keys.local.json（或环境变量 ARK_API_KEY），由 serve.ps1 转发时注入。
 *   - 手机端：Key 存在 Supabase Edge Function 的环境变量 ARK_API_KEY，前端只请求 cloudProxy。
 *   这样安装包被解包也拿不到 Key。
 */
window.HD_CONFIG = {
  city: '贵阳市',
  lat: 26.647,
  lon: 106.630,
  ai: {
    // 模型 ID 必须与火山方舟控制台里开通的一致（全小写）
    apiKey: '',
    model: 'doubao-seed-evolving',
    baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
    // 手机 APP 用：已部署的云端代理（设置页也能改）
    proxyUrl: 'https://dpuwzstyrrywobwdeubq.supabase.co/functions/v1/ark-chat'
  },
  // Supabase 云同步（MVP · 免费版）：留空则不启用；也可在「设置 → 云同步」里填
  supabase: {
    url: 'https://dpuwzstyrrywobwdeubq.supabase.co',
    // 新式 Publishable key（可公开，等价于旧的 anon public key）
    anonKey: 'sb_publishable_EaMClRTW---r4cEG6XPeaw_AuEhZQ5V'
  }
};
