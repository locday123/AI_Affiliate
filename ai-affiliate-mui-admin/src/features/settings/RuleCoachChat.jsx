import React, { useEffect, useRef, useState } from "react";
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  IconButton,
  MenuItem,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import SendIcon from "@mui/icons-material/Send";
import DeleteSweepOutlinedIcon from "@mui/icons-material/DeleteSweepOutlined";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import SmartToyOutlinedIcon from "@mui/icons-material/SmartToyOutlined";
import BuildOutlinedIcon from "@mui/icons-material/BuildOutlined";
import DoneAllIcon from "@mui/icons-material/DoneAll";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import StorageOutlinedIcon from "@mui/icons-material/StorageOutlined";
import { aiApi } from "../../services/aiApi.js";
import { d1Api } from "../../services/d1Api.js";
import { autoEnrichProductAfterCreate } from "../../services/productEnrich.js";

const COACH_SCOPE_LABELS = {
  global: "Chung (Global)",
  enrich: "Tavily Enrich",
  script: "Kịch bản AI",
  voice: "Giọng nói / TTS",
  image: "AI Image",
};

const QUICK_STARTERS = [
  "Xem tất cả prompt đang active hiện tại trong D1",
  "Cập nhật prompt script_hook_cta: viết ngắn gọn dưới 150 từ, Hook 3 giây đầu thật cuốn",
  "Cập nhật prompt product_enrich: ưu tiên giá VNĐ và review từ người dùng thật",
];

function proposalTitle(pr) {
  if (pr.kind === "prompt") {
    const verTxt = pr.next_version ? ` (v${pr.next_version})` : "";
    return `Xuất bản Prompt: ${pr.prompt_key}${verTxt}`;
  }
  if (pr.kind === "prompt_activate") {
    return `Rollback ${pr.prompt_key} → v${pr.version || 1}`;
  }
  if (pr.kind === "product_update") return `Cập nhật SP #${pr.target_id}: ${pr.product_title || ""}`;
  if (pr.kind === "db_write") return `${pr.action === "update" ? "Cập nhật" : "Thêm"} ${pr.table}${pr.target_id ? ` #${pr.target_id}` : ""}`;
  if (pr.kind === "video_generate_script") return `Tạo kịch bản SP #${pr.target_id} (${pr.prompt_key || "script_hook_cta"})`;
  if (pr.kind === "product_enrich") return `Tavily Enrich SP #${pr.target_id}: ${pr.product_title || ""}`;
  if (pr.kind === "product_create") return `Thêm sản phẩm: ${pr.payload?.title || "Mới"}`;
  if (pr.kind === "product_toggle_ai") return `${pr.ai_enabled ? "Bật" : "Tắt"} AI cho SP #${pr.target_id}`; 
  if (pr.kind === "tavily_config") return "Cập nhật cấu hình Tavily";
  if (pr.action === "update") return `Cập nhật #${pr.target_id || "?"}`;
  if (pr.action === "reject") return `Bỏ qua #${pr.target_id || "?"}`;
  return "Tạo quy tắc mới";
}

function proposalColor(pr) {
  if (pr.kind === "prompt") return "secondary";
  if (pr.kind === "prompt_activate") return "info";
  if (pr.kind === "product_update") return "info";
  if (pr.kind === "db_write") return "secondary";
  if (pr.kind === "video_generate_script") return "success";
  if (pr.kind === "product_enrich") return "warning";
  if (pr.kind === "product_create") return "success";
  if (pr.kind === "product_toggle_ai") return "info";
  if (pr.kind === "tavily_config") return "warning";
  if (pr.action === "update") return "info";
  if (pr.action === "reject") return "warning";
  return "success";
}

