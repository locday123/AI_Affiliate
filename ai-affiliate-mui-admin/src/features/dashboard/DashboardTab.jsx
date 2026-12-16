import React from "react";
import { Box, Card, CardContent, Paper, Stack, Typography, useTheme } from "@mui/material";
import Inventory2OutlinedIcon from "@mui/icons-material/Inventory2Outlined";
import TagOutlinedIcon from "@mui/icons-material/TagOutlined";
import HourglassTopOutlinedIcon from "@mui/icons-material/HourglassTopOutlined";
import CheckCircleOutlineOutlinedIcon from "@mui/icons-material/CheckCircleOutlineOutlined";
import TodayOutlinedIcon from "@mui/icons-material/TodayOutlined";
import { API_BASE_URL } from "../../services/config.js";
import { THEME_TRANSITION } from "../../theme.js";

export default function DashboardTab({ stats }) {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";

  const cards = [
    {
      label: "Sản phẩm",
      value: stats.products ?? 0,
      color: isDark ? "#818cf8" : "#4f46e5",
      bg: isDark ? "rgba(129, 140, 248, 0.14)" : "#eef2ff",
      icon: <Inventory2OutlinedIcon sx={{ color: isDark ? "#818cf8" : "#4f46e5", fontSize: 18 }} />,
    },
    {
      label: "Hashtags",
      value: stats.hashtags ?? 0,
      color: isDark ? "#2dd4bf" : "#0d9488",
      bg: isDark ? "rgba(45, 212, 191, 0.14)" : "#f0fdfa",
      icon: <TagOutlinedIcon sx={{ color: isDark ? "#2dd4bf" : "#0d9488", fontSize: 18 }} />,
    },
    {
      label: "Video đang chờ",
      value: stats.pendingVideos ?? 0,
      color: isDark ? "#fbbf24" : "#d97706",
      bg: isDark ? "rgba(251, 191, 36, 0.14)" : "#fffbeb",
      icon: <HourglassTopOutlinedIcon sx={{ color: isDark ? "#fbbf24" : "#d97706", fontSize: 18 }} />,
    },
    {
      label: "Video đã tạo",
      value: stats.totalCreatedVideos ?? 0,
      color: isDark ? "#38bdf8" : "#0284c7",
      bg: isDark ? "rgba(56, 189, 248, 0.14)" : "#f0f9ff",
      icon: <CheckCircleOutlineOutlinedIcon sx={{ color: isDark ? "#38bdf8" : "#0284c7", fontSize: 18 }} />,
    },
    {
      label: "Video đã tạo trong ngày",
      value: stats.todayCreatedVideos ?? 0,
      color: isDark ? "#4ade80" : "#16a34a",
      bg: isDark ? "rgba(74, 222, 128, 0.14)" : "#f0fdf4",
      icon: <TodayOutlinedIcon sx={{ color: isDark ? "#4ade80" : "#16a34a", fontSize: 18 }} />,
    },
  ];

  return (
    <Stack spacing={2.5}>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "1fr",
            sm: "repeat(2, 1fr)",
            md: "repeat(3, 1fr)",
            xl: "repeat(5, 1fr)",
          },
          gap: 2,
          alignItems: "stretch",
        }}
      >
        {cards.map((item) => (
          <Card
            key={item.label}
            variant="outlined"
            sx={{
              height: "100%",
              display: "flex",
              flexDirection: "column",
            }}
          >
            <CardContent
              sx={{
                p: 2.25,
                "&:last-child": { pb: 2.25 },
                flex: 1,
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
              }}
            >
              <Stack
                direction="row"
                justifyContent="space-between"
                alignItems="flex-start"
                spacing={1.25}
                sx={{ minHeight: 40 }}
              >
                <Typography
                  variant="body2"
                  color="text.secondary"
                  fontWeight={500}
                  sx={{ lineHeight: 1.35 }}
                >
                  {item.label}
                </Typography>
                <Box
                  sx={{
                    width: 34,
                    height: 34,
                    borderRadius: 2,
                    bgcolor: item.bg,
                    flexShrink: 0,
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
                sx={{
                  mt: 1.75,
                  color: item.color,
                  fontWeight: 700,
                  lineHeight: 1.15,
                }}
              >
                {item.value}
              </Typography>
            </CardContent>
          </Card>
        ))}
      </Box>

      <Paper variant="outlined" sx={{ p: 2.5 }}>
        <Typography variant="subtitle1" gutterBottom>
          Thông tin kết nối Backend & Crawler
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Database: <strong>ai_affiliate</strong> · Worker API: <code>{API_BASE_URL}</code>
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.75 }}>
          Endpoint đẩy dữ liệu Crawl Shopee/TikTok: <code>POST {API_BASE_URL}/api/crawler/products</code>
        </Typography>
      </Paper>
    </Stack>
  );
}
