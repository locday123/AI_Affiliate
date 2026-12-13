import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  AppBar,
  Box,
  Button,
  Container,
  CssBaseline,
  Divider,
  Drawer,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Snackbar,
  ThemeProvider,
  Toolbar,
  Typography,
} from "@mui/material";
import DashboardIcon from "@mui/icons-material/Dashboard";
import Inventory2Icon from "@mui/icons-material/Inventory2";
import TagIcon from "@mui/icons-material/Tag";
import SmartToyIcon from "@mui/icons-material/SmartToy";
import VideoLibraryIcon from "@mui/icons-material/VideoLibrary";
import HistoryIcon from "@mui/icons-material/History";
import RefreshIcon from "@mui/icons-material/Refresh";

import { appTheme } from "./theme.js";
import { d1Api } from "./services/d1Api.js";
import DashboardTab from "./features/dashboard/DashboardTab.jsx";
import ProductsTab from "./features/products/ProductsTab.jsx";
import HashtagsTab from "./features/hashtags/HashtagsTab.jsx";
import PromptsTab from "./features/prompts/PromptsTab.jsx";
import VideosTab from "./features/videos/VideosTab.jsx";
import LogsTab from "./features/logs/LogsTab.jsx";

const DRAWER_WIDTH = 240;

const NAV_ITEMS = [
  { key: "dashboard", label: "Tổng quan", icon: <DashboardIcon fontSize="small" /> },
  { key: "products", label: "Sản phẩm", icon: <Inventory2Icon fontSize="small" /> },
  { key: "hashtags", label: "Hashtags", icon: <TagIcon fontSize="small" /> },
  { key: "prompts", label: "Prompts AI", icon: <SmartToyIcon fontSize="small" /> },
  { key: "videos", label: "Kịch bản & Video", icon: <VideoLibraryIcon fontSize="small" /> },
  { key: "logs", label: "Nhật ký đăng", icon: <HistoryIcon fontSize="small" /> },
];

export default function App() {
  const [activeTab, setActiveTab] = useState("dashboard");

  const [products, setProducts] = useState([]);
  const [hashtags, setHashtags] = useState([]);
  const [prompts, setPrompts] = useState([]);
  const [videos, setVideos] = useState([]);
  const [logs, setLogs] = useState([]);

  const [toast, setToast] = useState({ open: false, message: "", severity: "success" });

  const notify = useCallback((message, severity = "success") => {
    setToast({ open: true, message, severity });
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
    } catch (err) {
      notify(err.message || "Lỗi tải dữ liệu từ D1", "error");
    }
  }, [notify]);

  useEffect(() => {
    loadAllData();
  }, [loadAllData]);

  return (
    <ThemeProvider theme={appTheme}>
      <CssBaseline />
      <Box sx={{ display: "flex", minHeight: "100vh", bgcolor: "background.default" }}>
        <AppBar
          position="fixed"
          sx={{
            width: { sm: `calc(100% - ${DRAWER_WIDTH}px)` },
            ml: { sm: `${DRAWER_WIDTH}px` },
            bgcolor: "background.paper",
            color: "text.primary",
            borderBottom: 1,
            borderColor: "divider",
          }}
          elevation={0}
        >
          <Toolbar sx={{ justifyContent: "space-between", minHeight: 64 }}>
            <Typography variant="h6">
              {NAV_ITEMS.find((i) => i.key === activeTab)?.label || "Quản trị"}
            </Typography>
            <Button
              startIcon={<RefreshIcon />}
              size="small"
              variant="outlined"
              onClick={() => {
                loadAllData();
                notify("Đã đồng bộ dữ liệu mới nhất!");
              }}
            >
              Làm mới
            </Button>
          </Toolbar>
        </AppBar>

        <Drawer
          variant="permanent"
          sx={{
            width: DRAWER_WIDTH,
            flexShrink: 0,
            "& .MuiDrawer-paper": {
              width: DRAWER_WIDTH,
              boxSizing: "border-box",
              borderRight: 1,
              borderColor: "divider",
              bgcolor: "background.paper",
            },
          }}
        >
          <Toolbar sx={{ minHeight: 64 }}>
            <Box>
              <Typography variant="subtitle1" fontWeight={700}>
                AI Affiliate
              </Typography>
              <Typography variant="caption" color="secondary.main" fontWeight={600}>
                D1 · ai_affiliate
              </Typography>
            </Box>
          </Toolbar>
          <Divider />
          <List sx={{ px: 1.5, pt: 1.5 }}>
            {NAV_ITEMS.map((item) => {
              const selected = activeTab === item.key;
              return (
                <ListItemButton
                  key={item.key}
                  selected={selected}
                  onClick={() => setActiveTab(item.key)}
                  sx={{
                    borderRadius: 2,
                    mb: 0.5,
                    py: 1,
                    "&.Mui-selected": {
                      bgcolor: "#eef2ff",
                      color: "primary.main",
                      "&:hover": {
                        bgcolor: "#e0e7ff",
                      },
                    },
                  }}
                >
                  <ListItemIcon
                    sx={{ minWidth: 36, color: selected ? "primary.main" : "text.secondary" }}
                  >
                    {item.icon}
                  </ListItemIcon>
                  <ListItemText
                    primary={item.label}
                    primaryTypographyProps={{ fontSize: "0.875rem", fontWeight: selected ? 600 : 500 }}
                  />
                </ListItemButton>
              );
            })}
          </List>
        </Drawer>

        <Box component="main" sx={{ flexGrow: 1, py: 3.5 }}>
          <Toolbar sx={{ minHeight: 64 }} />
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
                onCreate={async (payload) => {
                  await d1Api.create("products", payload);
                  notify("Đã thêm sản phẩm mới!");
                  await loadAllData();
                }}
                onDelete={async (id) => {
                  await d1Api.remove("products", id);
                  notify(`Đã xóa sản phẩm #${id}`);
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

            {activeTab === "videos" && (
              <VideosTab
                items={videos}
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
