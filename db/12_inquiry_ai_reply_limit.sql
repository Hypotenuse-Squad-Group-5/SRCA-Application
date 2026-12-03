-- Track new AI reply-generation attempts per inquiry without changing existing drafts.
-- Older generation counts are unknown, so existing inquiries start at zero.
ALTER TABLE inquiries ADD COLUMN IF NOT EXISTS ai_reply_generation_count INTEGER NOT NULL DEFAULT 0 CHECK (ai_reply_generation_count >= 0);
