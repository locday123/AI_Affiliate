import React, { useCallback, useEffect, useState } from "react";
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Stack,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import AutoAwesomeOutlinedIcon from "@mui/icons-material/AutoAwesomeOutlined";
import CloseIcon from "@mui/icons-material/Close";
import GraphicEqOutlinedIcon from "@mui/icons-material/GraphicEqOutlined";
import ImageOutlinedIcon from "@mui/icons-material/ImageOutlined";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import RecordVoiceOverOutlinedIcon from "@mui/icons-material/RecordVoiceOverOutlined";
import SearchOutlinedIcon from "@mui/icons-material/SearchOutlined";
import SmartToyOutlinedIcon from "@mui/icons-material/SmartToyOutlined";
import TravelExploreOutlinedIcon from "@mui/icons-material/TravelExploreOutlined";
import TuneOutlinedIcon from "@mui/icons-material/TuneOutlined";
import VideocamOutlinedIcon from "@mui/icons-material/VideocamOutlined";
import DraggableDialogPaper from "../../components/DraggableDialogPaper.jsx";
import LlmAccountsPanel from "./LlmAccountsPanel.jsx";
import ElevenLabsAccountsPanel from "./ElevenLabsAccountsPanel.jsx";
import CfAccountsPanel from "./CfAccountsPanel.jsx";
import TavilyAccountsPanel from "./TavilyAccountsPanel.jsx";
import AiPermissionsPanel from "./AiPermissionsPanel.jsx";
import CustomProvidersPanel, { CustomProviderAccountsPanel } from "./CustomProvidersPanel.jsx";
import { d1Api } from "../../services/d1Api.js";

function categoryIcon(cat) {
  switch (String(cat || "").toLowerCase()) {
    case "llm":
      return <SmartToyOutlinedIcon fontSize="small" />;
    case "tts":
      return <RecordVoiceOverOutlinedIcon fontSize="small" />;
    case "image":
      return <ImageOutlinedIcon fontSize="small" />;
    case "video":
      return <VideocamOutlinedIcon fontSize="small" />;
    case "search":
      return <SearchOutlinedIcon fontSize="small" />;
    default:
      return <AutoAwesomeOutlinedIcon fontSize="small" />;
  }
}

const BUILTIN_ITEMS = [
  { key: "llm", label: "LLM", title: "LLM · Đa tài khoản", badge: "Failover tự động theo Priority", icon: <SmartToyOutlinedIcon fontSize="small" /> },
  { key: "voice", label: "Giọng nói", title: "Giọng nói (TTS) · Đa tài khoản", badge: "ElevenLabs / TTS", icon: <GraphicEqOutlinedIcon fontSize="small" /> },
  { key: "image", label: "AI Image", title: "AI Image · Đa tài khoản", badge: "Cloudflare Workers AI", icon: <ImageOutlinedIcon fontSize="small" /> },
  { key: "tavily", label: "Tavily", title: "Tavily · Đa tài khoản", badge: "Search & Extract", icon: <TravelExploreOutlinedIcon fontSize="small" /> },
];

