import { createDesktopShell } from "./core/os-shell.js";
import { mountDashboard } from "./apps/dashboard.js";
import { mountProducts } from "./apps/products.js";
import { mountVideos } from "./apps/videos.js";
import { mountAiStudio } from "./apps/ai-studio.js";
import { mountSettings } from "./apps/settings.js";

const WIN_DEFS = [
  { id: "win_dash", bodyId: "body_dash", title: "Tổng quan", label: "Tổng quan", icon: "📊", defaultOpen: true, box: { left: 26, top: 22, width: 760, height: 470 } },
  { id: "win_products", bodyId: "body_products", title: "Sản phẩm (D1)", label: "Sản phẩm", icon: "📦", defaultOpen: false, box: { left: 72, top: 44, width: 880, height: 540 } },
  { id: "win_videos", bodyId: "body_videos", title: "Kịch bản / Video (D1)", label: "Kịch bản", icon: "🎬", defaultOpen: false, box: { left: 108, top: 56, width: 900, height: 560 } },
  { id: "win_studio", bodyId: "body_studio", title: "AI Studio (Tạo kịch bản)", label: "AI Studio", icon: "✨", defaultOpen: false, box: { left: 150, top: 48, width: 720, height: 540 } },
  { id: "win_settings", bodyId: "body_settings", title: "Cài đặt & Quota", label: "Cài đặt", icon: "⚙️", defaultOpen: false, box: { left: 200, top: 64, width: 680, height: 480 } },
];

const apps = {};

const shell = createDesktopShell(WIN_DEFS, {
  onOpen: (id) => {
    if (id === "win_products") apps.products?.load();
    if (id === "win_videos") apps.videos?.load();
    if (id === "win_settings") apps.settings?.load();
  },
});

apps.dashboard = mountDashboard(document.getElementById("body_dash"), { openWin: shell.openWin });
apps.products = mountProducts(document.getElementById("body_products"), { openWin: shell.openWin });
apps.videos = mountVideos(document.getElementById("body_videos"));
apps.aiStudio = mountAiStudio(document.getElementById("body_studio"));
apps.settings = mountSettings(document.getElementById("body_settings"), {
  onEndpointChange: () => apps.dashboard?.load(),
});

apps.dashboard.load();