function ThinkingBlock({ live = false, statusText = "", reasoningLog = [], steps = [], elapsedMs = 0 }) {
  const [open, setOpen] = useState(live);
  useEffect(() => {
    setOpen(live);
  }, [live]);

  const hasContent = Boolean(statusText) || reasoningLog.length > 0 || steps.length > 0;
  if (!live && !hasContent) return null;

  const doneCount = steps.filter((s) => s.done).length || steps.length;
  const secs = elapsedMs > 0 ? `${(elapsedMs / 1000).toFixed(1)}s` : "";
  const headerText = live
    ? "Đang suy nghĩ..."
    : `Đã suy nghĩ${doneCount ? ` (${doneCount} bước` : ""}${secs ? `${doneCount ? " · " : " ("}${secs})` : doneCount ? ")" : ""}`;

  return (
    <Box sx={{ mb: live ? 0 : 0.9 }}>
      <Stack
        direction="row"
        alignItems="center"
        spacing={0.75}
        onClick={() => setOpen((v) => !v)}
        sx={{
          cursor: "pointer",
          userSelect: "none",
          py: 0.25,
          width: "fit-content",
          opacity: 0.92,
          "&:hover": { opacity: 1 },
        }}
      >
        {live ? (
          <Box
            sx={{
              display: "inline-flex",
              alignItems: "center",
              gap: "3px",
              "& span": {
                width: 4,
                height: 4,
                borderRadius: "50%",
                bgcolor: "text.primary",
                animation: "affThinkPulse 1.1s infinite ease-in-out",
              },
              "& span:nth-of-type(2)": { animationDelay: "0.18s" },
              "& span:nth-of-type(3)": { animationDelay: "0.36s" },
              "@keyframes affThinkPulse": {
                "0%, 80%, 100%": { opacity: 0.25, transform: "translateY(0)" },
                "40%": { opacity: 1, transform: "translateY(-2px)" },
              },
            }}
          >
            <span />
            <span />
            <span />
          </Box>
        ) : (
          <BuildOutlinedIcon sx={{ fontSize: 13, color: "text.secondary" }} />
        )}
        <Typography variant="caption" fontWeight={600} color={live ? "text.primary" : "text.secondary"} sx={{ fontSize: "0.75rem" }}>
          {headerText}
        </Typography>
        {open ? (
          <ExpandLessIcon sx={{ fontSize: 15, color: "text.secondary" }} />
        ) : (
          <ExpandMoreIcon sx={{ fontSize: 15, color: "text.secondary" }} />
        )}
      </Stack>

      {open && (
        <Box
          sx={{
            mt: 0.5,
            ml: 0.75,
            pl: 1.5,
            borderLeft: 2,
            borderColor: "divider",
            display: "flex",
            flexDirection: "column",
            gap: 0.65,
          }}
        >
          {reasoningLog.map((txt, i) => (
            <Typography
              key={`r-${i}`}
              variant="caption"
              color="text.secondary"
              sx={{ whiteSpace: "pre-line", fontSize: "0.73rem", lineHeight: 1.5, fontStyle: "italic" }}
            >
              {txt}
            </Typography>
          ))}
          {live && statusText && steps.length === 0 && reasoningLog.length === 0 && (
            <Typography variant="caption" color="text.secondary" sx={{ fontSize: "0.73rem" }}>
              {statusText}
            </Typography>
          )}
          {steps.map((st, idx) => (
            <Stack key={`${st.tool}-${idx}`} direction="row" spacing={0.75} alignItems="center">
              {st.done ? (
                <StorageOutlinedIcon sx={{ fontSize: 13, color: "text.secondary" }} />
              ) : (
                <CircularProgress size={11} thickness={5} />
              )}
              <Typography
                variant="caption"
                color={st.done ? "text.primary" : "info.main"}
                sx={{ fontSize: "0.73rem", lineHeight: 1.4 }}
              >
                {st.summary || st.tool}
              </Typography>
            </Stack>
          ))}
        </Box>
      )}
    </Box>
  );
}


function renderInlineMd(text, keyPrefix = "i") {
  const parts = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;
  let last = 0;
  let m;
  let idx = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith("**") && tok.endsWith("**")) {
      parts.push(<strong key={`${keyPrefix}-b-${idx++}`}>{tok.slice(2, -2)}</strong>);
    } else if (tok.startsWith("`") && tok.endsWith("`")) {
      parts.push(
        <Box
          key={`${keyPrefix}-c-${idx++}`}
          component="code"
          sx={{
            px: 0.6,
            py: 0.1,
            mx: 0.15,
            borderRadius: 0.8,
            bgcolor: "rgba(148,163,184,0.18)",
            fontFamily: "monospace",
            fontSize: "0.78em",
          }}
        >
          {tok.slice(1, -1)}
        </Box>
      );
    } else if (tok.startsWith("*") && tok.endsWith("*")) {
      parts.push(<em key={`${keyPrefix}-em-${idx++}`}>{tok.slice(1, -1)}</em>);
    }
    last = re.lastIndex;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

