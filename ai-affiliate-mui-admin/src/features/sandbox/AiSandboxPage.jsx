import React, { useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Divider,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import ScienceIcon from "@mui/icons-material/Science";
import VerifiedUserIcon from "@mui/icons-material/VerifiedUser";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import { aiApi } from "../../services/aiApi.js";

const DEFAULT_CF_TOKEN = "";
const DEFAULT_SANDBOX_PROMPT =
  "Viết ngắn gọn 1 câu hook test cho video review sản phẩm affiliate trên TikTok.";

export default function AiSandboxPage({
  products = [],
  prompts = [],
  onNotify,
}) {
  const [cfToken, setCfToken] = useState(DEFAULT_CF_TOKEN);
  const [verifyingToken, setVerifyingToken] = useState(false);
  const [tokenResult, setTokenResult] = useState(null);

  const [selectedProductId, setSelectedProductId] = useState("");
  const [selectedPromptId, setSelectedPromptId] = useState("");
  const [testPrompt, setTestPrompt] = useState(DEFAULT_SANDBOX_PROMPT);
  const [runningAiTest, setRunningAiTest] = useState(false);
  const [aiResult, setAiResult] = useState(null);

  const notify = (msg, severity = "info") => {
    if (typeof onNotify === "function") {
      onNotify(msg, severity);
    }
  };

  const productMap = useMemo(() => {
    const map = new Map();
    (Array.isArray(products) ? products : []).forEach((p) => {
      map.set(Number(p.id), p);
    });
    return map;
  }, [products]);

  const promptMap = useMemo(() => {
    const map = new Map();
    (Array.isArray(prompts) ? prompts : []).forEach((pr) => {
      map.set(Number(pr.id), pr);
    });
    return map;
  }, [prompts]);

  const handleVerifyCloudflareToken = async (e) => {
    e.preventDefault();
    const cleanToken = String(cfToken || "").trim();
    if (!cleanToken) {
      notify("Vui lòng nhập Cloudflare API token để kiểm tra", "warning");
      return;
    }

    setVerifyingToken(true);
    setTokenResult(null);
    try {
      const res = await fetch("https://api.cloudflare.com/client/v4/user/tokens/verify", {
        method: "GET",
        headers: {
          Authorization: `Bearer ${cleanToken}`,
          "Content-Type": "application/json",
        },
      });
      const data = await res.json().catch(() => ({}));
      const payload = {
        ok: res.ok && Boolean(data?.success),
        status: res.status,
        data,
      };
      setTokenResult(payload);
      notify(
        payload.ok
          ? "Token Cloudflare hợp lệ (active)!"
          : `Kiểm tra token trả về trạng thái ${res.status}`,
        payload.ok ? "success" : "warning"
      );
    } catch (err) {
      const errPayload = {
        ok: false,
        status: 0,
        error: err?.message || "Lỗi kết nối tới Cloudflare API (có thể do CORS hoặc mạng)",
      };
      setTokenResult(errPayload);
      notify(errPayload.error, "error");
    } finally {
      setVerifyingToken(false);
    }
  };

  const handleRunIsolatedAiTest = async (e) => {
    e.preventDefault();
    const prod = productMap.get(Number(selectedProductId)) || {
      id: 0,
      title: "Sản phẩm thử nghiệm",
      category: "Sandbox",
      price: 199000,
      description: testPrompt,
    };
    const pr = promptMap.get(Number(selectedPromptId)) || null;

    setRunningAiTest(true);
    setAiResult(null);
    try {
      const res = await aiApi.generateScript({
        product: prod,
        hashtags_used: "#test-sandbox #ai-lab",
        prompt: pr,
        prompts: pr ? [pr] : [],
      });
      setAiResult({
        ok: true,
        mode: "isolated-lab-tab",
        request_prompt: testPrompt,
        response: res,
      });
      notify("Đã chạy test AI độc lập trên trang Test AI Lab!", "success");
    } catch (err) {
      setAiResult({
        ok: false,
        mode: "isolated-lab-tab",
        request_prompt: testPrompt,
        error: err?.message || "Lỗi khi gọi AI test",
      });
      notify(err?.message || "Lỗi khi gọi AI test", "error");
    } finally {
      setRunningAiTest(false);
    }
  };

  return (
    <Stack spacing={3}>
      <Card variant="outlined">
        <CardContent sx={{ p: 3 }}>
          <Stack
            direction={{ xs: "column", sm: "row" }}
            justifyContent="space-between"
            alignItems={{ xs: "flex-start", sm: "center" }}
            spacing={1.5}
            sx={{ mb: 2 }}
          >
            <Stack direction="row" spacing={1.25} alignItems="center">
              <ScienceIcon color="secondary" />
              <Box>
                <Typography variant="subtitle1" fontWeight={700}>
                  Trang mới: Test AI &amp; Token Sandbox (Tách riêng)
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Khu vực thử nghiệm riêng biệt ngay trong web admin, không ảnh hưởng tới luồng Kịch bản/Video chính.
                </Typography>
              </Box>
            </Stack>
            <Chip label="Isolated Test Page" size="small" color="secondary" variant="outlined" />
          </Stack>

          <Alert severity="info" sx={{ mb: 2.5 }}>
            Token dạng <code>cfut_...</code> là <strong>Cloudflare API Token</strong> (dùng xác thực API/deploy Cloudflare), không phải API key của model AI. Bạn có thể kiểm tra token trực tiếp tại đây và chạy thử nghiệm AI tách riêng.
          </Alert>

          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", lg: "1fr 1.1fr" },
              gap: 2.5,
              alignItems: "start",
            }}
          >
            {/* Khối 1: Verify Cloudflare Token */}
            <Paper variant="outlined" sx={{ p: 2, borderRadius: 1.5 }}>
              <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }}>
                <VerifiedUserIcon fontSize="small" color="primary" />
                <Typography variant="subtitle2" fontWeight={700}>
                  1. Kiểm tra Cloudflare Token (user/tokens/verify)
                </Typography>
              </Stack>

              <Box component="form" onSubmit={handleVerifyCloudflareToken}>
                <Stack spacing={2}>
                  <TextField
                    size="small"
                    label="Cloudflare API Token (cfut_...)"
                    value={cfToken}
                    onChange={(e) => setCfToken(e.target.value)}
                    fullWidth
                  />

                  <Button
                    type="submit"
                    variant="contained"
                    size="small"
                    startIcon={<PlayArrowIcon fontSize="small" />}
                    disabled={verifyingToken}
                  >
                    {verifyingToken ? "Đang kiểm tra token..." : "Verify Cloudflare Token"}
                  </Button>
                </Stack>
              </Box>

              {tokenResult && (
                <Box sx={{ mt: 2 }}>
                  <Divider sx={{ mb: 1.5 }} />
                  <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 0.75 }}>
                    Kết quả verify (HTTP {tokenResult.status}):
                  </Typography>
                  <Paper
                    variant="outlined"
                    sx={{
                      p: 1.5,
                      backgroundColor: "background.default",
                      maxHeight: 240,
                      overflow: "auto",
                    }}
                  >
                    <Typography
                      component="pre"
                      variant="caption"
                      sx={{ m: 0, whiteSpace: "pre-wrap", wordBreak: "break-all" }}
                    >
                      {JSON.stringify(tokenResult.data || tokenResult.error, null, 2)}
                    </Typography>
                  </Paper>
                </Box>
              )}
            </Paper>

            {/* Khối 2: Test AI tách riêng */}
            <Paper variant="outlined" sx={{ p: 2, borderRadius: 1.5 }}>
              <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }}>
                <AutoAwesomeIcon fontSize="small" color="secondary" />
                <Typography variant="subtitle2" fontWeight={700}>
                  2. Chạy thử nghiệm AI riêng biệt
                </Typography>
              </Stack>

              <Box component="form" onSubmit={handleRunIsolatedAiTest}>
                <Stack spacing={2}>
                  <Box
                    sx={{
                      display: "grid",
                      gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
                      gap: 1.5,
                    }}
                  >
                    <TextField
                      select
                      size="small"
                      label="Sản phẩm mẫu (tùy chọn)"
                      value={selectedProductId}
                      onChange={(e) => setSelectedProductId(e.target.value)}
                      fullWidth
                    >
                      <MenuItem value="">Dùng sản phẩm giả lập Sandbox</MenuItem>
                      {products.map((p) => (
                        <MenuItem key={p.id} value={String(p.id)}>
                          #{p.id} — {p.title}
                        </MenuItem>
                      ))}
                    </TextField>

                    <TextField
                      select
                      size="small"
                      label="Prompt cấu hình (tùy chọn)"
                      value={selectedPromptId}
                      onChange={(e) => setSelectedPromptId(e.target.value)}
                      fullWidth
                    >
                      <MenuItem value="">Mặc định Sandbox</MenuItem>
                      {prompts.map((pr) => (
                        <MenuItem key={pr.id} value={String(pr.id)}>
                          {pr.name}
                        </MenuItem>
                      ))}
                    </TextField>
                  </Box>

                  <TextField
                    size="small"
                    label="Nội dung / Câu lệnh test AI"
                    value={testPrompt}
                    onChange={(e) => setTestPrompt(e.target.value)}
                    multiline
                    minRows={3}
                    maxRows={6}
                    fullWidth
                  />

                  <Button
                    type="submit"
                    variant="outlined"
                    color="secondary"
                    size="small"
                    startIcon={<AutoAwesomeIcon fontSize="small" />}
                    disabled={runningAiTest}
                  >
                    {runningAiTest ? "Đang chạy test AI..." : "Chạy Test AI Tách Riêng"}
                  </Button>
                </Stack>
              </Box>

              {aiResult && (
                <Box sx={{ mt: 2 }}>
                  <Divider sx={{ mb: 1.5 }} />
                  <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 0.75 }}>
                    Kết quả test AI:
                  </Typography>
                  <Paper
                    variant="outlined"
                    sx={{
                      p: 1.5,
                      backgroundColor: "background.default",
                      maxHeight: 280,
                      overflow: "auto",
                    }}
                  >
                    <Typography
                      component="pre"
                      variant="caption"
                      sx={{ m: 0, whiteSpace: "pre-wrap", wordBreak: "break-word" }}
                    >
                      {JSON.stringify(aiResult, null, 2)}
                    </Typography>
                  </Paper>
                </Box>
              )}
            </Paper>
          </Box>
        </CardContent>
      </Card>
    </Stack>
  );
}
