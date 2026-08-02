"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";

// ── Types ─────────────────────────────────────────────────────────────────────
interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
}

interface Source {
  page: number | string;
  source: string;
  excerpt: string;
}

interface DocMeta {
  title?: string;
  page_count?: number;
  chunk_count?: number;
  file_size_kb?: number;
}

interface LawStatus {
  ready: boolean;
  meta?: DocMeta;
  label_ar: string;
  label_en: string;
}

interface AppStatus {
  laws?: Record<string, LawStatus>;
}

type LawType = 'penal' | 'labor' | 'all';

interface LawTypeConfig {
  key: LawType;
  icon: string;
  label_ar: string;
  label_en: string;
  desc_ar: string;
  desc_en: string;
}

// ── Constants ─────────────────────────────────────────────────────────────────
const API_BASE = "http://localhost:8000";

const LAW_TYPE_CONFIGS: LawTypeConfig[] = [
  {
    key: 'penal',
    icon: '⚖️',
    label_ar: 'قانون العقوبات',
    label_en: 'Penal Code',
    desc_ar: 'قانون العقوبات المصري',
    desc_en: 'Egyptian Penal Code',
  },
  {
    key: 'labor',
    icon: '💼',
    label_ar: 'قانون العمل',
    label_en: 'Labor Law',
    desc_ar: 'قانون العمل المصري',
    desc_en: 'Egyptian Labor Law',
  },
  {
    key: 'all',
    icon: '🏛️',
    label_ar: 'جميع القوانين',
    label_en: 'All Laws',
    desc_ar: 'البحث في جميع القوانين المتاحة',
    desc_en: 'Search across all available laws',
  },
];

const SUGGESTIONS_PENAL_AR = [
  { icon: "⚖️", text: "ما هي عقوبة السرقة في قانون العقوبات؟" },
  { icon: "🔒", text: "ما هي عقوبة الاغتصاب؟" },
  { icon: "💼", text: "ما هي عقوبة الرشوة والفساد؟" },
  { icon: "🏠", text: "ما هي جرائم انتهاك حرمة المنازل؟" },
];

const SUGGESTIONS_PENAL_EN = [
  { icon: "⚖️", text: "What is the punishment for theft?" },
  { icon: "🔒", text: "What are the penalties for assault?" },
  { icon: "💼", text: "What does the law say about bribery?" },
  { icon: "🏠", text: "What are the penalties for trespassing?" },
];

const SUGGESTIONS_LABOR_AR = [
  { icon: "⏰", text: "ما هي ساعات العمل الرسمية؟" },
  { icon: "🚫", text: "ما هي شروط فصل الموظف؟" },
  { icon: "🏖️", text: "ما هي حقوق الإجازات السنوية؟" },
  { icon: "📝", text: "ما هي شروط عقد العمل؟" },
];

const SUGGESTIONS_LABOR_EN = [
  { icon: "⏰", text: "What are the official working hours?" },
  { icon: "🚫", text: "What are the conditions for terminating an employee?" },
  { icon: "🏖️", text: "What are the annual leave rights?" },
  { icon: "📝", text: "What are the requirements for an employment contract?" },
];

const SUGGESTIONS_ALL_AR = [
  SUGGESTIONS_PENAL_AR[0],
  SUGGESTIONS_LABOR_AR[1],
  SUGGESTIONS_PENAL_AR[2],
  SUGGESTIONS_LABOR_AR[3],
];

const SUGGESTIONS_ALL_EN = [
  SUGGESTIONS_PENAL_EN[0],
  SUGGESTIONS_LABOR_EN[1],
  SUGGESTIONS_PENAL_EN[2],
  SUGGESTIONS_LABOR_EN[3],
];

const TIPS_PENAL_AR = [
  "ما هي عقوبة القتل العمد؟",
  "ما هي جرائم التزوير؟",
  "ما هو الفرق بين الجناية والجنحة؟",
];

const TIPS_PENAL_EN = [
  "Penalties for first-degree murder?",
  "What is considered forgery?",
  "Difference between felony and misdemeanor?",
];

const TIPS_LABOR_AR = [
  "هل يوجد حد أدنى للأجور؟",
  "كيف تحسب مكافأة نهاية الخدمة؟",
  "ما هي حقوق الموظف في إصابات العمل؟",
];

