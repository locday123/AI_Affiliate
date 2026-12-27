import React, { useMemo, useState } from "react";
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import CloseIcon from "@mui/icons-material/Close";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import HistoryIcon from "@mui/icons-material/History";
import RestoreIcon from "@mui/icons-material/Restore";
import DraggableDialogPaper from "../../components/DraggableDialogPaper.jsx";
import AiLearningsPanel from "../../features/settings/AiLearningsPanel.jsx";
import RuleCoachChat from "../../features/settings/RuleCoachChat.jsx";
import PromptsTab from "../../features/prompts/PromptsTab.jsx";
import { d1Api } from "../../services/d1Api.js";

function groupPromptsByKey(items) {
  const map = new Map();
  for (const row of Array.isArray(items) ? items : []) {
    const key = String(row?.prompt_key || "").trim();
    if (!key) continue;
    if (!map.has(key)) {
      map.set(key, {
        prompt_key: key,
        active: null,
        latestVersion: 0,
        versions: [],
      });
    }
    const g = map.get(key);
    g.versions.push(row);
    const ver = Number(row.version || 0);
    if (ver > g.latestVersion) g.latestVersion = ver;
    if (!g.active && Number(row.is_active ?? 0) === 1) {
      g.active = row;
    }
  }
  return Array.from(map.values())
    .map((g) => {
      g.versions.sort((a, b) => Number(b.version || 0) - Number(a.version || 0) || Number(b.id || 0) - Number(a.id || 0));
      return {
        ...g,
        active: g.active || g.versions[0] || null,
      };
    })
    .sort((a, b) => a.prompt_key.localeCompare(b.prompt_key));
}

