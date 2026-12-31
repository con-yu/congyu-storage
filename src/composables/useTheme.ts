import { computed, ref } from 'vue'
import type { ConfigProviderThemeVars } from '@wot-ui/ui'

interface PrimaryScale {
  1: string
  2: string
  3: string
  4: string
  5: string
  6: string
  7: string
  8: string
  9: string
  10: string
}

export interface ThemePreset {
  key: string
  name: string
  color: string
  scale: PrimaryScale
}

export const themePresets: ThemePreset[] = [
  {
    key: 'teal', name: '湖水青', color: '#0d9488',
    scale: { 1: '#f0fdfa', 2: '#c0eee8', 3: '#8dded4', 4: '#52cbbe', 5: '#14b8a6', 6: '#0d9488', 7: '#0f766e', 8: '#105e5c', 9: '#10474a', 10: '#10323b' }
  },
  {
    key: 'amber', name: '暖琥珀', color: '#d97706',
    scale: { 1: '#fff8eb', 2: '#fde4ba', 3: '#fad086', 4: '#f8b74a', 5: '#f59e0b', 6: '#d97706', 7: '#b45309', 8: '#8b4410', 9: '#623618', 10: '#3f291f' }
  },
  {
    key: 'mocha', name: '摩卡棕', color: '#925e3c',
    scale: { 1: '#f8f3ef', 2: '#e8d9cd', 3: '#d8bdaa', 4: '#c49d81', 5: '#b07b56', 6: '#925e3c', 7: '#754a2e', 8: '#5c3e2c', 9: '#43312a', 10: '#2d2629' }
  },
  {
    key: 'emerald', name: '松柏绿', color: '#059669',
    scale: { 1: '#ecfdf5', 2: '#bceedb', 3: '#89dec1', 4: '#4ecca1', 5: '#10b981', 6: '#059669', 7: '#047857', 8: '#07604b', 9: '#0a483f', 10: '#0d3334' }
  },
  {
    key: 'blue', name: '静谧蓝', color: '#2563eb',
    scale: { 1: '#eff6ff', 2: '#c7dcfd', 3: '#9ec2fb', 4: '#6da2f9', 5: '#3b82f6', 6: '#2563eb', 7: '#1d4ed8', 8: '#1a40ac', 9: '#173380', 10: '#142759' }
  },
  {
    key: 'violet', name: '鸢尾紫', color: '#7c3aed',
    scale: { 1: '#f5f3ff', 2: '#ded2fd', 3: '#c5affb', 4: '#a986f9', 5: '#8b5cf6', 6: '#7c3aed', 7: '#6d28d9', 8: '#5624ac', 9: '#3f2080', 10: '#2b1c59' }
  },
  {
    key: 'terracotta', name: '赤陶橘', color: '#cf553e',
    scale: { 1: '#fdf1ee', 2: '#f8d6cf', 3: '#f2bbaf', 4: '#eb9a8a', 5: '#e47863', 6: '#cf553e', 7: '#ab422e', 8: '#84382c', 9: '#5e2d2a', 10: '#3c2429' }
  },
  {
    key: 'ink', name: '暗夜墨黑', color: '#1f2937',
    scale: { 1: '#f3f4f6', 2: '#ced1d6', 3: '#a7acb4', 4: '#7a828c', 5: '#4b5563', 6: '#1f2937', 7: '#111827', 8: '#111827', 9: '#111827', 10: '#111827' }
  }
]

const STORAGE_KEY = 'app-theme-key'
const DEFAULT_THEME_KEY = 'teal'

const currentThemeKey = ref<string>(DEFAULT_THEME_KEY)
let initialized = false

const currentTheme = computed<ThemePreset>(() => {
  return themePresets.find((item) => item.key === currentThemeKey.value) || themePresets[0]
})

// Wot UI ConfigProvider 主题变量（驼峰键名会自动转为 --wot-primary-N）
const themeVars = computed<ConfigProviderThemeVars>(() => {
  const s = currentTheme.value.scale
  return {
    primary1: s[1],
    primary2: s[2],
    primary3: s[3],
    primary4: s[4],
    primary5: s[5],
    primary6: s[6],
    primary7: s[7],
    primary8: s[8],
    primary9: s[9],
    primary10: s[10]
  }
})

export function useTheme() {
  if (!initialized) {
    initialized = true
    const saved = uni.getStorageSync(STORAGE_KEY)
    if (typeof saved === 'string' && themePresets.some((item) => item.key === saved)) {
      currentThemeKey.value = saved
    }
  }

  // 同步原生底部 TabBar 选中文字色与选中态图标
  const applyTabBar = () => {
    const key = currentTheme.value.key
    uni.setTabBarStyle({ selectedColor: currentTheme.value.color })
    uni.setTabBarItem({ index: 0, selectedIconPath: `static/tabbar/tools-${key}.png` })
    uni.setTabBarItem({ index: 1, selectedIconPath: `static/tabbar/mine-${key}.png` })
  }

  const setTheme = (key: string) => {
    const target = themePresets.find((item) => item.key === key)
    if (!target) return
    currentThemeKey.value = key
    uni.setStorageSync(STORAGE_KEY, key)
    applyTabBar()
  }

  return {
    themePresets,
    currentThemeKey,
    currentTheme,
    themeVars,
    setTheme,
    applyTabBar
  }
}
