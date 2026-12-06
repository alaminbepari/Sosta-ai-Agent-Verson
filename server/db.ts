import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AutomatedGatewayConfig,
  ManualAccountType,
  ManualPaymentConfig,
  PromoCampaignConfig,
} from '../shared/types';
import { parsePromoCampaign } from '../shared/billingLogic';
import { DEFAULT_MANUAL_BDT_RATE, normalizeBdMobileNumber } from '../shared/manualPaymentLogic';
import {
  parseProviderFamilyVisibility,
  type ProviderFamilyVisibilityMap,
} from '../shared/providerFamilies';
import { isProviderEnvConfigured } from './aiRouter';

const dbPath = path.resolve(process.cwd(), process.env.DATABASE_PATH || './data/zelora.db');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS subscription_plans (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      target_audience TEXT NOT NULL DEFAULT '',
      monthly_price_usd REAL NOT NULL DEFAULT 0,
      yearly_price_usd REAL NOT NULL DEFAULT 0,
      monthly_credits INTEGER NOT NULL DEFAULT 100,
      allowed_model_ids_json TEXT NOT NULL DEFAULT '[]',
      max_input_tokens INTEGER NOT NULL DEFAULT 16000,
      max_output_tokens INTEGER NOT NULL DEFAULT 4096,
      max_file_size_mb INTEGER NOT NULL DEFAULT 5,
      daily_request_limit INTEGER NOT NULL DEFAULT 50,
      features_json TEXT NOT NULL DEFAULT '[]',
      tier_level INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('user', 'admin')) DEFAULT 'user',
      status TEXT NOT NULL CHECK(status IN ('active', 'suspended')) DEFAULT 'active',
      credits_balance INTEGER NOT NULL DEFAULT 100,
      plan_id TEXT NOT NULL REFERENCES subscription_plans(id),
      billing_cycle TEXT NOT NULL CHECK(billing_cycle IN ('monthly', 'yearly')) DEFAULT 'monthly',
      cycle_renews_at TEXT NOT NULL,
      default_model_id TEXT NOT NULL DEFAULT 'mdl-or-free-router',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

    CREATE TABLE IF NOT EXISTS otp_challenges (
      id TEXT PRIMARY KEY,
      channel TEXT NOT NULL CHECK(channel IN ('email', 'phone')),
      target TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      max_attempts INTEGER NOT NULL DEFAULT 5,
      expires_at TEXT NOT NULL,
      consumed_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_otp_target ON otp_challenges(channel, target, created_at DESC);

    CREATE TABLE IF NOT EXISTS ai_providers (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      base_url TEXT NOT NULL,
      env_key_name TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      timeout_ms INTEGER NOT NULL DEFAULT 45000,
      max_retries INTEGER NOT NULL DEFAULT 2,
      rate_limit_rpm INTEGER NOT NULL DEFAULT 60,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_models (
      id TEXT PRIMARY KEY,
      provider_id TEXT NOT NULL REFERENCES ai_providers(id) ON DELETE CASCADE,
      model_key TEXT NOT NULL,
      display_name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      capabilities_json TEXT NOT NULL DEFAULT '["chat"]',
      credit_cost_base INTEGER NOT NULL DEFAULT 1,
      credit_cost_per_1k_tokens REAL NOT NULL DEFAULT 1,
      provider_input_cost_per_1m REAL NOT NULL DEFAULT 0.25,
      provider_output_cost_per_1m REAL NOT NULL DEFAULT 0.75,
      max_input_tokens INTEGER NOT NULL DEFAULT 128000,
      max_output_tokens INTEGER NOT NULL DEFAULT 8192,
      min_plan_tier INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_models_provider ON ai_models(provider_id);

    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_projects_user ON projects(user_id, updated_at DESC);

    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      mode TEXT NOT NULL CHECK(mode IN ('chat', 'writing', 'coding', 'file')) DEFAULT 'chat',
      model_id TEXT NOT NULL,
      is_saved INTEGER NOT NULL DEFAULT 0,
      is_pinned INTEGER NOT NULL DEFAULT 0,
      project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_conversations_user_updated ON conversations(user_id, updated_at DESC);

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK(role IN ('user', 'assistant', 'system')),
      content TEXT NOT NULL,
      model_id TEXT,
      attachments_json TEXT NOT NULL DEFAULT '[]',
      input_tokens INTEGER NOT NULL DEFAULT 0,
      output_tokens INTEGER NOT NULL DEFAULT 0,
      credits_charged INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id, created_at ASC);

    CREATE TABLE IF NOT EXISTS subscriptions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      plan_id TEXT NOT NULL REFERENCES subscription_plans(id),
      billing_cycle TEXT NOT NULL CHECK(billing_cycle IN ('monthly', 'yearly')) DEFAULT 'monthly',
      status TEXT NOT NULL CHECK(status IN ('active', 'canceled', 'expired', 'past_due')) DEFAULT 'active',
      gateway TEXT NOT NULL DEFAULT 'manual',
      external_sub_id TEXT,
      current_period_start TEXT NOT NULL,
      current_period_end TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_subscriptions_user ON subscriptions(user_id);

    CREATE TABLE IF NOT EXISTS usage_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      conversation_id TEXT,
      model_id TEXT NOT NULL,
      provider_slug TEXT NOT NULL,
      mode TEXT NOT NULL DEFAULT 'chat',
      input_tokens INTEGER NOT NULL DEFAULT 0,
      output_tokens INTEGER NOT NULL DEFAULT 0,
      credits_used INTEGER NOT NULL DEFAULT 0,
      estimated_cost_usd REAL NOT NULL DEFAULT 0,
      latency_ms INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL CHECK(status IN ('success', 'error', 'aborted')) DEFAULT 'success',
      error_message TEXT,
      idempotency_key TEXT UNIQUE,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_usage_logs_user_date ON usage_logs(user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS credit_transactions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      amount INTEGER NOT NULL,
      balance_after INTEGER NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('usage', 'cycle_reset', 'admin_adjustment', 'plan_upgrade', 'refund')),
      description TEXT NOT NULL,
      idempotency_key TEXT UNIQUE,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_credit_tx_user ON credit_transactions(user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      plan_id TEXT NOT NULL REFERENCES subscription_plans(id),
      billing_cycle TEXT NOT NULL CHECK(billing_cycle IN ('monthly', 'yearly')) DEFAULT 'monthly',
      amount_usd REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'USD',
      gateway TEXT NOT NULL CHECK(gateway IN ('stripe', 'sslcommerz', 'bkash', 'manual')),
      gateway_session_id TEXT,
      status TEXT NOT NULL CHECK(status IN ('pending', 'verified', 'failed', 'refunded', 'unconfigured_gateway')) DEFAULT 'pending',
      metadata_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_payments_user ON payments(user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_activity_logs (
      id TEXT PRIMARY KEY,
      admin_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_admin_logs_created ON admin_activity_logs(created_at DESC);

    CREATE TABLE IF NOT EXISTS guest_usage (
      guest_key TEXT PRIMARY KEY,
      chat_count INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_login_attempts (
      attempt_key TEXT PRIMARY KEY,
      failed_count INTEGER NOT NULL DEFAULT 0,
      locked_until TEXT,
      last_ip TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_security_events (
      id TEXT PRIMARY KEY,
      event_type TEXT NOT NULL,
      email_masked TEXT NOT NULL DEFAULT '',
      ip_address TEXT NOT NULL DEFAULT 'unknown',
      success INTEGER NOT NULL DEFAULT 0,
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_admin_sec_events_created ON admin_security_events(created_at DESC);

    CREATE TABLE IF NOT EXISTS media_gallery (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL CHECK(kind IN ('image', 'video')),
      prompt TEXT NOT NULL,
      revised_prompt TEXT,
      model_id TEXT NOT NULL,
      model_name TEXT NOT NULL,
      aspect_ratio TEXT NOT NULL DEFAULT '16:9',
      resolution TEXT,
      duration TEXT,
      interaction_id TEXT,
      mime_type TEXT NOT NULL DEFAULT 'image/png',
      media_data_url TEXT NOT NULL,
      credits_used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_media_gallery_user_kind ON media_gallery(user_id, kind, created_at DESC);
  `);

  // Safe migrations for pre-existing databases
  const convCols = db.prepare('PRAGMA table_info(conversations)').all() as Array<{ name: string }>;
  const colNames = new Set(convCols.map((c) => c.name));
  if (!colNames.has('is_pinned')) {
    db.exec('ALTER TABLE conversations ADD COLUMN is_pinned INTEGER NOT NULL DEFAULT 0;');
  }
  if (!colNames.has('project_id')) {
    db.exec('ALTER TABLE conversations ADD COLUMN project_id TEXT REFERENCES projects(id) ON DELETE SET NULL;');
  }

  const userCols = db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
  const userColNames = new Set(userCols.map((c) => c.name));
  if (!userColNames.has('phone')) {
    db.exec('ALTER TABLE users ADD COLUMN phone TEXT;');
  }
  if (!userColNames.has('totp_secret')) {
    db.exec('ALTER TABLE users ADD COLUMN totp_secret TEXT;');
  }
  if (!userColNames.has('totp_enabled')) {
    db.exec('ALTER TABLE users ADD COLUMN totp_enabled INTEGER NOT NULL DEFAULT 0;');
  }
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_phone ON users(phone) WHERE phone IS NOT NULL;');

  seedInitialCatalog();
}

function seedInitialCatalog(): void {
  const now = new Date().toISOString();

  // 1. Seed Subscription Plans (only if empty so admin edits persist)
  const planCount = (db.prepare('SELECT COUNT(*) as c FROM subscription_plans').get() as { c: number }).c;
  if (planCount === 0) {
    const insertPlan = db.prepare(`
      INSERT INTO subscription_plans (
        id, slug, name, target_audience, monthly_price_usd, yearly_price_usd,
        monthly_credits, allowed_model_ids_json, max_input_tokens, max_output_tokens,
        max_file_size_mb, daily_request_limit, features_json, tier_level, is_active, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);

    const plans = [
      [
        'plan-free',
        'free',
        'Free',
        'For students and everyday exploration',
        0,
        0,
        250000,
        JSON.stringify([
          'mdl-or-free-router',
          'mdl-or-gemma-4-31b',
          'mdl-or-gemma-4-26b',
          'mdl-or-nemotron-ultra',
          'mdl-or-nemotron-super-vl',
          'mdl-or-nemotron-lightning',
          'mdl-or-gpt6-luna',
          'mdl-or-gpt4o-mini',
          'mdl-gemini-hydrogen',
          'mdl-gemini-flash-lite',
          'mdl-or-claude-haiku',
        ]),
        32000,
        4096,
        4,
        30,
        JSON.stringify([
          '250,000 monthly workspace credits',
          '30 daily AI requests',
          'OpenRouter Free Models, GPT-6 Luna & Gemini 4 Hydrogen',
          'AI Chat, Writing & Coding modes',
        ]),
        0,
        now,
      ],
      [
        'plan-starter',
        'starter',
        'Starter',
        'For creators and independent builders',
        9,
        86,
        2000000,
        JSON.stringify([
          'mdl-or-free-router',
          'mdl-or-gemma-4-31b',
          'mdl-or-gemma-4-26b',
          'mdl-or-nemotron-ultra',
          'mdl-or-nemotron-super-vl',
          'mdl-or-nemotron-lightning',
          'mdl-or-gpt6-luna',
          'mdl-or-gpt61-terra',
          'mdl-or-gpt4o-mini',
          'mdl-or-gpt4o',
          'mdl-gemini-hydrogen',
          'mdl-gemini-flash-lite',
          'mdl-or-claude-haiku',
          'mdl-or-nano-banana-21',
        ]),
        64000,
        8192,
        10,
        150,
        JSON.stringify([
          '2,000,000 (2M) monthly credits',
          '150 daily AI requests',
          'GPT-6.1 Terra, GPT-4o, Claude Haiku & Nano Banana 2.1',
          '10 MB file assistant uploads',
        ]),
        1,
        now,
      ],
      [
        'plan-pro',
        'pro',
        'Pro',
        'For full-stack engineers and power users',
        29,
        278,
        10000000,
        JSON.stringify(['*']),
        128000,
        16384,
        25,
        500,
        JSON.stringify([
          '10,000,000 (10M) monthly credits',
          '500 daily AI requests',
          'All Frontier Models: GPT-6.2 Astra, Claude Fable 5.2 & Gemini 4',
          'Priority Image (up to 4K) & Video Generation Studios',
        ]),
        2,
        now,
      ],
      [
        'plan-business',
        'business',
        'Business',
        'For scaling teams and high-volume agencies',
        79,
        758,
        30000000,
        JSON.stringify(['*']),
        256000,
        32768,
        50,
        2000,
        JSON.stringify([
          '30,000,000 (30M) monthly credits',
          '2,000 daily AI requests',
          'Unrestricted ChatGPT, Claude, Gemini & Media Studio suite',
          '50 MB document analysis & priority support',
        ]),
        3,
        now,
      ],
    ];

    const tx = db.transaction(() => {
      for (const p of plans) insertPlan.run(...p);
    });
    tx();
  }

  // 2. Seed AI Providers
  const providerCount = (db.prepare('SELECT COUNT(*) as c FROM ai_providers').get() as { c: number }).c;
  if (providerCount === 0) {
    const insertProvider = db.prepare(`
      INSERT INTO ai_providers (
        id, slug, name, base_url, env_key_name, is_active, timeout_ms, max_retries, rate_limit_rpm, updated_at
      ) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?)
    `);
    const providers = [
      ['prov-google', 'google', 'Google Gemini', 'https://generativelanguage.googleapis.com', 'GEMINI_API_KEY', 60000, 2, 120, now],
      ['prov-openai', 'openai', 'OpenAI', 'https://api.openai.com/v1', 'OPENAI_API_KEY', 60000, 2, 90, now],
      ['prov-anthropic', 'anthropic', 'Anthropic Claude', 'https://api.anthropic.com/v1', 'ANTHROPIC_API_KEY', 60000, 2, 60, now],
      ['prov-deepseek', 'deepseek', 'DeepSeek', 'https://api.deepseek.com', 'DEEPSEEK_API_KEY', 60000, 2, 90, now],
    ];
    const tx = db.transaction(() => {
      for (const p of providers) insertProvider.run(...p);
    });
    tx();
  }

  // 3. Seed AI Models
  const modelCount = (db.prepare('SELECT COUNT(*) as c FROM ai_models').get() as { c: number }).c;
  if (modelCount === 0) {
    const insertModel = db.prepare(`
      INSERT INTO ai_models (
        id, provider_id, model_key, display_name, description, capabilities_json,
        credit_cost_base, credit_cost_per_1k_tokens, provider_input_cost_per_1m,
        provider_output_cost_per_1m, max_input_tokens, max_output_tokens,
        min_plan_tier, is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);

    const models = [
      [
        'mdl-gemini-hydrogen',
        'prov-google',
        'gemini-4-hydrogen',
        'Gemini 4 Hydrogen',
        'Fast, versatile multimodal model for daily chat, writing, code, and file analysis.',
        JSON.stringify(['chat', 'writing', 'coding', 'vision']),
        1,
        0.5,
        0.15,
        0.6,
        128000,
        8192,
        0,
        now,
        now,
      ],
      [
        'mdl-gemini-flash-lite',
        'prov-google',
        'gemini-3.1-flash-lite',
        'Gemini 3.1 Flash Lite',
        'Ultra-low latency model optimized for rapid drafts, formatting, and high-volume tasks.',
        JSON.stringify(['chat', 'writing', 'coding', 'vision']),
        1,
        0.25,
        0.075,
        0.3,
        128000,
        8192,
        0,
        now,
        now,
      ],
      [
        'mdl-gemini-image',
        'prov-google',
        'gemini-3.1-flash-lite-image',
        'Gemini Image Studio',
        'Native image synthesis model for editorial visuals, product mockups, and creative direction.',
        JSON.stringify(['image']),
        15,
        0,
        0.03,
        0.03,
        8000,
        1024,
        1,
        now,
        now,
      ],
      [
        'mdl-openai-4o',
        'prov-openai',
        'gpt-4o',
        'GPT-4o',
        'OpenAI flagship omni-modal reasoning model for complex coding and structured synthesis.',
        JSON.stringify(['chat', 'writing', 'coding', 'vision']),
        4,
        2.0,
        2.5,
        10.0,
        128000,
        16384,
        2,
        now,
        now,
      ],
      [
        'mdl-openai-4o-mini',
        'prov-openai',
        'gpt-4o-mini',
        'GPT-4o Mini',
        'Cost-efficient OpenAI assistant for structured writing, summaries, and light engineering.',
        JSON.stringify(['chat', 'writing', 'coding', 'vision']),
        2,
        0.6,
        0.15,
        0.6,
        128000,
        16384,
        1,
        now,
        now,
      ],
      [
        'mdl-claude-sonnet',
        'prov-anthropic',
        'claude-sonnet-4-20250514',
        'Claude Sonnet 4',
        'Anthropic editorial & software engineering specialist with crisp long-form prose.',
        JSON.stringify(['chat', 'writing', 'coding', 'reasoning']),
        5,
        2.5,
        3.0,
        15.0,
        200000,
        8192,
        2,
        now,
        now,
      ],
      [
        'mdl-deepseek-chat',
        'prov-deepseek',
        'deepseek-chat',
        'DeepSeek V3',
        'High-efficiency open-weights model strong in backend architecture and multilingual prose.',
        JSON.stringify(['chat', 'writing', 'coding']),
        1,
        0.5,
        0.27,
        1.1,
        64000,
        8192,
        1,
        now,
        now,
      ],
      [
        'mdl-deepseek-reasoner',
        'prov-deepseek',
        'deepseek-reasoner',
        'DeepSeek R1',
        'Step-by-step analytical reasoning model for algorithms, math, and root-cause debugging.',
        JSON.stringify(['chat', 'coding', 'reasoning']),
        3,
        1.5,
        0.55,
        2.19,
        64000,
        8192,
        2,
        now,
        now,
      ],
    ];

    const tx = db.transaction(() => {
      for (const m of models) insertModel.run(...m);
    });
    tx();
  }

  // Ensure full Google Gemini model lineup exists on both fresh and pre-existing databases
  const upsertGeminiModel = db.prepare(`
    INSERT OR IGNORE INTO ai_models (
      id, provider_id, model_key, display_name, description, capabilities_json,
      credit_cost_base, credit_cost_per_1k_tokens, provider_input_cost_per_1m,
      provider_output_cost_per_1m, max_input_tokens, max_output_tokens,
      min_plan_tier, is_active, created_at, updated_at
    ) VALUES (?, 'prov-google', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `);

  upsertGeminiModel.run(
    'mdl-gemini-neon',
    'gemini-4-neon',
    'Gemini 4 Neon',
    'Flagship Google Gemini reasoning and engineering model for complex coding, math, and analysis.',
    JSON.stringify(['chat', 'writing', 'coding', 'vision', 'reasoning']),
    3,
    1.5,
    1.25,
    5.0,
    200000,
    16384,
    2,
    now,
    now
  );

  upsertGeminiModel.run(
    'mdl-gemini-carbon',
    'gemini-4-carbon',
    'Gemini 4 Carbon',
    'Deep reasoning Google Gemini model built for architecture, security auditing, and hard debugging.',
    JSON.stringify(['chat', 'coding', 'reasoning']),
    5,
    2.0,
    2.5,
    10.0,
    200000,
    16384,
    2,
    now,
    now
  );

  upsertGeminiModel.run(
    'mdl-gemini-nano-banana-21',
    'gemini-nano-banana-2.1',
    'Nano Banana 2.1 (1K–4K)',
    'High-resolution Gemini image generation & editing with 1K, 2K, and 4K output, ultra-wide ratios, and Web + Image Search grounding.',
    JSON.stringify(['image']),
    25,
    0,
    0.06,
    0.06,
    8000,
    1024,
    0,
    now,
    now
  );

  upsertGeminiModel.run(
    'mdl-gemini-pro-image',
    'gemini-3-pro-image',
    'Gemini 3 Pro Image',
    'Pro-grade Gemini image synthesis and editing built for studio lighting, intricate typography, and 1K–4K detail.',
    JSON.stringify(['image']),
    30,
    0,
    0.08,
    0.08,
    8000,
    1024,
    0,
    now,
    now
  );

  upsertGeminiModel.run(
    'mdl-gemini-video',
    'gemini-omni-1.2-flash',
    'Gemini Omni Video',
    'Multimodal text-to-video, image-to-video animation, and multi-turn video extension via Gemini Interactions API.',
    JSON.stringify(['video']),
    35,
    0,
    0.15,
    0.15,
    8000,
    1024,
    0,
    now,
    now
  );

  // Ensure OpenRouter unified multi-provider gateway exists on both fresh and pre-existing databases
  db.prepare(`
    INSERT OR IGNORE INTO ai_providers (
      id, slug, name, base_url, env_key_name, is_active, timeout_ms, max_retries, rate_limit_rpm, updated_at
    ) VALUES ('prov-openrouter', 'openrouter', 'OpenRouter', 'https://openrouter.ai/api/v1', 'OPENROUTER_API_KEY', 1, 90000, 2, 120, ?)
  `).run(now);

  const upsertOpenRouterModel = db.prepare(`
    INSERT OR IGNORE INTO ai_models (
      id, provider_id, model_key, display_name, description, capabilities_json,
      credit_cost_base, credit_cost_per_1k_tokens, provider_input_cost_per_1m,
      provider_output_cost_per_1m, max_input_tokens, max_output_tokens,
      min_plan_tier, is_active, created_at, updated_at
    ) VALUES (?, 'prov-openrouter', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `);

  const openRouterModels: Array<
    [string, string, string, string, string, number, number, number, number, number, number, number]
  > = [
    [
      'mdl-or-auto',
      'openrouter/auto',
      'Auto Router',
      'Automatically routes every prompt to the best available frontier model via your single OpenRouter API key.',
      JSON.stringify(['chat', 'writing', 'coding', 'vision']),
      2,
      1.0,
      0.5,
      1.5,
      128000,
      8192,
      0,
    ],
    [
      'mdl-or-gpt4o',
      'openai/gpt-4o',
      'GPT-4o',
      'OpenAI flagship omni-modal model for coding, writing, vision, and complex tasks via OpenRouter.',
      JSON.stringify(['chat', 'writing', 'coding', 'vision']),
      4,
      2.0,
      2.5,
      10.0,
      128000,
      16384,
      1,
    ],
    [
      'mdl-or-gpt4o-mini',
      'openai/gpt-4o-mini',
      'GPT-4o Mini',
      'Fast, cost-efficient OpenAI assistant routed through OpenRouter for everyday chat, writing, and vision.',
      JSON.stringify(['chat', 'writing', 'coding', 'vision']),
      1,
      0.5,
      0.15,
      0.6,
      128000,
      16384,
      0,
    ],
    [
      'mdl-or-gpt5-sol',
      'openai/gpt-5.6-sol',
      'GPT-5.6 Sol',
      'High-speed next-generation OpenAI model for balanced coding, writing, and analysis.',
      JSON.stringify(['chat', 'writing', 'coding', 'vision']),
      5,
      2.0,
      2.5,
      10.0,
      200000,
      16384,
      2,
    ],
    [
      'mdl-or-gpt5-luna',
      'openai/gpt-5.6-luna',
      'GPT-5.6 Luna',
      'Flagship OpenAI deep reasoning and software architecture model.',
      JSON.stringify(['chat', 'writing', 'coding', 'vision', 'reasoning']),
      8,
      3.0,
      5.0,
      15.0,
      200000,
      16384,
      2,
    ],
    [
      'mdl-or-claude-haiku',
      'anthropic/claude-haiku-5.5',
      'Claude Haiku 5.5',
      'Ultra-fast, lightweight Anthropic model for crisp writing, Q&A, and quick code edits.',
      JSON.stringify(['chat', 'writing', 'coding', 'vision']),
      2,
      0.8,
      0.8,
      4.0,
      200000,
      16384,
      1,
    ],
    [
      'mdl-or-claude-sonnet',
      'anthropic/claude-sonnet-5.5',
      'Claude Sonnet 5.5',
      'Anthropic editorial, architecture, and software engineering specialist via OpenRouter.',
      JSON.stringify(['chat', 'writing', 'coding', 'vision', 'reasoning']),
      5,
      2.5,
      3.0,
      15.0,
      200000,
      16384,
      2,
    ],
    [
      'mdl-or-claude-opus',
      'anthropic/claude-opus-5.5',
      'Claude Opus 5.5',
      'Anthropic flagship intelligence for complex reasoning, research, and long-horizon coding.',
      JSON.stringify(['chat', 'writing', 'coding', 'vision', 'reasoning']),
      10,
      4.0,
      15.0,
      75.0,
      200000,
      16384,
      2,
    ],
    [
      'mdl-or-deepseek-pro',
      'deepseek/deepseek-v4-pro-0813',
      'DeepSeek V4 Pro',
      'High-efficiency DeepSeek reasoning and coding powerhouse accessed through OpenRouter.',
      JSON.stringify(['chat', 'writing', 'coding', 'reasoning']),
      2,
      1.0,
      0.5,
      2.0,
      128000,
      16384,
      0,
    ],
    [
      'mdl-or-llama-33',
      'meta-llama/llama-3.3-70b-instruct',
      'Llama 3.3 70B',
      'Meta open-weights 70B model via OpenRouter for fast multilingual writing and analysis.',
      JSON.stringify(['chat', 'writing', 'coding']),
      1,
      0.4,
      0.12,
      0.3,
      128000,
      8192,
      0,
    ],
    [
      'mdl-or-nano-banana-21',
      'google/gemini-nano-banana-2.1',
      'Nano Banana 2.1',
      'High-resolution 1K–4K Gemini image generation & editing routed through OpenRouter.',
      JSON.stringify(['image']),
      25,
      0,
      0.06,
      0.06,
      8000,
      1024,
      0,
    ],
    [
      'mdl-or-gpt5-image-mini',
      'openai/gpt-5-image-mini',
      'GPT-5 Image Mini',
      'Fast OpenAI image generation and editing via your single OpenRouter API key.',
      JSON.stringify(['image']),
      20,
      0,
      0.04,
      0.04,
      8000,
      1024,
      0,
    ],
    [
      'mdl-or-gpt6-luna',
      'openai/gpt-6-luna',
      'GPT-6 Luna',
      'Ultra-fast next-gen OpenAI GPT-6 model for everyday chat, writing, coding, and summaries.',
      JSON.stringify(['chat', 'writing', 'coding', 'vision']),
      0,
      400,
      0.1,
      0.5,
      200000,
      16384,
      0,
    ],
    [
      'mdl-or-gpt61-terra',
      'openai/gpt-6.1-terra',
      'GPT-6.1 Terra',
      'Balanced OpenAI GPT-6.1 model built for reliable coding, long-form writing, and multimodal tasks.',
      JSON.stringify(['chat', 'writing', 'coding', 'vision']),
      0,
      3000,
      1.0,
      5.0,
      200000,
      16384,
      1,
    ],
    [
      'mdl-or-gpt62-sol',
      'openai/gpt-6.2-sol',
      'GPT-6.2 Sol',
      'High-speed frontier OpenAI GPT-6.2 model for complex software engineering and reasoning.',
      JSON.stringify(['chat', 'writing', 'coding', 'vision', 'reasoning']),
      0,
      6000,
      2.0,
      10.0,
      256000,
      32768,
      2,
    ],
    [
      'mdl-or-gpt62-astra',
      'openai/gpt-6.2-astra',
      'GPT-6.2 Astra',
      'Flagship OpenAI GPT-6.2 deep intelligence model for architecture, research, and precision code.',
      JSON.stringify(['chat', 'writing', 'coding', 'vision', 'reasoning']),
      0,
      18000,
      8.0,
      40.0,
      256000,
      32768,
      2,
    ],
    [
      'mdl-or-claude-fable',
      'anthropic/claude-fable-5.2',
      'Claude Fable 5.2',
      'Flagship Anthropic Claude Fable model for deep coding, editorial nuance, and complex reasoning.',
      JSON.stringify(['chat', 'writing', 'coding', 'vision', 'reasoning']),
      0,
      18000,
      8.0,
      40.0,
      200000,
      16384,
      2,
    ],
    [
      'mdl-or-gpt5-image',
      'openai/gpt-5-image',
      'GPT-5 Image',
      'Flagship OpenAI photorealistic image synthesis and detailed text rendering via OpenRouter.',
      JSON.stringify(['image']),
      30000,
      0,
      0.08,
      0.08,
      8000,
      1024,
      1,
    ],
  ];

  for (const m of openRouterModels) {
    upsertOpenRouterModel.run(...m, now, now);
  }

  const openRouterFreeModels: Array<
    [string, string, string, string, string, number, number, number, number, number, number, number]
  > = [
    [
      'mdl-or-free-router',
      'openrouter/free',
      'Free Models Router',
      'Automatically routes your prompt to the best available free model at zero API cost.',
      JSON.stringify(['chat', 'writing', 'coding']),
      1,
      0.25,
      0,
      0,
      128000,
      4096,
      0,
    ],
    [
      'mdl-or-gemma-4-31b',
      'google/gemma-4-31b-it:free',
      'Gemma 4 31B',
      'Fast, capable open-weights Google Gemma 4 31B model available on the free tier.',
      JSON.stringify(['chat', 'writing', 'coding']),
      1,
      0.25,
      0,
      0,
      128000,
      4096,
      0,
    ],
    [
      'mdl-or-nemotron-ultra',
      'nvidia/nemotron-3-ultra-550b-a55b:free',
      'Nemotron 3 Ultra',
      'NVIDIA 550B reasoning and coding powerhouse available free of charge.',
      JSON.stringify(['chat', 'writing', 'coding', 'reasoning']),
      1,
      0.25,
      0,
      0,
      128000,
      4096,
      0,
    ],
    [
      'mdl-or-gemma-4-26b',
      'google/gemma-4-26b-a4b-it:free',
      'Gemma 4 26B Fast',
      'Lightweight mixture-of-experts Google Gemma 4 model on OpenRouter free tier.',
      JSON.stringify(['chat', 'writing', 'coding']),
      0,
      0,
      0,
      0,
      128000,
      4096,
      0,
    ],
    [
      'mdl-or-nemotron-lightning',
      'nvidia/nemotron-3.5-lightning:free',
      'Nemotron 3.5 Lightning',
      'Ultra-fast NVIDIA open model built for instant free-tier answers and summaries.',
      JSON.stringify(['chat', 'writing', 'coding']),
      0,
      0,
      0,
      0,
      128000,
      4096,
      0,
    ],
    [
      'mdl-or-nemotron-super-vl',
      'nvidia/nemotron-3.5-super-vl:free',
      'Nemotron 3.5 Super VL',
      'Multimodal vision and language model from NVIDIA available on the free tier.',
      JSON.stringify(['chat', 'writing', 'coding', 'vision']),
      0,
      0,
      0,
      0,
      128000,
      4096,
      0,
    ],
  ];

  for (const m of openRouterFreeModels) {
    upsertOpenRouterModel.run(...m, now, now);
  }

  // Strip provider name suffixes from existing model display names so only clean model names appear
  db.prepare(
    "UPDATE ai_models SET display_name = TRIM(REPLACE(display_name, '(OpenRouter)', '')) WHERE display_name LIKE '%(OpenRouter)%'"
  ).run();
  db.prepare(
    "UPDATE ai_models SET display_name = 'Auto Router' WHERE id = 'mdl-or-auto' AND display_name = 'OpenRouter Auto Router'"
  ).run();

  db.prepare(
    "UPDATE ai_models SET display_name = 'Gemini Flash Image (Nano Banana Lite)', description = 'Fast general-purpose Gemini image generation and editing across standard aspect ratios.' WHERE id = 'mdl-gemini-image'"
  ).run();

  // One-time migration for the Multi-Provider Header Switcher (Free Model, ChatGPT, Gemini, Claude).
  // Runs once so any subsequent Admin Panel toggles remain preserved across restarts.
  const lineupMigrated = db
    .prepare("SELECT value FROM system_settings WHERE key = 'providerSwitcherLineupV1'")
    .get() as { value: string } | undefined;

  if (!lineupMigrated) {
    db.prepare("UPDATE ai_providers SET is_active = 1 WHERE slug IN ('openrouter', 'google')").run();
    db.prepare("UPDATE ai_providers SET is_active = 0 WHERE slug NOT IN ('openrouter', 'google')").run();
    db.prepare('UPDATE ai_models SET is_active = 0').run();

    const freeOpenRouterIds = [
      'mdl-or-free-router',
      'mdl-or-gemma-4-31b',
      'mdl-or-gemma-4-26b',
      'mdl-or-nemotron-ultra',
      'mdl-or-nemotron-super-vl',
      'mdl-or-nemotron-lightning',
    ];
    for (const id of freeOpenRouterIds) {
      db.prepare(
        'UPDATE ai_models SET min_plan_tier = 0, credit_cost_base = 0, credit_cost_per_1k_tokens = 0, is_active = 1 WHERE id = ?'
      ).run(id);
    }

    // Activate ChatGPT, Gemini, and Claude chat families so switching provider in the top bar
    // populates that provider's models cleanly in the composer model switcher.
    const familyModelTiers: Array<[string, number]> = [
      ['mdl-or-gpt4o-mini', 0],
      ['mdl-or-gpt4o', 1],
      ['mdl-or-gpt5-sol', 2],
      ['mdl-or-gpt5-luna', 2],
      ['mdl-gemini-hydrogen', 0],
      ['mdl-gemini-flash-lite', 0],
      ['mdl-gemini-neon', 2],
      ['mdl-gemini-carbon', 2],
      ['mdl-or-claude-haiku', 1],
      ['mdl-or-claude-sonnet', 2],
      ['mdl-or-claude-opus', 2],
    ];
    for (const [id, tier] of familyModelTiers) {
      db.prepare('UPDATE ai_models SET min_plan_tier = ?, is_active = 1 WHERE id = ?').run(tier, id);
    }

    const freeAllowedModels = JSON.stringify([
      ...freeOpenRouterIds,
      'mdl-or-gpt4o-mini',
      'mdl-gemini-hydrogen',
      'mdl-gemini-flash-lite',
    ]);
    const starterAllowedModels = JSON.stringify([
      ...freeOpenRouterIds,
      'mdl-or-gpt4o-mini',
      'mdl-or-gpt4o',
      'mdl-gemini-hydrogen',
      'mdl-gemini-flash-lite',
      'mdl-or-claude-haiku',
    ]);
    db.prepare(
      "UPDATE subscription_plans SET allowed_model_ids_json = ?, features_json = ? WHERE id = 'plan-free'"
    ).run(
      freeAllowedModels,
      JSON.stringify([
        '250 monthly workspace credits',
        'OpenRouter Free Models suite for chat, writing & coding',
        'Fast entry models across ChatGPT & Gemini',
      ])
    );
    db.prepare(
      "UPDATE subscription_plans SET allowed_model_ids_json = ?, features_json = ? WHERE id = 'plan-starter'"
    ).run(
      starterAllowedModels,
      JSON.stringify([
        '2,500 monthly workspace credits',
        'All Free Models plus GPT-4o, Gemini & Claude Haiku',
        '10 MB file assistant uploads',
      ])
    );

    db.prepare(
      'INSERT INTO system_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at'
    ).run('providerSwitcherLineupV1', 'true', now);
  }

  // One-time migration to 1M-scale credits, latest ChatGPT/Claude/Gemini models, and lower package pricing
  const pricing1MMigrated = db
    .prepare("SELECT value FROM system_settings WHERE key = 'pricing1MSegmentV1'")
    .get() as { value: string } | undefined;

  if (!pricing1MMigrated) {
    db.prepare("UPDATE ai_providers SET is_active = 1 WHERE slug IN ('openrouter', 'google')").run();
    db.prepare("UPDATE ai_providers SET is_active = 0 WHERE slug NOT IN ('openrouter', 'google')").run();

    const freeOpenRouterIds = [
      'mdl-or-free-router',
      'mdl-or-gemma-4-31b',
      'mdl-or-gemma-4-26b',
      'mdl-or-nemotron-ultra',
      'mdl-or-nemotron-super-vl',
      'mdl-or-nemotron-lightning',
    ];
    for (const id of freeOpenRouterIds) {
      db.prepare(
        'UPDATE ai_models SET min_plan_tier = 0, credit_cost_base = 0, credit_cost_per_1k_tokens = 0, is_active = 1, updated_at = ? WHERE id = ?'
      ).run(now, id);
    }

    // Retire superseded GPT-5.6 placeholders in favor of the active GPT-6 lineup
    db.prepare(
      "UPDATE ai_models SET is_active = 0, updated_at = ? WHERE id IN ('mdl-or-gpt5-sol', 'mdl-or-gpt5-luna')"
    ).run(now);

    // Calibrate latest models to 1M-scale credit rates (~50%-70% gross profit margin)
    const modelCalibration: Array<[string, number, number, number]> = [
      ['mdl-or-gpt6-luna', 0, 400, 0],
      ['mdl-or-gpt4o-mini', 0, 500, 0],
      ['mdl-gemini-flash-lite', 0, 300, 0],
      ['mdl-gemini-hydrogen', 0, 3000, 0],
      ['mdl-or-claude-haiku', 0, 2500, 0],
      ['mdl-or-gpt61-terra', 0, 3000, 1],
      ['mdl-or-gpt4o', 0, 6500, 1],
      ['mdl-or-nano-banana-21', 25000, 0, 1],
      ['mdl-or-gpt62-sol', 0, 6000, 2],
      ['mdl-or-gpt62-astra', 0, 18000, 2],
      ['mdl-or-claude-sonnet', 0, 7500, 2],
      ['mdl-or-claude-opus', 0, 20000, 2],
      ['mdl-or-claude-fable', 0, 18000, 2],
      ['mdl-gemini-neon', 0, 6000, 2],
      ['mdl-gemini-carbon', 0, 16000, 2],
      ['mdl-gemini-pro-image', 30000, 0, 2],
      ['mdl-gemini-video', 250000, 0, 2],
    ];
    for (const [id, baseCost, per1kCost, tier] of modelCalibration) {
      db.prepare(
        'UPDATE ai_models SET credit_cost_base = ?, credit_cost_per_1k_tokens = ?, min_plan_tier = ?, is_active = 1, updated_at = ? WHERE id = ?'
      ).run(baseCost, per1kCost, tier, now, id);
    }

    const freeAllowedModels = JSON.stringify([
      ...freeOpenRouterIds,
      'mdl-or-gpt6-luna',
      'mdl-or-gpt4o-mini',
      'mdl-gemini-hydrogen',
      'mdl-gemini-flash-lite',
      'mdl-or-claude-haiku',
    ]);
    const starterAllowedModels = JSON.stringify([
      ...freeOpenRouterIds,
      'mdl-or-gpt6-luna',
      'mdl-or-gpt61-terra',
      'mdl-or-gpt4o-mini',
      'mdl-or-gpt4o',
      'mdl-gemini-hydrogen',
      'mdl-gemini-flash-lite',
      'mdl-or-claude-haiku',
      'mdl-or-nano-banana-21',
    ]);

    const updatePlanStmt = db.prepare(`
      UPDATE subscription_plans
      SET monthly_price_usd = ?, yearly_price_usd = ?, monthly_credits = ?,
          daily_request_limit = ?, allowed_model_ids_json = ?, features_json = ?, updated_at = ?
      WHERE id = ?
    `);

    updatePlanStmt.run(
      0,
      0,
      250000,
      30,
      freeAllowedModels,
      JSON.stringify([
        '250,000 monthly workspace credits',
        '30 daily AI requests',
        'OpenRouter Free Models, GPT-6 Luna & Gemini 4 Hydrogen',
        'AI Chat, Writing & Coding modes',
      ]),
      now,
      'plan-free'
    );
    updatePlanStmt.run(
      9,
      86,
      2000000,
      150,
      starterAllowedModels,
      JSON.stringify([
        '2,000,000 (2M) monthly credits',
        '150 daily AI requests',
        'GPT-6.1 Terra, GPT-4o, Claude Haiku & Nano Banana 2.1',
        '10 MB file assistant uploads',
      ]),
      now,
      'plan-starter'
    );
    updatePlanStmt.run(
      29,
      278,
      10000000,
      500,
      JSON.stringify(['*']),
      JSON.stringify([
        '10,000,000 (10M) monthly credits',
        '500 daily AI requests',
        'All Frontier Models: GPT-6.2 Astra, Claude Fable 5.2 & Gemini 4',
        'Priority Image (up to 4K) & Video Generation Studios',
      ]),
      now,
      'plan-pro'
    );
    updatePlanStmt.run(
      79,
      758,
      30000000,
      2000,
      JSON.stringify(['*']),
      JSON.stringify([
        '30,000,000 (30M) monthly credits',
        '2,000 daily AI requests',
        'Unrestricted ChatGPT, Claude, Gemini & Media Studio suite',
        '50 MB document analysis & priority support',
      ]),
      now,
      'plan-business'
    );

    db.prepare(
      'INSERT INTO system_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at'
    ).run('defaultFreeCredits', '250000', now);

    db.prepare(
      "UPDATE users SET credits_balance = 250000, updated_at = ? WHERE plan_id = 'plan-free' AND credits_balance <= 250"
    ).run(now);

    db.prepare(
      'INSERT INTO system_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at'
    ).run('pricing1MSegmentV1', 'true', now);
  }

  // One-time migration to OpenRouter-only gateway (disable Google Gemini & other direct providers)
  const openrouterOnlyMigrated = db
    .prepare("SELECT value FROM system_settings WHERE key = 'openrouterOnlyProvidersV1'")
    .get() as { value: string } | undefined;

  if (!openrouterOnlyMigrated) {
    db.prepare(
      "UPDATE ai_providers SET is_active = CASE WHEN slug = 'openrouter' THEN 1 ELSE 0 END, updated_at = ?"
    ).run(now);
    db.prepare(
      'INSERT INTO system_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at'
    ).run('openrouterOnlyProvidersV1', 'true', now);
  }

  // Ensure users whose default_model_id pointed to a paused model or disabled provider fall back cleanly to Free Models Router
  db.prepare(
    `UPDATE users SET default_model_id = 'mdl-or-free-router'
     WHERE default_model_id NOT IN (
       SELECT m.id FROM ai_models m
       JOIN ai_providers p ON p.id = m.provider_id
       WHERE m.is_active = 1 AND p.is_active = 1
     )`
  ).run();
  db.prepare(
    `UPDATE system_settings SET value = 'mdl-or-free-router', updated_at = ?
     WHERE key = 'defaultNewUserModelId'
       AND value NOT IN (
         SELECT m.id FROM ai_models m
         JOIN ai_providers p ON p.id = m.provider_id
         WHERE m.is_active = 1 AND p.is_active = 1
       )`
  ).run(now);

  // 4. Seed System Settings
  const settingCount = (db.prepare('SELECT COUNT(*) as c FROM system_settings').get() as { c: number }).c;
  if (settingCount === 0) {
    const insertSetting = db.prepare(
      'INSERT INTO system_settings (key, value, updated_at) VALUES (?, ?, ?)'
    );
    const defaults: Array<[string, string]> = [
      ['siteName', 'SostaAI'],
      ['tagline', 'One Workspace. Multiple AI Models.'],
      ['supportEmail', 'support@sostaai.com'],
      ['allowRegistration', 'true'],
      ['defaultFreeCredits', '250000'],
      ['maintenanceMode', 'false'],
    ];
    const tx = db.transaction(() => {
      for (const [k, v] of defaults) insertSetting.run(k, v, now);
    });
    tx();
  } else {
    db.prepare(
      "UPDATE system_settings SET value = 'SostaAI', updated_at = ? WHERE key = 'siteName' AND LOWER(TRIM(value)) = 'zelora ai'"
    ).run(now);
    db.prepare(
      "UPDATE system_settings SET value = 'support@sostaai.com', updated_at = ? WHERE key = 'supportEmail' AND LOWER(TRIM(value)) = 'support@zelora.ai'"
    ).run(now);
  }

  // 5. Ensure no legacy demo/sample seed rows remain in the database (real user & workspace data only)
  const cleanupDemoTx = db.transaction(() => {
    db.prepare("DELETE FROM usage_logs WHERE id LIKE 'usg-seed-%' OR user_id LIKE 'usr-seed-%'").run();
    db.prepare("DELETE FROM payments WHERE id LIKE 'pay-seed-%' OR user_id LIKE 'usr-seed-%'").run();
    db.prepare("DELETE FROM subscriptions WHERE id LIKE 'sub-seed-%' OR user_id LIKE 'usr-seed-%'").run();
    db.prepare("DELETE FROM users WHERE id LIKE 'usr-seed-%'").run();
  });
  cleanupDemoTx();
}

export function getSystemSettings(): Record<string, string> {
  const rows = db.prepare('SELECT key, value FROM system_settings').all() as Array<{
    key: string;
    value: string;
  }>;
  const map: Record<string, string> = {};
  for (const row of rows) map[row.key] = row.value;
  return map;
}

export function getProviderFamilyVisibility(): ProviderFamilyVisibilityMap {
  const raw = getSystemSettings();
  return parseProviderFamilyVisibility(raw.providerFamilyVisibility);
}

export function saveProviderFamilyVisibility(
  patch: Partial<ProviderFamilyVisibilityMap>
): ProviderFamilyVisibilityMap {
  const current = getProviderFamilyVisibility();
  const next = parseProviderFamilyVisibility({ ...current, ...patch });
  const nowIso = new Date().toISOString();
  db.prepare(`
    INSERT INTO system_settings (key, value, updated_at)
    VALUES ('providerFamilyVisibility', ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `).run(JSON.stringify(next), nowIso);
  return next;
}

export function getPromoCampaignConfig(): PromoCampaignConfig {
  const raw = getSystemSettings();
  return parsePromoCampaign(raw.promoCampaign);
}

export function savePromoCampaignConfig(cfg: PromoCampaignConfig): PromoCampaignConfig {
  const clean = parsePromoCampaign(cfg);
  const nowIso = new Date().toISOString();
  db.prepare(`
    INSERT INTO system_settings (key, value, updated_at)
    VALUES ('promoCampaign', ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `).run(JSON.stringify(clean), nowIso);
  try {
    db.pragma('wal_checkpoint(PASSIVE)');
  } catch {
    // Ignore checkpoint errors if WAL mode is not active
  }
  return getPromoCampaignConfig();
}

export function getRuntimeConfig() {
  const raw = getSystemSettings();
  const parsedGuestLimit = Number.parseInt(raw.guestChatLimit ?? '5', 10);
  const guestChatLimit = Number.isFinite(parsedGuestLimit)
    ? Math.max(0, Math.min(100, parsedGuestLimit))
    : 5;

  return {
    maintenanceMode: raw.maintenanceMode === 'true',
    maintenanceMessage:
      raw.maintenanceMessage?.trim() ||
      'SostaAI is undergoing scheduled maintenance. Please check back shortly.',
    announcementEnabled: raw.announcementEnabled === 'true',
    announcementText: raw.announcementText?.trim() || '',
    guestChatEnabled: raw.guestChatEnabled !== 'false',
    guestChatLimit,
    voiceChatEnabled: raw.voiceChatEnabled !== 'false',
    imageStudioEnabled: raw.imageStudioEnabled !== 'false',
    videoStudioEnabled: raw.videoStudioEnabled !== 'false',
    fileUploadEnabled: raw.fileUploadEnabled !== 'false',
    defaultNewUserModelId: raw.defaultNewUserModelId?.trim() || 'mdl-or-free-router',
    globalSystemPrompt: raw.globalSystemPrompt?.trim() || '',
    providerFamilyVisibility: parseProviderFamilyVisibility(raw.providerFamilyVisibility),
    promoCampaign: getPromoCampaignConfig(),
  };
}

function parseAccountType(rawVal: string | undefined): ManualAccountType {
  if (rawVal === 'merchant' || rawVal === 'agent') return rawVal;
  return 'personal';
}

export function getManualPaymentConfig(): ManualPaymentConfig {
  const raw = getSystemSettings();
  const parsedRate = Number.parseFloat(raw.manualBdtRate ?? String(DEFAULT_MANUAL_BDT_RATE));
  const bdtRate =
    Number.isFinite(parsedRate) && parsedRate >= 50 && parsedRate <= 500
      ? Math.round(parsedRate)
      : DEFAULT_MANUAL_BDT_RATE;

  return {
    enabled: raw.manualPaymentEnabled !== 'false',
    bkashEnabled: raw.manualBkashEnabled !== 'false',
    bkashNumber: raw.manualBkashNumber?.trim() || '',
    bkashAccountType: parseAccountType(raw.manualBkashAccountType),
    nagadEnabled: raw.manualNagadEnabled !== 'false',
    nagadNumber: raw.manualNagadNumber?.trim() || '',
    nagadAccountType: parseAccountType(raw.manualNagadAccountType),
    bdtRate,
    instructions:
      raw.manualPaymentInstructions?.trim() ||
      'Send the exact BDT amount using bKash or Nagad, then enter your sender mobile number and Transaction ID (TrxID) below. Your plan activates immediately once verified by the admin.',
  };
}

export function saveManualPaymentConfig(cfg: ManualPaymentConfig): ManualPaymentConfig {
  const nowIso = new Date().toISOString();
  const upsert = db.prepare(
    'INSERT INTO system_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at'
  );
  const cleanBkash = cfg.bkashNumber.trim() ? normalizeBdMobileNumber(cfg.bkashNumber) : '';
  const cleanNagad = cfg.nagadNumber.trim() ? normalizeBdMobileNumber(cfg.nagadNumber) : '';
  const safeRate =
    Number.isFinite(cfg.bdtRate) && cfg.bdtRate >= 50 && cfg.bdtRate <= 500
      ? Math.round(cfg.bdtRate)
      : DEFAULT_MANUAL_BDT_RATE;

  const tx = db.transaction(() => {
    upsert.run('manualPaymentEnabled', String(Boolean(cfg.enabled)), nowIso);
    upsert.run('manualBkashEnabled', String(Boolean(cfg.bkashEnabled)), nowIso);
    upsert.run('manualBkashNumber', cleanBkash, nowIso);
    upsert.run('manualBkashAccountType', parseAccountType(cfg.bkashAccountType), nowIso);
    upsert.run('manualNagadEnabled', String(Boolean(cfg.nagadEnabled)), nowIso);
    upsert.run('manualNagadNumber', cleanNagad, nowIso);
    upsert.run('manualNagadAccountType', parseAccountType(cfg.nagadAccountType), nowIso);
    upsert.run('manualBdtRate', String(safeRate), nowIso);
    upsert.run('manualPaymentInstructions', cfg.instructions.trim().slice(0, 600), nowIso);
  });
  tx();
  try {
    db.pragma('wal_checkpoint(PASSIVE)');
  } catch {
    // Ignore checkpoint errors if WAL mode is not active
  }
  return getManualPaymentConfig();
}

export function getAutomatedGatewayConfig(): AutomatedGatewayConfig {
  const raw = getSystemSettings();
  return {
    stripe: raw.gatewayStripeEnabled === 'true',
    sslcommerz: raw.gatewaySslcommerzEnabled === 'true',
    bkash: raw.gatewayBkashTokenizedEnabled === 'true',
  };
}

export function saveAutomatedGatewayConfig(
  cfg: AutomatedGatewayConfig
): AutomatedGatewayConfig {
  const nowIso = new Date().toISOString();
  const upsert = db.prepare(
    'INSERT INTO system_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at'
  );
  const tx = db.transaction(() => {
    upsert.run('gatewayStripeEnabled', String(Boolean(cfg.stripe)), nowIso);
    upsert.run('gatewaySslcommerzEnabled', String(Boolean(cfg.sslcommerz)), nowIso);
    upsert.run('gatewayBkashTokenizedEnabled', String(Boolean(cfg.bkash)), nowIso);
  });
  tx();
  try {
    db.pragma('wal_checkpoint(PASSIVE)');
  } catch {
    // Ignore checkpoint errors if WAL mode is not active
  }
  return getAutomatedGatewayConfig();
}

export async function hydratePaymentConfigFromFirestore(): Promise<boolean> {
  const current = getManualPaymentConfig();
  if (current.bkashNumber.trim() || current.nagadNumber.trim()) {
    return false;
  }

  let projectId = '';
  let databaseId = '(default)';
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return false;
    const cfg = JSON.parse(fs.readFileSync(configPath, 'utf8')) as {
      projectId?: string;
      firestoreDatabaseId?: string;
    };
    projectId = (cfg.projectId || '').trim();
    databaseId = (cfg.firestoreDatabaseId || '(default)').trim();
  } catch {
    return false;
  }

  if (!projectId) return false;

  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents/appConfig/payments`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return false;
    const payload = (await res.json()) as {
      fields?: Record<
        string,
        {
          booleanValue?: boolean;
          stringValue?: string;
          integerValue?: string;
          doubleValue?: number;
        }
      >;
    };
    const f = payload.fields;
    if (!f) return false;

    const bkashNumber = (f.bkashNumber?.stringValue || '').trim();
    const nagadNumber = (f.nagadNumber?.stringValue || '').trim();
    if (!bkashNumber && !nagadNumber) return false;

    const rawRate = Number(
      f.bdtRate?.doubleValue ?? f.bdtRate?.integerValue ?? DEFAULT_MANUAL_BDT_RATE
    );
    const bdtRate =
      Number.isFinite(rawRate) && rawRate >= 50 && rawRate <= 500
        ? Math.round(rawRate)
        : DEFAULT_MANUAL_BDT_RATE;

    saveManualPaymentConfig({
      enabled: f.enabled?.booleanValue !== false,
      bkashEnabled: f.bkashEnabled?.booleanValue !== false,
      bkashNumber,
      bkashAccountType: parseAccountType(f.bkashAccountType?.stringValue),
      nagadEnabled: f.nagadEnabled?.booleanValue !== false,
      nagadNumber,
      nagadAccountType: parseAccountType(f.nagadAccountType?.stringValue),
      bdtRate,
      instructions: (f.instructions?.stringValue || current.instructions).trim().slice(0, 600),
    });

    if (
      typeof f.stripeEnabled?.booleanValue === 'boolean' ||
      typeof f.sslcommerzEnabled?.booleanValue === 'boolean' ||
      typeof f.bkashTokenizedEnabled?.booleanValue === 'boolean'
    ) {
      saveAutomatedGatewayConfig({
        stripe: Boolean(f.stripeEnabled?.booleanValue),
        sslcommerz: Boolean(f.sslcommerzEnabled?.booleanValue),
        bkash: Boolean(f.bkashTokenizedEnabled?.booleanValue),
      });
    }
    return true;
  } catch {
    return false;
  }
}

export function logAdminActivity(params: {
  adminUserId: string;
  action: string;
  targetType: string;
  targetId: string;
  details?: Record<string, unknown>;
}): void {
  db.prepare(`
    INSERT INTO admin_activity_logs (id, admin_user_id, action, target_type, target_id, details_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    'alog-' + crypto.randomUUID(),
    params.adminUserId,
    params.action,
    params.targetType,
    params.targetId,
    JSON.stringify(params.details ?? {}),
    new Date().toISOString()
  );
}
