import React, { useCallback, useEffect, useState } from "react";
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Stack,
  Tab,
  Tabs,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import AddCircleOutlineIcon from "@mui/icons-material/AddCircleOutline";
import DraggableDialogPaper from "../../components/DraggableDialogPaper.jsx";
import TuneOutlinedIcon from "@mui/icons-material/TuneOutlined";
import LlmAccountsPanel from "./LlmAccountsPanel.jsx";
import ElevenLabsAccountsPanel from "./ElevenLabsAccountsPanel.jsx";
import CfAccountsPanel from "./CfAccountsPanel.jsx";
import TavilyAccountsPanel from "./TavilyAccountsPanel.jsx";
import AiPermissionsPanel from "./AiPermissionsPanel.jsx";
import CustomProvidersPanel, { CustomProviderAccountsPanel } from "./CustomProvidersPanel.jsx";
import { d1Api } from "../../services/d1Api.js";

export default function AiConfigDialog({ open, onClose, onNotify }) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const [tabKey, setTabKey] = useState("llm");
  const [customProviders, setCustomProviders] = useState([]);

  const loadCustomProviders = useCallback(async () => {
    try {
      const res = await d1Api.listCustomProviders();
      const list = Array.isArray(res?.data) ? res.data : [];
      setCustomProviders(list);
    } catch {
      // Không chặn dialog nếu bảng chưa có dữ liệu hoặc lỗi mạng tạm thời
    }
  }, []);

  useEffect(() => {
    if (open) loadCustomProviders();
  }, [open, loadCustomProviders]);

  const activeCustomProviders = customProviders.filter((p) => Number(p?.is_active) === 1);
  const selectedCustom = activeCustomProviders.find((p) => `custom:${p.slug}` === tabKey) || null;

  useEffect(() => {
    if (tabKey.startsWith("custom:") && !selectedCustom) {
      setTabKey("manage_custom");
    }
  }, [tabKey, selectedCustom]);

  return (
    <Dialog
      PaperComponent={DraggableDialogPaper}
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="md"
      fullScreen={isMobile}
      PaperProps={{
        sx: {
          borderRadius: isMobile ? 0 : 3,
          bgcolor: "background.paper",
        },
      }}
    >
      <DialogTitle sx={{ pb: 1.5 }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
          <Stack direction="row" alignItems="center" spacing={1}>
            <TuneOutlinedIcon fontSize="small" color="primary" />
            <Box>
              <Typography variant="subtitle1" fontWeight={700} lineHeight={1.2}>
                Cấu hình AI (Đa tài khoản D1)
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Ưu tiên theo Priority — tự chuyển tài khoản dự phòng khi hết quota · Tự thêm dịch vụ AI mới trên UI
              </Typography>
            </Box>
          </Stack>
          <IconButton size="small" onClick={onClose}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </Stack>
      </DialogTitle>

      <Divider />

      <Tabs
        value={tabKey}
        onChange={(_, v) => setTabKey(v)}
        variant="scrollable"
        scrollButtons="auto"
        sx={{ minHeight: 42, borderBottom: 1, borderColor: "divider" }}
      >
        <Tab value="llm" label="LLM (Đa TK)" sx={{ minHeight: 42, fontSize: "0.78rem", fontWeight: 600 }} />
        <Tab value="voice" label="Giọng nói (Đa TK)" sx={{ minHeight: 42, fontSize: "0.78rem", fontWeight: 600 }} />
        <Tab value="image" label="AI Image (Đa TK)" sx={{ minHeight: 42, fontSize: "0.78rem", fontWeight: 600 }} />
        <Tab value="tavily" label="Tavily (Đa TK)" sx={{ minHeight: 42, fontSize: "0.78rem", fontWeight: 600 }} />
        {activeCustomProviders.map((p) => (
          <Tab
            key={p.slug}
            value={`custom:${p.slug}`}
            label={`${p.display_name} (Đa TK)`}
            sx={{ minHeight: 42, fontSize: "0.78rem", fontWeight: 600 }}
          />
        ))}
        <Tab value="permissions" label="Quyền AI" sx={{ minHeight: 42, fontSize: "0.78rem", fontWeight: 600 }} />
        <Tab
          value="manage_custom"
          icon={<AddCircleOutlineIcon sx={{ fontSize: 16 }} />}
          iconPosition="start"
          label="Thêm AI"
          sx={{ minHeight: 42, fontSize: "0.78rem", fontWeight: 700 }}
        />
      </Tabs>

      <DialogContent sx={{ pt: 2.5 }}>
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
      </DialogContent>

      <Divider />

      <DialogActions sx={{ px: 2.5, py: 1.5 }}>
        <Button onClick={onClose} color="inherit">
          Đóng
        </Button>
      </DialogActions>
    </Dialog>
  );
}
