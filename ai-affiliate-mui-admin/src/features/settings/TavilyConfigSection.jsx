import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Collapse,
  Divider,
  FormControlLabel,
  MenuItem,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import SaveOutlinedIcon from "@mui/icons-material/SaveOutlined";
import TuneOutlinedIcon from "@mui/icons-material/TuneOutlined";
import { d1Api } from "../../services/d1Api.js";

const DEFAULT_CFG = {
  enabled: 1,
  query_template: "{title}",
  search_depth: "basic",
  topic: "general",
  country: "vietnam",
  max_results: 5,
  top_urls_count: 3,
  time_range: "",
  include_domains: "",
  exclude_domains: "",
  extract_depth: "basic",
  include_images: 1,
  max_images: 12,
  include_answer: 0,
};

const SEARCH_DEPTH_OPTIONS = [
  { value: "basic", label: "basic (1 credit · cân bằng)" },
  { value: "fast", label: "fast (1 credit · nhanh)" },
  { value: "ultra-fast", label: "ultra-fast (1 credit · siêu nhanh)" },
  { value: "advanced", label: "advanced (2 credits · sâu hơn)" },
  { value: "account", label: "Theo cấu hình từng tài khoản" },
];

const TOPIC_OPTIONS = [
  { value: "general", label: "general (Tổng quát)" },
  { value: "news", label: "news (Tin tức)" },
  { value: "finance", label: "finance (Tài chính)" },
];

const TIME_RANGE_OPTIONS = [
  { value: "", label: "Không giới hạn thời gian" },
  { value: "day", label: "24 giờ qua (day)" },
  { value: "week", label: "7 ngày qua (week)" },
  { value: "month", label: "30 ngày qua (month)" },
  { value: "year", label: "1 năm qua (year)" },
];

const EXTRACT_DEPTH_OPTIONS = [
  { value: "basic", label: "basic (1 credit / 5 URL)" },
  { value: "advanced", label: "advanced (2 credits / 5 URL)" },
];