export default function AiConfigDialog({ open, onClose, onNotify }) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const [tabKey, setTabKey] = useState("llm");
  const [customProviders, setCustomProviders] = useState([]);

  const loadCustomProviders = useCallback(async () => {
    try {
      const res = await d1Api.listCustomProviders();
      setCustomProviders(Array.isArray(res?.data) ? res.data : []);
    } catch {
      // Không chặn dialog nếu lỗi mạng tạm thời
    }
  }, []);

  useEffect(() => {
    if (open) loadCustomProviders();
  }, [open, loadCustomProviders]);

  const activeCustomProviders = customProviders.filter((p) => Number(p?.is_active) === 1);
  const selectedCustom = activeCustomProviders.find((p) => `custom:${p.slug}` === tabKey) || null;
  const selectedBuiltin = BUILTIN_ITEMS.find((it) => it.key === tabKey) || null;

  useEffect(() => {
    if (tabKey.startsWith("custom:") && !selectedCustom) {
      setTabKey("manage_custom");
    }
  }, [tabKey, selectedCustom]);

  const headerTitle = selectedBuiltin
    ? selectedBuiltin.title
    : selectedCustom
    ? `${selectedCustom.display_name} · Đa tài khoản`
    : tabKey === "permissions"
    ? "Phân quyền trợ lý AI"
    : "Quản lý dịch vụ AI tùy biến";

  const headerBadge = selectedBuiltin
    ? selectedBuiltin.badge
    : selectedCustom
    ? `{{SECRET:${selectedCustom.slug}}}`
    : tabKey === "permissions"
    ? "Chế độ chạy & giới hạn"
    : "Thêm AI mới không cần sửa code";

  const navItemSx = (active) => ({
    borderRadius: 1.75,
    py: 0.75,
    px: 1.25,
    mb: 0.5,
    bgcolor: active ? "rgba(129, 140, 248, 0.16)" : "transparent",
    color: active ? "primary.light" : "text.secondary",
    "&:hover": {
      bgcolor: active ? "rgba(129, 140, 248, 0.22)" : "action.hover",
    },
  });

  return (
    <Dialog
      PaperComponent={DraggableDialogPaper}
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="lg"
      fullScreen={isMobile}
      PaperProps={{
        sx: {
          borderRadius: isMobile ? 0 : 3,
          bgcolor: "background.paper",
          height: isMobile ? "100dvh" : "82vh",
          maxHeight: isMobile ? "100%" : 760,
          display: "flex",
          flexDirection: "column",
        },
      }}
    >
      <DialogTitle sx={{ py: 1.25, px: 2.25, flexShrink: 0 }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
          <Stack direction="row" alignItems="center" spacing={1.25}>
            <TuneOutlinedIcon fontSize="small" color="primary" />
            <Box>
              <Typography variant="subtitle1" fontWeight={700} lineHeight={1.2}>
                Quản lý AI Hub
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Kéo thanh tiêu đề để di chuyển · Kéo cạnh hoặc góc dưới-phải để co giãn
              </Typography>
            </Box>
          </Stack>
          <IconButton size="small" onClick={onClose}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </Stack>
      </DialogTitle>

      <Divider />

      <DialogContent sx={{ p: 0, flex: 1, display: "flex", flexDirection: isMobile ? "column" : "row", overflow: "hidden" }}>
        {/* Sidebar dọc (Mẫu 1) — không bao giờ bị cuộn ngang dù thêm bao nhiêu AI */}
        <Box
          sx={{
            width: isMobile ? "100%" : 228,
            flexShrink: 0,
            borderRight: isMobile ? 0 : 1,
            borderBottom: isMobile ? 1 : 0,
            borderColor: "divider",
            bgcolor: "rgba(15, 23, 42, 0.35)",
            p: 1.25,
            overflowY: "auto",
            display: "flex",
            flexDirection: isMobile ? "row" : "column",
            gap: isMobile ? 0.75 : 0,
            ...(isMobile ? { overflowX: "auto", overflowY: "hidden", whiteSpace: "nowrap", WebkitOverflowScrolling: "touch", flexWrap: "nowrap", alignItems: "center", py: 1 } : {}),
          }}
        >
          {isMobile ? (
            <>
              {BUILTIN_ITEMS.map((it) => (
                <Chip
                  key={it.key}
                  label={it.label}
                  color={tabKey === it.key ? "primary" : "default"}
                  variant={tabKey === it.key ? "filled" : "outlined"}
                  onClick={() => setTabKey(it.key)}
                />
              ))}
              {activeCustomProviders.map((p) => (
                <Chip
                  key={p.slug}
                  label={`${p.display_name} (${p.active_account_count || 0})`}
                  color={tabKey === `custom:${p.slug}` ? "primary" : "default"}
                  variant={tabKey === `custom:${p.slug}` ? "filled" : "outlined"}
                  onClick={() => setTabKey(`custom:${p.slug}`)}
                />
              ))}
              <Chip
                label="Quyền AI"
                color={tabKey === "permissions" ? "primary" : "default"}
                variant={tabKey === "permissions" ? "filled" : "outlined"}
                onClick={() => setTabKey("permissions")}
              />
              <Chip
                icon={<AddIcon />}
                label="Thêm AI"
                color={tabKey === "manage_custom" ? "primary" : "default"}
                variant={tabKey === "manage_custom" ? "filled" : "outlined"}
                onClick={() => setTabKey("manage_custom")}
              />
            </>
          ) : (
            <>
              <List dense disablePadding sx={{ flex: 1 }}>
                {BUILTIN_ITEMS.map((it) => (
                  <ListItemButton key={it.key} selected={tabKey === it.key} onClick={() => setTabKey(it.key)} sx={navItemSx(tabKey === it.key)}>
                    <ListItemIcon sx={{ minWidth: 32, color: "inherit" }}>{it.icon}</ListItemIcon>
                    <ListItemText
                      primary={it.label}
                      primaryTypographyProps={{ fontSize: "0.82rem", fontWeight: tabKey === it.key ? 700 : 500 }}
                    />
                  </ListItemButton>
                ))}

                {activeCustomProviders.length > 0 && (
                  <>
                    <Divider sx={{ my: 1 }} />
                    <Typography variant="caption" color="text.secondary" sx={{ px: 1.25, mb: 0.5, display: "block", fontSize: "0.68rem", textTransform: "uppercase", letterSpacing: 0.6 }}>
                      Dịch vụ tự thêm
                    </Typography>
                    {activeCustomProviders.map((p) => {
                      const active = tabKey === `custom:${p.slug}`;
                      return (
                        <ListItemButton key={p.slug} selected={active} onClick={() => setTabKey(`custom:${p.slug}`)} sx={navItemSx(active)}>
                          <ListItemIcon sx={{ minWidth: 32, color: "inherit" }}>{categoryIcon(p.category)}</ListItemIcon>
                          <ListItemText
                            primary={p.display_name}
                            primaryTypographyProps={{ fontSize: "0.82rem", fontWeight: active ? 700 : 500, noWrap: true }}
                          />
                          <Chip
                            size="small"
                            label={p.active_account_count ?? 0}
                            sx={{ height: 20, fontSize: "0.7rem", ml: 0.5 }}
                          />
                        </ListItemButton>
                      );
                    })}
                  </>
                )}
              </List>

              <Divider sx={{ my: 1 }} />

              <ListItemButton
                selected={tabKey === "permissions"}
                onClick={() => setTabKey("permissions")}
                sx={navItemSx(tabKey === "permissions")}
              >
                <ListItemIcon sx={{ minWidth: 32, color: "inherit" }}>
                  <LockOutlinedIcon fontSize="small" />
                </ListItemIcon>
                <ListItemText
                  primary="Quyền AI"
                  primaryTypographyProps={{ fontSize: "0.82rem", fontWeight: tabKey === "permissions" ? 700 : 500 }}
                />
              </ListItemButton>

              <Button
                fullWidth
                size="small"
                variant={tabKey === "manage_custom" ? "contained" : "outlined"}
                startIcon={<AddIcon fontSize="small" />}
                onClick={() => setTabKey("manage_custom")}
                sx={{
                  mt: 0.75,
                  borderStyle: tabKey === "manage_custom" ? "solid" : "dashed",
                  textTransform: "none",
                  fontWeight: 600,
                }}
              >
                Thêm dịch vụ AI
              </Button>
            </>
          )}
        </Box>

        {/* Vùng nội dung chính thoáng rộng */}
        <Box sx={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", overflow: "hidden" }}>
          <Box
            sx={{
              px: 2.5,
              py: 1.5,
              borderBottom: 1,
              borderColor: "divider",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 1,
              flexWrap: "wrap",
              flexShrink: 0,
            }}
          >
            <Stack direction="row" spacing={1.25} alignItems="center" flexWrap="wrap">
              <Typography variant="subtitle1" fontWeight={700}>
                {headerTitle}
              </Typography>
              <Chip
                size="small"
                label={headerBadge}
                color={tabKey === "manage_custom" || selectedCustom ? "primary" : "success"}
                variant="outlined"
                sx={{ fontSize: "0.72rem" }}
              />
            </Stack>
          </Box>

          <Box sx={{ flex: 1, overflowY: "auto", WebkitOverflowScrolling: "touch", p: { xs: 1.5, sm: 2.25 } }}>
            {tabKey === "llm" && <LlmAccountsPanel active={open && tabKey === "llm"} onNotify={onNotify} />}
            {tabKey === "voice" && <ElevenLabsAccountsPanel active={open && tabKey === "voice"} onNotify={onNotify} />}
            {tabKey === "image" && <CfAccountsPanel active={open && tabKey === "image"} onNotify={onNotify} />}
            {tabKey === "tavily" && <TavilyAccountsPanel active={open && tabKey === "tavily"} onNotify={onNotify} />}
            {selectedCustom && (
              <CustomProviderAccountsPanel
                active={open && tabKey === `custom:${selectedCustom.slug}`}
                provider={selectedCustom}
                onNotify={onNotify}
                onChanged={loadCustomProviders}
              />
            )}
            {tabKey === "permissions" && <AiPermissionsPanel active={open && tabKey === "permissions"} onNotify={onNotify} />}
            {tabKey === "manage_custom" && (
              <CustomProvidersPanel
                active={open && tabKey === "manage_custom"}
                providers={customProviders}
                onRefresh={loadCustomProviders}
                onSelectProvider={(slug) => setTabKey(`custom:${slug}`)}
                onNotify={onNotify}
              />
            )}
          </Box>
        </Box>
      </DialogContent>

      <Divider />

      <DialogActions sx={{ px: 2.5, py: 1.25, flexShrink: 0 }}>
        <Button onClick={onClose} color="inherit" size="small">
          Đóng
        </Button>
      </DialogActions>
    </Dialog>
  );
}
