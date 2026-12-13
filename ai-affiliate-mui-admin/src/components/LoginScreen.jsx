import React, { useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Divider,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";

/**
 * Màn hình đăng nhập bằng Material-UI.
 * Phiên đăng nhập được giữ trên React state (RAM) của App,
 * nên mở trang mới hoặc tải lại trang (F5) sẽ yêu cầu đăng nhập lại.
 */
export default function LoginScreen({ onLogin }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault();
    const result = onLogin(username, password);
    if (!result.success) {
      setError(result.message);
      return;
    }
    setError("");
    setUsername("");
    setPassword("");
  };

  return (
    <Box
      sx={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        p: 2,
        background: "linear-gradient(135deg, #0b1120 0%, #172554 100%)",
      }}
    >
      <Card sx={{ width: "100%", maxWidth: 420, borderRadius: 3, boxShadow: 8 }}>
        <CardContent sx={{ p: 4 }}>
          <Stack spacing={2} alignItems="center" sx={{ mb: 3 }}>
            <Box
              sx={{
                width: 48,
                height: 48,
                borderRadius: 2,
                bgcolor: "primary.main",
                color: "primary.contrastText",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <LockOutlinedIcon />
            </Box>
            <Box textAlign="center">
              <Typography variant="h5" fontWeight={700}>
                AI Affiliate Admin
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Đăng nhập để quản lý database D1 (ai_affiliate)
              </Typography>
            </Box>
          </Stack>

          <Box component="form" onSubmit={handleSubmit}>
            <Stack spacing={2}>
              <TextField
                label="Tài khoản quản trị"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                fullWidth
                autoFocus
              />
              <TextField
                label="Mật khẩu"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                fullWidth
              />
              {error && <Alert severity="error">{error}</Alert>}
              <Button type="submit" variant="contained" size="large" fullWidth>
                Đăng nhập
              </Button>
            </Stack>
          </Box>

          <Divider sx={{ my: 2.5 }} />
          <Typography variant="caption" color="text.secondary" display="block">
            Tài khoản mặc định: <strong>admin</strong> / <strong>123456</strong>
          </Typography>
          <Typography variant="caption" color="text.secondary" display="block">
            * Tải lại trang sẽ tự động đăng xuất để bảo vệ phiên làm việc.
          </Typography>
        </CardContent>
      </Card>
    </Box>
  );
}