function renderCompactMarkdown(content) {
  const lines = String(content || "").split(/\r?\n/);
  const nodes = [];
  lines.forEach((line, i) => {
    const trimmed = line.trim();
    if (!trimmed) {
      nodes.push(<Box key={`sp-${i}`} sx={{ height: 6 }} />);
      return;
    }
    const bulletMatch = trimmed.match(/^([*\-•]|\d+\.)\s+(.*)$/);
    if (bulletMatch) {
      const marker = bulletMatch[1] === "*" || bulletMatch[1] === "-" ? "•" : bulletMatch[1];
      nodes.push(
        <Box key={`li-${i}`} sx={{ display: "flex", gap: 0.75, pl: 0.75, my: 0.2 }}>
          <Box component="span" sx={{ opacity: 0.75, flexShrink: 0 }}>{marker}</Box>
          <Box component="span" sx={{ flex: 1 }}>{renderInlineMd(bulletMatch[2], `l${i}`)}</Box>
        </Box>
      );
    } else {
      nodes.push(
        <Box key={`p-${i}`} sx={{ my: 0.15 }}>
          {renderInlineMd(line, `p${i}`)}
        </Box>
      );
    }
  });
  return nodes;
}

export default function RuleCoachChat({ onApplied, onNotify }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [applyingKey, setApplyingKey] = useState(null);
  const [error, setError] = useState("");
  const [liveThinking, setLiveThinking] = useState({ statusText: "", reasoningLog: [], steps: [] });
  const listRef = useRef(null);

  useEffect(() => {
    const el = listRef.current;
    if (!el || (!messages.length && !sending)) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages, sending, liveThinking]);

  const sendMessage = async (textOverride) => {
    const content = String(textOverride ?? input).trim();
    if (!content || sending) return;
    setError("");
    setInput("");

    const userMsg = { id: `u-${Date.now()}`, role: "user", content };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setSending(true);

    setLiveThinking({ statusText: "Đang khởi tạo AI Orchestrator...", reasoningLog: [], steps: [] });
    try {
      const apiMessages = nextHistory.map((m) => ({
        role: m.role,
        content: m.content,
      }));
      const AUTO_WRITE_TOOLS = new Set([
        "create_product",
        "update_product",
        "delete_product",
        "toggle_product_ai",
        "enrich_product",
        "generate_script",
        "generate_image",
        "generate_voice",
        "run_video_qa",
        "delete_video",
        "set_autopilot_mode",
        "db_write_record",
        "update_prompt_inplace",
      ]);
      let didAutoMutateDb = false;
      let finalData = null;
      await aiApi.orchestrateStream({ messages: apiMessages }, (evt) => {
        if (!evt || !evt.type) return;
        const { type, data } = evt;
        if (type === "status") {
          setLiveThinking((prev) => ({ ...prev, statusText: String(data?.text || "") }));
        } else if (type === "reasoning" && data?.text) {
          setLiveThinking((prev) => ({
            ...prev,
            reasoningLog: [...prev.reasoningLog, String(data.text)],
          }));
        } else if (type === "tool_start") {
          setLiveThinking((prev) => ({
            ...prev,
            steps: [...prev.steps, { tool: data?.tool || "tool", summary: data?.summary || data?.tool, done: false }],
          }));
        } else if (type === "tool_done") {
          if (AUTO_WRITE_TOOLS.has(String(data?.tool || ""))) {
            didAutoMutateDb = true;
          }
          setLiveThinking((prev) => {
            const next = [...prev.steps];
            const idx = [...next].reverse().findIndex((s) => s.tool === data?.tool && !s.done);
            if (idx >= 0) {
              const realIdx = next.length - 1 - idx;
              next[realIdx] = { ...next[realIdx], summary: data?.summary || next[realIdx].summary, done: true };
            } else {
              next.push({ tool: data?.tool || "tool", summary: data?.summary || data?.tool, done: true });
            }
            return { ...prev, steps: next };
          });
        } else if (type === "error") {
          throw new Error(data?.error || "Lỗi xử lý AI Orchestrator.");
        } else if (type === "done") {
          finalData = data || {};
        }
      });

      if (didAutoMutateDb) {
        Promise.resolve(onApplied?.()).catch(() => {});
      }
      if (finalData) {
        const d = finalData;
        const proposals = Array.isArray(d.proposals)
          ? d.proposals.map((pr, idx) => ({
              ...pr,
              _pid: `${Date.now()}-${idx}`,
              kind: pr.kind || "rule",
              status: "pending",
            }))
          : [];
        const steps = Array.isArray(d.tool_trace)
          ? d.tool_trace.map((t) => ({ tool: t.tool, summary: t.summary, done: true }))
          : [];
        const assistantMsg = {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: String(d.reply || "Mình đã kiểm tra xong."),
          tool_trace: Array.isArray(d.tool_trace) ? d.tool_trace : [],
          steps,
          reasoning_log: Array.isArray(d.reasoning_log) ? d.reasoning_log : [],
          elapsed_ms: Number(d.elapsed_ms || 0),
          clarify_options: Array.isArray(d.clarify_options) ? d.clarify_options : [],
          proposals,
        };
        setMessages((prev) => [...prev, assistantMsg]);
      }
    } catch (err) {
      setError(err?.message || "Không gửi được yêu cầu tới AI Orchestrator.");
    } finally {
      setSending(false);
      setLiveThinking({ statusText: "", reasoningLog: [], steps: [] });
    }
  };

  const updateProposalField = (msgId, pid, field, value) => {
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== msgId) return m;
        return {
          ...m,
          proposals: (m.proposals || []).map((p) =>
            p._pid === pid ? { ...p, [field]: value } : p
          ),
        };
      })
    );
  };

  const setProposalStatus = (msgId, pid, status) => {
    updateProposalField(msgId, pid, "status", status);
  };

  const executeSingleProposal = async (pr) => {
    if (pr.kind === "prompt") {
      const res = await d1Api.publishPromptVersion({
        prompt_key: pr.prompt_key,
        name: pr.name || pr.prompt_key,
        system_prompt: String(pr.system_prompt || "").trim(),
        ...(pr.user_template !== undefined ? { user_template: pr.user_template } : {}),
      });
      const ver = res?.data?.version || res?.data?.prompt?.version || pr.next_version;
      onNotify?.(`Đã xuất bản prompt "${pr.prompt_key}"${ver ? ` (v${ver})` : ""} và tự kích hoạt trong D1!`, "success");
      return;
    }

    if (pr.kind === "prompt_activate") {
      if (!pr.target_id) throw new Error("Thiếu ID phiên bản prompt để rollback.");
      await d1Api.activatePromptVersion(pr.target_id);
      onNotify?.(`Đã rollback "${pr.prompt_key}" về v${pr.version || 1}!`, "success");
      return;
    }

    if (pr.kind === "product_update") {
      await d1Api.update("products", pr.target_id, pr.fields || {});
      d1Api
        .createDecisionLog({
          actor: "ai",
          action: "update_product",
          target_type: "product",
          target_id: pr.target_id,
          reason: pr.note || `Người dùng đã duyệt cập nhật SP #${pr.target_id}`,
          meta: pr.fields || {},
        })
        .catch(() => {});
      onNotify?.(`Đã cập nhật ${Object.keys(pr.fields || {}).length} trường cho SP #${pr.target_id}!`, "success");
      return;
    }

    if (pr.kind === "db_write") {
      if (pr.action === "update") {
        await d1Api.update(pr.table, pr.target_id, pr.fields || {});
      } else {
        await d1Api.create(pr.table, pr.fields || {});
      }
      d1Api
        .createDecisionLog({
          actor: "ai",
          action: `db_${pr.action}_${pr.table}`,
          target_type: pr.table,
          target_id: pr.target_id ?? null,
          reason: pr.note || `Người dùng đã duyệt ${pr.action} bảng ${pr.table}`,
          meta: pr.fields || {},
        })
        .catch(() => {});
      onNotify?.(`Đã ${pr.action === "update" ? "cập nhật" : "thêm"} bản ghi trong bảng "${pr.table}"!`, "success");
      return;
    }

    if (pr.kind === "video_generate_script") {
      const prodRes = await d1Api.getById("products", pr.target_id);
      const prod = prodRes?.data || { id: pr.target_id, title: pr.product_title };
      const sRes = await aiApi.generateScript({
        product: prod,
        hashtags_used: pr.hashtags_used || "",
      });
      const sc = sRes?.data || {};
      const createdVid = await d1Api.create("videos", {
        product_id: pr.target_id,
        title_caption: sc.title_caption || prod.title,
        hook_text: sc.hook_text || "",
        script_body: sc.script_body || "",
        script_notes: sc.script_notes || null,
        cta_text: sc.cta_text || "",
        hashtags_used: sc.hashtags_used || pr.hashtags_used || "",
        thumbnail_url: prod.thumbnail_url || null,
        affiliate_link: prod.source_url || null,
        status: "pending_approval",
        script_status: "done",
        lock_owner: "ai",
      });
      d1Api
        .createDecisionLog({
          actor: "ai",
          action: "generate_script",
          target_type: "video",
          target_id: createdVid?.data?.id ?? null,
          reason: pr.note || `Tạo kịch bản cho SP #${pr.target_id} bằng prompt "${pr.prompt_key || "script_hook_cta"}"`,
        })
        .catch(() => {});
      onNotify?.(`Đã tạo xong kịch bản Video #${createdVid?.data?.id || "?"} cho "${prod.title}"!`, "success");
      return;
    }

    if (pr.kind === "product_enrich") {
      const prodRes = await d1Api.getById("products", pr.target_id);
      const prod = prodRes?.data || { id: pr.target_id, title: pr.product_title };
      await autoEnrichProductAfterCreate({
        productId: pr.target_id,
        productPayload: prod,
        existingImages: [],
        onNotify,
      });
      d1Api
        .createDecisionLog({
          actor: "ai",
          action: "enrich_product",
          target_type: "product",
          target_id: pr.target_id,
          reason: pr.note || `Người dùng đã duyệt chạy Tavily Enrich cho SP #${pr.target_id}`,
        })
        .catch(() => {});
      return;
    }

    if (pr.kind === "product_create") {
      const created = await d1Api.create("products", pr.payload || {});
      d1Api
        .createDecisionLog({
          actor: "ai",
          action: "create_product",
          target_type: "product",
          target_id: created?.data?.id ?? null,
          reason: `Người dùng đã duyệt đề xuất thêm SP "${pr.payload?.title || ""}" từ khung chat AI`,
          meta: pr.payload || {},
        })
        .catch(() => {});
      onNotify?.(`Đã thêm sản phẩm "${pr.payload?.title || ""}" vào D1!`, "success");
      return;
    }

    if (pr.kind === "product_toggle_ai") {
      await d1Api.update("products", pr.target_id, { ai_enabled: pr.ai_enabled ? 1 : 0 });
      d1Api
        .createDecisionLog({
          actor: "ai",
          action: "toggle_product_ai",
          target_type: "product",
          target_id: pr.target_id,
          reason: pr.note || "Người dùng đã duyệt đề xuất bật/tắt AI",
          meta: { ai_enabled: pr.ai_enabled ? 1 : 0 },
        })
        .catch(() => {});
      onNotify?.(`Đã ${pr.ai_enabled ? "bật" : "tắt"} AI cho sản phẩm #${pr.target_id}!`, "success");
      return;
    }

    if (pr.kind === "tavily_config") {
      await d1Api.updateTavilyConfig(pr.patch || {});
      onNotify?.("Đã cập nhật cấu hình Tavily trong D1!", "success");
      return;
    }

    // Rule proposals
    if ((pr.action === "update" || pr.action === "reject") && !pr.target_id) {
      throw new Error("Thiếu mã quy tắc (#id) hợp lệ nên đã chặn để tránh tạo trùng.");
    }
    if (pr.action === "reject") {
      await d1Api.updateAiLearning(pr.target_id, {
        status: "rejected",
        note: pr.note || "Bỏ qua qua AI Orchestrator",
      });
      onNotify?.(`Đã bỏ qua quy tắc #${pr.target_id}!`, "info");
    } else if (pr.action === "update") {
      await d1Api.updateAiLearning(pr.target_id, {
        scope: pr.scope || "global",
        rule_text: String(pr.rule_text || "").trim(),
        note: pr.note || "Cập nhật qua AI Orchestrator",
      });
      onNotify?.(`Đã cập nhật quy tắc #${pr.target_id}!`, "success");
    } else {
      const res = await d1Api.createAiLearning({
        scope: pr.scope || "global",
        rule_text: String(pr.rule_text || "").trim(),
        note: pr.note || "Tạo qua AI Orchestrator",
        source: "auto",
        status: "active",
      });
      onNotify?.(
        res?.data?.merged
          ? "Quy tắc trùng nội dung — đã gộp vào dòng cũ!"
          : "Đã lưu quy tắc mới (Đang áp dụng) vào D1!",
        "success"
      );
    }
  };

  const handleApplyProposal = async (msgId, pr) => {
    if (!pr || pr.status === "applied") return;
    setApplyingKey(`${msgId}:${pr._pid}`);
    setError("");
    try {
      await executeSingleProposal(pr);
      setProposalStatus(msgId, pr._pid, "applied");
      await onApplied?.();
    } catch (err) {
      setError(err?.message || "Áp dụng đề xuất vào D1 thất bại.");
    } finally {
      setApplyingKey(null);
    }
  };

  const handleApplyAll = async (msg) => {
    const pending = (msg.proposals || []).filter((p) => p.status === "pending");
    if (!pending.length) return;
    setApplyingKey(`${msg.id}:ALL`);
    setError("");
    try {
      for (const pr of pending) {
        await executeSingleProposal(pr);
        setProposalStatus(msg.id, pr._pid, "applied");
      }
      await onApplied?.();
    } catch (err) {
      setError(err?.message || "Một đề xuất không áp dụng được.");
    } finally {
      setApplyingKey(null);
    }
  };

  return (
    <Box
      sx={{
        p: 1.5,
        border: 1,
        borderColor: "divider",
        borderRadius: 2,
        bgcolor: "background.default",
      }}
    >
      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1}>
        <Stack direction="row" spacing={0.75} alignItems="center">
          <SmartToyOutlinedIcon sx={{ fontSize: 18, color: "primary.main" }} />
          <Typography variant="caption" fontWeight={700}>
            AI ORCHESTRATOR (TOOL CALLING — TỰ ĐỌC D1 & ĐIỀU PHỐI)
          </Typography>
        </Stack>
        {messages.length > 0 && (
          <Tooltip title="Xóa đoạn chat để bắt đầu mới">
            <IconButton size="small" onClick={() => setMessages([])} disabled={sending}>
              <DeleteSweepOutlinedIcon sx={{ fontSize: 17 }} />
            </IconButton>
          </Tooltip>
        )}
      </Stack>

      {error && (
        <Typography variant="caption" color="error.main" display="block" mb={1}>
          {error}
        </Typography>
      )}

      <Box
        ref={listRef}
        sx={{
          maxHeight: 460,
          overflowY: "auto",
          mb: 1.25,
          pr: 0.5,
          display: "flex",
          flexDirection: "column",
          gap: 1.25,
        }}
      >
        {messages.length === 0 ? (
          <Box sx={{ py: 1 }}>
            <Typography variant="caption" color="text.secondary" display="block" mb={0.75}>
              Nói thẳng việc bạn muốn — AI tự gọi tool đọc quy tắc, prompt, sản phẩm, cấu hình
              Tavily thật trong D1 rồi tạo bộ thẻ đề xuất đã qua kiểm tra schema để bạn bấm Áp dụng.
            </Typography>
            <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
              {QUICK_STARTERS.map((q) => (
                <Chip
                  key={q}
                  size="small"
                  variant="outlined"
                  label={q}
                  onClick={() => sendMessage(q)}
                  sx={{ fontSize: "0.68rem", cursor: "pointer" }}
                />
              ))}
            </Stack>
          </Box>
        ) : (
          messages.map((m) => {
            const pendingCount = (m.proposals || []).filter((p) => p.status === "pending").length;
            return (
              <Box
                key={m.id}
                sx={{
                  alignSelf: m.role === "user" ? "flex-end" : "flex-start",
                  maxWidth: m.role === "user" ? "85%" : "100%",
                  width: m.proposals?.length ? "100%" : "auto",
                }}
              >
                <Box
                  sx={{
                    px: 1.25,
                    py: 0.9,
                    borderRadius: 2,
                    border: 1,
                    borderColor: m.role === "user" ? "primary.main" : "divider",
                    bgcolor: m.role === "user" ? "primary.main" : "background.paper",
                    color: m.role === "user" ? "primary.contrastText" : "text.primary",
                  }}
                >
                  {/* Khối "Đã suy nghĩ" thu gọn / mở rộng kèm các bước tool */}
                  {m.role === "assistant" && (m.steps?.length > 0 || m.reasoning_log?.length > 0) && (
                    <ThinkingBlock
                      live={false}
                      reasoningLog={m.reasoning_log || []}
                      steps={m.steps || []}
                      elapsedMs={m.elapsed_ms || 0}
                    />
                  )}

                  <Box sx={{ fontSize: "0.82rem", lineHeight: 1.55, wordBreak: "break-word" }}>
                    {renderCompactMarkdown(m.content)}
                  </Box>

                  {/* Nút chọn nhanh khi fallback hỏi lại */}
                  {m.clarify_options?.length > 0 && (
                    <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap mt={1}>
                      {m.clarify_options.map((opt, idx) => (
                        <Button
                          key={`${opt.label}-${idx}`}
                          size="small"
                          variant="outlined"
                          color="info"
                          disabled={sending}
                          onClick={() => sendMessage(opt.message || opt.label)}
                          sx={{ fontSize: "0.7rem", py: 0.25, textTransform: "none" }}
                        >
                          {opt.label}
                        </Button>
                      ))}
                    </Stack>
                  )}

                  {/* Danh sách Action Cards */}
                  {m.proposals?.length > 0 && (
                    <Stack spacing={1} mt={1}>
                      {pendingCount >= 2 && (
                        <Stack direction="row" justifyContent="flex-end">
                          <Button
                            size="small"
                            variant="contained"
                            color="success"
                            startIcon={
                              applyingKey === `${m.id}:ALL` ? (
                                <CircularProgress size={13} color="inherit" />
                              ) : (
                                <DoneAllIcon sx={{ fontSize: 15 }} />
                              )
                            }
                            onClick={() => handleApplyAll(m)}
                            disabled={Boolean(applyingKey)}
                            sx={{ fontSize: "0.68rem", py: 0.25 }}
                          >
                            Áp dụng tất cả ({pendingCount})
                          </Button>
                        </Stack>
                      )}

                      {m.proposals.map((pr) => {
                        const busy = applyingKey === `${m.id}:${pr._pid}` || applyingKey === `${m.id}:ALL`;
                        return (
                          <Box
                            key={pr._pid}
                            sx={{
                              p: 1.25,
                              border: 1,
                              borderColor:
                                pr.status === "applied"
                                  ? "success.main"
                                  : pr.status === "dismissed"
                                  ? "divider"
                                  : "info.main",
                              borderRadius: 1.5,
                              bgcolor: "background.default",
                            }}
                          >
                            <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" mb={0.75}>
                              <Chip
                                size="small"
                                color={proposalColor(pr)}
                                label={proposalTitle(pr)}
                                sx={{ height: 20, fontSize: "0.65rem" }}
                              />
                              {pr.status === "applied" && (
                                <Chip
                                  size="small"
                                  color="success"
                                  icon={<CheckCircleOutlineIcon sx={{ fontSize: 13 }} />}
                                  label="Đã áp dụng"
                                  sx={{ height: 20, fontSize: "0.65rem" }}
                                />
                              )}
                              {pr.status === "dismissed" && (
                                <Chip size="small" label="Đã bỏ qua" sx={{ height: 20, fontSize: "0.65rem" }} />
                              )}
                            </Stack>

                            {pr.scope_reason && (
                              <Typography variant="caption" color="info.main" display="block" mb={0.75}>
                                Lý do: {pr.scope_reason}
                              </Typography>
                            )}

                            {pr.kind === "prompt_activate" ? (
                              <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: "pre-line", display: "block", fontFamily: "monospace" }}>
                                {String(pr.system_prompt || "").slice(0, 420)}{String(pr.system_prompt || "").length > 420 ? "..." : ""}
                              </Typography>
                            ) : pr.kind === "prompt" ? (
                              <Box>
                              <TextField
                                size="small"
                                fullWidth
                                multiline
                                minRows={4}
                                maxRows={12}
                                label={`System Prompt (${pr.prompt_key})`}
                                value={pr.system_prompt || ""}
                                disabled={pr.status !== "pending"}
                                onChange={(e) =>
                                  updateProposalField(m.id, pr._pid, "system_prompt", e.target.value)
                                }
                                InputProps={{ sx: { fontFamily: "monospace", fontSize: "0.76rem" } }}
                              />
                              {pr.user_template ? (
                                <TextField
                                  size="small"
                                  fullWidth
                                  multiline
                                  minRows={3}
                                  maxRows={12}
                                  label={`User Template (${pr.prompt_key})`}
                                  value={pr.user_template || ""}
                                  disabled={pr.status !== "pending"}
                                  onChange={(e) =>
                                    updateProposalField(m.id, pr._pid, "user_template", e.target.value)
                                  }
                                  sx={{ mt: 1 }}
                                  InputProps={{ sx: { fontFamily: "monospace", fontSize: "0.74rem" } }}
                                />
                              ) : null}
                            </Box>
                            ) : pr.kind === "tavily_config" ? (
                              <Box
                                sx={{
                                  p: 1,
                                  borderRadius: 1,
                                  bgcolor: "background.paper",
                                  fontFamily: "monospace",
                                  fontSize: "0.74rem",
                                  whiteSpace: "pre-wrap",
                                }}
                              >
                                {JSON.stringify(pr.patch || {}, null, 2)}
                              </Box>
                            ) : pr.kind === "video_generate_script" ? (
                              <Box sx={{ p: 1, borderRadius: 1, bgcolor: "background.paper", fontSize: "0.76rem" }}>
                                <Typography variant="caption" display="block" fontWeight={600} mb={0.5}>
                                  {pr.note || `Chạy tạo kịch bản cho SP #${pr.target_id}`}
                                </Typography>
                                <Typography variant="caption" color="text.secondary" display="block">
                                  Dùng prompt <code>{pr.prompt_key || "script_hook_cta"}</code> có sẵn trong D1 và lưu thẳng vào bảng <code>videos</code>.
                                </Typography>
                              </Box>
                            ) : pr.kind === "product_enrich" ? (
                              <Box
                                sx={{
                                  p: 1,
                                  borderRadius: 1,
                                  bgcolor: "background.paper",
                                  fontSize: "0.76rem",
                                }}
                              >
                                <Typography variant="caption" display="block" fontWeight={600} mb={0.5}>
                                  {pr.note || `Chạy Tavily Enrich cho SP #${pr.target_id}`}
                                </Typography>
                                <Typography variant="caption" color="text.secondary" display="block">
                                  Sử dụng prompt <code>product_enrich</code> đang active trong D1 để tự điền mô tả, giá, thông số và kéo ảnh gốc.
                                </Typography>
                              </Box>
                            ) : pr.kind === "product_create" ? (
                              <Box
                                sx={{
                                  p: 1,
                                  borderRadius: 1,
                                  bgcolor: "background.paper",
                                  fontFamily: "monospace",
                                  fontSize: "0.74rem",
                                  whiteSpace: "pre-wrap",
                                }}
                              >
                                {JSON.stringify(pr.payload || {}, null, 2)}
                              </Box>
                            ) : pr.kind === "product_update" || pr.kind === "db_write" ? (
                              <Box
                                sx={{
                                  p: 1,
                                  borderRadius: 1,
                                  bgcolor: "background.paper",
                                  fontFamily: "monospace",
                                  fontSize: "0.74rem",
                                  whiteSpace: "pre-wrap",
                                }}
                              >
                                {JSON.stringify(pr.fields || {}, null, 2)}
                              </Box>
                            ) : pr.kind === "product_toggle_ai" ? (
                              <Typography variant="caption" display="block">
                                {pr.ai_enabled ? "Bật" : "Tắt"} cờ <code>ai_enabled</code> cho sản phẩm #{pr.target_id} ({pr.product_title || ""}).
                              </Typography>
                            ) : pr.action === "reject" ? (
                              <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: "pre-line", display: "block" }}>
                                {pr.rule_text}
                              </Typography>
                            ) : pr.status === "pending" ? (
                              <Stack spacing={1}>
                                <TextField
                                  select
                                  size="small"
                                  label="Module đích"
                                  value={pr.scope || "global"}
                                  onChange={(e) =>
                                    updateProposalField(m.id, pr._pid, "scope", e.target.value)
                                  }
                                  sx={{ maxWidth: 220 }}
                                >
                                  {Object.entries(COACH_SCOPE_LABELS).map(([k, lbl]) => (
                                    <MenuItem key={k} value={k}>
                                      {lbl}
                                    </MenuItem>
                                  ))}
                                </TextField>
                                <TextField
                                  size="small"
                                  fullWidth
                                  multiline
                                  minRows={3}
                                  maxRows={10}
                                  label="Nội dung quy tắc (Living Prompt)"
                                  value={pr.rule_text || ""}
                                  onChange={(e) =>
                                    updateProposalField(m.id, pr._pid, "rule_text", e.target.value)
                                  }
                                />
                              </Stack>
                            ) : (
                              <Typography variant="caption" sx={{ whiteSpace: "pre-line", display: "block" }}>
                                {pr.rule_text}
                              </Typography>
                            )}

                            {pr.status === "pending" && (
                              <Stack direction="row" spacing={0.75} justifyContent="flex-end" mt={1}>
                                <Button
                                  size="small"
                                  color="inherit"
                                  disabled={busy}
                                  onClick={() => setProposalStatus(m.id, pr._pid, "dismissed")}
                                >
                                  Bỏ qua
                                </Button>
                                <Button
                                  size="small"
                                  variant="contained"
                                  color={pr.action === "reject" ? "warning" : "success"}
                                  startIcon={
                                    busy ? (
                                      <CircularProgress size={13} color="inherit" />
                                    ) : (
                                      <CheckCircleOutlineIcon sx={{ fontSize: 15 }} />
                                    )
                                  }
                                  onClick={() => handleApplyProposal(m.id, pr)}
                                  disabled={busy}
                                >
                                  Áp dụng vào D1
                                </Button>
                              </Stack>
                            )}
                          </Box>
                        );
                      })}
                    </Stack>
                  )}
                </Box>
              </Box>
            );
          })
        )}
        {sending && (
          <Box sx={{ px: 0.75, py: 0.5 }}>
            <ThinkingBlock
              live
              statusText={liveThinking.statusText}
              reasoningLog={liveThinking.reasoningLog}
              steps={liveThinking.steps}
            />
          </Box>
        )}
      </Box>

      <Stack direction="row" spacing={1} alignItems="flex-end">
        <TextField
          size="small"
          fullWidth
          multiline
          maxRows={4}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              sendMessage();
            }
          }}
          placeholder="Nhắn để AI tự đọc D1 & sửa prompt (VD: sửa prompt script_hook_cta ngắn gọn hơn, xem lịch sử product_enrich...)"
          disabled={sending}
        />
        <Button
          variant="contained"
          size="small"
          onClick={() => sendMessage()}
          disabled={sending || !input.trim()}
          sx={{ minWidth: 42, height: 38, px: 1.5 }}
        >
          <SendIcon sx={{ fontSize: 17 }} />
        </Button>
      </Stack>
    </Box>
  );
}
