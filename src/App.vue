<script setup lang="ts">
import { onLaunch } from "@dcloudio/uni-app";
import { useTheme } from "./composables/useTheme";
import { syncCloudData } from "./composables/useCloudSync";

const { applyTabBar } = useTheme();

onLaunch(() => {
  applyTabBar();
  // 启动时静默登录并同步云端数据；未配置/未联网时自动保持本地模式，不阻塞界面
  syncCloudData().catch(() => {});
});
</script>

<style>
page {
  background-color: #f6f7f9;
}
</style>