export default function TavilyConfigSection({ active, onNotify }) {
  const [open, setOpen] = useState(true);
  const [cfg, setCfg] = useState(DEFAULT_CFG);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const loadConfig = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await d1Api.getTavilyConfig();
      if (res?.data) {
        setCfg({ ...DEFAULT_CFG, ...res.data });
      }
    } catch (err) {
      setError(err?.message || "Không tải được cấu hình Tavily Search/Extract.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (active) loadConfig();
  }, [active, loadConfig]);

  const handleSave = async () => {
    if (!String(cfg.query_template || "").trim()) {
      setError("Vui lòng nhập mẫu từ khóa tìm kiếm (có thể dùng {title}).");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const res = await d1Api.updateTavilyConfig({
        ...cfg,
        max_results: Number(cfg.max_results || 5),
        top_urls_count: Number(cfg.top_urls_count || 3),
        max_images: Number(cfg.max_images || 12),
      });
      if (res?.data) setCfg({ ...DEFAULT_CFG, ...res.data });
      onNotify?.("Đã lưu cấu hình Tavily Search & Extract vào D1!", "success");
    } catch (err) {
      setError(err?.message || "Lưu cấu hình Tavily thất bại.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Box
      sx={{
        p: 1.75,
        border: 1,
        borderColor: "divider",
        borderRadius: 2,
        bgcolor: "background.default",
      }}
    >
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        onClick={() => setOpen((v) => !v)}
        sx={{ cursor: "pointer", userSelect: "none" }}
      >
        <Stack direction="row" spacing={0.75} alignItems="center">
          <TuneOutlinedIcon sx={{ fontSize: 17, color: "primary.main" }} />
          <Typography variant="caption" fontWeight={700}>
            CẤU HÌNH TAVILY SEARCH & EXTRACT (D1)
          </Typography>
        </Stack>
        {open ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
      </Stack>

      <Collapse in={open}>
        <Divider sx={{ my: 1.25 }} />
        {error && (
          <Alert severity="error" variant="outlined" sx={{ mb: 1.25 }}>
            {error}
          </Alert>
        )}

        {loading ? (
          <Stack alignItems="center" py={2}>
            <CircularProgress size={20} />
          </Stack>
        ) : (
          <Stack spacing={1.5}>
            <FormControlLabel
              control={
                <Switch
                  size="small"
                  checked={Number(cfg.enabled) === 1}
                  onChange={(e) => setCfg((c) => ({ ...c, enabled: e.target.checked ? 1 : 0 }))}
                />
              }
              label={
                <Typography variant="caption" fontWeight={600}>
                  Tự động chạy Tavily khi thêm sản phẩm mới
                </Typography>
              }
            />

            <TextField
              label="Mẫu từ khóa tìm kiếm (query_template)"
              size="small"
              fullWidth
              value={cfg.query_template}
              onChange={(e) => setCfg((c) => ({ ...c, query_template: e.target.value }))}
              helperText="Dùng {title} để tự chèn tên sản phẩm. Mặc định: {title}"
            />

            <Stack direction={{ xs: "column", sm: "row" }} spacing={1.25}>
              <TextField
                select
                label="Search depth"
                size="small"
                fullWidth
                value={cfg.search_depth}
                onChange={(e) => setCfg((c) => ({ ...c, search_depth: e.target.value }))}
              >
                {SEARCH_DEPTH_OPTIONS.map((o) => (
                  <MenuItem key={o.value} value={o.value}>
                    {o.label}
                  </MenuItem>
                ))}
              </TextField>

              <TextField
                select
                label="Chủ đề (topic)"
                size="small"
                fullWidth
                value={cfg.topic}
                onChange={(e) => setCfg((c) => ({ ...c, topic: e.target.value }))}
              >
                {TOPIC_OPTIONS.map((o) => (
                  <MenuItem key={o.value} value={o.value}>
                    {o.label}
                  </MenuItem>
                ))}
              </TextField>

              <TextField
                label="Quốc gia (country)"
                size="small"
                fullWidth
                value={cfg.country}
                onChange={(e) => setCfg((c) => ({ ...c, country: e.target.value }))}
                placeholder="vietnam"
                helperText="Áp dụng khi topic = general"
              />
            </Stack>

            <Stack direction={{ xs: "column", sm: "row" }} spacing={1.25}>
              <TextField
                label="Số kết quả Search"
                size="small"
                type="number"
                inputProps={{ min: 1, max: 20 }}
                fullWidth
                value={cfg.max_results}
                onChange={(e) => setCfg((c) => ({ ...c, max_results: e.target.value }))}
              />
              <TextField
                label="Top URL score cao (Extract)"
                size="small"
                type="number"
                inputProps={{ min: 1, max: 5 }}
                fullWidth
                value={cfg.top_urls_count}
                onChange={(e) => setCfg((c) => ({ ...c, top_urls_count: e.target.value }))}
              />
              <TextField
                label="Giới hạn ảnh Raw"
                size="small"
                type="number"
                inputProps={{ min: 1, max: 20 }}
                fullWidth
                value={cfg.max_images}
                onChange={(e) => setCfg((c) => ({ ...c, max_images: e.target.value }))}
              />
            </Stack>

            <Stack direction={{ xs: "column", sm: "row" }} spacing={1.25}>
              <TextField
                select
                label="Khoảng thời gian (time_range)"
                size="small"
                fullWidth
                value={cfg.time_range}
                onChange={(e) => setCfg((c) => ({ ...c, time_range: e.target.value }))}
              >
                {TIME_RANGE_OPTIONS.map((o) => (
                  <MenuItem key={o.value} value={o.value}>
                    {o.label}
                  </MenuItem>
                ))}
              </TextField>

              <TextField
                select
                label="Extract depth"
                size="small"
                fullWidth
                value={cfg.extract_depth}
                onChange={(e) => setCfg((c) => ({ ...c, extract_depth: e.target.value }))}
              >
                {EXTRACT_DEPTH_OPTIONS.map((o) => (
                  <MenuItem key={o.value} value={o.value}>
                    {o.label}
                  </MenuItem>
                ))}
              </TextField>
            </Stack>

            <TextField
              label="Chỉ ưu tiên domain (include_domains)"
              size="small"
              fullWidth
              value={cfg.include_domains}
              onChange={(e) => setCfg((c) => ({ ...c, include_domains: e.target.value }))}
              placeholder="VD: cellphones.com.vn, thegioididong.com, fptshop.com.vn"
              helperText="Để trống để tìm toàn web. Phân cách bằng dấu phẩy."
            />

            <TextField
              label="Loại trừ domain (exclude_domains)"
              size="small"
              fullWidth
              value={cfg.exclude_domains}
              onChange={(e) => setCfg((c) => ({ ...c, exclude_domains: e.target.value }))}
              placeholder="VD: facebook.com, youtube.com, tiktok.com"
              helperText="Phân cách bằng dấu phẩy."
            />

            <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
              <FormControlLabel
                control={
                  <Switch
                    size="small"
                    checked={Number(cfg.include_images) === 1}
                    onChange={(e) =>
                      setCfg((c) => ({ ...c, include_images: e.target.checked ? 1 : 0 }))
                    }
                  />
                }
                label={<Typography variant="caption">Lấy ảnh lưu vào Image Raw</Typography>}
              />
              <FormControlLabel
                control={
                  <Switch
                    size="small"
                    checked={Number(cfg.include_answer) === 1}
                    onChange={(e) =>
                      setCfg((c) => ({ ...c, include_answer: e.target.checked ? 1 : 0 }))
                    }
                  />
                }
                label={<Typography variant="caption">Kèm Tavily Answer</Typography>}
              />
            </Stack>

            <Stack direction="row" justifyContent="flex-end">
              <Button
                size="small"
                variant="contained"
                startIcon={
                  saving ? <CircularProgress size={14} color="inherit" /> : <SaveOutlinedIcon fontSize="small" />
                }
                onClick={handleSave}
                disabled={saving}
              >
                Lưu cấu hình tìm kiếm
              </Button>
            </Stack>
          </Stack>
        )}
      </Collapse>
    </Box>
  );
}
