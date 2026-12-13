import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  AppBar,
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
  Snackbar,
  Stack,
  ThemeProvider,
  Toolbar,
  Tooltip,
  Typography,
} from "@mui/material";
import DashboardIcon from "@mui/icons-material/Dashboard";
import Inventory2Icon from "@mui/icons-material/Inventory2";
import TagIcon from "@mui/icons-material/Tag";
import SmartToyIcon from "@mui/icons-material/SmartToy";
import ScheduleIcon from "@mui/icons-material/Schedule";
import VideoLibraryIcon from "@mui/icons-material/VideoLibrary";
import HistoryIcon from "@mui/icons-material/History";
import RefreshIcon from "@mui/icons-material/Refresh";
import DarkModeOutlinedIcon from "@mui/icons-material/DarkModeOutlined";
import LightModeOutlinedIcon from "@mui/icons-material/LightModeOutlined";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";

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
import SchedulesTab from "./features/schedules/SchedulesTab.jsx";
import VideosTab from "./features/videos/VideosTab.jsx";
import LogsTab from "./features/logs/LogsTab.jsx";

const DRAWER_EXPANDED_WIDTH = 224;
const DRAWER_COLLAPSED_WIDTH = 68;

const NAV_ITEMS = [
  { key: "dashboard", label: "Tổng quan", icon: <DashboardIcon fontSize="small" /> },
  { key: "products", label: "Sản phẩm", icon: <Inventory2Icon fontSize="small" /> },
  { key: "hashtags", label: "Hashtags", icon: <TagIcon fontSize="small" /> },
  { key: "prompts", label: "Prompts AI", icon: <SmartToyIcon fontSize="small" /> },
  { key: "schedules", label: "Lịch AI", icon: <ScheduleIcon fontSize="small" /> },
  { key: "videos", label: "Kịch bản & Video", icon: <VideoLibraryIcon fontSize="small" /> },
  { key: "logs", label: "Nhật ký đăng", icon: <HistoryIcon fontSize="small" /> },
];