export default function AiStudioWindow({
  prompts = [],
  onNotify,
  onRefreshData,
  onCreatePrompt,
  onUpdatePrompt,
  onDeletePrompt,
}) {
  const [tab, setTab] = useState(0);
  const [busyKey, setBusyKey] = useState(null);
  const [editor, setEditor] = useState(null); // { isNew, prompt_key, name, system_prompt, user_template, nextVersion }
  const [historyGroup, setHistoryGroup] = useState(null);

  const groups = useMemo(() => groupPromptsByKey(prompts), [prompts]);

  const handleOpenEdit = (group) => {
    const act = group.active || {};
    setEditor({
      isNew: false,
      prompt_key: group.prompt_key,
      name: act.name || group.prompt_key,
      system_prompt: act.system_prompt || "",
      user_template: act.user_template || "",
      nextVersion: Number(group.latestVersion || 0) + 1,
    });
  };

  const handleOpenNew = () => {
    setEditor({
      isNew: true,
      prompt_key: "",
      name: "",
      system_prompt: "",
      user_template: "",
      nextVersion: 1,
    });
  };

  const handlePublish = async () => {
    if (!editor) return;
    const key = String(editor.prompt_key || "").trim();
    const sys = String(editor.system_prompt || "").trim();
    if (!key || !sys) {
      onNotify?.("Vui lòng nhập đầy đủ Prompt Key và nội dung System Prompt.", "warning");
      return;
    }
    setBusyKey(`pub:${key}`);
    try {
      const res = await d1Api.publishPromptVersion({
        prompt_key: key,
        name: String(editor.name || key).trim(),
        system_prompt: sys,
        user_template: editor.user_template,
      });
      const ver = res?.data?.version || editor.nextVersion;
      onNotify?.(`Đã xuất bản "${key}" (v${ver}) và tự kích hoạt trong D1!`, "success");
      setEditor(null);
      await onRefreshData?.();
    } catch (err) {
      onNotify?.(err?.message || "Không thể xuất bản phiên bản mới.", "error");
    } finally {
      setBusyKey(null);
    }
  };

  const handleActivate = async (row) => {
    if (!row?.id) return;
    setBusyKey(`act:${row.id}`);
    try {
      await d1Api.activatePromptVersion(row.id);
      onNotify?.(`Đã kích hoạt lại "${row.prompt_key}" v${row.version || 1}!`, "success");
      setHistoryGroup(null);
      await onRefreshData?.();
    } catch (err) {
      onNotify?.(err?.message || "Không thể rollback phiên bản.", "error");
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <Box sx={{ p: 1.5 }}>
      <Tabs
        value={tab}
        onChange={(_, v) => setTab(v)}
        sx={{ minHeight: 40, borderBottom: 1, borderColor: "divider", mb: 2 }}
      >
        <Tab label="Trợ lý AI & Prompts" sx={{ minHeight: 40, fontSize: "0.8rem", fontWeight: 600 }} />
        <Tab
          label={`Thư viện Prompts (${Array.isArray(prompts) ? prompts.length : 0})`}
          sx={{ minHeight: 40, fontSize: "0.8rem", fontWeight: 600 }}
        />
        <Tab label="Quy tắc cũ (ai_learnings)" sx={{ minHeight: 40, fontSize: "0.8rem", fontWeight: 600 }} />
      </Tabs>

      {tab === 0 && (
        <Stack spacing={2}>
          <Box>
            <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1}>
              <Box>
                <Typography variant="subtitle2" fontWeight={700}>
                  Prompts đang hoạt động ({groups.length} key trong D1)
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Mỗi nút hành động dùng đúng 1 prompt active theo key. Thêm key mới ở đây (VD: video_product_reel) là Trợ lý AI tự đọc thấy ngay.
                </Typography>
              </Box>
              <Button size="small" variant="outlined" startIcon={<AddIcon fontSize="small" />} onClick={handleOpenNew}>
                Thêm Key mới
              </Button>
            </Stack>

            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", md: "repeat(3, 1fr)" },
                gap: 1.25,
              }}
            >
              {groups.map((g) => {
                const act = g.active;
                return (
                  <Card key={g.prompt_key} variant="outlined" sx={{ borderRadius: 2 }}>
                    <CardContent sx={{ p: 1.5, "&:last-child": { pb: 1.5 } }}>
                      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={0.5} mb={0.5}>
                        <Typography variant="body2" fontWeight={700} noWrap title={act?.name || g.prompt_key}>
                          {act?.name || g.prompt_key}
                        </Typography>
                        <Chip
                          size="small"
                          color="success"
                          label={`v${act?.version || 1}`}
                          sx={{ height: 20, fontSize: "0.68rem", fontWeight: 700, flexShrink: 0 }}
                        />
                      </Stack>
                      <Typography variant="caption" color="text.secondary" sx={{ fontFamily: "monospace", display: "block", mb: 0.75 }}>
                        {g.prompt_key}
                      </Typography>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{
                          display: "-webkit-box",
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: "vertical",
                          overflow: "hidden",
                          minHeight: 32,
                          mb: 1,
                        }}
                      >
                        {act?.system_prompt || "(Trống)"}
                      </Typography>
                      <Stack direction="row" spacing={0.75} justifyContent="flex-end">
                        <Button
                          size="small"
                          color="inherit"
                          startIcon={<HistoryIcon sx={{ fontSize: 14 }} />}
                          onClick={() => setHistoryGroup(g)}
                          sx={{ fontSize: "0.7rem", py: 0.25 }}
                        >
                          Lịch sử ({g.versions.length})
                        </Button>
                        <Button
                          size="small"
                          variant="contained"
                          startIcon={<EditOutlinedIcon sx={{ fontSize: 14 }} />}
                          onClick={() => handleOpenEdit(g)}
                          sx={{ fontSize: "0.7rem", py: 0.25 }}
                        >
                          Sửa
                        </Button>
                      </Stack>
                    </CardContent>
                  </Card>
                );
              })}
            </Box>
          </Box>

          <RuleCoachChat onApplied={onRefreshData} onNotify={onNotify} />
        </Stack>
      )}

      {tab === 1 && (
        <PromptsTab
          items={prompts}
          onNotify={onNotify}
          onCreate={onCreatePrompt}
          onUpdate={onUpdatePrompt}
          onDelete={onDeletePrompt}
        />
      )}

      {tab === 2 && <AiLearningsPanel active onNotify={onNotify} />}

      {/* Dialog Sửa / Thêm Key mới -> Xuất bản v(N+1) */}
      <Dialog
        PaperComponent={DraggableDialogPaper}
        open={Boolean(editor)}
        onClose={() => !busyKey && setEditor(null)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle sx={{ pb: 1 }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Typography variant="subtitle1" fontWeight={700}>
              {editor?.isNew
                ? "Thêm Prompt Key mới (v1)"
                : `Xuất bản ${editor?.prompt_key} → v${editor?.nextVersion}`}
            </Typography>
            <IconButton size="small" onClick={() => setEditor(null)} disabled={Boolean(busyKey)}>
              <CloseIcon fontSize="small" />
            </IconButton>
          </Stack>
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={1.5}>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
              <TextField
                size="small"
                fullWidth
                label="Prompt Key (mã cố định trong D1)"
                placeholder="VD: video_product_reel"
                value={editor?.prompt_key || ""}
                disabled={!editor?.isNew}
                onChange={(e) => setEditor((p) => ({ ...p, prompt_key: e.target.value }))}
              />
              <TextField
                size="small"
                fullWidth
                label="Tên hiển thị"
                placeholder="VD: Tạo video AI"
                value={editor?.name || ""}
                onChange={(e) => setEditor((p) => ({ ...p, name: e.target.value }))}
              />
            </Stack>
            <TextField
              size="small"
              fullWidth
              multiline
              minRows={6}
              maxRows={14}
              label="System Prompt"
              value={editor?.system_prompt || ""}
              onChange={(e) => setEditor((p) => ({ ...p, system_prompt: e.target.value }))}
              InputProps={{ sx: { fontFamily: "monospace", fontSize: "0.78rem" } }}
            />
            <TextField
              size="small"
              fullWidth
              multiline
              minRows={2}
              maxRows={6}
              label="User Template (tùy chọn)"
              value={editor?.user_template || ""}
              onChange={(e) => setEditor((p) => ({ ...p, user_template: e.target.value }))}
              InputProps={{ sx: { fontFamily: "monospace", fontSize: "0.76rem" } }}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditor(null)} disabled={Boolean(busyKey)}>
            Hủy
          </Button>
          <Button
            variant="contained"
            onClick={handlePublish}
            disabled={Boolean(busyKey)}
            startIcon={busyKey ? <CircularProgress size={14} color="inherit" /> : null}
          >
            {editor?.isNew ? "Lưu & kích hoạt v1" : `Lưu thành v${editor?.nextVersion}`}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Dialog Lịch sử phiên bản & Rollback 1-click */}
      <Dialog
        PaperComponent={DraggableDialogPaper}
        open={Boolean(historyGroup)}
        onClose={() => !busyKey && setHistoryGroup(null)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle sx={{ pb: 1 }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Typography variant="subtitle1" fontWeight={700}>
              Lịch sử: {historyGroup?.prompt_key}
            </Typography>
            <IconButton size="small" onClick={() => setHistoryGroup(null)} disabled={Boolean(busyKey)}>
              <CloseIcon fontSize="small" />
            </IconButton>
          </Stack>
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={1.25}>
            {(historyGroup?.versions || []).map((v) => {
              const isAct = Number(v.is_active ?? 0) === 1;
              return (
                <Card key={v.id} variant="outlined" sx={{ borderColor: isAct ? "success.main" : "divider" }}>
                  <CardContent sx={{ p: 1.25, "&:last-child": { pb: 1.25 } }}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center" mb={0.5}>
                      <Stack direction="row" spacing={0.75} alignItems="center">
                        <Chip
                          size="small"
                          color={isAct ? "success" : "default"}
                          label={`v${v.version || 1}${isAct ? " · Đang dùng" : ""}`}
                          sx={{ height: 20, fontSize: "0.68rem" }}
                        />
                        <Typography variant="caption" color="text.secondary">
                          #{v.id} · {v.name}
                        </Typography>
                      </Stack>
                      {!isAct && (
                        <Tooltip title="Kích hoạt lại phiên bản này">
                          <Button
                            size="small"
                            variant="outlined"
                            startIcon={busyKey === `act:${v.id}` ? <CircularProgress size={12} /> : <RestoreIcon sx={{ fontSize: 14 }} />}
                            disabled={Boolean(busyKey)}
                            onClick={() => handleActivate(v)}
                            sx={{ fontSize: "0.7rem", py: 0.2 }}
                          >
                            Kích hoạt lại
                          </Button>
                        </Tooltip>
                      )}
                    </Stack>
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{
                        display: "block",
                        whiteSpace: "pre-line",
                        fontFamily: "monospace",
                        maxHeight: 90,
                        overflow: "auto",
                      }}
                    >
                      {v.system_prompt}
                    </Typography>
                  </CardContent>
                </Card>
              );
            })}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setHistoryGroup(null)}>Đóng</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