const TIPS_LABOR_EN = [
  "Is there a minimum wage?",
  "How is end of service gratuity calculated?",
  "What are employee rights for work injuries?",
];

const TIPS_ALL_AR = [
  TIPS_PENAL_AR[0],
  TIPS_LABOR_AR[0],
  TIPS_PENAL_AR[2],
];

const TIPS_ALL_EN = [
  TIPS_PENAL_EN[0],
  TIPS_LABOR_EN[0],
  TIPS_PENAL_EN[2],
];

// ── Helpers ───────────────────────────────────────────────────────────────────
function formatTime(date: Date): string {
  return date.toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" });
}

function uid(): string {
  return Math.random().toString(36).slice(2);
}

// ── Main Component ─────────────────────────────────────────────────────────────
export default function HomePage() {
  const [lang, setLang] = useState<"ar" | "en">("ar");
  const [lawType, setLawType] = useState<LawType>("penal");
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [sources, setSources] = useState<Source[]>([]);
  const [showSources, setShowSources] = useState(true);
  const [appStatus, setAppStatus] = useState<AppStatus | null>(null);
  const [isIngesting, setIsIngesting] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const isAr = lang === "ar";
  
  const currentLawConfig = LAW_TYPE_CONFIGS.find((lt) => lt.key === lawType) || LAW_TYPE_CONFIGS[0];

  const getSuggestions = () => {
    if (lawType === 'penal') return isAr ? SUGGESTIONS_PENAL_AR : SUGGESTIONS_PENAL_EN;
    if (lawType === 'labor') return isAr ? SUGGESTIONS_LABOR_AR : SUGGESTIONS_LABOR_EN;
    return isAr ? SUGGESTIONS_ALL_AR : SUGGESTIONS_ALL_EN;
  };

  const getTips = () => {
    if (lawType === 'penal') return isAr ? TIPS_PENAL_AR : TIPS_PENAL_EN;
    if (lawType === 'labor') return isAr ? TIPS_LABOR_AR : TIPS_LABOR_EN;
    return isAr ? TIPS_ALL_AR : TIPS_ALL_EN;
  };

  const changeLawType = (newType: LawType) => {
    if (lawType === newType) return;
    setLawType(newType);
    if (isStreaming) abortRef.current?.abort();
    setMessages([]);
    setSources([]);
    setIsStreaming(false);
  };

  // ── Poll status ──────────────────────────────────────────────────────────────
  const checkStatus = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/status`);
      const data: AppStatus = await res.json();
      setAppStatus(data);
      
      let anyIngesting = false;
      if (data.laws) {
        // If any law type is present and not ready, consider it ingesting
        anyIngesting = Object.values(data.laws).some((law) => !law.ready);
      }
      setIsIngesting(anyIngesting);
    } catch {
      // backend not running yet
    }
  }, []);

  useEffect(() => {
    checkStatus();
    const interval = setInterval(checkStatus, 4000);
    return () => clearInterval(interval);
  }, [checkStatus]);

  // ── Auto-scroll ──────────────────────────────────────────────────────────────
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // ── Handle send ──────────────────────────────────────────────────────────────
  const sendMessage = useCallback(
    async (text: string) => {
      const question = text.trim();
      if (!question || isStreaming) return;

      const userMsg: Message = {
        id: uid(),
        role: "user",
        content: question,
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setInput("");
      setSources([]);

      // Create placeholder for assistant
      const assistantId = uid();
      setMessages((prev) => [
        ...prev,
        { id: assistantId, role: "assistant", content: "", timestamp: new Date() },
      ]);
      setIsStreaming(true);

      // Fetch sources in parallel
      fetch(`${API_BASE}/api/chat/sources`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, law_type: lawType }),
      })
        .then((r) => r.json())
        .then((d) => setSources(d.sources || []))
        .catch(() => {});

      // Stream the response
      abortRef.current = new AbortController();
      try {
        const res = await fetch(`${API_BASE}/api/chat/stream`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question, law_type: lawType, chat_history: messages }),
          signal: abortRef.current.signal,
        });

        if (!res.body) throw new Error("No response body");

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let accumulated = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value, { stream: true });
          // Parse SSE lines
          const lines = chunk.split("\n");
          for (const line of lines) {
            if (line.startsWith("data: ")) {
              const payload = line.slice(6);
              if (payload === "[DONE]") break;
              if (payload.startsWith("[ERROR]")) {
                accumulated += "\n⚠️ " + payload.slice(8);
              } else {
                // Restore escaped newlines
                accumulated += payload.replace(/\\n/g, "\n");
              }
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId ? { ...m, content: accumulated } : m
                )
              );
            }
          }
        }
      } catch (err: unknown) {
        if (err instanceof Error && err.name !== "AbortError") {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    content:
                      "⚠️ Failed to connect to the backend. Make sure the Python server is running on port 8000.",
                  }
                : m
            )
          );
        }
      } finally {
        setIsStreaming(false);
      }
    },
    [isStreaming, lawType, messages]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  };

  const handleSuggestion = (text: string) => {
    setInput(text);
    sendMessage(text);
  };

  const clearChat = () => {
    if (isStreaming) abortRef.current?.abort();
    setMessages([]);
    setSources([]);
    setIsStreaming(false);
  };

  // ── Render ───────────────────────────────────────────────────────────────────
  const suggestions = getSuggestions();
  const tips = getTips();
  const currentLawStatus: LawStatus | undefined = lawType === 'all' 
    ? { ready: appStatus?.laws ? Object.values(appStatus.laws).every(l => l.ready) : false, label_ar: 'جميع القوانين', label_en: 'All Laws' }
    : appStatus?.laws?.[lawType];
  
  const isSelectedReady = currentLawStatus?.ready;

  return (
    <>
      {/* Ingestion Overlay — only show when the SELECTED law type is not ready */}
      {!isSelectedReady && appStatus && (
        <div className="ingest-overlay">
          <div className="ingest-card">
            <span className="ingest-icon">⚙️</span>
            <div className="ingest-title">
              {isAr ? "جاري فهرسة الوثائق..." : "Indexing Documents..."}
            </div>
            <p className="ingest-desc">
              {isAr
                ? "يتم الآن استخراج النص وإنشاء التضمينات الدلالية للقوانين. قد يستغرق هذا بعض الوقت."
                : "Extracting text and generating semantic embeddings for the laws. This may take some time."}
            </p>
            <div className="progress-bar">
              <div className="progress-fill" />
            </div>
          </div>
        </div>
      )}

      <div className="app-layout">
        {/* ── Sidebar ─────────────────────────────────────────────────────── */}
        <aside className="sidebar">
          <div className="sidebar-header">
            {/* Logo */}
            <div className="app-logo">
              <div className="logo-icon">⚖️</div>
              <div className="app-title">
                <span className="app-title-main">
                  {isAr ? "المساعد القانوني" : "Legal AI Assistant"}
                </span>
                <span className="app-title-sub">
                  {isAr ? currentLawConfig.label_ar : currentLawConfig.label_en}
                </span>
              </div>
            </div>

            {/* Language Toggle */}
            <div className="lang-toggle">
              <button
                id="lang-ar-btn"
                className={`lang-btn ${lang === "ar" ? "active" : ""}`}
                onClick={() => setLang("ar")}
              >
                عربي
              </button>
              <button
                id="lang-en-btn"
                className={`lang-btn ${lang === "en" ? "active" : ""}`}
                onClick={() => setLang("en")}
              >
                EN
              </button>
            </div>
          </div>
          
          {/* Law Type Selector */}
          <div className="law-selector">
            <div className="law-selector-label">
              {isAr ? 'اختر نوع القانون' : 'Select Law Type'}
            </div>
            {LAW_TYPE_CONFIGS.map((lt) => (
              <button
                key={lt.key}
                id={`law-type-${lt.key}`}
                className={`law-type-btn ${lawType === lt.key ? 'active' : ''}`}
                onClick={() => changeLawType(lt.key)}
              >
                <span className="law-type-icon">{lt.icon}</span>
                <div className="law-type-info">
                  <span className="law-type-name">{isAr ? lt.label_ar : lt.label_en}</span>
                  <span className="law-type-desc">{isAr ? lt.desc_ar : lt.desc_en}</span>
                </div>
                {lawType === lt.key && <span className="law-type-check">✓</span>}
              </button>
            ))}
          </div>

          {/* Document Card */}
          <div className="doc-card">
            <span className="doc-card-icon">{currentLawConfig.icon}</span>
            <div className="doc-card-title">{isAr ? currentLawConfig.label_ar : currentLawConfig.label_en}</div>
            <div className="doc-card-sub">{isAr ? currentLawConfig.desc_ar : currentLawConfig.desc_en}</div>
            <div className="doc-stats">
              {isSelectedReady ? (
                <>
                  <span className="status-badge ready">
                    <span className="doc-stat-dot" />
                    {isAr ? "جاهز" : "Ready"}
                  </span>
                  {currentLawStatus?.meta?.page_count && (
                    <span className="doc-stat">
                      📄 {currentLawStatus.meta.page_count}{" "}
                      {isAr ? "صفحة" : "pages"}
                    </span>
                  )}
                  {currentLawStatus?.meta?.chunk_count && (
                    <span className="doc-stat">
                      🔢 {currentLawStatus.meta.chunk_count}{" "}
                      {isAr ? "مقطع" : "chunks"}
                    </span>
                  )}
                </>
              ) : (
                <span className="status-badge loading">
                  <span className="spinner" />
                  {isAr ? "جاري التحميل..." : "Loading..."}
                </span>
              )}
            </div>
          </div>

          {/* Sample Questions */}
          <div className="sidebar-section">
            {isAr ? "أسئلة مقترحة" : "Sample Questions"}
          </div>
          <div className="sidebar-tips">
            {tips.map((tip, i) => (
              <div
                key={i}
                id={`tip-${i}`}
                className={`tip-item ${isAr ? "arabic" : ""}`}
                onClick={() => handleSuggestion(tip)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === "Enter" && handleSuggestion(tip)}
              >
                <div className="tip-label">
                  <span>💡</span>
                  <span>{isAr ? "اضغط للسؤال" : "Click to ask"}</span>
                </div>
                {tip}
              </div>
            ))}
          </div>

          <div className="sidebar-footer">
            {isAr
              ? "مبني بـ Groq · LLaMA 3.3 · ChromaDB"
              : "Powered by Groq · LLaMA 3.3 · ChromaDB"}
          </div>
        </aside>

        {/* ── Chat Area ───────────────────────────────────────────────────── */}
        <main className="chat-area">
          {/* Header */}
          <header className="chat-header">
            <div className="chat-header-title">
              <h1>{isAr ? "محادثة قانونية ذكية" : "AI Legal Chat"}</h1>
              <span>
                {isAr
                  ? `اسأل عن ${currentLawConfig.label_ar} بالعربية أو الإنجليزية`
                  : `Ask about the ${currentLawConfig.label_en} in Arabic or English`}
              </span>
            </div>
            <div className="header-actions">
              <div className="law-type-badge">
                <span className="law-type-badge-icon">{currentLawConfig.icon}</span>
                {isAr ? currentLawConfig.label_ar : currentLawConfig.label_en}
              </div>
              <button
                id="toggle-sources-btn"
                className="icon-btn"
                title={isAr ? "عرض المصادر" : "Toggle sources"}
                onClick={() => setShowSources((v) => !v)}
              >
                📋
              </button>
              <button
                id="clear-chat-btn"
                className="icon-btn"
                title={isAr ? "محادثة جديدة" : "New chat"}
                onClick={clearChat}
              >
                🗑️
              </button>
            </div>
          </header>

          {/* Messages */}
          <div className="messages-container">
            {messages.length === 0 ? (
              /* Welcome Screen */
              <div className="welcome-screen">
                <div className="welcome-icon">{currentLawConfig.icon}</div>
                <div className="welcome-title">{isAr ? currentLawConfig.label_ar : currentLawConfig.label_en}</div>
                <p className="welcome-subtitle">AI Legal Assistant</p>
                <p className="welcome-desc">
                  {isAr
                    ? `اسأل أي سؤال قانوني وسأجيبك بناءً على نصوص ${currentLawConfig.label_ar} مباشرةً، مع الإشارة إلى المواد ذات الصلة.`
                    : `Ask any legal question and I'll answer based on the ${currentLawConfig.label_en} text, citing relevant articles.`}
                </p>
                <div className="welcome-suggestions">
                  {suggestions.map((s, i) => (
                    <div
                      key={i}
                      id={`suggestion-${i}`}
                      className="suggestion-card"
                      onClick={() => handleSuggestion(s.text)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) =>
                        e.key === "Enter" && handleSuggestion(s.text)
                      }
                    >
                      <span className="suggestion-icon">{s.icon}</span>
                      <p>{s.text}</p>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`message ${msg.role}`}
                  id={`msg-${msg.id}`}
                >
                  <div className="message-avatar">
                    {msg.role === "user" ? "👤" : "⚖️"}
                  </div>
                  <div className="message-body">
                    {msg.role === "assistant" && msg.content === "" ? (
                      <div className="typing-indicator">
                        <div className="typing-dot" />
                        <div className="typing-dot" />
                        <div className="typing-dot" />
                      </div>
                    ) : (
                      <div className="message-bubble">
                        {msg.content.split("\n").map((line, i) =>
                          line ? <p key={i} style={{ marginBottom: "4px" }}>{line}</p> : <br key={i} />
                        )}
                        {msg.role === "assistant" && isStreaming &&
                          msg.id === messages[messages.length - 1]?.id && (
                            <span
                              style={{
                                display: "inline-block",
                                width: 2,
                                height: "1em",
                                background: "var(--accent-primary)",
                                marginLeft: 2,
                                animation: "typingBounce 0.8s infinite",
                                verticalAlign: "text-bottom",
                              }}
                            />
                          )}
                      </div>
                    )}
                    <div className="message-meta">
                      <span>{formatTime(msg.timestamp)}</span>
                      {msg.role === "assistant" && msg.content && (
                        <span>
                          {isAr ? "· مستند إلى وثيقة قانونية" : "· Grounded in legal text"}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input Area */}
          <div className="input-area">
            <div className="input-wrapper">
              <textarea
                ref={inputRef}
                id="chat-input"
                className="chat-input"
                placeholder={
                  isAr
                    ? "اكتب سؤالك القانوني هنا..."
                    : "Ask your legal question here..."
                }
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  e.target.style.height = "auto";
                  e.target.style.height = Math.min(e.target.scrollHeight, 120) + "px";
                }}
                onKeyDown={handleKeyDown}
                disabled={isStreaming || !isSelectedReady}
                rows={1}
              />
              <button
                id="send-btn"
                className="send-btn"
                onClick={() => sendMessage(input)}
                disabled={isStreaming || !input.trim() || !isSelectedReady}
                title={isAr ? "إرسال" : "Send"}
              >
                {isStreaming ? (
                  <span className="spinner" />
                ) : (
                  <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                    <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
                  </svg>
                )}
              </button>
            </div>
            <p className="input-hint">
              {isAr
                ? "⌨️ Enter للإرسال · Shift+Enter للسطر الجديد"
                : "⌨️ Enter to send · Shift+Enter for new line"}
            </p>
          </div>
        </main>

        {/* ── Sources Panel ────────────────────────────────────────────────── */}
        <aside className={`sources-panel ${showSources ? "" : "hidden"}`}>
          <div className="sources-header">
            <h2>
              <span>📋</span>
              {isAr ? "المصادر" : "Sources"}
            </h2>
            {sources.length > 0 && (
              <span
                style={{
                  fontSize: 11,
                  color: "var(--text-muted)",
                  background: "var(--bg-glass)",
                  padding: "2px 8px",
                  borderRadius: 20,
                  border: "1px solid var(--border-subtle)",
                }}
              >
                {sources.length}
              </span>
            )}
          </div>

          {sources.length === 0 ? (
            <div className="sources-empty">
              <span style={{ fontSize: 32 }}>📚</span>
              <span>
                {isAr
                  ? "ستظهر هنا المواد القانونية ذات الصلة بعد السؤال"
                  : "Relevant legal articles will appear here after asking a question"}
              </span>
            </div>
          ) : (
            <div className="sources-list">
              {sources.map((src, i) => (
                <div key={i} className="source-card" id={`source-${i}`}>
                  <div className="source-card-header">
                    <span className="source-page">
                      📄 {isAr ? "صفحة" : "Page"} {src.page}
                    </span>
                    <span
                      style={{
                        fontSize: 10,
                        color: "var(--text-muted)",
                        background: "var(--bg-glass)",
                        padding: "2px 6px",
                        borderRadius: 20,
                        border: "1px solid var(--border-subtle)",
                      }}
                    >
                      #{i + 1}
                    </span>
                  </div>
                  <p className="source-text">{src.excerpt}</p>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>
    </>
  );
}