export default function App() {
  const [activeTab, setActiveTab] = useState("dashboard");
  const [collapsed, setCollapsed] = useState(false);
  const [colorMode, setColorMode] = useState(() => getSavedColorMode());
  const [lampDimming, setLampDimming] = useState(false);
  const fadeTimerRef = useRef(null);

  const theme = useMemo(() => createAppTheme(colorMode), [colorMode]);
  const isDark = colorMode === "dark";
  const currentDrawerWidth = collapsed ? DRAWER_COLLAPSED_WIDTH : DRAWER_EXPANDED_WIDTH;

  const [products, setProducts] = useState([]);
  const [hashtags, setHashtags] = useState([]);
  const [prompts, setPrompts] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [videos, setVideos] = useState([]);
  const [logs, setLogs] = useState([]);

  const [toast, setToast] = useState({ open: false, message: "", severity: "success" });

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
      const [pRes, hRes, prRes, vRes, lRes] = await Promise.all([
        d1Api.list("products"),
        d1Api.list("hashtags"),
        d1Api.list("prompts"),
        d1Api.list("videos"),
        d1Api.list("publish_logs"),
      ]);
      setProducts(pRes.data || []);
      setHashtags(hRes.data || []);
      setPrompts(prRes.data || []);
      setVideos(vRes.data || []);
      setLogs(lRes.data || []);

      try {
        const scRes = await d1Api.listSchedules();
        setSchedules(scRes.data || []);
      } catch {
        // Nếu bảng ai_schedules chưa chạy migration trên D1 thì vẫn giữ các tab khác hoạt động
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
            width: `calc(100% - ${currentDrawerWidth}px)`,
            ml: `${currentDrawerWidth}px`,
            transition: (t) =>
              `width ${t.transitions.duration.standard}ms ${t.transitions.easing.sharp}, margin-left ${t.transitions.duration.standard}ms ${t.transitions.easing.sharp}, ${THEME_TRANSITION}`,
            bgcolor: "background.paper",
            color: "text.primary",
            borderBottom: 1,
            borderColor: "divider",
          }}
          elevation={0}
        >
          <Toolbar sx={{ justifyContent: "space-between", minHeight: 58 }}>
            <Typography variant="h6">
              {NAV_ITEMS.find((i) => i.key === activeTab)?.label || "Quản trị"}
            </Typography>

            <Stack direction="row" spacing={1} alignItems="center">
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

              <Button
                startIcon={<RefreshIcon fontSize="small" />}
                size="small"
                variant="outlined"
                onClick={() => {
                  loadAllData();
                  notify("Đã đồng bộ dữ liệu mới nhất!");
                }}
              >
                Làm mới
              </Button>
            </Stack>
          </Toolbar>
        </AppBar>

        <Drawer
          variant="permanent"
          sx={{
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
                  AI Affiliate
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
                  onClick={() => setActiveTab(item.key)}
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

        <Box component="main" sx={{ flexGrow: 1, py: 3 }}>
          <Toolbar sx={{ minHeight: 58 }} />
          <Container maxWidth="xl">
            {activeTab === "dashboard" && (
              <DashboardTab
                stats={{
                  products: products.length,
                  hashtags: hashtags.length,
                  prompts: prompts.length,
                  videos: videos.length,
                }}
              />
            )}

            {activeTab === "products" && (
              <ProductsTab
                items={products}
                products={products}
                hashtags={hashtags}
                onCreate={async ({ productPayload, hashtagIds }) => {
                  const res = await d1Api.create("products", productPayload);
                  const createdProduct = res.data;
                  if (createdProduct?.id && Array.isArray(hashtagIds) && hashtagIds.length > 0) {
                    await d1Api.syncProductHashtags(createdProduct.id, hashtagIds);
                  }
                  notify("Đã thêm sản phẩm mới!");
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
                      ? `Đã BẬT chạy AI cho SP #${prod.id}`
                      : `Đã TẮT chạy AI cho SP #${prod.id}`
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
                onCreate={async (payload) => {
                  await d1Api.create("hashtags", payload);
                  notify("Đã thêm hashtag mới!");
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
                onSave={async ({ id, payload }) => {
                  if (id) {
                    await d1Api.update("prompts", id, payload);
                    notify(`Đã cập nhật Prompt #${id}`);
                  } else {
                    await d1Api.create("prompts", payload);
                    notify("Đã tạo Prompt AI mới!");
                  }
                  await loadAllData();
                }}
                onDelete={async (id) => {
                  await d1Api.remove("prompts", id);
                  notify(`Đã xóa Prompt #${id}`);
                  await loadAllData();
                }}
              />
            )}

            {activeTab === "schedules" && (
              <SchedulesTab
                schedules={schedules}
                prompts={prompts}
                onCreate={async (payload) => {
                  await d1Api.createSchedule(payload);
                  notify("Đã lưu lịch tự động AI!");
                  await loadAllData();
                }}
                onToggleActive={async (sch) => {
                  const nextActive = Number(sch.is_active) === 1 ? 0 : 1;
                  await d1Api.updateSchedule(sch.id, { is_active: nextActive });
                  notify(nextActive === 1 ? `Đã bật lịch #${sch.id}` : `Đã tắt lịch #${sch.id}`);
                  await loadAllData();
                }}
                onDelete={async (id) => {
                  await d1Api.deleteSchedule(id);
                  notify(`Đã xóa lịch #${id}`);
                  await loadAllData();
                }}
                onAutoTick={async () => {
                  const res = await d1Api.runScheduledNow(null);
                  const updatedCount = res?.data?.total_videos_updated ?? 0;
                  if (updatedCount > 0) {
                    notify(`Lịch AI đã tự tạo & cập nhật ${updatedCount} kịch bản tới giờ`);
                    await loadAllData();
                  }
                }}
              />
            )}

            {activeTab === "videos" && (
              <VideosTab
                items={videos}
                products={products}
                prompts={prompts}
                onFetchProductHashtags={async (productId) => {
                  const res = await d1Api.getProductHashtags(productId);
                  return res.data || [];
                }}
                onCreate={async (payload) => {
                  await d1Api.create("videos", payload);
                  notify("Đã tạo bản nháp kịch bản/video!");
                  await loadAllData();
                }}
                onDelete={async (id) => {
                  await d1Api.remove("videos", id);
                  notify(`Đã xóa video #${id}`);
                  await loadAllData();
                }}
              />
            )}

            {activeTab === "logs" && <LogsTab items={logs} />}
          </Container>
        </Box>

        <Snackbar
          open={toast.open}
          autoHideDuration={3000}
          onClose={() => setToast((t) => ({ ...t, open: false }))}
          anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        >
          <Alert severity={toast.severity} variant="filled" sx={{ width: "100%" }}>
            {toast.message}
          </Alert>
        </Snackbar>
      </Box>
    </ThemeProvider>
  );
}
