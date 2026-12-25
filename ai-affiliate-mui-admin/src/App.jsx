import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  AppBar,
  BottomNavigation,
  BottomNavigationAction,
  Box,
  Button,
  Container,
  CssBaseline,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Paper,
  Snackbar,
  Stack,
  ThemeProvider,
  Toolbar,
  Tooltip,
  Typography,
  useMediaQuery,
} from "@mui/material";
import DashboardIcon from "@mui/icons-material/Dashboard";
import Inventory2Icon from "@mui/icons-material/Inventory2";
import TagIcon from "@mui/icons-material/Tag";
import AutoFixHighIcon from "@mui/icons-material/AutoFixHigh";
import VideoLibraryIcon from "@mui/icons-material/VideoLibrary";
import HistoryIcon from "@mui/icons-material/History";
import RefreshIcon from "@mui/icons-material/Refresh";
import DarkModeOutlinedIcon from "@mui/icons-material/DarkModeOutlined";
import LightModeOutlinedIcon from "@mui/icons-material/LightModeOutlined";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import MenuIcon from "@mui/icons-material/Menu";
import TuneOutlinedIcon from "@mui/icons-material/TuneOutlined";

import {
  createAppTheme,
  getSavedColorMode,
  LAMP_FADE_MS,
  saveColorMode,
  THEME_TRANSITION,
} from "./theme.js";
import { d1Api } from "./services/d1Api.js";
import DashboardTab from "./features/dashboard/DashboardTab.jsx";
import ProductsTab from "./features/products/ProductsTab.jsx";
import HashtagsTab from "./features/hashtags/HashtagsTab.jsx";
import PromptsTab from "./features/prompts/PromptsTab.jsx";
import VideosTab from "./features/videos/VideosTab.jsx";
import LogsTab from "./features/logs/LogsTab.jsx";
import AiConfigDialog from "./features/settings/AiConfigDialog.jsx";
import VersionsButton from "./features/settings/VersionsButton.jsx";

const DRAWER_EXPANDED_WIDTH = 224;
const DRAWER_COLLAPSED_WIDTH = 68;

const NAV_ITEMS = [
  { key: "dashboard", label: "Tổng quan", icon: <DashboardIcon fontSize="small" /> },
  { key: "products", label: "Sản phẩm", icon: <Inventory2Icon fontSize="small" /> },
  { key: "hashtags", label: "Hashtags", icon: <TagIcon fontSize="small" /> },
  { key: "prompts", label: "Prompts", icon: <AutoFixHighIcon fontSize="small" /> },
  { key: "videos", label: "Kịch bản & Video", icon: <VideoLibraryIcon fontSize="small" /> },
  { key: "logs", label: "Nhật ký đăng", icon: <HistoryIcon fontSize="small" /> },
];

