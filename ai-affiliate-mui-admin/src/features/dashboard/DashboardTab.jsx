import React from "react";
import { Box, Card, CardContent, Paper, Stack, Typography, useTheme } from "@mui/material";
import Inventory2OutlinedIcon from "@mui/icons-material/Inventory2Outlined";
import TagOutlinedIcon from "@mui/icons-material/TagOutlined";
import SmartToyOutlinedIcon from "@mui/icons-material/SmartToyOutlined";
import VideoLibraryOutlinedIcon from "@mui/icons-material/VideoLibraryOutlined";
import { API_BASE_URL } from "../../services/config.js";
import { THEME_TRANSITION } from "../../theme.js";

/**
 * Tab Tổng quan dùng CSS Grid 4 cột cân đối, chuyển màu từ từ kiểu bóng đèn
 */
export default function DashboardTab({ stats }) {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";

  const cards = [
    {
      label: "Sản phẩm",
      value: stats.products,
      color: isDark ? "#818cf8" : "#4f46e5",
      bg: isDark ? "rgba(129, 140, 248, 0.14)" : "#eef2ff",
      icon: (
        <Inventory2OutlinedIcon
          sx={{
            color: isDark ? "#818cf8" : "#4f46e5",
            fontSize: 20,
            transition: "color 1.05s cubic-bezier(0.37, 0, 0.63, 1)",
          }}
        />
      ),
    },
    {
      label: "Hashtags",
      value: stats.hashtags,
      color: isDark ? "#2dd4bf" : "#0d9488",
      bg: isDark ? "rgba(45, 212, 191, 0.14)" : "#f0fdfa",
      icon: (
        <TagOutlinedIcon
          sx={{
            color: isDark ? "#2dd4bf" : "#0d9488",
            fontSize: 20,
            transition: "color 1.05s cubic-bezier(0.37, 0, 0.63, 1)",
          }}
        />
      ),
    },
    {
      label: "Prompts AI",
      value: stats.prompts,
      color: isDark ? "#4ade80" : "#16a34a",
      bg: isDark ? "rgba(74, 222, 128, 0.14)" : "#f0fdf4",
      icon: (
        <SmartToyOutlinedIcon
          sx={{
            color: isDark ? "#4ade80" : "#16a34a",
            fontSize: 20,
            transition: "color 1.05s cubic-bezier(0.37, 0, 0.63, 1)",
          }}
        />
      ),
    },
    {
      label: "Kịch bản & Video",
      value: stats.videos,
      color: isDark ? "#fbbf24" : "#d97706",
      bg: isDark ? "rgba(251, 191, 36, 0.14)" : "#fffbeb",
      icon: (
        <VideoLibraryOutlinedIcon
          sx={{
            color: isDark ? "#fbbf24" : "#d97706",
            fontSize: 20,
            transition: "color 1.05s cubic-bezier(0.37, 0, 0.63, 1)",
          }}
        />
      ),
    },
  ];

  return (
    <Stack spacing={3}>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "1fr",
            sm: "repeat(2, 1fr)",
            lg: "repeat(4, 1fr)",
          },
          gap: 2.5,
        }}
      >
        {cards.map((item) => (
          <Card key={item.label} variant="outlined">
            <CardContent sx={{ p: 2.5 }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center">
                <Typography
                  variant="body2"
                  color="text.secondary"
                  fontWeight={500}
                  sx={{ transition: "color 1.05s cubic-bezier(0.37, 0, 0.63, 1)" }}
                >
                  {item.label}
                </Typography>
                <Box
                  sx={{
                    width: 36,
                    height: 36,
                    borderRadius: 2,
                    bgcolor: item.bg,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    transition: THEME_TRANSITION,
                  }}
                >
                  {item.icon}
                </Box>
              </Stack>
              <Typography
                variant="h4"
                fontWeight={700}
                sx={{
                  mt: 1.5,
                  color: item.color,
                  transition: "color 1.05s cubic-bezier(0.37, 0, 0.63, 1)",
                }}
              >
                {item.value}
              </Typography>
            </CardContent>
          </Card>
        ))}
      </Box>

      <Paper variant="outlined" sx={{ p: 3 }}>
        <Typography
          variant="subtitle1"
          gutterBottom
          sx={{ transition: "color 1.05s cubic-bezier(0.37, 0, 0.63, 1)" }}
        >
          Thông tin kết nối Backend
        </Typography>
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{ transition: "color 1.05s cubic-bezier(0.37, 0, 0.63, 1)" }}
        >
          Database: <strong>ai_affiliate</strong> · Worker API: <code>{API_BASE_URL}</code>
        </Typography>
      </Paper>
    </Stack>
  );
}
