INSERT INTO prompts (
  prompt_key,
  name,
  system_prompt,
  user_template,
  model_name,
  temperature,
  version,
  is_active
) VALUES (
  'script_hook_cta',
  'Kich ban review ngan 25s',
  'Ban la bien kich video TikTok ban hang ngan gon, tu nhien. Luon tra ve JSON hop le gom cac khoa: title_caption, hook_text, script_body, cta_text, hashtags.',
  'San pham: {{title}}\nGia: {{price}} {{currency}}\nDiem noi bat: {{highlights}}\nHashtag goi y: {{hashtags}}\nHay viet kich ban khoang 60-80 tu.',
  'gemini-2.5-flash',
  0.7,
  1,
  1
);
