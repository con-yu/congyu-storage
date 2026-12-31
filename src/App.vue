<script setup lang="ts">
import { onLaunch } from "@dcloudio/uni-app";
import { useTheme } from "./composables/useTheme";

const { applyTabBar } = useTheme();

onLaunch(() => {
  applyTabBar();
});
</script>

<style>
page {
  background-color: #f6f7f9;
}
</style>
