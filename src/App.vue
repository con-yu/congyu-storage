<script setup lang="ts">
import { onLaunch } from "@dcloudio/uni-app";
import { useTheme } from "./composables/useTheme";
import { syncCloudData } from "./composables/useCloudSync";
import { refreshFunFactOnLaunch } from "./composables/useFunFact";

const { applyTabBar } = useTheme();

onLaunch(() => {
  applyTabBar();
  // 每次启动进入小程序刷新一条 AI 冷知识（未配置模型时走内置精选库）
  refreshFunFactOnLaunch();
  // 启动时静默登录并同步云端数据；未配置/未联网时自动保持本地模式，不阻塞界面
  syncCloudData().catch(() => {});
});
</script>

<style>
page {
  background-color: #f6f7f9;
}
</style>
