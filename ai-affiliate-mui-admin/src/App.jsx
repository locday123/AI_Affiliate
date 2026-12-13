import React, { useCallback, useEffect, useMemo, useState } from "react";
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
  Stack,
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
import LogoutIcon from "@mui/icons-material/Logout";

import { appTheme } from "./theme.js";
import { ADMIN_ACCOUNTS } from "./services/config.js";
import { createD1Api } from "./services/d1Api.js";
import LoginScreen from "./components/LoginScreen.jsx";
import DashboardTab from "./features/dashboard/DashboardTab.jsx";
import ProductsTab from "./features/products/ProductsTab.jsx";
import HashtagsTab from "./features/hashtags/HashtagsTab.jsx";
import PromptsTab from "./features/prompts/PromptsTab.jsx";
import VideosTab from "./features/videos/VideosTab.jsx";
import LogsTab from "./features/logs/LogsTab.jsx";

const DRAWER_WIDTH = 248;

const NAV_ITEMS = [
  { key: "dashboard", label: "Tổng quan", icon: <DashboardIcon fontSize="small" /> },
  { key: "products", label: "Sản phẩm", icon: <Inventory2Icon fontSize="small" /> },
  { key: "hashtags", label: "Hashtags", icon: <TagIcon fontSize="small" /> },
  { key: "prompts", label: "Prompts AI", icon: <SmartToyIcon fontSize="small" /> },
  { key: "videos", label: "Kịch bản & Video", icon: <VideoLibraryIcon fontSize="small" /> },
  { key: "logs", label: "Nhật ký đăng", icon: <HistoryIcon fontSize="small" /> },
];

export default function App() {
  // Lưu phiên đăng nhập trên RAM (reload trang sẽ trở về null -> bắt đăng nhập lại)
  const [user, setUser] = useState(null);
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

  const api = useMemo(() => createD1Api(Boolean(user)), [user]);

  const loadAllData = useCallback(async () => {
    if (!user) return;
    try {
      const [pRes, hRes, prRes, vRes, lRes] = await Promise.all([
        api.list("products"),
        api.list("hashtags"),
        api.list("prompts"),
        api.list("videos"),
        api.list("publish_logs"),
      ]);
      setProducts(pRes.data || []);
      setHashtags(hRes.data || []);
      setPrompts(prRes.data || []);
      setVideos(vRes.data || []);
      setLogs(lRes.data || []);
    } catch (err) {
      notify(err.message || "Lỗi tải dữ liệu từ D1", "error");
    }
  }, [user, api, notify]);

  useEffect(() => {
    if (user) {
      loadAllData();
    }
  }, [user, loadAllData]);

  const handleLogin = (username, password) => {
    const matched = ADMIN_ACCOUNTS.find(
      (acc) => acc.username === username.trim() && acc.password === password
    );
    if (!matched) {
      return { success: false, message: "Sai tài khoản hoặc mật khẩu!" };
    }
    setUser({ username: matched.username, displayName: matched.displayName });
    return { success: true };
  };

  const handleLogout = () => {
    setUser(null);
    setActiveTab("dashboard");
  };

  if (!user) {
    return (
      <ThemeProvider theme={appTheme}>
        <CssBaseline />
        <LoginScreen onLogin={handleLogin} />
      </ThemeProvider>
    );
  }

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
            borderBottom: 1,
            borderColor: "divider",
          }}
          elevation={0}
        >
          <Toolbar sx={{ justifyContent: "space-between", minHeight: 64 }}>
            <Typography variant="h6">
              {NAV_ITEMS.find((i) => i.key === activeTab)?.label || "Quản trị"}
            </Typography>
            <Stack direction="row" spacing={1.5}>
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
              <Button
                startIcon={<LogoutIcon />}
                size="small"
                color="error"
                variant="outlined"
                onClick={handleLogout}
              >
                Đăng xuất
              </Button>
            </Stack>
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
              <Typography variant="caption" color="secondary.main">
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
                    borderRadius: 2.5,
                    mb: 0.75,
                    py: 1,
                    "&.Mui-selected": {
                      bgcolor: "rgba(129, 140, 248, 0.16)",
                      color: "primary.light",
                      "&:hover": {
                        bgcolor: "rgba(129, 140, 248, 0.22)",
                      },
                    },
                  }}
                >
                  <ListItemIcon sx={{ minWidth: 36, color: selected ? "primary.light" : "text.secondary" }}>
                    {item.icon}
                  </ListItemIcon>
                  <ListItemText
                    primary={item.label}
                    primaryTypographyProps={{ fontSize: "0.88rem", fontWeight: selected ? 600 : 500 }}
                  />
                </ListItemButton>
              );
            })}
          </List>

          <Box sx={{ mt: "auto", p: 2.5, borderTop: 1, borderColor: "divider" }}>
            <Typography variant="caption" color="text.secondary" display="block">
              Tài khoản: <strong>{user.displayName}</strong>
            </Typography>
          </Box>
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
                  await api.create("products", payload);
                  notify("Đã thêm sản phẩm mới!");
                  await loadAllData();
                }}
                onDelete={async (id) => {
                  await api.remove("products", id);
                  notify(`Đã xóa sản phẩm #${id}`);
                  await loadAllData();
                }}
              />
            )}

            {activeTab === "hashtags" && (
              <HashtagsTab
                items={hashtags}
                onCreate={async (payload) => {
                  await api.create("hashtags", payload);
                  notify("Đã thêm hashtag mới!");
                  await loadAllData();
                }}
                onDelete={async (id) => {
                  await api.remove("hashtags", id);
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
                    await api.update("prompts", id, payload);
                    notify(`Đã cập nhật Prompt #${id}`);
                  } else {
                    await api.create("prompts", payload);
                    notify("Đã tạo Prompt AI mới!");
                  }
                  await loadAllData();
                }}
                onDelete={async (id) => {
                  await api.remove("prompts", id);
                  notify(`Đã xóa Prompt #${id}`);
                  await loadAllData();
                }}
              />
            )}

            {activeTab === "videos" && (
              <VideosTab
                items={videos}
                onCreate={async (payload) => {
                  await api.create("videos", payload);
                  notify("Đã tạo bản nháp kịch bản/video!");
                  await loadAllData();
                }}
                onDelete={async (id) => {
                  await api.remove("videos", id);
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