function getVnDateKeyFromRaw(raw) {
  if (!raw) return null;
  const s = String(raw).trim();
  if (!s) return null;
  const normalized = s.includes("T") ? s : s.replace(" ", "T");
  const hasTz = /[zZ]|[+-]\d{2}:?\d{2}$/.test(normalized);
  const parsed = new Date(hasTz ? normalized : `${normalized}Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });
}

function isExecutedSuccessVideoRecord(vid) {
  const status = String(vid?.status || "").toLowerCase();
  return status === "pending_approval" || status === "published";
}

function isWaitingVideoRecord(vid) {
  const status = String(vid?.status || "").toLowerCase();
  return status === "scheduled" || status === "draft" || status === "generating";
}

const ACTIVE_TAB_STORAGE_KEY = "ai_affiliate_active_tab";
const VALID_TAB_KEYS = new Set(NAV_ITEMS.map((item) => item.key));

function getInitialActiveTab() {
  try {
    const hashKey = window.location.hash.replace(/^#/, "").trim();
    if (VALID_TAB_KEYS.has(hashKey)) return hashKey;
  } catch {}
  try {
    const saved = window.localStorage.getItem(ACTIVE_TAB_STORAGE_KEY);
    if (saved && VALID_TAB_KEYS.has(saved)) return saved;
  } catch {}
  return "dashboard";
}

export default function App() {
  const [activeTab, setActiveTab] = useState(() => getInitialActiveTab());
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [aiConfigOpen, setAiConfigOpen] = useState(false);
  const [colorMode, setColorMode] = useState(() => getSavedColorMode());
  const [lampDimming, setLampDimming] = useState(false);
  const fadeTimerRef = useRef(null);

  const [products, setProducts] = useState([]);
  const [hashtags, setHashtags] = useState([]);
  const [prompts, setPrompts] = useState([]);
  const [videos, setVideos] = useState([]);
  const [logs, setLogs] = useState([]);
  const [auto24hConfig, setAuto24hConfig] = useState({
    enabled: true,
    daily_video_limit: 6,
    slots_text: "08:30,11:30,14:30,17:30,20:00,21:30",
    min_gap_minutes: 90,
  });

  const [toast, setToast] = useState({ open: false, message: "", severity: "success" });

  const theme = useMemo(() => createAppTheme(colorMode), [colorMode]);
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));
  const isDark = colorMode === "dark";
  const currentDrawerWidth = isMobile
    ? 0
    : collapsed
    ? DRAWER_COLLAPSED_WIDTH
    : DRAWER_EXPANDED_WIDTH;

  const handleSelectTab = useCallback((key) => {
    const nextKey = VALID_TAB_KEYS.has(key) ? key : "dashboard";
    setActiveTab(nextKey);
    setMobileOpen(false);
    try {
      window.localStorage.setItem(ACTIVE_TAB_STORAGE_KEY, nextKey);
      if (window.location.hash !== `#${nextKey}`) {
        window.history.replaceState(null, "", `#${nextKey}`);
      }
    } catch {}
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const hashKey = window.location.hash.replace(/^#/, "").trim();
      if (VALID_TAB_KEYS.has(hashKey)) {
        setActiveTab(hashKey);
        try {
          window.localStorage.setItem(ACTIVE_TAB_STORAGE_KEY, hashKey);
        } catch {}
      }
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const dashboardStats = useMemo(() => {
    const todayKey = new Date().toLocaleDateString("en-CA", {
      timeZone: "Asia/Ho_Chi_Minh",
    });
    const pendingVideos = (videos || []).filter(isWaitingVideoRecord);
    const executedSuccessVideos = (videos || []).filter(isExecutedSuccessVideoRecord);
    const todayExecutedVideos = executedSuccessVideos.filter((vid) => {
      const dateKey =
        getVnDateKeyFromRaw(vid.updated_at) ||
        getVnDateKeyFromRaw(vid.scheduled_at) ||
        getVnDateKeyFromRaw(vid.created_at);
      return dateKey === todayKey;
    });

    return {
      products: products.length,
      hashtags: hashtags.length,
      pendingVideos: pendingVideos.length,
      totalCreatedVideos: executedSuccessVideos.length,
      todayCreatedVideos: todayExecutedVideos.length,
    };
  }, [products.length, hashtags.length, videos]);

  const notify = useCallback((message, severity = "success") => {
    setToast({ open: true, message, severity });
  }, []);

  const handleToggleColorMode = useCallback(() => {
    if (fadeTimerRef.current) {
      window.clearTimeout(fadeTimerRef.current);
    }
    setColorMode((prev) => {
      const next = prev === "light" ? "dark" : "light";
      saveColorMode(next);
      return next;
    });
    setLampDimming(true);
    fadeTimerRef.current = window.setTimeout(() => {
      setLampDimming(false);
    }, 450);
  }, []);

  useEffect(() => {
    return () => {
      if (fadeTimerRef.current) {
        window.clearTimeout(fadeTimerRef.current);
      }
    };
  }, []);

  const loadAllData = useCallback(async () => {
    try {
      const [pRes, hRes, prRes, vRes, lRes, cfgRes] = await Promise.all([
        d1Api.list("products"),
        d1Api.list("hashtags"),
        d1Api.list("prompts").catch(() => ({ data: [] })),
        d1Api.list("videos"),
        d1Api.list("publish_logs"),
        d1Api.getAuto24hConfig().catch(() => null),
      ]);
      setProducts(pRes.data || []);
      setHashtags(hRes.data || []);
      setPrompts(prRes?.data || []);
      setVideos(vRes.data || []);
      setLogs(lRes.data || []);
      if (cfgRes?.data) {
        setAuto24hConfig(cfgRes.data);
      }
    } catch (err) {
      notify(err.message || "Lỗi tải dữ liệu từ D1", "error");
    }
  }, [notify]);

  useEffect(() => {
    loadAllData();
  }, [loadAllData]);

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Box
        sx={{
          display: "flex",
          minHeight: "100vh",
          bgcolor: "background.default",
          transition: THEME_TRANSITION,
          position: "relative",
        }}
      >
        <Box
          sx={{
            pointerEvents: "none",
            position: "fixed",
            inset: 0,
            zIndex: (t) => t.zIndex.modal + 1,
            bgcolor: isDark ? "rgba(3, 7, 18, 0.34)" : "rgba(255, 251, 235, 0.36)",
            opacity: lampDimming ? 1 : 0,
            transition: `opacity ${LAMP_FADE_MS}ms cubic-bezier(0.37, 0, 0.63, 1)`,
          }}
        />

        <AppBar
          position="fixed"
          sx={{
            width: { xs: "100%", md: `calc(100% - ${currentDrawerWidth}px)` },
            ml: { xs: 0, md: `${currentDrawerWidth}px` },
            pt: "env(safe-area-inset-top)",
            transition: (t) =>
              `width ${t.transitions.duration.standard}ms ${t.transitions.easing.sharp}, margin-left ${t.transitions.duration.standard}ms ${t.transitions.easing.sharp}, ${THEME_TRANSITION}`,
            bgcolor: "background.paper",
            color: "text.primary",
            borderBottom: 1,
            borderColor: "divider",
          }}
          elevation={0}
        >
          <Toolbar
            sx={{
              justifyContent: "space-between",
              minHeight: { xs: 54, md: 58 },
              px: { xs: 1.5, sm: 2.5 },
              gap: 1,
            }}
          >
            <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 0 }}>
              <IconButton
                size="small"
                onClick={() => setMobileOpen(true)}
                aria-label="Mở menu"
                sx={{
                  display: { xs: "inline-flex", md: "none" },
                  border: 1,
                  borderColor: "divider",
                  borderRadius: 2,
                  p: 0.75,
                }}
              >
                <MenuIcon fontSize="small" />
              </IconButton>
              <Typography
                variant="h6"
                noWrap
                sx={{ fontSize: { xs: "0.95rem", sm: "1rem" } }}
              >
                {NAV_ITEMS.find((i) => i.key === activeTab)?.label || "Quản trị"}
              </Typography>
            </Stack>

            <Stack direction="row" spacing={1} alignItems="center" sx={{ flexShrink: 0 }}>
              <VersionsButton />

              <Tooltip title="Cấu hình Model AI (D1)">
                <IconButton
                  onClick={() => setAiConfigOpen(true)}
                  size="small"
                  sx={{
                    display: { xs: "inline-flex", sm: "none" },
                    border: 1,
                    borderColor: "divider",
                    borderRadius: 2,
                    p: 0.75,
                  }}
                >
                  <TuneOutlinedIcon fontSize="small" />
                </IconButton>
              </Tooltip>

              <Button
                startIcon={<TuneOutlinedIcon fontSize="small" />}
                size="small"
                variant="outlined"
                onClick={() => setAiConfigOpen(true)}
                sx={{ display: { xs: "none", sm: "inline-flex" } }}
              >
                Cấu hình AI
              </Button>

              <Tooltip title={isDark ? "Chuyển sang chế độ sáng" : "Chuyển sang chế độ tối"}>
                <IconButton
                  onClick={handleToggleColorMode}
                  size="small"
                  sx={{
                    border: 1,
                    borderColor: "divider",
                    borderRadius: 2,
                    p: 0.75,
                    transition: THEME_TRANSITION,
                  }}
                >
                  {isDark ? (
                    <LightModeOutlinedIcon fontSize="small" />
                  ) : (
                    <DarkModeOutlinedIcon fontSize="small" />
                  )}
                </IconButton>
              </Tooltip>

              <Tooltip title="Làm mới dữ liệu">
                <IconButton
                  onClick={() => {
                    loadAllData();
                    notify("Đã đồng bộ dữ liệu mới nhất!");
                  }}
                  size="small"
                  sx={{
                    display: { xs: "inline-flex", sm: "none" },
                    border: 1,
                    borderColor: "divider",
                    borderRadius: 2,
                    p: 0.75,
                  }}
                >
                  <RefreshIcon fontSize="small" />
                </IconButton>
              </Tooltip>

              <Button
                startIcon={<RefreshIcon fontSize="small" />}
                size="small"
                variant="outlined"
                onClick={() => {
                  loadAllData();
                  notify("Đã đồng bộ dữ liệu mới nhất!");
                }}
                sx={{ display: { xs: "none", sm: "inline-flex" } }}
              >
                Làm mới
              </Button>
            </Stack>
          </Toolbar>
        </AppBar>

        {/* Mobile slide-in Drawer */}
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={() => setMobileOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{
            display: { xs: "block", md: "none" },
            "& .MuiDrawer-paper": {
              width: DRAWER_EXPANDED_WIDTH,
              maxWidth: "82vw",
              boxSizing: "border-box",
              bgcolor: "background.paper",
              pt: "env(safe-area-inset-top)",
              pb: "env(safe-area-inset-bottom)",
            },
          }}
        >
          <Toolbar
            sx={{
              minHeight: 54,
              px: 2,
              justifyContent: "space-between",
            }}
          >
            <Box sx={{ overflow: "hidden", whiteSpace: "nowrap" }}>
              <Typography variant="subtitle1" fontWeight={700}>
                Demo Studio
              </Typography>
              <Typography variant="caption" color="secondary.main" fontWeight={600}>
                D1 · ai_affiliate
              </Typography>
            </Box>
            <IconButton
              size="small"
              onClick={() => setMobileOpen(false)}
              aria-label="Đóng menu"
              sx={{ border: 1, borderColor: "divider", borderRadius: 1.5 }}
            >
              <ChevronLeftIcon fontSize="small" />
            </IconButton>
          </Toolbar>
          <Divider />
          <List sx={{ px: 1, pt: 1.25 }}>
            {NAV_ITEMS.map((item) => {
              const selected = activeTab === item.key;
              return (
                <ListItemButton
                  key={item.key}
                  selected={selected}
                  onClick={() => handleSelectTab(item.key)}
                  sx={{
                    borderRadius: 2,
                    mb: 0.5,
                    py: 1.1,
                    px: 1.5,
                    "&.Mui-selected": {
                      bgcolor: isDark ? "rgba(129, 140, 248, 0.16)" : "#eef2ff",
                      color: "primary.main",
                      "&:hover": {
                        bgcolor: isDark ? "rgba(129, 140, 248, 0.24)" : "#e0e7ff",
                      },
                    },
                  }}
                >
                  <ListItemIcon
                    sx={{
                      minWidth: 34,
                      color: selected ? "primary.main" : "text.secondary",
                    }}
                  >
                    {item.icon}
                  </ListItemIcon>
                  <ListItemText
                    primary={item.label}
                    primaryTypographyProps={{
                      fontSize: "0.875rem",
                      fontWeight: selected ? 600 : 500,
                      noWrap: true,
                    }}
                  />
                </ListItemButton>
              );
            })}
          </List>
        </Drawer>

        {/* Desktop permanent collapsible Drawer */}
        <Drawer
          variant="permanent"
          sx={{
            display: { xs: "none", md: "block" },
            width: currentDrawerWidth,
            flexShrink: 0,
            transition: (t) =>
              t.transitions.create("width", {
                easing: t.transitions.easing.sharp,
                duration: t.transitions.duration.standard,
              }),
            "& .MuiDrawer-paper": {
              width: currentDrawerWidth,
              overflowX: "hidden",
              boxSizing: "border-box",
              borderRight: 1,
              borderColor: "divider",
              bgcolor: "background.paper",
              transition: (t) =>
                `width ${t.transitions.duration.standard}ms ${t.transitions.easing.sharp}, ${THEME_TRANSITION}`,
            },
          }}
        >
          <Toolbar
            sx={{
              minHeight: 58,
              px: collapsed ? 1 : 2,
              justifyContent: collapsed ? "center" : "space-between",
            }}
          >
            {!collapsed && (
              <Box sx={{ overflow: "hidden", whiteSpace: "nowrap" }}>
                <Typography variant="subtitle1" fontWeight={700}>
                  Demo Studio
                </Typography>
                <Typography variant="caption" color="secondary.main" fontWeight={600}>
                  D1 · ai_affiliate
                </Typography>
              </Box>
            )}

            <Tooltip title={collapsed ? "Mở rộng menu" : "Thu gọn menu"} placement="right">
              <IconButton
                size="small"
                onClick={() => setCollapsed((prev) => !prev)}
                sx={{
                  border: 1,
                  borderColor: "divider",
                  borderRadius: 1.5,
                  transition: THEME_TRANSITION,
                }}
              >
                {collapsed ? <ChevronRightIcon fontSize="small" /> : <ChevronLeftIcon fontSize="small" />}
              </IconButton>
            </Tooltip>
          </Toolbar>

          <Divider />

          <List sx={{ px: 1, pt: 1.25 }}>
            {NAV_ITEMS.map((item) => {
              const selected = activeTab === item.key;
              const buttonContent = (
                <ListItemButton
                  key={item.key}
                  selected={selected}
                  onClick={() => handleSelectTab(item.key)}
                  sx={{
                    borderRadius: 2,
                    mb: 0.5,
                    py: 0.85,
                    px: 1.25,
                    justifyContent: collapsed ? "center" : "flex-start",
                    transition: THEME_TRANSITION,
                    "&.Mui-selected": {
                      bgcolor: isDark ? "rgba(129, 140, 248, 0.16)" : "#eef2ff",
                      color: "primary.main",
                      "&:hover": {
                        bgcolor: isDark ? "rgba(129, 140, 248, 0.24)" : "#e0e7ff",
                      },
                    },
                  }}
                >
                  <ListItemIcon
                    sx={{
                      minWidth: collapsed ? 0 : 32,
                      justifyContent: "center",
                      color: selected ? "primary.main" : "text.secondary",
                    }}
                  >
                    {item.icon}
                  </ListItemIcon>
                  {!collapsed && (
                    <ListItemText
                      primary={item.label}
                      primaryTypographyProps={{
                        fontSize: "0.8125rem",
                        fontWeight: selected ? 600 : 500,
                        noWrap: true,
                      }}
                    />
                  )}
                </ListItemButton>
              );

              return collapsed ? (
                <Tooltip key={item.key} title={item.label} placement="right" arrow>
                  <Box>{buttonContent}</Box>
                </Tooltip>
              ) : (
                buttonContent
              );
            })}
          </List>
        </Drawer>

        <Box
          component="main"
          sx={{
            flexGrow: 1,
            minWidth: 0,
            overflowX: "clip",
            pt: { xs: "calc(12px + env(safe-area-inset-top))", md: 3 },
            pb: { xs: "calc(76px + env(safe-area-inset-bottom))", md: 3 },
          }}
        >
          <Toolbar sx={{ minHeight: { xs: 54, md: 58 } }} />
          <Container maxWidth={false} sx={{ px: { xs: 1.5, sm: 2.5, md: 3 } }}>
            {activeTab === "dashboard" && (
              <DashboardTab stats={dashboardStats} />
            )}

            {activeTab === "products" && (
              <ProductsTab
                items={products}
                products={products}
                hashtags={hashtags}
                onCreate={async ({ productPayload, hashtagIds, images }) => {
                  const res = await d1Api.create("products", productPayload);
                  const createdProduct = res.data;
                  if (createdProduct?.id) {
                    if (Array.isArray(hashtagIds) && hashtagIds.length > 0) {
                      await d1Api.syncProductHashtags(createdProduct.id, hashtagIds);
                    }
                    if (Array.isArray(images) && images.length > 0) {
                      await d1Api.syncProductImages(createdProduct.id, images);
                    }
                  }
                  await loadAllData();
                  if (createdProduct?.id) {
                    void autoEnrichProductAfterCreate({
                      productId: createdProduct.id,
                      productPayload,
                      existingImages: Array.isArray(images) ? images : [],
                      onNotify: notify,
                      onRefresh: loadAllData,
                    });
                  } else {
                    notify("Đã thêm sản phẩm mới!");
                  }
                }}
                onUpdate={async ({ id, productPayload, images }) => {
                  await d1Api.update("products", id, productPayload);
                  if (Array.isArray(images)) {
                    await d1Api.syncProductImages(id, images);
                  }
                  notify(`Đã cập nhật sản phẩm #${id}`);
                  await loadAllData();
                }}
                onDelete={async (id) => {
                  await d1Api.remove("products", id);
                  notify(`Đã xóa sản phẩm #${id}`);
                  await loadAllData();
                }}
                onToggleAi={async (prod) => {
                  const nextVal = Number(prod.ai_enabled || 0) === 1 ? 0 : 1;
                  await d1Api.update("products", prod.id, { ai_enabled: nextVal });
                  notify(
                    nextVal === 1
                      ? `Đã BẬT tự động cho SP #${prod.id}`
                      : `Đã TẮT tự động cho SP #${prod.id}`
                  );
                  await loadAllData();
                }}
                onFetchProductHashtags={async (productId) => {
                  const res = await d1Api.getProductHashtags(productId);
                  return res.data || [];
                }}
                onSyncProductHashtags={async (productId, hashtagIds) => {
                  await d1Api.syncProductHashtags(productId, hashtagIds);
                  notify(`Đã cập nhật hashtags cho sản phẩm #${productId}`);
                  await loadAllData();
                }}
              />
            )}

            {activeTab === "hashtags" && (
              <HashtagsTab
                items={hashtags}
                onNotify={notify}
                onCreate={async (payload) => {
                  await d1Api.create("hashtags", payload);
                  notify("Đã thêm hashtag mới!");
                  await loadAllData();
                }}
                onUpdate={async (id, payload) => {
                  await d1Api.update("hashtags", id, payload);
                  notify(`Đã cập nhật hashtag #${id}`);
                  await loadAllData();
                }}
                onDelete={async (id) => {
                  await d1Api.remove("hashtags", id);
                  notify(`Đã xóa hashtag #${id}`);
                  await loadAllData();
                }}
              />
            )}

            {activeTab === "prompts" && (
              <PromptsTab
                items={prompts}
                onNotify={notify}
                onCreate={async (payload) => {
                  await d1Api.create("prompts", payload);
                  notify("Đã thêm Prompt mới cho AI!");
                  await loadAllData();
                }}
                onUpdate={async (id, payload) => {
                  await d1Api.update("prompts", id, payload);
                  notify(`Đã cập nhật Prompt #${id}`);
                  await loadAllData();
                }}
                onDelete={async (id) => {
                  await d1Api.remove("prompts", id);
                  notify(`Đã xóa Prompt #${id}`);
                  await loadAllData();
                }}
              />
            )}

            {activeTab === "videos" && (
              <VideosTab
                items={videos}
                products={products}
                prompts={prompts}
                auto24hConfig={auto24hConfig}
                onNotify={notify}
                onSaveAuto24hConfig={async (cfgPayload) => {
                  const res = await d1Api.updateAuto24hConfig(cfgPayload);
                  if (res?.data) {
                    setAuto24hConfig(res.data);
                  }
                  notify("Đã lưu cấu hình tự động 24h lên database D1!");
                  await loadAllData();
                }}
                onFetchProductHashtags={async (productId) => {
                  const res = await d1Api.getProductHashtags(productId);
                  return res.data || [];
                }}
                onCreate={async (payload, images) => {
                  const res = await d1Api.create("videos", payload);
                  const createdId = res?.data?.id;
                  if (createdId && Array.isArray(images) && images.length > 0) {
                    try {
                      await d1Api.syncVideoImages(createdId, images);
                    } catch (err) {
                      notify(`Đã lưu kịch bản nhưng lỗi lưu bộ ảnh (${err.message})`, "warning");
                    }
                  }
                  notify("Đã lưu lịch Kịch bản / Video!");
                  await loadAllData();
                }}
                onUpdate={async (id, payload, images) => {
                  await d1Api.update("videos", id, payload);
                  if (Array.isArray(images)) {
                    try {
                      await d1Api.syncVideoImages(id, images);
                    } catch (err) {
                      notify(`Đã cập nhật kịch bản nhưng lỗi lưu bộ ảnh (${err.message})`, "warning");
                    }
                  }
                  notify(`Đã cập nhật kịch bản #${id}`);
                  await loadAllData();
                }}
                onDelete={async (id) => {
                  await d1Api.remove("videos", id);
                  notify(`Đã xóa video #${id}`);
                  await loadAllData();
                }}
                onRunDueNow={async () => {
                  const res = await d1Api.runScheduledNow(null, { ignoreScheduleTime: true });
                  const count = res?.data?.total_videos_updated ?? 0;
                  const created = res?.data?.auto_plan?.created_count ?? 0;
                  notify(
                    count > 0 || created > 0
                      ? `Đã tạo ${created} lịch mới & chạy ${count} mục tới giờ!`
                      : "Chưa có mục nào tới ngày & giờ chạy"
                  );
                  await loadAllData();
                }}
              />
            )}

            {activeTab === "logs" && <LogsTab items={logs} />}
          </Container>
        </Box>

        {/* Mobile Bottom Navigation */}
        <Paper
          elevation={3}
          sx={{
            display: { xs: "block", md: "none" },
            position: "fixed",
            bottom: 0,
            left: 0,
            right: 0,
            zIndex: (t) => t.zIndex.appBar,
            borderTop: 1,
            borderColor: "divider",
            pb: "env(safe-area-inset-bottom)",
            borderRadius: 0,
          }}
        >
          <BottomNavigation
            showLabels
            value={activeTab === "logs" ? false : activeTab}
            onChange={(_, nextKey) => {
              if (nextKey) handleSelectTab(nextKey);
            }}
            sx={{
              height: 60,
              bgcolor: "background.paper",
              "& .MuiBottomNavigationAction-root": {
                minWidth: 0,
                px: 0.5,
                py: 0.75,
                color: "text.secondary",
                "&.Mui-selected": {
                  color: "primary.main",
                },
              },
              "& .MuiBottomNavigationAction-label": {
                fontSize: "0.66rem",
                mt: 0.25,
                "&.Mui-selected": {
                  fontSize: "0.68rem",
                  fontWeight: 600,
                },
              },
            }}
          >
            <BottomNavigationAction value="dashboard" label="Tổng quan" icon={<DashboardIcon fontSize="small" />} />
            <BottomNavigationAction value="products" label="Sản phẩm" icon={<Inventory2Icon fontSize="small" />} />
            <BottomNavigationAction value="hashtags" label="Hashtags" icon={<TagIcon fontSize="small" />} />
            <BottomNavigationAction value="prompts" label="Prompts" icon={<AutoFixHighIcon fontSize="small" />} />
            <BottomNavigationAction value="videos" label="Video" icon={<VideoLibraryIcon fontSize="small" />} />
          </BottomNavigation>
        </Paper>

        <AiConfigDialog
          open={aiConfigOpen}
          onClose={() => setAiConfigOpen(false)}
          onNotify={notify}
        />

        <Snackbar
          open={toast.open}
          autoHideDuration={3000}
          onClose={() => setToast((t) => ({ ...t, open: false }))}
          anchorOrigin={{ vertical: "bottom", horizontal: isMobile ? "center" : "right" }}
          sx={{ bottom: { xs: "calc(70px + env(safe-area-inset-bottom))", md: 24 } }}
        >
          <Alert severity={toast.severity} variant="filled" sx={{ width: "100%" }}>
            {toast.message}
          </Alert>
        </Snackbar>
      </Box>
    </ThemeProvider>
  );
}
