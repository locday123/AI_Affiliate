import React from "react";
import { Card, CardContent, Grid, Paper, Typography } from "@mui/material";
import { API_BASE_URL } from "../../services/config.js";

/**
 * Tab Tổng quan hiển thị nhanh số lượng bản ghi từ 5 bảng D1
 */
export default function DashboardTab({ stats }) {
  const cards = [
    { label: "Sản phẩm", value: stats.products, color: "primary.main" },
    { label: "Hashtags", value: stats.hashtags, color: "secondary.main" },
    { label: "Prompts AI", value: stats.prompts, color: "success.main" },
    { label: "Kịch bản & Video", value: stats.videos, color: "warning.main" },
  ];

  return (
    <Grid container spacing={3}>
      {cards.map((item) => (
        <Grid key={item.label} size={{ xs: 12, sm: 6, md: 3 }}>
          <Card variant="outlined" sx={{ borderRadius: 2.5 }}>
            <CardContent>
              <Typography variant="body2" color="text.secondary">
                {item.label}
              </Typography>
              <Typography variant="h4" fontWeight={700} sx={{ mt: 1, color: item.color }}>
                {item.value}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      ))}

      <Grid size={{ xs: 12 }}>
        <Paper variant="outlined" sx={{ p: 3, borderRadius: 2.5 }}>
          <Typography variant="subtitle1" fontWeight={600} gutterBottom>
            Thông tin kết nối Backend D1
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Database: <strong>ai_affiliate</strong> — Worker API: <code>{API_BASE_URL}</code>
          </Typography>
        </Paper>
      </Grid>
    </Grid>
  );
}
