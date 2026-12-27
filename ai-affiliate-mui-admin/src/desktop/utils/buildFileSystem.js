import {
  buildFullPromptText,
  buildFullScriptText,
  formatDateShort,
  getStatusBadgeInfo,
  getVideoCoverUrl,
  getVideoLabel,
  groupBucketForRaw,
  isImagePrompt,
  isWaitingVideoRecord,
} from "./desktopHelpers.js";

export function buildFileSystem({
  products = [],
  videos = [],
  prompts = [],
  hashtags = [],
  logs = [],
  auto24hConfig = {},
  productImagesMap = {},
  videoImagesMap = {},
  prodPromptsMap = {},
}) {
  const todayKey = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });
  const map = {};

  map.root = {
    name: "AI Affiliate Studio",
    parent: null,
    items: [
      { id: "func-products", name: "Sản phẩm", type: "folder", typeLabel: "Thư mục chức năng", date: "Hôm nay", group: "Today", size: `${products.length} SP`, icon: "folder", desc: "Danh sách toàn bộ thư mục sản phẩm thật từ D1." },
      { id: "func-videos", name: "Kịch bản & Video", type: "folder", typeLabel: "Thư mục chức năng", date: "Hôm nay", group: "Today", size: `${videos.length} mục`, icon: "folder", desc: "Toàn bộ kịch bản, video, lịch đăng và TTS Audio." },
      { id: "func-prompts", name: "Prompts", type: "folder", typeLabel: "Thư mục chức năng", date: "Hôm nay", group: "Today", size: `${prompts.length} mục`, icon: "folder", desc: "Kho Prompt AI tạo kịch bản & hook." },
      { id: "func-hashtags", name: "Hashtags", type: "folder", typeLabel: "Thư mục chức năng", date: "Hôm nay", group: "Today", size: `${hashtags.length} mục`, icon: "folder", desc: "Bộ Hashtag dùng cho sản phẩm & video." },
      { id: "func-auto24h", name: "Tự động 24h", type: "folder", typeLabel: "Thư mục Auto 24h", date: "Hôm nay", group: "Today", size: `${auto24hConfig?.daily_video_limit || 6} slot/ngày`, icon: "folder", desc: "Lọc video theo trạng thái và chạy ngay lịch đến hạn." },
      { id: "func-logs", name: "Nhật ký đăng", type: "folder", typeLabel: "Thư mục chức năng", date: "Hôm nay", group: "Today", size: `${logs.length} dòng`, icon: "folder", desc: "Toàn bộ publish_logs từ database D1." },
      { id: "open-win-dashboard", name: "Tổng quan (UI v57)", type: "win", winKey: "dashboard", typeLabel: "Cửa sổ UI v57", date: "Hôm nay", group: "Today", size: "Dashboard", icon: "app", desc: "Mở cửa sổ đa nhiệm DashboardTab.jsx gốc." },
      { id: "open-ai-cfg", name: "Cấu hình AI", type: "settings", typeLabel: "Cài đặt hệ thống", date: "Hôm nay", group: "Today", size: "3 panel", icon: "settings", desc: "Mở AiConfigDialog.jsx (LLM, Cloudflare AI, ElevenLabs)." },
    ],
  };

  map["func-products"] = {
    name: "Sản phẩm",
    parent: "root",
    winKey: "products",
    items: products.map((p) => {
      const pVideos = videos.filter((v) => String(v.product_id) === String(p.id));
      const rawDate = p.updated_at || p.created_at;
      return {
        id: `prod-${p.id}`,
        productId: p.id,
        name: p.name || p.title || `Sản phẩm #${p.id}`,
        type: "folder",
        typeLabel: "Thư mục sản phẩm",
        date: formatDateShort(rawDate),
        group: groupBucketForRaw(rawDate, todayKey),
        size: `${pVideos.length} video`,
        icon: "folder",
        desc: p.description || p.affiliate_url || `Sản phẩm #${p.id} (bấm "Mở UI đầy đủ" để chỉnh sửa chi tiết).`,
      };
    }),
  };

  products.forEach((p) => {
    const pName = p.name || p.title || `Sản phẩm #${p.id}`;
    const pVideos = videos.filter((v) => String(v.product_id) === String(p.id));
    const pScripts = pVideos.filter((v) => Boolean(buildFullScriptText(v)));
    const pScheduledVideos = pVideos.filter((v) => String(v?.status || "").toLowerCase() !== "draft");
    const pAudios = pVideos.filter((v) => Boolean(v.audio_url && String(v.audio_url).trim()));

    const rawUrlSet = new Set();
    const pRawImages = [];
    const pushRaw = (url, id, name, rawDate) => {
      const clean = String(url || "").trim();
      if (!clean || rawUrlSet.has(clean)) return;
      rawUrlSet.add(clean);
      pRawImages.push({ id, name, url: clean, rawDate });
    };
    pushRaw(p.thumbnail_url || p.image_url, `praw-main-${p.id}`, "Ảnh gốc chính", p.updated_at || p.created_at);
    const prodAiImages = [];
    (productImagesMap[p.id] || []).forEach((img, idx) => {
      const url = typeof img === "string" ? img : img?.image_url || img?.url;
      if (typeof img === "object" && String(img?.source || "").toLowerCase() === "ai") {
        prodAiImages.push({ url, idx, created_at: img?.created_at });
      } else {
        pushRaw(url, `praw-${p.id}-${idx}`, `Ảnh gốc #${idx + 1}`, img?.created_at || p.updated_at || p.created_at);
      }
    });

    const aiUrlSet = new Set();
    const pAiImages = [];
    const pushAi = (url, id, name, rawDate) => {
      const clean = String(url || "").trim();
      if (!clean || rawUrlSet.has(clean) || aiUrlSet.has(clean)) return;
      aiUrlSet.add(clean);
      pAiImages.push({ id, name, url: clean, rawDate });
    };
    prodAiImages.forEach(({ url, idx, created_at }) => {
      pushAi(url, `pai-${p.id}-${idx}`, `Ảnh AI sản phẩm #${idx + 1}`, created_at || p.updated_at || p.created_at);
    });
    pVideos.forEach((v) => {
      const vLabel = getVideoLabel(v);
      (videoImagesMap[v.id] || []).forEach((img, idx) => {
        const url = typeof img === "string" ? img : img?.image_url || img?.url;
        pushAi(url, `vai-${v.id}-${idx}`, `Cảnh ${idx + 1} · ${vLabel}`, img?.created_at || v.updated_at || v.created_at);
      });
      pushAi(v.thumbnail_url || v.image_url, `vimg-${v.id}`, `Ảnh AI · ${vLabel}`, v.updated_at || v.created_at);
    });

    const savedIds = Array.isArray(prodPromptsMap[String(p.id)]) ? prodPromptsMap[String(p.id)].map(Number) : [];
    const inferredIds = pVideos.map((v) => Number(v.prompt_id)).filter((n) => Number.isFinite(n) && n > 0);
    const effectivePromptIds = savedIds.length > 0 ? savedIds : Array.from(new Set(inferredIds));
    const pPrompts = effectivePromptIds
      .map((pid) => prompts.find((pr) => Number(pr.id) === Number(pid)))
      .filter(Boolean);

    const pLogs = logs.filter((l) => String(l.product_id) === String(p.id));
    const pDate = formatDateShort(p.updated_at || p.created_at);

    const promptsId = `prod-${p.id}-prompts`;
    const scriptsId = `prod-${p.id}-scripts`;
    const videosId = `prod-${p.id}-videos`;
    const rawImagesId = `prod-${p.id}-raw-images`;
    const imagesId = `prod-${p.id}-images`;
    const audiosId = `prod-${p.id}-audios`;
    const logsId = `prod-${p.id}-logs`;

    map[`prod-${p.id}`] = {
      name: pName,
      parent: "func-products",
      productId: p.id,
      winKey: "products",
      items: [
        { id: rawImagesId, name: "Image Raw", type: "folder", typeLabel: "Ảnh gốc sản phẩm", date: pDate, group: "Today", size: `${pRawImages.length} ảnh`, icon: "folder", desc: `Ảnh gốc upload của "${pName}" (lưu trong product_images).` },
        { id: imagesId, name: "Hình ảnh AI", type: "folder", typeLabel: "Thư mục AI", date: pDate, group: "Today", size: `${pAiImages.length} ảnh`, icon: "folder", desc: `Ảnh do AI tạo cho "${pName}" (từ video_images / cảnh quay).` },
        { id: promptsId, name: "Prompts", type: "folder", typeLabel: "Prompt sản phẩm", date: pDate, group: "Today", size: `${pPrompts.length} prompt`, icon: "folder", desc: `Prompt riêng dùng khi tạo kịch bản AI cho "${pName}".` },
        { id: scriptsId, name: "Kịch bản AI", type: "folder", typeLabel: "Thư mục AI", date: pDate, group: "Today", size: `${pScripts.length} kịch bản`, icon: "folder", desc: `Kho kịch bản AI của "${pName}".` },
        { id: audiosId, name: "Audio TTS", type: "folder", typeLabel: "Thư mục AI", date: pDate, group: "Today", size: `${pAudios.length} audio`, icon: "folder", desc: `File giọng đọc ElevenLabs TTS thuộc "${pName}".` },
        { id: videosId, name: "Video & Lịch đăng", type: "folder", typeLabel: "Thư mục Video", date: pDate, group: "Today", size: `${pScheduledVideos.length} đã lên lịch`, icon: "folder", desc: `Chỉ gồm các video đã lên lịch / chờ duyệt / đã đăng của "${pName}".` },
        { id: logsId, name: "Nhật ký đăng", type: "folder", typeLabel: "Thư mục Log", date: pDate, group: "Today", size: `${pLogs.length} dòng`, icon: "folder", desc: `Lịch sử publish_logs của "${pName}".` },
        {
          id: `prod-open-edit-${p.id}`,
          name: "Thông tin sản phẩm (UI v57)",
          type: "win",
          winKey: "products",
          typeLabel: "Cửa sổ UI v57",
          date: pDate,
          group: "Today",
          size: `SP #${p.id}`,
          icon: "app",
          desc: `Mở ProductsTab để chỉnh sửa thông tin, ảnh Cloudinary & Hashtags cho "${pName}".`,
        },
      ],
    };

    map[promptsId] = {
      name: "Prompts",
      parent: `prod-${p.id}`,
      winKey: "prompts",
      items: pPrompts.map((pr) => {
        const fullText = buildFullPromptText(pr);
        return {
          id: `ppr-${p.id}-${pr.id}`,
          name: pr.name || pr.title || `Prompt #${pr.id}`,
          type: "script",
          winKey: "prompts",
          typeLabel: `${isImagePrompt(pr) ? "Ảnh AI" : "Kịch bản"} · ${savedIds.length > 0 ? "Đã gắn" : "Video cũ"}`,
          date: formatDateShort(pr.updated_at || pr.created_at),
          group: groupBucketForRaw(pr.updated_at || pr.created_at, todayKey),
          size: `v${pr.version || 1}`,
          icon: "prompt",
          fullContent: fullText,
          desc: fullText.slice(0, 220),
        };
      }),
    };

    map[scriptsId] = {
      name: "Kịch bản AI",
      parent: `prod-${p.id}`,
      winKey: "videos",
      items: pScripts.map((v) => {
        const fullText = buildFullScriptText(v);
        const st = String(v?.status || "draft").toLowerCase();
        return {
          id: `scr-${v.id}`,
          videoId: v.id,
          productId: p.id,
          productName: pName,
          status: st,
          badge: getStatusBadgeInfo(st),
          name: `${getVideoLabel(v)}.txt`,
          type: "script",
          winKey: "videos",
          typeLabel: st === "draft" ? "Chưa dùng (Nháp)" : st === "published" ? "Đã đăng" : st === "pending_approval" ? "Đang dùng (Chờ duyệt)" : "Đang dùng (Lên lịch)",
          date: formatDateShort(v.updated_at || v.created_at),
          group: groupBucketForRaw(v.updated_at || v.created_at, todayKey),
          size: `${fullText.length} ký tự`,
          icon: "prompt",
          fullContent: fullText,
          audioUrl: v.audio_url || undefined,
          desc: fullText.slice(0, 240),
        };
      }),
    };

    map[rawImagesId] = {
      name: "Image Raw",
      parent: `prod-${p.id}`,
      winKey: "products",
      items: pRawImages.map((img) => ({
        id: img.id,
        name: img.name,
        type: "image",
        winKey: "products",
        typeLabel: "Ảnh gốc",
        date: formatDateShort(img.rawDate),
        group: groupBucketForRaw(img.rawDate, todayKey),
        size: "Raw",
        icon: "image",
        mediaUrl: img.url,
        desc: img.url,
      })),
    };

    map[imagesId] = {
      name: "Hình ảnh AI",
      parent: `prod-${p.id}`,
      winKey: "videos",
      items: pAiImages.map((img) => ({
        id: img.id,
        name: img.name,
        type: "image",
        winKey: "videos",
        typeLabel: "Ảnh AI",
        date: formatDateShort(img.rawDate),
        group: groupBucketForRaw(img.rawDate, todayKey),
        size: "AI Generated",
        icon: "image",
        mediaUrl: img.url,
        desc: img.url,
      })),
    };

    map[audiosId] = {
      name: "Audio TTS",
      parent: `prod-${p.id}`,
      winKey: "videos",
      items: pAudios.map((v) => ({
        id: `aud-${v.id}`,
        name: `${getVideoLabel(v)}.mp3`,
        type: "audio",
        winKey: "videos",
        typeLabel: "Audio TTS",
        date: formatDateShort(v.updated_at || v.created_at),
        group: groupBucketForRaw(v.updated_at || v.created_at, todayKey),
        size: "ElevenLabs",
        icon: "audio",
        playUrl: v.audio_url,
        desc: v.audio_url,
      })),
    };

    map[videosId] = {
      name: "Video & Lịch đăng",
      parent: `prod-${p.id}`,
      winKey: "videos",
      items: pScheduledVideos.map((v) => {
        const fullText = buildFullScriptText(v);
        const cover = getVideoCoverUrl(v, p, products, videoImagesMap, productImagesMap);
        return {
          id: `vid-${v.id}`,
          name: getVideoLabel(v),
          type: v.video_url ? "video" : v.audio_url ? "audio" : fullText ? "script" : "win",
          winKey: "videos",
          badge: getStatusBadgeInfo(v.status),
          typeLabel: v.status || "Video",
          date: formatDateShort(v.updated_at || v.scheduled_at || v.created_at),
          group: groupBucketForRaw(v.updated_at || v.scheduled_at || v.created_at, todayKey),
          size: v.video_url ? "Video MP4" : v.audio_url ? "Có Audio" : "Kịch bản",
          icon: cover ? "image" : v.video_url ? "video" : v.audio_url ? "audio" : "prompt",
          mediaUrl: cover || undefined,
          playUrl: v.video_url || v.audio_url || undefined,
          fullContent: fullText || undefined,
          desc: fullText ? fullText.slice(0, 180) : `Kịch bản & Video #${v.id}.`,
        };
      }),
    };

    map[logsId] = {
      name: "Nhật ký đăng",
      parent: `prod-${p.id}`,
      winKey: "logs",
      items: pLogs.slice(0, 30).map((l) => ({
        id: `log-${l.id}`,
        name: l.message || l.action || `Log #${l.id}`,
        type: "win",
        winKey: "logs",
        typeLabel: l.status || "Log",
        date: formatDateShort(l.created_at),
        group: groupBucketForRaw(l.created_at, todayKey),
        size: "publish_logs",
        icon: "prompt",
        desc: JSON.stringify(l.message || l.status || l),
      })),
    };
  });

  map["func-videos"] = {
    name: "Kịch bản & Video",
    parent: "root",
    winKey: "videos",
    items: videos.map((v) => {
      const fullText = buildFullScriptText(v);
      const cover = getVideoCoverUrl(v, null, products, videoImagesMap, productImagesMap);
      return {
        id: `all-vid-${v.id}`,
        name: getVideoLabel(v),
        type: v.video_url ? "video" : v.audio_url ? "audio" : fullText ? "script" : "win",
        winKey: "videos",
        badge: getStatusBadgeInfo(v.status),
        typeLabel: v.status || "video",
        date: formatDateShort(v.updated_at || v.scheduled_at || v.created_at),
        group: groupBucketForRaw(v.updated_at || v.scheduled_at || v.created_at, todayKey),
        size: v.video_url ? "Video MP4" : v.audio_url ? "Có TTS" : "Chưa TTS",
        icon: cover ? "image" : v.video_url ? "video" : v.audio_url ? "audio" : "prompt",
        mediaUrl: cover || undefined,
        playUrl: v.video_url || v.audio_url || undefined,
        fullContent: fullText || undefined,
        desc: fullText ? fullText.slice(0, 180) : `Nhấp đôi để xem hoặc mở VideosTab.jsx (#${v.id}).`,
      };
    }),
  };

  map["func-prompts"] = {
    name: "Prompts",
    parent: "root",
    winKey: "prompts",
    items: prompts.map((pr) => ({
      id: `pr-${pr.id}`,
      name: pr.name || pr.title || `Prompt #${pr.id}`,
      type: "win",
      winKey: "prompts",
      typeLabel: pr.is_active ? "Prompt Active" : "Prompt",
      date: formatDateShort(pr.updated_at || pr.created_at),
      group: groupBucketForRaw(pr.updated_at || pr.created_at, todayKey),
      size: `#${pr.id}`,
      icon: "prompt",
      desc: pr.system_prompt ? String(pr.system_prompt).slice(0, 180) : `Nhấp đôi để mở PromptsTab.jsx (#${pr.id}).`,
    })),
  };

  map["func-hashtags"] = {
    name: "Hashtags",
    parent: "root",
    winKey: "hashtags",
    items: hashtags.map((h) => ({
      id: `ht-${h.id}`,
      name: h.tag || h.name || `#${h.id}`,
      type: "win",
      winKey: "hashtags",
      typeLabel: "Hashtag",
      date: formatDateShort(h.updated_at || h.created_at),
      group: groupBucketForRaw(h.updated_at || h.created_at, todayKey),
      size: `#${h.id}`,
      icon: "prompt",
      desc: `Nhấp đôi để mở HashtagsTab.jsx chỉnh sửa hashtag.`,
    })),
  };

  map["func-auto24h"] = {
    name: "Tự động 24h",
    parent: "root",
    winKey: "videos",
    items: [
      {
        id: "auto-cfg-open",
        name: `Cấu hình Auto 24h (${auto24hConfig?.enabled ? "BẬT" : "TẮT"})`,
        type: "win",
        winKey: "videos",
        typeLabel: "auto_24h_config",
        date: "Hôm nay",
        group: "Today",
        size: `${auto24hConfig?.daily_video_limit || 6} video/ngày`,
        icon: "app",
        desc: `Khung giờ: ${auto24hConfig?.slots_text || "—"} · Khoảng cách tối thiểu: ${auto24hConfig?.min_gap_minutes || 90} phút.`,
      },
      ...videos
        .filter((v) => isWaitingVideoRecord(v) || String(v?.status || "").toLowerCase() === "pending_approval")
        .map((v) => ({
          id: `a24-vid-${v.id}`,
          name: getVideoLabel(v),
          type: "win",
          winKey: "videos",
          badge: getStatusBadgeInfo(v.status),
          typeLabel: v.status || "scheduled",
          date: formatDateShort(v.scheduled_at || v.updated_at),
          group: groupBucketForRaw(v.scheduled_at || v.updated_at, todayKey),
          size: "Chờ chạy/duyệt",
          icon: "video",
          mediaUrl: getVideoCoverUrl(v, null, products, videoImagesMap, productImagesMap) || undefined,
          desc: `Nhấp đôi để mở VideosTab.jsx kiểm tra hoặc chạy.`,
        })),
    ],
  };

  map["func-logs"] = {
    name: "Nhật ký đăng",
    parent: "root",
    winKey: "logs",
    items: logs.map((l) => ({
      id: `all-log-${l.id}`,
      name: l.message || l.action || `Log #${l.id}`,
      type: "win",
      winKey: "logs",
      typeLabel: l.status || "log",
      date: formatDateShort(l.created_at),
      group: groupBucketForRaw(l.created_at, todayKey),
      size: `#${l.id}`,
      icon: "prompt",
      desc: `Nhấp đôi để mở LogsTab.jsx.`,
    })),
  };

  return map;
}
